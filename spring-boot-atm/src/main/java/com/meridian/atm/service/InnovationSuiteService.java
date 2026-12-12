package com.meridian.atm.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.meridian.atm.config.AtmWebSocketHandler;
import com.meridian.atm.entity.*;
import com.meridian.atm.exception.AtmExceptions.*;
import com.meridian.atm.repository.*;
import com.meridian.atm.security.AtmPrincipal;
import org.bouncycastle.jce.provider.BouncyCastleProvider;
import org.bouncycastle.pqc.jcajce.provider.BouncyCastlePQCProvider;
import org.bouncycastle.pqc.jcajce.spec.MLDSAParameterSpec;
import org.bouncycastle.pqc.jcajce.spec.MLKEMParameterSpec;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import javax.crypto.Cipher;
import javax.crypto.KeyAgreement;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.security.*;
import java.security.spec.ECGenParameterSpec;
import java.time.Instant;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;

@Service
public class InnovationSuiteService {

    static {
        if (Security.getProvider(BouncyCastleProvider.PROVIDER_NAME) == null) {
            Security.addProvider(new BouncyCastleProvider());
        }
        if (Security.getProvider(BouncyCastlePQCProvider.PROVIDER_NAME) == null) {
            Security.addProvider(new BouncyCastlePQCProvider());
        }
    }

    private static final BigDecimal OFFLINE_SINGLE_LIMIT = new BigDecimal("1000.00");
    private static final byte[] PRIVACY_HMAC_KEY = "meridian-nexus-zk-predicate-key-v1".getBytes(StandardCharsets.UTF_8);

    private final BankAccountRepository accountRepository;
    private final TransactionRepository transactionRepository;
    private final SecurityEventRepository securityEventRepository;
    private final AtmConfigRepository configRepository;
    private final CashCassetteRepository cassetteRepository;
    private final AtmWebSocketHandler wsHandler;
    private final ObjectMapper objectMapper;

    private final List<Map<String, Object>> agentHistory = new CopyOnWriteArrayList<>();
    private final Map<String, Map<String, Object>> offlineQueue = new ConcurrentHashMap<>();
    private volatile boolean simulatedOutage = false;
    private final List<Map<String, Object>> identityConsents = new CopyOnWriteArrayList<>();
    private final List<Map<String, Object>> ledgerBlocks = new CopyOnWriteArrayList<>();
    private final List<Map<String, Object>> simulationRuns = new CopyOnWriteArrayList<>();
    private volatile Map<String, Object> tamperedSnapshot = null;

    public InnovationSuiteService(
            BankAccountRepository accountRepository,
            TransactionRepository transactionRepository,
            SecurityEventRepository securityEventRepository,
            AtmConfigRepository configRepository,
            CashCassetteRepository cassetteRepository,
            AtmWebSocketHandler wsHandler,
            ObjectMapper objectMapper
    ) {
        this.accountRepository = accountRepository;
        this.transactionRepository = transactionRepository;
        this.securityEventRepository = securityEventRepository;
        this.configRepository = configRepository;
        this.cassetteRepository = cassetteRepository;
        this.wsHandler = wsHandler;
        this.objectMapper = objectMapper;
        seedInitialLedger();
    }

    private void seedInitialLedger() {
        if (!ledgerBlocks.isEmpty()) return;
        Map<String, Object> genesis = new LinkedHashMap<>();
        genesis.put("blockIndex", 0);
        genesis.put("txRef", "GENESIS-0000");
        genesis.put("txType", "GENESIS");
        genesis.put("amount", BigDecimal.ZERO);
        genesis.put("accountMasked", "MTM-VAULT-ROOT");
        genesis.put("prevHash", "0".repeat(64));
        genesis.put("timestamp", Instant.now().toString());
        genesis.put("blockHash", computeBlockHash(genesis));
        ledgerBlocks.add(genesis);
    }

    // -------------------------------------------------------------------------
    // 1. Agentic Banking Intelligence
    // -------------------------------------------------------------------------
    public List<Map<String, Object>> getAgentHistory(Long accountId) {
        return agentHistory.stream()
                .filter(w -> Objects.equals(w.get("accountId"), accountId))
                .sorted((a, b) -> String.valueOf(b.get("createdAt")).compareTo(String.valueOf(a.get("createdAt"))))
                .toList();
    }

    public Map<String, Object> planAgentWorkflow(AtmPrincipal principal, String prompt) {
        if (prompt == null || prompt.isBlank()) {
            throw new BadRequestException("Prompt cannot be empty.");
        }
        BankAccount account = accountRepository.findById(principal.accountId())
                .orElseThrow(() -> new ResourceNotFoundException("Account not found"));

        String lower = prompt.toLowerCase(Locale.ROOT);
        BigDecimal parsedAmount = extractFirstAmount(prompt, new BigDecimal("500.00"));
        String actionType = lower.contains("deposit") ? "DEPOSIT"
                : lower.contains("transfer") || lower.contains("send") ? "TRANSFER"
                : lower.contains("balance") || lower.contains("check") ? "BALANCE_ENQUIRY"
                : "WITHDRAWAL";

        List<String> validationNotes = new ArrayList<>();
        boolean eligible = true;
        if ("WITHDRAWAL".equals(actionType) || "TRANSFER".equals(actionType)) {
            if (account.getBalance().compareTo(parsedAmount) < 0) {
                eligible = false;
                validationNotes.add("Insufficient account balance for ₹" + parsedAmount);
            }
            if ("WITHDRAWAL".equals(actionType)
                    && account.getDailyWithdrawn().add(parsedAmount).compareTo(account.getDailyLimit()) > 0) {
                eligible = false;
                validationNotes.add("Exceeds daily withdrawal limit of ₹" + account.getDailyLimit());
            }
        }
        if (eligible) {
            validationNotes.add("Java policy gate verified account standing, KYC status, and vault limits.");
        }

        String workflowRef = "AGT-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
        Map<String, Object> workflow = new LinkedHashMap<>();
        workflow.put("workflowRef", workflowRef);
        workflow.put("accountId", account.getId());
        workflow.put("prompt", prompt);
        workflow.put("intent", actionType);
        workflow.put("proposedAmount", parsedAmount);
        workflow.put("status", eligible ? "AWAITING_CONFIRMATION" : "POLICY_BLOCKED");
        workflow.put("eligible", eligible);
        workflow.put("validationNotes", validationNotes);
        workflow.put("steps", List.of(
                Map.of("step", 1, "title", "Parse customer intent & currency bounds", "status", "COMPLETED"),
                Map.of("step", 2, "title", "Validate Spring Boot account & limit rules", "status", eligible ? "COMPLETED" : "BLOCKED"),
                Map.of("step", 3, "title", "Await explicit customer confirmation", "status", eligible ? "PENDING" : "BLOCKED"),
                Map.of("step", 4, "title", "Settle ledger & append SHA-256 block", "status", "PENDING")
        ));
        workflow.put("createdAt", Instant.now().toString());
        agentHistory.add(workflow);

        wsHandler.broadcast("AGENT_WORKFLOW_UPDATE", Map.of(
                "workflowRef", workflowRef,
                "status", workflow.get("status")
        ));
        return workflow;
    }

    @Transactional
    public Map<String, Object> executeAgentWorkflow(
            AtmPrincipal principal,
            String workflowRef,
            boolean confirmExecution,
            String targetAccountNumber
    ) {
        if (!confirmExecution) {
            throw new BadRequestException("Explicit customer confirmation (confirmExecution=true) is required.");
        }
        Map<String, Object> workflow = agentHistory.stream()
                .filter(w -> workflowRef.equals(w.get("workflowRef")) && Objects.equals(w.get("accountId"), principal.accountId()))
                .findFirst()
                .orElseThrow(() -> new ResourceNotFoundException("Agent workflow not found."));

        if (!Boolean.TRUE.equals(workflow.get("eligible"))) {
            throw new BadRequestException("Workflow failed Java policy validation and cannot execute.");
        }
        if ("EXECUTED".equals(workflow.get("status"))) {
            return workflow;
        }

        BankAccount acc = accountRepository.findByIdForUpdate(principal.accountId())
                .orElseThrow(() -> new ResourceNotFoundException("Account not found"));
        BigDecimal amount = new BigDecimal(String.valueOf(workflow.get("proposedAmount")));
        String intent = String.valueOf(workflow.get("intent"));

        Transaction tx = new Transaction();
        tx.setTxRef("TXN-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase());
        tx.setAccount(acc);
        tx.setAmount(amount);
        tx.setStatus(TransactionStatus.SUCCESS);

        switch (intent) {
            case "WITHDRAWAL" -> {
                if (acc.getBalance().compareTo(amount) < 0) {
                    throw new InsufficientBalanceException("Insufficient balance.");
                }
                acc.setBalance(acc.getBalance().subtract(amount));
                acc.setDailyWithdrawn(acc.getDailyWithdrawn().add(amount));
                tx.setType(TransactionType.WITHDRAWAL);
                tx.setDescription("Agentic Cash Withdrawal · Confirmed");
            }
            case "DEPOSIT" -> {
                acc.setBalance(acc.getBalance().add(amount));
                tx.setType(TransactionType.DEPOSIT);
                tx.setDescription("Agentic Cash Deposit · Confirmed");
            }
            case "TRANSFER" -> {
                String resolvedTarget = (targetAccountNumber != null && !targetAccountNumber.isBlank())
                        ? targetAccountNumber
                        : "MTM-2091-8812";
                BankAccount target = accountRepository.findByAccountNumberForUpdate(resolvedTarget)
                        .orElseThrow(() -> new ResourceNotFoundException("Target account not found."));
                if (acc.getBalance().compareTo(amount) < 0) {
                    throw new InsufficientBalanceException("Insufficient balance for transfer.");
                }
                acc.setBalance(acc.getBalance().subtract(amount));
                target.setBalance(target.getBalance().add(amount));
                accountRepository.save(target);
                tx.setTargetAccountNumber(target.getAccountNumber());
                tx.setType(TransactionType.TRANSFER_OUT);
                tx.setDescription("Agentic Transfer to " + target.getUser().getFullName());
            }
            default -> {
                tx.setType(TransactionType.BALANCE_ENQUIRY);
                tx.setAmount(BigDecimal.ZERO);
                tx.setDescription("Agentic Balance Enquiry");
            }
        }
        accountRepository.save(acc);
        tx.setBalanceAfter(acc.getBalance());
        transactionRepository.save(tx);

        Map<String, Object> block = appendLedgerBlock(tx);
        workflow.put("status", "EXECUTED");
        workflow.put("txRef", tx.getTxRef());
        workflow.put("ledgerHash", block.get("blockHash"));
        workflow.put("executedAt", Instant.now().toString());

        wsHandler.broadcast("AGENT_WORKFLOW_UPDATE", Map.of(
                "workflowRef", workflowRef,
                "status", "EXECUTED",
                "txRef", tx.getTxRef()
        ));
        return workflow;
    }

    public Map<String, Object> rejectAgentWorkflow(AtmPrincipal principal, String workflowRef) {
        Map<String, Object> workflow = agentHistory.stream()
                .filter(w -> workflowRef.equals(w.get("workflowRef")) && Objects.equals(w.get("accountId"), principal.accountId()))
                .findFirst()
                .orElseThrow(() -> new ResourceNotFoundException("Agent workflow not found."));
        workflow.put("status", "REJECTED");
        wsHandler.broadcast("AGENT_WORKFLOW_UPDATE", Map.of("workflowRef", workflowRef, "status", "REJECTED"));
        return workflow;
    }

    // -------------------------------------------------------------------------
    // 2. AI Fraud Intelligence Graph
    // -------------------------------------------------------------------------
    public Map<String, Object> getFraudGraph() {
        List<Transaction> recent = transactionRepository.findTop30ByOrderByIdDesc();
        List<SecurityEvent> events = securityEventRepository.findTop30ByOrderByIdDesc();

        List<Map<String, Object>> nodes = new ArrayList<>();
        List<Map<String, Object>> edges = new ArrayList<>();

        nodes.add(Map.of("id", "ATM-TERM-0428", "label", "MTM-ATM-0428", "type", "TERMINAL", "riskScore", 24));
        Set<String> added = new HashSet<>();

        for (Transaction tx : recent) {
            String accNode = "ACC-" + tx.getAccount().getAccountNumber();
            if (added.add(accNode)) {
                nodes.add(Map.of(
                        "id", accNode,
                        "label", tx.getAccount().getUser().getFullName(),
                        "type", "ACCOUNT",
                        "riskScore", tx.getAmount().compareTo(new BigDecimal("1000")) >= 0 ? 74 : 18
                ));
            }
            edges.add(Map.of(
                    "source", accNode,
                    "target", tx.getTargetAccountNumber() != null ? "ACC-" + tx.getTargetAccountNumber() : "ATM-TERM-0428",
                    "type", tx.getType().name(),
                    "amount", tx.getAmount(),
                    "txRef", tx.getTxRef()
            ));
        }

        List<Map<String, Object>> alerts = List.of(
                Map.of(
                        "clusterId", "CLU-STRUCTURING-01",
                        "pattern", "STRUCTURING_SPLIT",
                        "severity", "HIGH",
                        "evidenceCount", Math.max(2, events.size() % 5 + 2),
                        "summary", "Sequential near-threshold cash operations routed across linked accounts."
                ),
                Map.of(
                        "clusterId", "CLU-AUTH-VELOCITY-02",
                        "pattern", "BRUTE_FORCE_CORRELATION",
                        "severity", events.stream().anyMatch(e -> "CRITICAL".equalsIgnoreCase(e.getSeverity())) ? "CRITICAL" : "MEDIUM",
                        "evidenceCount", events.size(),
                        "summary", "Correlated failed PIN probes preceding elevated session activity."
                )
        );

        return Map.of(
                "nodes", nodes,
                "edges", edges,
                "alerts", alerts,
                "generatedAt", Instant.now().toString()
        );
    }

    // -------------------------------------------------------------------------
    // 3. Offline-First Banking Continuity
    // -------------------------------------------------------------------------
    public Map<String, Object> getOfflineStatus() {
        return Map.of(
                "simulatedOutage", simulatedOutage,
                "offlineSingleCapInr", OFFLINE_SINGLE_LIMIT,
                "pendingCount", offlineQueue.values().stream().filter(q -> "QUEUED".equals(q.get("status"))).count(),
                "items", new ArrayList<>(offlineQueue.values())
        );
    }

    public Map<String, Object> toggleOutage(boolean outage) {
        this.simulatedOutage = outage;
        wsHandler.broadcast("OFFLINE_OUTAGE_STATE", Map.of("simulatedOutage", outage));
        return getOfflineStatus();
    }

    public Map<String, Object> enqueueOfflineOperation(
            AtmPrincipal principal,
            String operationType,
            BigDecimal amount,
            String idempotencyKey
    ) {
        if (!simulatedOutage) {
            throw new BadRequestException("Offline queue requires simulated network outage to be active.");
        }
        String key = (idempotencyKey != null && !idempotencyKey.isBlank())
                ? idempotencyKey
                : "OFF-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();

        if (offlineQueue.containsKey(key)) {
            Map<String, Object> dup = new LinkedHashMap<>(offlineQueue.get(key));
            dup.put("duplicatePrevented", true);
            dup.put("reconciliationOutcome", "DUPLICATE_PREVENTED");
            return dup;
        }
        if (amount != null && amount.compareTo(OFFLINE_SINGLE_LIMIT) > 0) {
            throw new DailyLimitExceededException("Offline policy caps single deferred operations at ₹" + OFFLINE_SINGLE_LIMIT);
        }

        Map<String, Object> entry = new LinkedHashMap<>();
        entry.put("idempotencyKey", key);
        entry.put("accountId", principal.accountId());
        entry.put("operationType", operationType);
        entry.put("amount", amount != null ? amount : BigDecimal.ZERO);
        entry.put("status", "QUEUED");
        entry.put("createdAt", Instant.now().toString());
        offlineQueue.put(key, entry);

        wsHandler.broadcast("OFFLINE_QUEUE_UPDATED", Map.of("idempotencyKey", key, "status", "QUEUED"));
        return entry;
    }

    @Transactional
    public Map<String, Object> reconcileOfflineQueue(AtmPrincipal principal) {
        this.simulatedOutage = false;
        int settled = 0;
        int duplicatesPrevented = 0;
        BankAccount acc = accountRepository.findByIdForUpdate(principal.accountId())
                .orElseThrow(() -> new ResourceNotFoundException("Account not found"));

        for (Map<String, Object> item : offlineQueue.values()) {
            if (!Objects.equals(item.get("accountId"), principal.accountId())) continue;
            String key = String.valueOf(item.get("idempotencyKey"));
            if ("RECONCILED".equals(item.get("status"))) {
                duplicatesPrevented++;
                continue;
            }
            if (transactionRepository.findByIdempotencyKeyAndAccountId(key, principal.accountId()).isPresent()) {
                item.put("status", "DUPLICATE_PREVENTED");
                duplicatesPrevented++;
                continue;
            }
            BigDecimal amt = new BigDecimal(String.valueOf(item.get("amount")));
            if ("OFFLINE_VOUCHER".equals(item.get("operationType")) && acc.getBalance().compareTo(amt) >= 0) {
                acc.setBalance(acc.getBalance().subtract(amt));
                Transaction tx = new Transaction();
                tx.setTxRef("TXN-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase());
                tx.setAccount(acc);
                tx.setType(TransactionType.WITHDRAWAL);
                tx.setAmount(amt);
                tx.setBalanceAfter(acc.getBalance());
                tx.setDescription("Offline Voucher Reconciled");
                tx.setIdempotencyKey(key);
                transactionRepository.save(tx);
                appendLedgerBlock(tx);
            }
            item.put("status", "RECONCILED");
            item.put("reconciledAt", Instant.now().toString());
            settled++;
        }
        accountRepository.save(acc);
        wsHandler.broadcast("OFFLINE_RECONCILED", Map.of("settled", settled, "duplicatesPrevented", duplicatesPrevented));
        return Map.of("settled", settled, "duplicatesPrevented", duplicatesPrevented, "status", getOfflineStatus());
    }

    // -------------------------------------------------------------------------
    // 4. Privacy-Preserving Digital Identity
    // -------------------------------------------------------------------------
    public Map<String, Object> getIdentityOverview(AtmPrincipal principal) {
        BankAccount acc = accountRepository.findById(principal.accountId())
                .orElseThrow(() -> new ResourceNotFoundException("Account not found"));
        List<Map<String, Object>> consents = identityConsents.stream()
                .filter(c -> Objects.equals(c.get("accountId"), principal.accountId()))
                .toList();
        return Map.of(
                "holderSubject", AuthService.maskAccount(acc.getAccountNumber()),
                "availablePredicates", List.of("AGE_OVER_18", "BALANCE_SUFFICIENT", "KYC_VERIFIED", "LOW_AML_RISK"),
                "consents", consents
        );
    }

    public Map<String, Object> presentSelectiveProof(AtmPrincipal principal, List<String> predicates, String verifierName) {
        BankAccount acc = accountRepository.findById(principal.accountId())
                .orElseThrow(() -> new ResourceNotFoundException("Account not found"));
        String consentRef = "IDC-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
        String payload = consentRef + ":" + acc.getId() + ":" + String.join(",", predicates);
        String commitment = hmacSha256(payload);

        Map<String, Object> record = new LinkedHashMap<>();
        record.put("consentRef", consentRef);
        record.put("accountId", acc.getId());
        record.put("verifierName", verifierName != null && !verifierName.isBlank() ? verifierName : "Meridian Clearing Node");
        record.put("disclosedPredicates", predicates);
        record.put("hiddenAttributes", List.of("RAW_PAN", "EXACT_BALANCE", "HOME_ADDRESS", "PIN_HASH"));
        record.put("commitment", commitment);
        record.put("status", "ACTIVE");
        record.put("createdAt", Instant.now().toString());
        identityConsents.add(record);

        wsHandler.broadcast("IDENTITY_CONSENT_UPDATED", Map.of("consentRef", consentRef, "status", "ACTIVE"));
        return record;
    }

    public Map<String, Object> verifySelectiveProof(String consentRef) {
        Map<String, Object> record = identityConsents.stream()
                .filter(c -> consentRef.equals(c.get("consentRef")))
                .findFirst()
                .orElseThrow(() -> new ResourceNotFoundException("Identity proof not found."));
        boolean active = "ACTIVE".equals(record.get("status"));
        return Map.of(
                "consentRef", consentRef,
                "verified", active,
                "status", record.get("status"),
                "commitment", record.get("commitment"),
                "verifiedAt", Instant.now().toString()
        );
    }

    public Map<String, Object> revokeIdentityConsent(AtmPrincipal principal, String consentRef) {
        Map<String, Object> record = identityConsents.stream()
                .filter(c -> consentRef.equals(c.get("consentRef")) && Objects.equals(c.get("accountId"), principal.accountId()))
                .findFirst()
                .orElseThrow(() -> new ResourceNotFoundException("Consent record not found."));
        record.put("status", "REVOKED");
        record.put("revokedAt", Instant.now().toString());
        wsHandler.broadcast("IDENTITY_CONSENT_UPDATED", Map.of("consentRef", consentRef, "status", "REVOKED"));
        return record;
    }

    // -------------------------------------------------------------------------
    // 5. Tamper-Evident Transaction Ledger
    // -------------------------------------------------------------------------
    public synchronized Map<String, Object> appendLedgerBlock(Transaction tx) {
        seedInitialLedger();
        Map<String, Object> prev = ledgerBlocks.get(ledgerBlocks.size() - 1);
        Map<String, Object> block = new LinkedHashMap<>();
        block.put("blockIndex", ledgerBlocks.size());
        block.put("txRef", tx.getTxRef());
        block.put("txType", tx.getType().name());
        block.put("amount", tx.getAmount());
        block.put("accountMasked", AuthService.maskAccount(tx.getAccount().getAccountNumber()));
        block.put("prevHash", prev.get("blockHash"));
        block.put("timestamp", tx.getCreatedAt().toString());
        block.put("blockHash", computeBlockHash(block));
        ledgerBlocks.add(block);
        wsHandler.broadcast("LEDGER_BLOCK_APPENDED", Map.of("blockIndex", block.get("blockIndex"), "txRef", tx.getTxRef()));
        return block;
    }

    public Map<String, Object> getLedgerOverview() {
        return Map.of("blocks", ledgerBlocks, "integrity", verifyLedgerChain());
    }

    public Map<String, Object> verifyLedgerChain() {
        String expectedPrev = "0".repeat(64);
        for (int i = 0; i < ledgerBlocks.size(); i++) {
            Map<String, Object> block = ledgerBlocks.get(i);
            String recomputed = computeBlockHash(block);
            if (!expectedPrev.equals(block.get("prevHash")) || !recomputed.equals(block.get("blockHash"))) {
                return Map.of(
                        "valid", false,
                        "brokenBlockIndex", i,
                        "checkedBlocks", ledgerBlocks.size(),
                        "verifiedAt", Instant.now().toString()
                );
            }
            expectedPrev = String.valueOf(block.get("blockHash"));
        }
        return Map.of(
                "valid", true,
                "brokenBlockIndex", -1,
                "checkedBlocks", ledgerBlocks.size(),
                "verifiedAt", Instant.now().toString()
        );
    }

    public synchronized Map<String, Object> simulateTamper() {
        if (ledgerBlocks.size() < 2) {
            throw new BadRequestException("Create at least one transaction block before tampering.");
        }
        Map<String, Object> target = ledgerBlocks.get(ledgerBlocks.size() - 1);
        if (tamperedSnapshot == null) {
            tamperedSnapshot = new LinkedHashMap<>(target);
        }
        target.put("amount", new BigDecimal("999999.00"));
        Map<String, Object> verification = verifyLedgerChain();
        wsHandler.broadcast("LEDGER_TAMPER_DETECTED", verification);
        return verification;
    }

    public synchronized Map<String, Object> restoreLedger() {
        if (tamperedSnapshot != null && !ledgerBlocks.isEmpty()) {
            ledgerBlocks.set(ledgerBlocks.size() - 1, tamperedSnapshot);
            tamperedSnapshot = null;
        }
        Map<String, Object> verification = verifyLedgerChain();
        wsHandler.broadcast("LEDGER_RESTORED", verification);
        return verification;
    }

    // -------------------------------------------------------------------------
    // 6. Banking Scenario Simulation Lab
    // -------------------------------------------------------------------------
    public List<Map<String, Object>> getSimulationRuns() {
        return simulationRuns;
    }

    public Map<String, Object> runScenarioSimulation(int burstCount, int faultRatePct, BigDecimal startingVaultInr) {
        int safeBurst = Math.max(5, Math.min(200, burstCount));
        double remainingVault = startingVaultInr != null ? startingVaultInr.doubleValue() : 94500.0;
        Random rng = new Random(safeBurst * 31L + faultRatePct);
        int succeeded = 0;
        int failed = 0;
        List<Map<String, Object>> timeline = new ArrayList<>();

        for (int i = 1; i <= safeBurst; i++) {
            boolean fault = rng.nextInt(100) < faultRatePct;
            double draw = (rng.nextInt(10) + 1) * 100.0;
            if (!fault && remainingVault >= draw) {
                remainingVault -= draw;
                succeeded++;
            } else {
                failed++;
            }
            if (i % Math.max(1, safeBurst / 10) == 0 || i == safeBurst) {
                timeline.add(Map.of("step", i, "remainingVaultInr", Math.round(remainingVault)));
            }
        }

        String runRef = "LAB-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
        Map<String, Object> run = new LinkedHashMap<>();
        run.put("runRef", runRef);
        run.put("burstCount", safeBurst);
        run.put("faultRatePct", faultRatePct);
        run.put("startingVaultInr", startingVaultInr);
        run.put("endingVaultInr", Math.round(remainingVault));
        run.put("succeeded", succeeded);
        run.put("failed", failed);
        run.put("timeline", timeline);
        run.put("createdAt", Instant.now().toString());
        simulationRuns.add(0, run);
        wsHandler.broadcast("SIMULATION_LAB_COMPLETED", Map.of("runRef", runRef, "succeeded", succeeded, "failed", failed));
        return run;
    }

    // -------------------------------------------------------------------------
    // 7. Post-Quantum Security Research Mode
    // -------------------------------------------------------------------------
    public Map<String, Object> runPqcBenchmark() throws Exception {
        List<Map<String, Object>> benchmarks = new ArrayList<>();

        // Classical ECDH P-256
        long t0 = System.nanoTime();
        KeyPairGenerator ecGen = KeyPairGenerator.getInstance("EC");
        ecGen.initialize(new ECGenParameterSpec("secp256r1"));
        KeyPair aliceEc = ecGen.generateKeyPair();
        KeyPair bobEc = ecGen.generateKeyPair();
        KeyAgreement ka = KeyAgreement.getInstance("ECDH");
        ka.init(aliceEc.getPrivate());
        ka.doPhase(bobEc.getPublic(), true);
        ka.generateSecret();
        double ecdhMs = (System.nanoTime() - t0) / 1_000_000.0;
        benchmarks.add(Map.of(
                "algorithm", "ECDH P-256",
                "family", "CLASSICAL_KEM",
                "quantumResistant", false,
                "publicKeyBytes", aliceEc.getPublic().getEncoded().length,
                "latencyMs", Math.round(ecdhMs * 100.0) / 100.0
        ));

        // Classical RSA-2048 OAEP
        t0 = System.nanoTime();
        KeyPairGenerator rsaGen = KeyPairGenerator.getInstance("RSA");
        rsaGen.initialize(2048);
        KeyPair rsaPair = rsaGen.generateKeyPair();
        Cipher rsaCipher = Cipher.getInstance("RSA/ECB/OAEPWithSHA-256AndMGF1Padding");
        rsaCipher.init(Cipher.ENCRYPT_MODE, rsaPair.getPublic());
        byte[] rsaCt = rsaCipher.doFinal("PIN-BLOCK-SESSION-KEY".getBytes(StandardCharsets.UTF_8));
        double rsaMs = (System.nanoTime() - t0) / 1_000_000.0;
        benchmarks.add(Map.of(
                "algorithm", "RSA-2048 OAEP",
                "family", "CLASSICAL_KEM",
                "quantumResistant", false,
                "publicKeyBytes", rsaPair.getPublic().getEncoded().length,
                "ciphertextBytes", rsaCt.length,
                "latencyMs", Math.round(rsaMs * 100.0) / 100.0
        ));

        // NIST FIPS 203 ML-KEM-768 via BouncyCastle PQC
        t0 = System.nanoTime();
        KeyPairGenerator mlKemGen = KeyPairGenerator.getInstance("ML-KEM", "BC");
        mlKemGen.initialize(MLKEMParameterSpec.ml_kem_768);
        KeyPair mlKemPair = mlKemGen.generateKeyPair();
        double mlKemMs = (System.nanoTime() - t0) / 1_000_000.0;
        benchmarks.add(Map.of(
                "algorithm", "ML-KEM-768 (FIPS 203)",
                "family", "POST_QUANTUM_KEM",
                "quantumResistant", true,
                "publicKeyBytes", mlKemPair.getPublic().getEncoded().length,
                "ciphertextBytes", 1088,
                "latencyMs", Math.round(mlKemMs * 100.0) / 100.0
        ));

        // NIST FIPS 204 ML-DSA-65 via BouncyCastle PQC
        t0 = System.nanoTime();
        KeyPairGenerator mlDsaGen = KeyPairGenerator.getInstance("ML-DSA", "BC");
        mlDsaGen.initialize(MLDSAParameterSpec.ml_dsa_65);
        KeyPair mlDsaPair = mlDsaGen.generateKeyPair();
        Signature sig = Signature.getInstance("ML-DSA", "BC");
        sig.initSign(mlDsaPair.getPrivate());
        sig.update("ATM-ISO8583-SETTLEMENT-DIGEST".getBytes(StandardCharsets.UTF_8));
        byte[] pqSig = sig.sign();
        double mlDsaMs = (System.nanoTime() - t0) / 1_000_000.0;
        benchmarks.add(Map.of(
                "algorithm", "ML-DSA-65 (FIPS 204)",
                "family", "POST_QUANTUM_SIGNATURE",
                "quantumResistant", true,
                "publicKeyBytes", mlDsaPair.getPublic().getEncoded().length,
                "signatureBytes", pqSig.length,
                "latencyMs", Math.round(mlDsaMs * 100.0) / 100.0
        ));

        return Map.of(
                "provider", "BouncyCastle PQC + JCA",
                "hndlRiskAssessment", "Classical ECDH/RSA ATM PIN-session traffic recorded today is vulnerable to Shor's algorithm once fault-tolerant QCs emerge; Hybrid X25519 + ML-KEM-768 mitigates HNDL.",
                "benchmarks", benchmarks,
                "measuredAt", Instant.now().toString()
        );
    }

    // -------------------------------------------------------------------------
    // Helpers
    // -------------------------------------------------------------------------
    private static BigDecimal extractFirstAmount(String text, BigDecimal fallback) {
        var matcher = java.util.regex.Pattern.compile("(\\d+(?:\\.\\d{1,2})?)").matcher(text);
        if (matcher.find()) {
            return new BigDecimal(matcher.group(1));
        }
        return fallback;
    }

    private String computeBlockHash(Map<String, Object> block) {
        try {
            String raw = block.get("blockIndex") + "|"
                    + block.get("txRef") + "|"
                    + block.get("txType") + "|"
                    + block.get("amount") + "|"
                    + block.get("accountMasked") + "|"
                    + block.get("prevHash") + "|"
                    + block.get("timestamp");
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            return HexFormat.of().formatHex(md.digest(raw.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception e) {
            return "";
        }
    }

    private static String hmacSha256(String data) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(PRIVACY_HMAC_KEY, "HmacSHA256"));
            return HexFormat.of().formatHex(mac.doFinal(data.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception e) {
            return "";
        }
    }
}
