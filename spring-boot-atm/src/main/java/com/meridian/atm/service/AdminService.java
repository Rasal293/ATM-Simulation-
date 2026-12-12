package com.meridian.atm.service;

import com.meridian.atm.dto.AtmDtos.*;
import com.meridian.atm.entity.*;
import com.meridian.atm.repository.*;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.security.SecureRandom;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;

@Service
public class AdminService {
    private static final Logger log = LoggerFactory.getLogger(AdminService.class);
    private static final SecureRandom RANDOM = new SecureRandom();

    private final UserRepository userRepository;
    private final BankAccountRepository accountRepository;
    private final TransactionRepository transactionRepository;
    private final AtmConfigRepository configRepository;
    private final MaintenanceLogRepository maintenanceLogRepository;
    private final PasswordEncoder passwordEncoder;

    public AdminService(
            UserRepository userRepository,
            BankAccountRepository accountRepository,
            TransactionRepository transactionRepository,
            AtmConfigRepository configRepository,
            MaintenanceLogRepository maintenanceLogRepository,
            PasswordEncoder passwordEncoder
    ) {
        this.userRepository = userRepository;
        this.accountRepository = accountRepository;
        this.transactionRepository = transactionRepository;
        this.configRepository = configRepository;
        this.maintenanceLogRepository = maintenanceLogRepository;
        this.passwordEncoder = passwordEncoder;
    }

    public Map<String, Object> getOverview(AdminRole role) {
        AtmConfig cfg = configRepository.findById(1L).orElseThrow();
        List<BankAccount> accounts = accountRepository.findAll();
        List<Transaction> recent = transactionRepository.findTop30ByOrderByIdDesc();
        List<MaintenanceLog> maintLogs = maintenanceLogRepository.findTop40ByOrderByIdDesc();
        return Map.of(
                "role", role.name(),
                "atmConfig", cfg,
                "accounts", accounts.stream().map(a -> Map.of(
                        "accountId", a.getId(),
                        "fullName", a.getUser().getFullName(),
                        "email", a.getUser().getEmail(),
                        "accountNumber", a.getAccountNumber(),
                        "maskedCard", AuthService.maskCard(a.getCardNumber()),
                        "balance", a.getBalance(),
                        "dailyLimit", a.getDailyLimit(),
                        "isLocked", a.isLocked()
                )).toList(),
                "recentTransactionsCount", recent.size(),
                "maintenanceHistory", maintLogs
        );
    }

    @Transactional
    public BankAccount createUser(AdminCreateUserRequest req, AdminRole actorRole) {
        User u = new User();
        u.setFullName(req.fullName().trim());
        u.setEmail(req.email().trim().toLowerCase());
        u.setPhone(req.phone() != null ? req.phone() : "+1 (415) 555-0100");
        u.setRole(Role.CUSTOMER);
        userRepository.save(u);

        BankAccount acc = new BankAccount();
        acc.setUser(u);
        acc.setAccountNumber("100045" + (100000 + RANDOM.nextInt(900000)));
        acc.setCardNumber("45328810" + (10000000 + RANDOM.nextInt(90000000)));
        acc.setPinHash(passwordEncoder.encode(req.pin()));
        acc.setBalance(req.initialBalance());
        acc.setDailyLimit(req.dailyLimit());
        acc.setLastWithdrawalDate(LocalDate.now());
        acc.setCardTier(req.cardTier() != null ? req.cardTier() : "Platinum");
        BankAccount saved = accountRepository.save(acc);

        logMaintenance("USER_PROVISIONED", saved.getAccountNumber(), actorRole.name(),
                "Provisioned " + saved.getCardTier() + " cardholder " + u.getFullName());
        log.info("admin.user.provisioned account={} role={}", saved.getAccountNumber(), actorRole);
        return saved;
    }

    @Transactional
    public void setAccountLock(Long accountId, boolean locked, AdminRole actorRole) {
        BankAccount acc = accountRepository.findById(accountId).orElseThrow();
        acc.setLocked(locked);
        acc.setFailedAttempts(locked ? 3 : 0);
        acc.setLockedUntil(null);
        accountRepository.save(acc);

        logMaintenance(locked ? "ACCOUNT_LOCKED" : "ACCOUNT_UNLOCKED", "Account #" + accountId,
                actorRole.name(), locked ? "Account locked by admin." : "Account unlocked by admin.");
        log.info("admin.account.lock accountId={} locked={} role={}", accountId, locked, actorRole);
    }

    @Transactional
    public AtmConfig updateAtmConfig(AtmStatusUpdateRequest req, AdminRole actorRole) {
        AtmConfig cfg = configRepository.findById(1L).orElseThrow();
        if (req.status() != null) {
            cfg.setStatus(req.status());
            logMaintenance("TERMINAL_STATUS", cfg.getTerminalId(), actorRole.name(),
                    "Updated terminal status to " + req.status());
        }
        if (req.replenishAmount() != null && req.replenishAmount().signum() > 0) {
            cfg.setCashCassetteBalance(cfg.getCashCassetteBalance().add(req.replenishAmount()));
            logMaintenance("CASH_REPLENISH", "Vault Cassettes", actorRole.name(),
                    "Replenished +₹" + req.replenishAmount());
        }
        if (req.sessionTimeoutSeconds() != null && req.sessionTimeoutSeconds() >= 30) {
            cfg.setSessionTimeoutSeconds(req.sessionTimeoutSeconds());
        }
        log.info("admin.config.updated status={} balance={} role={}",
                cfg.getStatus(), cfg.getCashCassetteBalance(), actorRole);
        return configRepository.save(cfg);
    }

    private void logMaintenance(String actionType, String target, String actorRole, String details) {
        MaintenanceLog entry = new MaintenanceLog();
        entry.setActionType(actionType);
        entry.setTarget(target);
        entry.setActorRole(actorRole);
        entry.setDetails(details);
        maintenanceLogRepository.save(entry);
    }
}
