package com.meridian.atm.config;

import com.meridian.atm.entity.*;
import com.meridian.atm.repository.*;
import org.springframework.boot.CommandLineRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

@Component
public class DataSeeder implements CommandLineRunner {
    private final UserRepository userRepository;
    private final BankAccountRepository accountRepository;
    private final BeneficiaryRepository beneficiaryRepository;
    private final TransactionRepository transactionRepository;
    private final AtmConfigRepository configRepository;
    private final ComponentHealthRepository componentHealthRepository;
    private final CashCassetteRepository cashCassetteRepository;
    private final SecurityEventRepository securityEventRepository;
    private final PasswordEncoder passwordEncoder;

    public DataSeeder(
            UserRepository userRepository,
            BankAccountRepository accountRepository,
            BeneficiaryRepository beneficiaryRepository,
            TransactionRepository transactionRepository,
            AtmConfigRepository configRepository,
            ComponentHealthRepository componentHealthRepository,
            CashCassetteRepository cashCassetteRepository,
            SecurityEventRepository securityEventRepository,
            PasswordEncoder passwordEncoder
    ) {
        this.userRepository = userRepository;
        this.accountRepository = accountRepository;
        this.beneficiaryRepository = beneficiaryRepository;
        this.transactionRepository = transactionRepository;
        this.configRepository = configRepository;
        this.componentHealthRepository = componentHealthRepository;
        this.cashCassetteRepository = cashCassetteRepository;
        this.securityEventRepository = securityEventRepository;
        this.passwordEncoder = passwordEncoder;
    }

    @Override
    @Transactional
    public void run(String... args) {
        if (!configRepository.existsById(1L)) {
            AtmConfig cfg = new AtmConfig();
            cfg.setId(1L);
            cfg.setTerminalId("MTM-ATM-0428");
            cfg.setBranchName("Meridian Financial Plaza · Bay 04");
            cfg.setStatus(AtmStatus.ONLINE);
            cfg.setCashCassetteBalance(new BigDecimal("94500.00"));
            cfg.setSessionTimeoutSeconds(180);
            configRepository.save(cfg);
        }

        seedComponentHealth();
        seedCashCassettes();

        if (securityEventRepository.count() == 0) {
            SecurityEvent boot = new SecurityEvent();
            boot.setEventType("TERMINAL_BOOT");
            boot.setSeverity("INFO");
            boot.setDescription("Simulated Smart ATM telemetry & security monitor initialized.");
            securityEventRepository.save(boot);
        }

        if (userRepository.count() > 0) return;

        BankAccount aarav = createDemoUser("Aarav Mehta", "aarav.mehta@meridiantrust.demo", "+1 (415) 555-0142",
                "100045009012", "4532881044219012", "1234", "18450.00", "2500.00", "200.00", "Platinum");
        BankAccount elena = createDemoUser("Elena Vance", "elena.vance@meridiantrust.demo", "+1 (415) 555-0188",
                "100045003308", "4532881044213308", "4321", "9240.50", "2000.00", "0.00", "Classic");
        createDemoUser("Marcus Chen", "marcus.chen@meridiantrust.demo", "+1 (415) 555-0194",
                "100045007755", "4532881044217755", "2580", "42800.00", "5000.00", "500.00", "Corporate");
        createDemoUser("Sophia Brooks", "sophia.brooks@meridiantrust.demo", "+1 (415) 555-0167",
                "100045006190", "4532881044216190", "9999", "1620.00", "1000.00", "0.00", "Classic");

        Beneficiary b1 = new Beneficiary();
        b1.setOwnerAccount(aarav);
        b1.setBeneficiaryName("Elena Vance");
        b1.setBeneficiaryAccountNumber(elena.getAccountNumber());
        beneficiaryRepository.save(b1);

        Transaction t1 = new Transaction();
        t1.setTxRef("TXN-849201");
        t1.setAccount(aarav);
        t1.setType(TransactionType.DEPOSIT);
        t1.setAmount(new BigDecimal("2400.00"));
        t1.setBalanceAfter(new BigDecimal("19250.00"));
        t1.setDescription("Cash Deposit · Terminal MTM-ATM-0428");
        transactionRepository.save(t1);
    }

    private void seedComponentHealth() {
        List<Object[]> defaults = List.of(
                new Object[]{"display_screen", 38.4, 12.0, 8},
                new Object[]{"card_reader", 34.2, 24.0, 14},
                new Object[]{"numeric_keypad", 31.8, 5.0, 4},
                new Object[]{"cash_dispenser", 36.7, 24.0, 28},
                new Object[]{"cash_deposit_slot", 37.1, 24.0, 32},
                new Object[]{"receipt_printer", 41.2, 24.0, 19},
                new Object[]{"speaker", 32.0, 12.0, 6},
                new Object[]{"nfc_reader", 33.5, 5.0, 11},
                new Object[]{"security_camera", 39.0, 12.0, 16},
                new Object[]{"fingerprint_scanner", 32.4, 5.0, 18},
                new Object[]{"emergency_button", 29.8, 12.0, 2},
                new Object[]{"atm_cabinet", 27.5, 24.0, 3},
                new Object[]{"power_supply", 44.6, 230.0, 5},
                new Object[]{"internal_controller", 48.2, 12.0, 7},
                new Object[]{"network_module", 42.1, 12.0, 24},
                new Object[]{"cash_cassettes", 29.4, 24.0, 15},
                new Object[]{"sensors", 33.1, 5.0, 3}
        );
        for (Object[] row : defaults) {
            String id = (String) row[0];
            if (!componentHealthRepository.existsById(id)) {
                ComponentHealth ch = new ComponentHealth();
                ch.setComponentId(id);
                ch.setStatus("Operational");
                ch.setTemperatureC((Double) row[1]);
                ch.setVoltageV((Double) row[2]);
                ch.setLatencyMs((Integer) row[3]);
                componentHealthRepository.save(ch);
            }
        }
    }

    private void seedCashCassettes() {
        if (cashCassetteRepository.count() > 0) return;
        int[][] seeds = {{100, 400, 1000}, {50, 500, 1000}, {20, 1100, 2000}, {10, 750, 2000}};
        for (int[] s : seeds) {
            CashCassette c = new CashCassette();
            c.setDenomination(s[0]);
            c.setNoteCount(s[1]);
            c.setCapacity(s[2]);
            cashCassetteRepository.save(c);
        }
    }

    private BankAccount createDemoUser(
            String name, String email, String phone,
            String accNum, String cardNum, String pin,
            String balance, String dailyLimit, String withdrawn, String tier
    ) {
        User u = new User();
        u.setFullName(name);
        u.setEmail(email);
        u.setPhone(phone);
        u.setRole(Role.CUSTOMER);
        userRepository.save(u);

        BankAccount acc = new BankAccount();
        acc.setUser(u);
        acc.setAccountNumber(accNum);
        acc.setCardNumber(cardNum);
        acc.setPinHash(passwordEncoder.encode(pin));
        acc.setBalance(new BigDecimal(balance));
        acc.setDailyLimit(new BigDecimal(dailyLimit));
        acc.setDailyWithdrawn(new BigDecimal(withdrawn));
        acc.setLastWithdrawalDate(LocalDate.now());
        acc.setCardTier(tier);
        return accountRepository.save(acc);
    }
}
