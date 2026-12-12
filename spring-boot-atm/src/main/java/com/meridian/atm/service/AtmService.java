package com.meridian.atm.service;

import com.google.zxing.BarcodeFormat;
import com.google.zxing.client.j2se.MatrixToImageWriter;
import com.google.zxing.common.BitMatrix;
import com.google.zxing.qrcode.QRCodeWriter;
import com.meridian.atm.dto.AtmDtos.*;
import com.meridian.atm.entity.*;
import com.meridian.atm.exception.AtmExceptions.*;
import com.meridian.atm.repository.*;
import com.meridian.atm.security.AtmPrincipal;
import org.springframework.data.domain.PageRequest;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.io.ByteArrayOutputStream;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.LocalDate;
import java.util.*;

@Service
public class AtmService {
    private final BankAccountRepository accountRepository;
    private final TransactionRepository transactionRepository;
    private final BeneficiaryRepository beneficiaryRepository;
    private final AtmConfigRepository configRepository;
    private final ComponentHealthRepository componentHealthRepository;
    private final CashCassetteRepository cashCassetteRepository;
    private final SecurityEventRepository securityEventRepository;
    private final AuthService authService;
    private final PasswordEncoder passwordEncoder;

    public AtmService(
            BankAccountRepository accountRepository,
            TransactionRepository transactionRepository,
            BeneficiaryRepository beneficiaryRepository,
            AtmConfigRepository configRepository,
            ComponentHealthRepository componentHealthRepository,
            CashCassetteRepository cashCassetteRepository,
            SecurityEventRepository securityEventRepository,
            AuthService authService,
            PasswordEncoder passwordEncoder
    ) {
        this.accountRepository = accountRepository;
        this.transactionRepository = transactionRepository;
        this.beneficiaryRepository = beneficiaryRepository;
        this.configRepository = configRepository;
        this.componentHealthRepository = componentHealthRepository;
        this.cashCassetteRepository = cashCassetteRepository;
        this.securityEventRepository = securityEventRepository;
        this.authService = authService;
        this.passwordEncoder = passwordEncoder;
    }

    public AtmPublicStatusResponse getPublicStatus() {
        AtmConfig cfg = getConfig();
        List<DemoAccountHint> demos = accountRepository.findAll(PageRequest.of(0, 6)).stream()
                .map(a -> new DemoAccountHint(
                        a.getUser().getFullName(),
                        a.getCardNumber().replaceAll("(.{4})", "$1 ").trim(),
                        AuthService.maskCard(a.getCardNumber()),
                        a.getAccountNumber(),
                        a.getCardTier(),
                        a.isLocked()
                ))
                .toList();
        List<CashCassetteDto> cassettes = cashCassetteRepository.findAllByOrderByDenominationDesc().stream()
                .map(c -> new CashCassetteDto(c.getDenomination(), c.getNoteCount(), c.getCapacity(), c.getUpdatedAt().toString()))
                .toList();
        List<ComponentHealthDto> health = componentHealthRepository.findAll().stream()
                .map(c -> new ComponentHealthDto(
                        c.getComponentId(), c.getStatus(), c.getTemperatureC(),
                        c.getVoltageV(), c.getLatencyMs(), c.getFaultCode(), c.getUpdatedAt().toString()
                ))
                .toList();
        return new AtmPublicStatusResponse(
                cfg.getTerminalId(),
                cfg.getBranchName(),
                cfg.getStatus(),
                cfg.getCashCassetteBalance(),
                cfg.getSessionTimeoutSeconds(),
                demos,
                cassettes,
                health
        );
    }

    @Transactional
    public OperationResultResponse withdraw(AtmPrincipal principal, WithdrawRequest req) {
        if (req.idempotencyKey() != null && !req.idempotencyKey().isBlank()) {
            Optional<Transaction> existing = transactionRepository
                    .findByIdempotencyKeyAndAccountId(req.idempotencyKey(), principal.accountId());
            if (existing.isPresent()) {
                BankAccount acc = accountRepository.findById(principal.accountId()).orElseThrow();
                return new OperationResultResponse(
                        authService.toSummary(acc, principal.authMethod(), principal.expiresAt()),
                        buildReceipt(existing.get(), List.of(), isComponentOffline("receipt_printer")),
                        true,
                        List.of(),
                        isComponentOffline("receipt_printer")
                );
            }
        }

        if (isComponentOffline("cash_dispenser") || isComponentOffline("cash_cassettes") || isComponentOffline("sensors")) {
            throw new AtmUnavailableException("Cash Dispenser, Cassettes, or Optical Sensors are simulated Offline.");
        }

        if (req.amount().remainder(BigDecimal.TEN).compareTo(BigDecimal.ZERO) != 0) {
            throw new BadRequestException("Withdrawal amount must be a multiple of ₹10.");
        }

        AtmConfig cfg = getConfig();
        if (cfg.getStatus() != AtmStatus.ONLINE) {
            throw new AtmUnavailableException("ATM terminal is currently " + cfg.getStatus());
        }

        List<CashCassette> cassettes = cashCassetteRepository.findAllByOrderByDenominationDesc();
        List<DenominationBreakdown> dispensed = calculateNoteDispense(req.amount().intValue(), cassettes);
        if (dispensed == null) {
            throw new InsufficientBalanceException("Available denomination cassettes cannot dispense this exact amount.");
        }

        BankAccount acc = accountRepository.findByIdForUpdate(principal.accountId())
                .orElseThrow(() -> new ResourceNotFoundException("Account not found"));

        if (acc.isLocked()) throw new AccountLockedException("Account is locked.");

        LocalDate today = LocalDate.now();
        if (!today.equals(acc.getLastWithdrawalDate())) {
            acc.setDailyWithdrawn(BigDecimal.ZERO);
            acc.setLastWithdrawalDate(today);
        }

        if (acc.getBalance().compareTo(req.amount()) < 0) {
            throw new InsufficientBalanceException("Insufficient account balance.");
        }
        if (acc.getDailyWithdrawn().add(req.amount()).compareTo(acc.getDailyLimit()) > 0) {
            throw new DailyLimitExceededException("Withdrawal exceeds your daily limit.");
        }

        acc.setBalance(acc.getBalance().subtract(req.amount()));
        acc.setDailyWithdrawn(acc.getDailyWithdrawn().add(req.amount()));
        accountRepository.save(acc);

        Map<Integer, CashCassette> byDenom = new HashMap<>();
        for (CashCassette c : cassettes) byDenom.put(c.getDenomination(), c);
        for (DenominationBreakdown d : dispensed) {
            CashCassette c = byDenom.get(d.denomination());
            c.setNoteCount(Math.max(0, c.getNoteCount() - d.count()));
            cashCassetteRepository.save(c);
        }

        cfg.setCashCassetteBalance(cfg.getCashCassetteBalance().subtract(req.amount()));
        configRepository.save(cfg);

        Transaction tx = new Transaction();
        tx.setTxRef(generateTxRef());
        tx.setAccount(acc);
        tx.setType(TransactionType.WITHDRAWAL);
        tx.setAmount(req.amount());
        tx.setBalanceAfter(acc.getBalance());
        tx.setStatus(TransactionStatus.SUCCESS);
        tx.setDescription("Cash Withdrawal · Terminal " + cfg.getTerminalId());
        tx.setIdempotencyKey(req.idempotencyKey());
        transactionRepository.save(tx);

        if (req.amount().compareTo(new BigDecimal("1000.00")) >= 0) {
            logSecurity("UNUSUAL_TRANSACTION", "WARNING", AuthService.maskCard(acc.getCardNumber()),
                    AuthService.maskAccount(acc.getAccountNumber()),
                    "High-value withdrawal of ₹" + req.amount() + " flagged.");
        }

        boolean printerOffline = isComponentOffline("receipt_printer");
        return new OperationResultResponse(
                authService.toSummary(acc, principal.authMethod(), principal.expiresAt()),
                buildReceipt(tx, dispensed, printerOffline),
                false,
                dispensed,
                printerOffline
        );
    }

    @Transactional
    public OperationResultResponse deposit(AtmPrincipal principal, DepositRequest req) {
        if (isComponentOffline("cash_deposit_slot") || isComponentOffline("sensors")) {
            throw new AtmUnavailableException("Cash Deposit Slot or Optical Sensors are simulated Offline.");
        }
        if (req.idempotencyKey() != null && !req.idempotencyKey().isBlank()) {
            Optional<Transaction> existing = transactionRepository
                    .findByIdempotencyKeyAndAccountId(req.idempotencyKey(), principal.accountId());
            if (existing.isPresent()) {
                BankAccount acc = accountRepository.findById(principal.accountId()).orElseThrow();
                boolean printerOffline = isComponentOffline("receipt_printer");
                return new OperationResultResponse(
                        authService.toSummary(acc, principal.authMethod(), principal.expiresAt()),
                        buildReceipt(existing.get(), List.of(), printerOffline),
                        true,
                        List.of(),
                        printerOffline
                );
            }
        }

        AtmConfig cfg = getConfig();
        if (cfg.getStatus() != AtmStatus.ONLINE) {
            throw new AtmUnavailableException("ATM terminal is currently " + cfg.getStatus());
        }

        BankAccount acc = accountRepository.findByIdForUpdate(principal.accountId())
                .orElseThrow(() -> new ResourceNotFoundException("Account not found"));
        acc.setBalance(acc.getBalance().add(req.amount()));
        accountRepository.save(acc);

        cfg.setCashCassetteBalance(cfg.getCashCassetteBalance().add(req.amount()));
        configRepository.save(cfg);

        Transaction tx = new Transaction();
        tx.setTxRef(generateTxRef());
        tx.setAccount(acc);
        tx.setType(TransactionType.DEPOSIT);
        tx.setAmount(req.amount());
        tx.setBalanceAfter(acc.getBalance());
        tx.setDescription("Cash Deposit · Terminal " + cfg.getTerminalId());
        tx.setIdempotencyKey(req.idempotencyKey());
        transactionRepository.save(tx);

        boolean printerOffline = isComponentOffline("receipt_printer");
        return new OperationResultResponse(
                authService.toSummary(acc, principal.authMethod(), principal.expiresAt()),
                buildReceipt(tx, List.of(), printerOffline),
                false,
                List.of(),
                printerOffline
        );
    }

    @Transactional
    public OperationResultResponse transfer(AtmPrincipal principal, TransferRequest req) {
        BankAccount source = accountRepository.findByIdForUpdate(principal.accountId())
                .orElseThrow(() -> new ResourceNotFoundException("Source account not found"));

        if (source.getAccountNumber().equals(req.targetAccountNumber())) {
            throw new BadRequestException("Cannot transfer to the same account.");
        }

        BankAccount target = accountRepository.findByAccountNumberForUpdate(req.targetAccountNumber())
                .orElseThrow(() -> new ResourceNotFoundException("Beneficiary account not found."));

        if (source.getBalance().compareTo(req.amount()) < 0) {
            throw new InsufficientBalanceException("Insufficient balance for transfer.");
        }

        source.setBalance(source.getBalance().subtract(req.amount()));
        target.setBalance(target.getBalance().add(req.amount()));
        accountRepository.save(source);
        accountRepository.save(target);

        String note = (req.note() != null && !req.note().isBlank()) ? " · " + req.note().trim() : "";

        Transaction outTx = new Transaction();
        outTx.setTxRef(generateTxRef());
        outTx.setAccount(source);
        outTx.setTargetAccountNumber(target.getAccountNumber());
        outTx.setType(TransactionType.TRANSFER_OUT);
        outTx.setAmount(req.amount());
        outTx.setBalanceAfter(source.getBalance());
        outTx.setDescription("Transfer to " + target.getUser().getFullName() + note);
        outTx.setIdempotencyKey(req.idempotencyKey());
        transactionRepository.save(outTx);

        Transaction inTx = new Transaction();
        inTx.setTxRef(generateTxRef());
        inTx.setAccount(target);
        inTx.setTargetAccountNumber(source.getAccountNumber());
        inTx.setType(TransactionType.TRANSFER_IN);
        inTx.setAmount(req.amount());
        inTx.setBalanceAfter(target.getBalance());
        inTx.setDescription("Transfer from " + source.getUser().getFullName() + note);
        transactionRepository.save(inTx);

        if (req.saveBeneficiary() && beneficiaryRepository
                .findByOwnerAccountIdAndBeneficiaryAccountNumber(source.getId(), target.getAccountNumber())
                .isEmpty()) {
            Beneficiary b = new Beneficiary();
            b.setOwnerAccount(source);
            b.setBeneficiaryName(target.getUser().getFullName());
            b.setBeneficiaryAccountNumber(target.getAccountNumber());
            beneficiaryRepository.save(b);
        }

        if (req.amount().compareTo(new BigDecimal("2500.00")) >= 0) {
            logSecurity("UNUSUAL_TRANSACTION", "WARNING", null,
                    AuthService.maskAccount(source.getAccountNumber()),
                    "High-value transfer of ₹" + req.amount() + " flagged.");
        }

        boolean printerOffline = isComponentOffline("receipt_printer");
        return new OperationResultResponse(
                authService.toSummary(source, principal.authMethod(), principal.expiresAt()),
                buildReceipt(outTx, List.of(), printerOffline),
                false,
                List.of(),
                printerOffline
        );
    }

    @Transactional
    public void changePin(AtmPrincipal principal, ChangePinRequest req) {
        if (!req.newPin().equals(req.confirmPin())) {
            throw new BadRequestException("New PIN and confirmation do not match.");
        }
        BankAccount acc = accountRepository.findByIdForUpdate(principal.accountId()).orElseThrow();
        if (!passwordEncoder.matches(req.currentPin(), acc.getPinHash())) {
            throw new InvalidPinException("Current PIN is incorrect.");
        }
        acc.setPinHash(passwordEncoder.encode(req.newPin()));
        accountRepository.save(acc);

        Transaction tx = new Transaction();
        tx.setTxRef(generateTxRef());
        tx.setAccount(acc);
        tx.setType(TransactionType.PIN_CHANGE);
        tx.setAmount(BigDecimal.ZERO);
        tx.setBalanceAfter(acc.getBalance());
        tx.setDescription("ATM PIN Updated (BCrypt Secured)");
        transactionRepository.save(tx);

        logSecurity("PIN_CHANGED", "INFO", AuthService.maskCard(acc.getCardNumber()),
                AuthService.maskAccount(acc.getAccountNumber()), "Customer rotated ATM PIN.");
    }

    public List<TransactionResponse> getTransactions(Long accountId, String type, String status, String search, int limit) {
        TransactionType parsedType = (type != null && !"ALL".equals(type)) ? TransactionType.valueOf(type) : null;
        TransactionStatus parsedStatus = (status != null && !"ALL".equals(status)) ? TransactionStatus.valueOf(status) : null;
        String cleanSearch = (search != null && !search.isBlank()) ? search.trim() : null;
        return transactionRepository.findFiltered(accountId, parsedType, parsedStatus, cleanSearch, PageRequest.of(0, limit))
                .stream()
                .map(this::toTxResponse)
                .toList();
    }

    public ReceiptResponse getReceipt(Long accountId, String txRef) {
        Transaction tx = transactionRepository.findByTxRefAndAccountId(txRef, accountId)
                .orElseThrow(() -> new ResourceNotFoundException("Receipt not found."));
        return buildReceipt(tx, List.of(), isComponentOffline("receipt_printer"));
    }

    private List<DenominationBreakdown> calculateNoteDispense(int amount, List<CashCassette> cassettes) {
        if (amount <= 0 || amount % 10 != 0) return null;
        Map<Integer, Integer> avail = new HashMap<>();
        for (CashCassette c : cassettes) avail.put(c.getDenomination(), c.getNoteCount());

        int a100 = avail.getOrDefault(100, 0);
        int a50 = avail.getOrDefault(50, 0);
        int a20 = avail.getOrDefault(20, 0);
        int a10 = avail.getOrDefault(10, 0);

        int max100 = Math.min(a100, amount / 100);
        int min100 = Math.max(0, max100 - 2);
        List<DenominationBreakdown> best = null;
        int bestNotes = Integer.MAX_VALUE;

        for (int n100 = max100; n100 >= min100; n100--) {
            int r1 = amount - n100 * 100;
            int max50 = Math.min(a50, r1 / 50);
            int min50 = Math.max(0, max50 - 2);
            for (int n50 = max50; n50 >= min50; n50--) {
                int r2 = r1 - n50 * 50;
                int max20 = Math.min(a20, r2 / 20);
                int min20 = Math.max(0, max20 - 4);
                for (int n20 = max20; n20 >= min20; n20--) {
                    int r3 = r2 - n20 * 20;
                    int n10 = r3 / 10;
                    if (r3 % 10 == 0 && n10 <= a10) {
                        int total = n100 + n50 + n20 + n10;
                        if (total < bestNotes) {
                            bestNotes = total;
                            List<DenominationBreakdown> list = new ArrayList<>();
                            if (n100 > 0) list.add(new DenominationBreakdown(100, n100));
                            if (n50 > 0) list.add(new DenominationBreakdown(50, n50));
                            if (n20 > 0) list.add(new DenominationBreakdown(20, n20));
                            if (n10 > 0) list.add(new DenominationBreakdown(10, n10));
                            best = list;
                        }
                    }
                }
            }
        }
        return best;
    }

    private boolean isComponentOffline(String componentId) {
        return componentHealthRepository.findById(componentId)
                .map(c -> "Offline".equalsIgnoreCase(c.getStatus()))
                .orElse(false);
    }

    private void logSecurity(String type, String severity, String cardMasked, String accMasked, String desc) {
        SecurityEvent ev = new SecurityEvent();
        ev.setEventType(type);
        ev.setSeverity(severity);
        ev.setCardMasked(cardMasked);
        ev.setAccountNumber(accMasked);
        ev.setDescription(desc);
        securityEventRepository.save(ev);
    }

    private ReceiptResponse buildReceipt(Transaction tx, List<DenominationBreakdown> notes, boolean printerOffline) {
        AtmConfig cfg = getConfig();
        String masked = AuthService.maskAccount(tx.getAccount().getAccountNumber());
        String code = sha256Prefix(tx.getTxRef() + ":" + tx.getAccount().getId() + ":" + tx.getAmount());
        String qrPayload = String.format(
                "{\"terminalId\":\"%s\",\"txRef\":\"%s\",\"type\":\"%s\",\"amount\":%s,\"status\":\"%s\",\"verified\":\"%s\"}",
                cfg.getTerminalId(), tx.getTxRef(), tx.getType(), tx.getAmount(), tx.getStatus(), code
        );
        return new ReceiptResponse(
                toTxResponse(tx),
                cfg.getTerminalId(),
                cfg.getBranchName(),
                masked,
                tx.getAccount().getUser().getFullName(),
                renderQrDataUrl(qrPayload),
                code,
                notes,
                printerOffline
        );
    }

    private TransactionResponse toTxResponse(Transaction t) {
        return new TransactionResponse(
                t.getId(),
                t.getTxRef(),
                t.getAccount().getId(),
                t.getAccount().getUser().getFullName(),
                AuthService.maskAccount(t.getAccount().getAccountNumber()),
                t.getTargetAccountNumber(),
                t.getType().name(),
                t.getAmount(),
                t.getBalanceAfter(),
                t.getStatus().name(),
                t.getDescription(),
                t.getCreatedAt().toString()
        );
    }

    private AtmConfig getConfig() {
        return configRepository.findById(1L).orElseThrow();
    }

    private static String generateTxRef() {
        return "TXN-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
    }

    private static String sha256Prefix(String input) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] digest = md.digest(input.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest).substring(0, 12).toUpperCase();
        } catch (Exception e) {
            return "VERIFIED";
        }
    }

    private static String renderQrDataUrl(String text) {
        try {
            BitMatrix matrix = new QRCodeWriter().encode(text, BarcodeFormat.QR_CODE, 200, 200);
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            MatrixToImageWriter.writeToStream(matrix, "PNG", out);
            return "data:image/png;base64," + Base64.getEncoder().encodeToString(out.toByteArray());
        } catch (Exception e) {
            return "";
        }
    }
}
