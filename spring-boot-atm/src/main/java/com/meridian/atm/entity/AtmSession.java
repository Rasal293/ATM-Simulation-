package com.meridian.atm.entity;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "atm_sessions")
public class AtmSession {
    @Id
    @Column(length = 96)
    private String token;

    @ManyToOne(fetch = FetchType.EAGER, optional = false)
    @JoinColumn(name = "account_id", nullable = false)
    private BankAccount account;

    @Column(name = "auth_method", nullable = false, length = 24)
    private String authMethod = "CARD_PIN";

    @Column(name = "expires_at", nullable = false)
    private long expiresAt;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt = Instant.now();

    public String getToken() { return token; }
    public void setToken(String token) { this.token = token; }
    public BankAccount getAccount() { return account; }
    public void setAccount(BankAccount account) { this.account = account; }
    public String getAuthMethod() { return authMethod; }
    public void setAuthMethod(String authMethod) { this.authMethod = authMethod; }
    public long getExpiresAt() { return expiresAt; }
    public void setExpiresAt(long expiresAt) { this.expiresAt = expiresAt; }
    public Instant getCreatedAt() { return createdAt; }
}
