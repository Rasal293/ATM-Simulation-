package com.meridian.atm.dto;

import com.meridian.atm.entity.AtmStatus;
import jakarta.validation.constraints.*;
import java.math.BigDecimal;
import java.util.List;

public final class AtmDtos {
    private AtmDtos() {}

    public record LoginRequest(
        @NotBlank String cardNumber,
        @NotBlank @Pattern(regexp = "\\d{4}", message = "PIN must be 4 digits") String pin,
        String authMethod
    ) {}

    public record LoginResponse(String token, AccountSummaryResponse account) {}

    public record AccountSummaryResponse(
        Long accountId,
        String holderName,
        String email,
        String accountNumber,
        String maskedAccount,
        String maskedCard,
        String cardTier,
        BigDecimal balance,
        BigDecimal dailyLimit,
        BigDecimal dailyWithdrawn,
        BigDecimal remainingDailyLimit,
        boolean isLocked,
        String authMethod,
        long expiresAt
    ) {}

    public record WithdrawRequest(
        @NotNull @DecimalMin("10.00") @DecimalMax("10000.00") BigDecimal amount,
        String idempotencyKey
    ) {}

    public record DepositRequest(
        @NotNull @DecimalMin("1.00") @DecimalMax("25000.00") BigDecimal amount,
        String idempotencyKey
    ) {}

    public record TransferRequest(
        @NotBlank @Pattern(regexp = "\\d{8,16}") String targetAccountNumber,
        @NotNull @DecimalMin("1.00") @DecimalMax("50000.00") BigDecimal amount,
        @Size(max = 80) String note,
        boolean saveBeneficiary,
        String idempotencyKey
    ) {}

    public record ChangePinRequest(
        @NotBlank @Pattern(regexp = "\\d{4}") String currentPin,
        @NotBlank @Pattern(regexp = "\\d{4}") String newPin,
        @NotBlank @Pattern(regexp = "\\d{4}") String confirmPin
    ) {}

    public record DenominationBreakdown(int denomination, int count) {}

    public record TransactionResponse(
        Long id,
        String txRef,
        Long accountId,
        String holderName,
        String maskedAccount,
        String targetAccountNumber,
        String type,
        BigDecimal amount,
        BigDecimal balanceAfter,
        String status,
        String description,
        String createdAt
    ) {}

    public record ReceiptResponse(
        TransactionResponse transaction,
        String terminalId,
        String branchName,
        String maskedAccount,
        String holderName,
        String qrDataUrl,
        String verificationCode,
        List<DenominationBreakdown> dispensedNotes,
        boolean printerOfflineWarning
    ) {}

    public record OperationResultResponse(
        AccountSummaryResponse account,
        ReceiptResponse receipt,
        boolean duplicatePrevented,
        List<DenominationBreakdown> dispensedNotes,
        boolean printerOfflineWarning
    ) {}

    public record BeneficiaryResponse(
        Long id,
        String beneficiaryName,
        String beneficiaryAccountNumber,
        String bankName
    ) {}

    public record AdminCreateUserRequest(
        @NotBlank String fullName,
        @NotBlank @Email String email,
        String phone,
        @NotBlank @Pattern(regexp = "\\d{4}") String pin,
        @NotNull @DecimalMin("0.00") BigDecimal initialBalance,
        @NotNull @DecimalMin("100.00") BigDecimal dailyLimit,
        String cardTier
    ) {}

    public record AtmStatusUpdateRequest(
        AtmStatus status,
        BigDecimal replenishAmount,
        Integer sessionTimeoutSeconds
    ) {}

    public record DemoAccountHint(
        String holderName,
        String cardNumber,
        String maskedCard,
        String accountNumber,
        String cardTier,
        boolean isLocked
    ) {}

    public record ComponentHealthDto(
        String componentId,
        String status,
        double temperatureC,
        double voltageV,
        int latencyMs,
        String faultCode,
        String updatedAt
    ) {}

    public record CashCassetteDto(
        int denomination,
        int noteCount,
        int capacity,
        String updatedAt
    ) {}

    public record DigitalTwinOverviewDto(
        boolean simulated,
        String disclaimer,
        String terminalId,
        AtmStatus atmStatus,
        double ambientTempC,
        double mainsVoltageV,
        int networkSignalPct,
        double uptimePercent,
        List<ComponentHealthDto> components,
        List<CashCassetteDto> cassettes,
        BigDecimal totalVaultCash
    ) {}

    public record ComponentHealthUpdateRequest(@NotBlank String status) {}

    public record CassetteUpdateItem(int denomination, int noteCount) {}
    public record CassetteUpdateRequest(@NotNull List<CassetteUpdateItem> cassettes) {}

    public record SecurityEventDto(
        Long id,
        String eventType,
        String severity,
        String cardMasked,
        String accountNumber,
        String description,
        String createdAt
    ) {}

    public record ActiveSessionDto(
        String sessionId,
        Long accountId,
        String holderName,
        String maskedAccount,
        String authMethod,
        long expiresAt,
        String createdAt
    ) {}

    public record SecuritySummaryDto(
        long failedLogins24h,
        long lockedAccounts,
        long anomalyAlerts,
        long activeSessions
    ) {}

    public record SecurityOverviewDto(
        boolean simulated,
        SecuritySummaryDto summary,
        List<SecurityEventDto> events,
        List<ActiveSessionDto> sessions
    ) {}

    public record AnalyticsTotalsDto(
        int totalTransactions,
        int successCount,
        int failedCount,
        double successRatePct,
        BigDecimal totalWithdrawn,
        BigDecimal totalDeposited,
        BigDecimal totalTransferred,
        BigDecimal averageTicket
    ) {}

    public record TypeBreakdownDto(String type, int count, BigDecimal volume) {}
    public record DailySeriesDto(String day, BigDecimal withdrawals, BigDecimal deposits, BigDecimal transfers) {}

    public record AnalyticsOverviewDto(
        AnalyticsTotalsDto totals,
        List<TypeBreakdownDto> byType,
        List<DailySeriesDto> dailySeries,
        List<CashCassetteDto> cassettes
    ) {}

    public record AtmPublicStatusResponse(
        String terminalId,
        String branchName,
        AtmStatus status,
        BigDecimal cashCassetteBalance,
        int sessionTimeoutSeconds,
        List<DemoAccountHint> demoAccounts,
        List<CashCassetteDto> cassettes,
        List<ComponentHealthDto> componentHealth
    ) {}
}
