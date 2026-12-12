package com.meridian.atm.service;

import com.meridian.atm.dto.AtmDtos.LoginRequest;
import com.meridian.atm.dto.AtmDtos.LoginResponse;
import com.meridian.atm.entity.*;
import com.meridian.atm.exception.AtmExceptions.*;
import com.meridian.atm.repository.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.util.ReflectionTestUtils;

import java.math.BigDecimal;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AuthServiceTest {
    @Mock private BankAccountRepository accountRepository;
    @Mock private AtmSessionRepository sessionRepository;
    @Mock private AtmConfigRepository configRepository;
    @Mock private ComponentHealthRepository componentHealthRepository;
    @Mock private SecurityEventRepository securityEventRepository;

    private PasswordEncoder passwordEncoder;
    private AuthService authService;
    private BankAccount account;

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
        ReflectionTestUtils.setField(authService, "maxAttempts", 3);
        ReflectionTestUtils.setField(authService, "lockMinutes", 15);

        User u = new User();
        u.setFullName("Aarav Mehta");
        u.setEmail("aarav@meridian.test");

        account = new BankAccount();
        ReflectionTestUtils.setField(account, "id", 1L);
        account.setUser(u);
        account.setAccountNumber("100045009012");
        account.setCardNumber("4532881044219012");
        account.setPinHash(passwordEncoder.encode("1234"));
        account.setBalance(new BigDecimal("18450.00"));
        account.setDailyLimit(new BigDecimal("2500.00"));
    }

    @Test
    void loginSucceedsWithValidCardAndPin() {
        when(componentHealthRepository.findById(any())).thenReturn(Optional.empty());
        when(accountRepository.findByCardNumber("4532881044219012")).thenReturn(Optional.of(account));
        when(configRepository.findById(1L)).thenReturn(Optional.of(new AtmConfig()));

        LoginResponse resp = authService.login(new LoginRequest("4532 8810 4421 9012", "1234", "CARD_PIN"));

        assertNotNull(resp.token());
        assertEquals("Aarav Mehta", resp.account().holderName());
        verify(sessionRepository, times(1)).save(any(AtmSession.class));
    }

    @Test
    void threeIncorrectPinsLockAccount() {
        when(componentHealthRepository.findById(any())).thenReturn(Optional.empty());
        when(accountRepository.findByCardNumber("4532881044219012")).thenReturn(Optional.of(account));

        assertThrows(InvalidPinException.class, () ->
                authService.login(new LoginRequest("4532881044219012", "0000", "CARD_PIN")));
        assertThrows(InvalidPinException.class, () ->
                authService.login(new LoginRequest("4532881044219012", "0000", "CARD_PIN")));
        assertThrows(AccountLockedException.class, () ->
                authService.login(new LoginRequest("4532881044219012", "0000", "CARD_PIN")));

        assertTrue(account.isLocked());
        assertEquals(3, account.getFailedAttempts());
    }

    @Test
    void offlineKeypadBlocksAuthentication() {
        ComponentHealth keypad = new ComponentHealth();
        keypad.setComponentId("numeric_keypad");
        keypad.setStatus("Offline");
        when(componentHealthRepository.findById("internal_controller")).thenReturn(Optional.empty());
        when(componentHealthRepository.findById("network_module")).thenReturn(Optional.empty());
        when(componentHealthRepository.findById("numeric_keypad")).thenReturn(Optional.of(keypad));

        assertThrows(AtmUnavailableException.class, () ->
                authService.login(new LoginRequest("4532881044219012", "1234", "CARD_PIN")));
    }
}
