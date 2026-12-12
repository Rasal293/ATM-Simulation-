package com.meridian.atm.service;

import com.meridian.atm.dto.AtmDtos.*;
import com.meridian.atm.entity.*;
import com.meridian.atm.repository.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.*;

@Service
public class SecurityAnalyticsService {
    private final SecurityEventRepository securityEventRepository;
    private final AtmSessionRepository sessionRepository;
    private final BankAccountRepository accountRepository;
    private final TransactionRepository transactionRepository;
    private final CashCassetteRepository cashCassetteRepository;

    public SecurityAnalyticsService(
            SecurityEventRepository securityEventRepository,
            AtmSessionRepository sessionRepository,
            BankAccountRepository accountRepository,
            TransactionRepository transactionRepository,
            CashCassetteRepository cashCassetteRepository
    ) {
        this.securityEventRepository = securityEventRepository;
        this.sessionRepository = sessionRepository;
        this.accountRepository = accountRepository;
        this.transactionRepository = transactionRepository;
        this.cashCassetteRepository = cashCassetteRepository;
    }

    public SecurityOverviewDto getSecurityOverview(String severity) {
        List<SecurityEvent> events = (severity != null && !"ALL".equals(severity))
                ? securityEventRepository.findTop60BySeverityOrderByIdDesc(severity)
                : securityEventRepository.findTop60ByOrderByIdDesc();

        long now = System.currentTimeMillis();
        List<ActiveSessionDto> sessions = sessionRepository.findAll().stream()
                .filter(s -> s.getExpiresAt() > now)
                .map(s -> new ActiveSessionDto(
                        digestPrefix(s.getToken()),
                        s.getAccount().getId(),
                        s.getAccount().getUser().getFullName(),
                        AuthService.maskAccount(s.getAccount().getAccountNumber()),
                        s.getAuthMethod(),
                        s.getExpiresAt(),
                        s.getCreatedAt().toString()
                ))
                .toList();

        long failedLogins = securityEventRepository.countByEventTypeIn(
                List.of("FAILED_PIN", "ACCOUNT_LOCKED", "UNKNOWN_CARD_ATTEMPT")
        );
        long lockedAccounts = accountRepository.findAll().stream().filter(BankAccount::isLocked).count();
        long anomalies = securityEventRepository.countBySeverityIn(List.of("WARNING", "CRITICAL"));

        return new SecurityOverviewDto(
                true,
                new SecuritySummaryDto(failedLogins, lockedAccounts, anomalies, sessions.size()),
                events.stream().map(e -> new SecurityEventDto(
                        e.getId(), e.getEventType(), e.getSeverity(), e.getCardMasked(),
                        e.getAccountNumber(), e.getDescription(), e.getCreatedAt().toString()
                )).toList(),
                sessions
        );
    }

    @Transactional
    public boolean revokeSession(String sessionDigest) {
        for (AtmSession s : sessionRepository.findAll()) {
            if (digestPrefix(s.getToken()).equals(sessionDigest)) {
                sessionRepository.delete(s);
                return true;
            }
        }
        return false;
    }

    public AnalyticsOverviewDto getAnalyticsOverview() {
        List<Transaction> all = transactionRepository.findAll();
        int total = all.size();
        int success = (int) all.stream().filter(t -> t.getStatus() == TransactionStatus.SUCCESS).count();
        int failed = total - success;
        double rate = total > 0 ? Math.round((success * 1000.0) / total) / 10.0 : 100.0;

        BigDecimal withdrawn = BigDecimal.ZERO;
        BigDecimal deposited = BigDecimal.ZERO;
        BigDecimal transferred = BigDecimal.ZERO;
        BigDecimal monetarySum = BigDecimal.ZERO;
        int monetaryCount = 0;

        Map<String, List<Transaction>> byType = new LinkedHashMap<>();
        for (Transaction t : all) {
            byType.computeIfAbsent(t.getType().name(), k -> new ArrayList<>()).add(t);
            if (t.getType() == TransactionType.WITHDRAWAL) withdrawn = withdrawn.add(t.getAmount());
            if (t.getType() == TransactionType.DEPOSIT) deposited = deposited.add(t.getAmount());
            if (t.getType() == TransactionType.TRANSFER_OUT) transferred = transferred.add(t.getAmount());
            if (t.getAmount().compareTo(BigDecimal.ZERO) > 0) {
                monetarySum = monetarySum.add(t.getAmount());
                monetaryCount++;
            }
        }

        BigDecimal avgTicket = monetaryCount > 0
                ? monetarySum.divide(BigDecimal.valueOf(monetaryCount), 2, RoundingMode.HALF_UP)
                : BigDecimal.ZERO;

        List<TypeBreakdownDto> breakdown = byType.entrySet().stream()
                .map(e -> new TypeBreakdownDto(
                        e.getKey(),
                        e.getValue().size(),
                        e.getValue().stream().map(Transaction::getAmount).reduce(BigDecimal.ZERO, BigDecimal::add)
                ))
                .toList();

        List<CashCassetteDto> cassettes = cashCassetteRepository.findAllByOrderByDenominationDesc().stream()
                .map(c -> new CashCassetteDto(c.getDenomination(), c.getNoteCount(), c.getCapacity(), c.getUpdatedAt().toString()))
                .toList();

        return new AnalyticsOverviewDto(
                new AnalyticsTotalsDto(total, success, failed, rate, withdrawn, deposited, transferred, avgTicket),
                breakdown,
                List.of(),
                cassettes
        );
    }

    private static String digestPrefix(String token) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            return HexFormat.of().formatHex(md.digest(token.getBytes(StandardCharsets.UTF_8))).substring(0, 16);
        } catch (Exception e) {
            return "SESSION";
        }
    }
}
