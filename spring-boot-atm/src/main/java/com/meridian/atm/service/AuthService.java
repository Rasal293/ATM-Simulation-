package com.meridian.atm.service;

import com.meridian.atm.dto.AtmDtos.*;
import com.meridian.atm.entity.*;
import com.meridian.atm.exception.AtmExceptions.*;
import com.meridian.atm.repository.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.security.SecureRandom;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.HexFormat;

@Service
public class AuthService {
    private static final SecureRandom RANDOM = new SecureRandom();

    private final BankAccountRepository accountRepository;
    private final AtmSessionRepository sessionRepository;
    private final AtmConfigRepository configRepository;
    private final ComponentHealthRepository componentHealthRepository;
    private final SecurityEventRepository securityEventRepository;
    private final PasswordEncoder passwordEncoder;

    @Value("${atm.security.max-pin-attempts:3}")
    private int maxAttempts;

    @Value("${atm.security.lock-minutes:15}")
    private int lockMinutes;

    public AuthService(
            BankAccountRepository accountRepository,
            AtmSessionRepository sessionRepository,
            AtmConfigRepository configRepository,
            ComponentHealthRepository componentHealthRepository,
            SecurityEventRepository securityEventRepository,
            PasswordEncoder passwordEncoder
    ) {
        this.accountRepository = accountRepository;
        this.sessionRepository = sessionRepository;
        this.configRepository = configRepository;
        this.componentHealthRepository = componentHealthRepository;
        this.securityEventRepository = securityEventRepository;
        this.passwordEncoder = passwordEncoder;
    }

    @Transactional
    public LoginResponse login(LoginRequest req) {
        String method = "CONTACTLESS_NFC".equals(req.authMethod()) ? "CONTACTLESS_NFC" : "CARD_PIN";

        if (isComponentOffline("internal_controller") || isComponentOffline("network_module")) {
            throw new AtmUnavailableException("Internal controller or network module is simulated Offline.");
        }
        if (isComponentOffline("numeric_keypad")) {
            throw new AtmUnavailableException("Encrypting PIN Pad (Keypad) is simulated Offline.");
        }
        if ("CARD_PIN".equals(method) && isComponentOffline("card_reader")) {
            throw new AtmUnavailableException("Card Reader is simulated Offline. Try Contactless NFC or restore hardware.");
        }
        if ("CONTACTLESS_NFC".equals(method) && isComponentOffline("nfc_reader")) {
            throw new AtmUnavailableException("Contactless NFC Reader is simulated Offline.");
        }

        String cleanCard = req.cardNumber().replaceAll("\\D", "");
        BankAccount account = accountRepository.findByCardNumber(cleanCard).orElse(null);
        if (account == null) {
            logSecurity("UNKNOWN_CARD_ATTEMPT", "WARNING", maskCard(cleanCard), null, "Unrecognized card authentication attempt.");
            throw new InvalidPinException("Card number not recognized by Meridian Trust.");
        }

        if (account.isLocked() && account.getLockedUntil() != null && account.getLockedUntil().isBefore(Instant.now())) {
            account.setLocked(false);
            account.setFailedAttempts(0);
            account.setLockedUntil(null);
        }

        if (account.isLocked()) {
            logSecurity("LOCKED_CARD_LOGIN", "WARNING", maskCard(cleanCard), maskAccount(account.getAccountNumber()), "Login attempted on locked card.");
            throw new AccountLockedException("Card temporarily locked due to incorrect PIN attempts.");
        }

        if (!passwordEncoder.matches(req.pin(), account.getPinHash())) {
            int next = account.getFailedAttempts() + 1;
            account.setFailedAttempts(next);
            if (next >= maxAttempts) {
                account.setLocked(true);
                account.setLockedUntil(Instant.now().plus(lockMinutes, ChronoUnit.MINUTES));
                accountRepository.save(account);
                logSecurity("ACCOUNT_LOCKED", "CRITICAL", maskCard(cleanCard), maskAccount(account.getAccountNumber()), "Card locked after 3 failed PIN attempts.");
                throw new AccountLockedException("Incorrect PIN entered 3 times. Card locked for 15 minutes.");
            }
            accountRepository.save(account);
            logSecurity("FAILED_PIN", "WARNING", maskCard(cleanCard), maskAccount(account.getAccountNumber()), "Invalid PIN attempt (" + next + "/" + maxAttempts + ").");
            throw new InvalidPinException("Invalid PIN. " + (maxAttempts - next) + " attempt(s) remaining.");
        }

        account.setFailedAttempts(0);
        account.setLocked(false);
        account.setLockedUntil(null);
        accountRepository.save(account);

        int timeoutSec = configRepository.findById(1L).map(AtmConfig::getSessionTimeoutSeconds).orElse(180);
        byte[] bytes = new byte[32];
        RANDOM.nextBytes(bytes);
        String token = HexFormat.of().formatHex(bytes);
        long expiresAt = System.currentTimeMillis() + timeoutSec * 1000L;

        AtmSession session = new AtmSession();
        session.setToken(token);
        session.setAccount(account);
        session.setAuthMethod(method);
        session.setExpiresAt(expiresAt);
        sessionRepository.save(session);

        logSecurity("LOGIN_SUCCESS", "INFO", maskCard(cleanCard), maskAccount(account.getAccountNumber()), "Authenticated via " + method);
        return new LoginResponse(token, toSummary(account, method, expiresAt));
    }

    @Transactional
    public void logout(String token) {
        sessionRepository.deleteById(token);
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

    public AccountSummaryResponse toSummary(BankAccount acc, String authMethod, long expiresAt) {
        BigDecimal withdrawn = LocalDate.now().equals(acc.getLastWithdrawalDate())
                ? acc.getDailyWithdrawn()
                : BigDecimal.ZERO;
        BigDecimal remaining = acc.getDailyLimit().subtract(withdrawn).max(BigDecimal.ZERO);

        return new AccountSummaryResponse(
                acc.getId(),
                acc.getUser().getFullName(),
                acc.getUser().getEmail(),
                acc.getAccountNumber(),
                maskAccount(acc.getAccountNumber()),
                maskCard(acc.getCardNumber()),
                acc.getCardTier(),
                acc.getBalance(),
                acc.getDailyLimit(),
                withdrawn,
                remaining,
                acc.isLocked(),
                authMethod,
                expiresAt
        );
    }

    public static String maskAccount(String acc) {
        if (acc == null || acc.length() <= 4) return acc;
        return acc.substring(0, 4) + " •••• " + acc.substring(acc.length() - 4);
    }

    public static String maskCard(String card) {
        if (card == null || card.length() < 8) return card;
        return card.substring(0, 4) + " •••• •••• " + card.substring(card.length() - 4);
    }
}
