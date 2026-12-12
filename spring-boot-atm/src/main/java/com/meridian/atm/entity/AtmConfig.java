package com.meridian.atm.entity;

import jakarta.persistence.*;
import java.math.BigDecimal;

@Entity
@Table(name = "atm_config")
public class AtmConfig {
    @Id
    private Long id = 1L;

    @Column(name = "terminal_id", nullable = false, length = 40)
    private String terminalId = "MTM-ATM-0428";

    @Column(name = "branch_name", nullable = false, length = 160)
    private String branchName = "Meridian Financial Plaza · Bay 04";

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 24)
    private AtmStatus status = AtmStatus.ONLINE;

    @Column(name = "active_scenario", nullable = false, length = 40)
    private String activeScenario = "NORMAL";

    @Column(name = "cash_cassette_balance", nullable = false, precision = 14, scale = 2)
    private BigDecimal cashCassetteBalance = new BigDecimal("94500.00");

    @Column(name = "session_timeout_seconds", nullable = false)
    private int sessionTimeoutSeconds = 180;

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public String getTerminalId() { return terminalId; }
    public void setTerminalId(String terminalId) { this.terminalId = terminalId; }
    public String getBranchName() { return branchName; }
    public void setBranchName(String branchName) { this.branchName = branchName; }
    public AtmStatus getStatus() { return status; }
    public void setStatus(AtmStatus status) { this.status = status; }
    public String getActiveScenario() { return activeScenario; }
    public void setActiveScenario(String activeScenario) { this.activeScenario = activeScenario; }
    public BigDecimal getCashCassetteBalance() { return cashCassetteBalance; }
    public void setCashCassetteBalance(BigDecimal cashCassetteBalance) { this.cashCassetteBalance = cashCassetteBalance; }
    public int getSessionTimeoutSeconds() { return sessionTimeoutSeconds; }
    public void setSessionTimeoutSeconds(int sessionTimeoutSeconds) { this.sessionTimeoutSeconds = sessionTimeoutSeconds; }
}
