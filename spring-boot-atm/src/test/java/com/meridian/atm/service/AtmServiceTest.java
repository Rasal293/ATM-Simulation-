package com.meridian.atm.service;

import com.meridian.atm.dto.AtmDtos.*;
import com.meridian.atm.entity.*;
import com.meridian.atm.exception.AtmExceptions.*;
import com.meridian.atm.repository.*;
import com.meridian.atm.security.AtmPrincipal;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.util.ReflectionTestUtils;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AtmServiceTest {
    @Mock private BankAccountRepository accountRepository;
    @Mock private TransactionRepository transactionRepository;
    @Mock private BeneficiaryRepository beneficiaryRepository;
    @Mock private AtmConfigRepository configRepository;
    @Mock private ComponentHealthRepository componentHealthRepository;
    @Mock private CashCassetteRepository cashCassetteRepository;
    @Mock private SecurityEventRepository securityEventRepository;
    @Mock private AtmSessionRepository sessionRepository;

    private PasswordEncoder passwordEncoder;
    private AuthService authService;
    private AtmService atmService;

    private BankAccount alice;
    private BankAccount bob;
    private AtmConfig config;
    private AtmPrincipal principal;

    @BeforeEach
    void setUp() {
        passwordEncoder = new BCryptPasswordEncoder(4);
        authService = new AuthService(
                accountRepository,
                sessionRepository,
                configRepository,
                componentHealthRepository,
                securityEventRepository,
                passwordEncoder
        );
        atmService = new AtmService(
                accountRepository,
                transactionRepository,
                beneficiaryRepository,
                configRepository,
                componentHealthRepository,
                cashCassetteRepository,
                securityEventRepository,
                authService,
                passwordEncoder
        );

        User u1 = new User();
        u1.setFullName("Aarav Mehta");
        u1.setEmail("aarav@meridian.test");
        alice = new BankAccount();
        ReflectionTestUtils.setField(alice, "id", 1L);
        alice.setUser(u1);
        alice.setAccountNumber("100045009012");
        alice.setCardNumber("4532881044219012");
        alice.setPinHash(passwordEncoder.encode("1234"));
        alice.setBalance(new BigDecimal("5000.00"));
        alice.setDailyLimit(new BigDecimal("2500.00"));
        alice.setDailyWithdrawn(BigDecimal.ZERO);
        alice.setLastWithdrawalDate(LocalDate.now());

        User u2 = new User();
        u2.setFullName("Elena Vance");
        u2.setEmail("elena@meridian.test");
        bob = new BankAccount();
        ReflectionTestUtils.setField(bob, "id", 2L);
        bob.setUser(u2);
        bob.setAccountNumber("100045003308");
        bob.setCardNumber("4532881044213308");
        bob.setPinHash(passwordEncoder.encode("4321"));
        bob.setBalance(new BigDecimal("1200.00"));
        bob.setDailyLimit(new BigDecimal("2000.00"));

        config = new AtmConfig();
        config.setId(1L);
        config.setStatus(AtmStatus.ONLINE);
        config.setCashCassetteBalance(new BigDecimal("94500.00"));

        principal = new AtmPrincipal(1L, "tok-test", "CARD_PIN", System.currentTimeMillis() + 180000);
    }

    private List<CashCassette> defaultCassettes() {
        CashCassette c100 = new CashCassette(); c100.setDenomination(100); c100.setNoteCount(10); c100.setCapacity(500);
        CashCassette c50 = new CashCassette(); c50.setDenomination(50); c50.setNoteCount(10); c50.setCapacity(500);
        CashCassette c20 = new CashCassette(); c20.setDenomination(20); c20.setNoteCount(10); c20.setCapacity(1000);
        CashCassette c10 = new CashCassette(); c10.setDenomination(10); c10.setNoteCount(10); c10.setCapacity(1000);
        return List.of(c100, c50, c20, c10);
    }

    @Test
    void withdrawComputesOptimalNoteMixAndDebitsBalance() {
        when(configRepository.findById(1L)).thenReturn(Optional.of(config));
        when(componentHealthRepository.findById(any())).thenReturn(Optional.empty());
        when(cashCassetteRepository.findAllByOrderByDenominationDesc()).thenReturn(defaultCassettes());
        when(accountRepository.findByIdForUpdate(1L)).thenReturn(Optional.of(alice));
        when(transactionRepository.save(any(Transaction.class))).thenAnswer(inv -> inv.getArgument(0));

        OperationResultResponse res = atmService.withdraw(principal, new WithdrawRequest(new BigDecimal("180.00"), "wd-1"));

        assertFalse(res.duplicatePrevented());
        assertEquals(new BigDecimal("4820.00"), res.account().balance());
        assertEquals(4, res.dispensedNotes().size());
        verify(transactionRepository, times(1)).save(any(Transaction.class));
    }

    @Test
    void withdrawRejectsWhenDailyLimitExceeded() {
        alice.setDailyWithdrawn(new BigDecimal("2400.00"));
        when(configRepository.findById(1L)).thenReturn(Optional.of(config));
        when(componentHealthRepository.findById(any())).thenReturn(Optional.empty());
        when(cashCassetteRepository.findAllByOrderByDenominationDesc()).thenReturn(defaultCassettes());
        when(accountRepository.findByIdForUpdate(1L)).thenReturn(Optional.of(alice));

        assertThrows(DailyLimitExceededException.class, () ->
                atmService.withdraw(principal, new WithdrawRequest(new BigDecimal("200.00"), "wd-limit")));
    }

    @Test
    void transferDebitsSourceAndCreditsTargetAtomically() {
        when(configRepository.findById(1L)).thenReturn(Optional.of(config));
        when(componentHealthRepository.findById(any())).thenReturn(Optional.empty());
        when(accountRepository.findByIdForUpdate(1L)).thenReturn(Optional.of(alice));
        when(accountRepository.findByAccountNumberForUpdate("100045003308")).thenReturn(Optional.of(bob));
        when(transactionRepository.save(any(Transaction.class))).thenAnswer(inv -> inv.getArgument(0));

        OperationResultResponse res = atmService.transfer(
                principal,
                new TransferRequest("100045003308", new BigDecimal("250.00"), "Rent", false, "trf-1")
        );

        assertEquals(new BigDecimal("4750.00"), res.account().balance());
        assertEquals(new BigDecimal("1450.00"), bob.getBalance());
        verify(transactionRepository, times(2)).save(any(Transaction.class));
    }
}
