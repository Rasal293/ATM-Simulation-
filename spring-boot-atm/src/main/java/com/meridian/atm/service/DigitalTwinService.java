package com.meridian.atm.service;

import com.meridian.atm.dto.AtmDtos.*;
import com.meridian.atm.entity.*;
import com.meridian.atm.exception.AtmExceptions.ResourceNotFoundException;
import com.meridian.atm.repository.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

@Service
public class DigitalTwinService {
    private final ComponentHealthRepository componentHealthRepository;
    private final CashCassetteRepository cashCassetteRepository;
    private final AtmConfigRepository configRepository;
    private final SecurityEventRepository securityEventRepository;

    public DigitalTwinService(
            ComponentHealthRepository componentHealthRepository,
            CashCassetteRepository cashCassetteRepository,
            AtmConfigRepository configRepository,
            SecurityEventRepository securityEventRepository
    ) {
        this.componentHealthRepository = componentHealthRepository;
        this.cashCassetteRepository = cashCassetteRepository;
        this.configRepository = configRepository;
        this.securityEventRepository = securityEventRepository;
    }

    public DigitalTwinOverviewDto getOverview() {
        AtmConfig cfg = configRepository.findById(1L).orElseThrow();
        List<ComponentHealthDto> components = componentHealthRepository.findAll().stream()
                .map(c -> new ComponentHealthDto(
                        c.getComponentId(), c.getStatus(), c.getTemperatureC(),
                        c.getVoltageV(), c.getLatencyMs(), c.getFaultCode(), c.getUpdatedAt().toString()
                ))
                .toList();
        List<CashCassetteDto> cassettes = cashCassetteRepository.findAllByOrderByDenominationDesc().stream()
                .map(c -> new CashCassetteDto(c.getDenomination(), c.getNoteCount(), c.getCapacity(), c.getUpdatedAt().toString()))
                .toList();

        long offline = components.stream().filter(c -> "Offline".equals(c.status())).count();
        long warning = components.stream().filter(c -> "Warning".equals(c.status())).count();
        BigDecimal vaultTotal = cassettes.stream()
                .map(c -> BigDecimal.valueOf((long) c.denomination() * c.noteCount()))
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        return new DigitalTwinOverviewDto(
                true,
                "Simulated digital twin telemetry for educational demonstration. Not connected to live banking hardware.",
                cfg.getTerminalId(),
                cfg.getStatus(),
                24.2 + offline * 1.4 + warning * 0.7,
                230.2,
                offline > 0 ? 78 : 98,
                Math.max(72.0, 99.9 - offline * 4.5 - warning * 1.2),
                components,
                cassettes,
                vaultTotal
        );
    }

    @Transactional
    public ComponentHealthDto updateComponentStatus(String componentId, String status) {
        ComponentHealth ch = componentHealthRepository.findById(componentId)
                .orElseThrow(() -> new ResourceNotFoundException("Component not found: " + componentId));
        ch.setStatus(status);
        if ("Offline".equals(status)) {
            ch.setTemperatureC(52.0);
            ch.setVoltageV(0.0);
            ch.setLatencyMs(999);
            ch.setFaultCode("ERR-" + componentId.substring(0, Math.min(4, componentId.length())).toUpperCase() + "-FAIL");
        } else if ("Warning".equals(status)) {
            ch.setTemperatureC(44.5);
            ch.setLatencyMs(85);
            ch.setFaultCode("WARN-" + componentId.substring(0, Math.min(4, componentId.length())).toUpperCase() + "-02");
        } else {
            ch.setTemperatureC(34.5);
            ch.setVoltageV(24.0);
            ch.setLatencyMs(12);
            ch.setFaultCode(null);
        }
        ch.setUpdatedAt(Instant.now());
        componentHealthRepository.save(ch);

        if (!"Operational".equals(status)) {
            SecurityEvent ev = new SecurityEvent();
            ev.setEventType("COMPONENT_FAULT");
            ev.setSeverity("Offline".equals(status) ? "CRITICAL" : "WARNING");
            ev.setDescription("Maintenance Simulator set " + componentId + " to " + status);
            securityEventRepository.save(ev);
        }

        return new ComponentHealthDto(
                ch.getComponentId(), ch.getStatus(), ch.getTemperatureC(),
                ch.getVoltageV(), ch.getLatencyMs(), ch.getFaultCode(), ch.getUpdatedAt().toString()
        );
    }

    @Transactional
    public void restoreAll() {
        for (ComponentHealth ch : componentHealthRepository.findAll()) {
            ch.setStatus("Operational");
            ch.setVoltageV(24.0);
            ch.setLatencyMs(12);
            ch.setFaultCode(null);
            ch.setUpdatedAt(Instant.now());
            componentHealthRepository.save(ch);
        }
    }

    @Transactional
    public List<CashCassetteDto> updateCassettes(CassetteUpdateRequest req) {
        for (CassetteUpdateItem item : req.cassettes()) {
            cashCassetteRepository.findById(item.denomination()).ifPresent(c -> {
                c.setNoteCount(Math.max(0, Math.min(c.getCapacity(), item.noteCount())));
                c.setUpdatedAt(Instant.now());
                cashCassetteRepository.save(c);
            });
        }
        List<CashCassette> all = cashCassetteRepository.findAllByOrderByDenominationDesc();
        BigDecimal total = all.stream()
                .map(c -> BigDecimal.valueOf((long) c.getDenomination() * c.getNoteCount()))
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        configRepository.findById(1L).ifPresent(cfg -> {
            cfg.setCashCassetteBalance(total);
            configRepository.save(cfg);
        });
        return all.stream()
                .map(c -> new CashCassetteDto(c.getDenomination(), c.getNoteCount(), c.getCapacity(), c.getUpdatedAt().toString()))
                .toList();
    }
}
