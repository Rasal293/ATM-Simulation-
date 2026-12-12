package com.meridian.atm.entity;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;

@Entity
@Table(
    name = "bank_accounts",
    indexes = {
        @Index(name = "idx_account_card", columnList = "card_number"),
        @Index(name = "idx_account_number", columnList = "account_number")
    }
)
public class BankAccount {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.EAGER, optional = false)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @Column(name = "account_number", nullable = false, unique = true, length = 20)
    private String accountNumber;

    @Column(name = "card_number", nullable = false, unique = true, length = 20)
    private String cardNumber;

    @Column(name = "pin_hash", nullable = false, length = 100)
    private String pinHash;

    @Column(nullable = false, precision = 14, scale = 2)
    private BigDecimal balance = BigDecimal.ZERO;

    @Column(name = "daily_limit", nullable = false, precision = 14, scale = 2)
    private BigDecimal dailyLimit = new BigDecimal("2500.00");

    @Column(name = "daily_withdrawn", nullable = false, precision = 14, scale = 2)
    private BigDecimal dailyWithdrawn = BigDecimal.ZERO;

    @Column(name = "last_withdrawal_date")
    private LocalDate lastWithdrawalDate;

    @Column(name = "failed_attempts", nullable = false)
    private int failedAttempts = 0;

    @Column(name = "is_locked", nullable = false)
    private boolean locked = false;

    @Column(name = "locked_until")
    private Instant lockedUntil;

    @Column(name = "card_tier", nullable = false, length = 32)
    private String cardTier = "Platinum";

    @Column(name = "created_at", nullable = false)
    private Instant createdAt = Instant.now();

    public Long getId() { return id; }
    public User getUser() { return user; }
    public void setUser(User user) { this.user = user; }
    public String getAccountNumber() { return accountNumber; }
    public void setAccountNumber(String accountNumber) { this.accountNumber = accountNumber; }
    public String getCardNumber() { return cardNumber; }
    public void setCardNumber(String cardNumber) { this.cardNumber = cardNumber; }
    public String getPinHash() { return pinHash; }
    public void setPinHash(String pinHash) { this.pinHash = pinHash; }
    public BigDecimal getBalance() { return balance; }
    public void setBalance(BigDecimal balance) { this.balance = balance; }
    public BigDecimal getDailyLimit() { return dailyLimit; }
    public void setDailyLimit(BigDecimal dailyLimit) { this.dailyLimit = dailyLimit; }
    public BigDecimal getDailyWithdrawn() { return dailyWithdrawn; }
    public void setDailyWithdrawn(BigDecimal dailyWithdrawn) { this.dailyWithdrawn = dailyWithdrawn; }
    public LocalDate getLastWithdrawalDate() { return lastWithdrawalDate; }
    public void setLastWithdrawalDate(LocalDate lastWithdrawalDate) { this.lastWithdrawalDate = lastWithdrawalDate; }
    public int getFailedAttempts() { return failedAttempts; }
    public void setFailedAttempts(int failedAttempts) { this.failedAttempts = failedAttempts; }
    public boolean isLocked() { return locked; }
    public void setLocked(boolean locked) { this.locked = locked; }
    public Instant getLockedUntil() { return lockedUntil; }
    public void setLockedUntil(Instant lockedUntil) { this.lockedUntil = lockedUntil; }
    public String getCardTier() { return cardTier; }
    public void setCardTier(String cardTier) { this.cardTier = cardTier; }
    public Instant getCreatedAt() { return createdAt; }
}
