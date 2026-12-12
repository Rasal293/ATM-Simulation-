package com.meridian.atm.service;

import com.meridian.atm.entity.*;
import com.meridian.atm.repository.*;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.*;

@Service
public class InsightsScenarioService {
    private static final Logger log = LoggerFactory.getLogger(InsightsScenarioService.class);

    private final AtmConfigRepository configRepository;
    private final ComponentHealthRepository componentHealthRepository;
    private final CashCassetteRepository cashCassetteRepository;
    private final TransactionRepository transactionRepository;
    private final NotificationRepository notificationRepository;
    private final MaintenanceLogRepository maintenanceLogRepository;

    public InsightsScenarioService(
            AtmConfigRepository configRepository,
            ComponentHealthRepository componentHealthRepository,
            CashCassetteRepository cashCassetteRepository,
            TransactionRepository transactionRepository,
            NotificationRepository notificationRepository,
            MaintenanceLogRepository maintenanceLogRepository
    ) {
        this.configRepository = configRepository;
        this.componentHealthRepository = componentHealthRepository;
        this.cashCassetteRepository = cashCassetteRepository;
        this.transactionRepository = transactionRepository;
        this.notificationRepository = notificationRepository;
        this.maintenanceLogRepository = maintenanceLogRepository;
    }

    public Map<String, Object> getNotifications() {
        List<Notification> list = notificationRepository.findTop50ByOrderByIdDesc();
        long unread = notificationRepository.countByReadFalse();
        return Map.of("unreadCount", unread, "notifications", list);
    }

    @Transactional
    public void markNotificationRead(Long id) {
        notificationRepository.findById(id).ifPresent(n -> {
            n.setRead(true);
            notificationRepository.save(n);
        });
    }

    @Transactional
    public void markAllNotificationsRead() {
        List<Notification> list = notificationRepository.findTop50ByOrderByIdDesc();
        for (Notification n : list) {
            if (!n.isRead()) {
                n.setRead(true);
                notificationRepository.save(n);
            }
        }
    }

    @Transactional
    public Map<String, Object> applyScenario(String rawScenario) {
        String scenario = rawScenario == null ? "NORMAL" : rawScenario.trim().toUpperCase();
        AtmConfig cfg = configRepository.findById(1L).orElseThrow();

        // Reset components to Operational baseline
        for (ComponentHealth c : componentHealthRepository.findAll()) {
            c.setStatus("Operational");
            c.setFaultCode(null);
            c.setLatencyMs(12);
            c.setUpdatedAt(Instant.now());
            componentHealthRepository.save(c);
        }

        // Reset cassettes unless LOW_CASH
        if ("LOW_CASH".equals(scenario)) {
            updateCassette(100, 2);
            updateCassette(50, 4);
            updateCassette(20, 12);
            updateCassette(10, 15);
            setComponentFault("cash_cassettes", "Warning", "WARN-CASH-LOW");
            cfg.setStatus(AtmStatus.ONLINE);
            cfg.setCashCassetteBalance(new BigDecimal("790.00"));
            pushNotification("Scenario: Low Cash Reserve", "Vault inventory reduced to ₹790 to demonstrate low-cash protection.", "LOW_CASH", "WARNING");
        } else {
            updateCassette(100, 400);
            updateCassette(50, 500);
            updateCassette(20, 1100);
            updateCassette(10, 750);
            cfg.setCashCassetteBalance(new BigDecimal("94500.00"));

            switch (scenario) {
                case "PRINTER_UNAVAILABLE" -> {
                    setComponentFault("receipt_printer", "Offline", "ERR-PRN-PAPER");
                    cfg.setStatus(AtmStatus.ONLINE);
                    pushNotification("Scenario: Receipt Printer Offline", "Transactions remain safe with QR digital receipt fallback.", "MAINTENANCE", "WARNING");
                }
                case "NETWORK_UNAVAILABLE" -> {
                    setComponentFault("network_module", "Offline", "ERR-NET-TLS");
                    cfg.setStatus(AtmStatus.ONLINE);
                    pushNotification("Scenario: Network Outage", "Network link simulated down; auth & transfers safely blocked.", "MAINTENANCE", "CRITICAL");
                }
                case "DISPENSER_UNAVAILABLE" -> {
                    setComponentFault("cash_dispenser", "Offline", "ERR-DISP-JAM");
                    cfg.setStatus(AtmStatus.ONLINE);
                    pushNotification("Scenario: Dispenser Jam", "Withdrawals blocked while deposits & balance enquiry stay online.", "MAINTENANCE", "CRITICAL");
                }
                case "MAINTENANCE_MODE" -> {
                    setComponentFault("internal_controller", "Warning", "MAINT-SVC-01");
                    cfg.setStatus(AtmStatus.MAINTENANCE);
                    pushNotification("Scenario: Maintenance Mode", "Terminal placed in scheduled Maintenance Mode.", "MAINTENANCE", "WARNING");
                }
                default -> {
                    scenario = "NORMAL";
                    cfg.setStatus(AtmStatus.ONLINE);
                    pushNotification("Normal Operation Active", "All 17 subsystems online and cassettes fully stocked.", "SYSTEM", "SUCCESS");
                }
            }
        }

        cfg.setActiveScenario(scenario);
        configRepository.save(cfg);

        MaintenanceLog ml = new MaintenanceLog();
        ml.setActionType("SCENARIO_APPLIED");
        ml.setTarget(scenario);
        ml.setActorRole("SIMULATOR");
        ml.setDetails("Applied educational scenario: " + scenario);
        maintenanceLogRepository.save(ml);

        log.info("scenario.applied scenario={} status={} vault={}", scenario, cfg.getStatus(), cfg.getCashCassetteBalance());
        return Map.of("scenario", scenario, "atmConfig", cfg);
    }

    public Map<String, Object> getInsightsOverview() {
        List<Transaction> txs = transactionRepository.findAll();
        BigDecimal totalInflow = BigDecimal.ZERO;
        BigDecimal totalOutflow = BigDecimal.ZERO;
        BigDecimal withdrawals = BigDecimal.ZERO;
        BigDecimal deposits = BigDecimal.ZERO;
        BigDecimal transfers = BigDecimal.ZERO;

        for (Transaction tx : txs) {
            if (tx.getType() == TransactionType.WITHDRAWAL) {
                withdrawals = withdrawals.add(tx.getAmount());
                totalOutflow = totalOutflow.add(tx.getAmount());
            } else if (tx.getType() == TransactionType.DEPOSIT) {
                deposits = deposits.add(tx.getAmount());
                totalInflow = totalInflow.add(tx.getAmount());
            } else if (tx.getType() == TransactionType.TRANSFER_OUT) {
                transfers = transfers.add(tx.getAmount());
                totalOutflow = totalOutflow.add(tx.getAmount());
            } else if (tx.getType() == TransactionType.TRANSFER_IN) {
                transfers = transfers.add(tx.getAmount());
                totalInflow = totalInflow.add(tx.getAmount());
            }
        }

        return Map.of(
                "transactionCount", txs.size(),
                "totalInflow", totalInflow,
                "totalOutflow", totalOutflow,
                "netFlow", totalInflow.subtract(totalOutflow),
                "withdrawalVolume", withdrawals,
                "depositVolume", deposits,
                "transferVolume", transfers
        );
    }

    private void updateCassette(int denom, int count) {
        cashCassetteRepository.findById(denom).ifPresent(c -> {
            c.setNoteCount(Math.min(c.getCapacity(), count));
            c.setUpdatedAt(Instant.now());
            cashCassetteRepository.save(c);
        });
    }

    private void setComponentFault(String componentId, String status, String faultCode) {
        componentHealthRepository.findById(componentId).ifPresent(c -> {
            c.setStatus(status);
            c.setFaultCode(faultCode);
            if ("Offline".equals(status)) c.setLatencyMs(999);
            c.setUpdatedAt(Instant.now());
            componentHealthRepository.save(c);
        });
    }

    private void pushNotification(String title, String message, String category, String severity) {
        Notification n = new Notification();
        n.setTitle(title);
        n.setMessage(message);
        n.setCategory(category);
        n.setSeverity(severity);
        notificationRepository.save(n);
    }
}
