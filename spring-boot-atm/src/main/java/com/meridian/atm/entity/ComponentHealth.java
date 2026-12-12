package com.meridian.atm.entity;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "atm_component_health")
public class ComponentHealth {
    @Id
    @Column(name = "component_id", length = 48)
    private String componentId;

    @Column(nullable = false, length = 24)
    private String status = "Operational";

    @Column(name = "temperature_c", nullable = false)
    private double temperatureC = 36.5;

    @Column(name = "voltage_v", nullable = false)
    private double voltageV = 24.0;

    @Column(name = "latency_ms", nullable = false)
    private int latencyMs = 12;

    @Column(name = "fault_code", length = 40)
    private String faultCode;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt = Instant.now();

    public String getComponentId() { return componentId; }
    public void setComponentId(String componentId) { this.componentId = componentId; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public double getTemperatureC() { return temperatureC; }
    public void setTemperatureC(double temperatureC) { this.temperatureC = temperatureC; }
    public double getVoltageV() { return voltageV; }
    public void setVoltageV(double voltageV) { this.voltageV = voltageV; }
    public int getLatencyMs() { return latencyMs; }
    public void setLatencyMs(int latencyMs) { this.latencyMs = latencyMs; }
    public String getFaultCode() { return faultCode; }
    public void setFaultCode(String faultCode) { this.faultCode = faultCode; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
}
