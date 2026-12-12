package com.meridian.atm.controller;

import com.meridian.atm.service.InsightsScenarioService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api")
@Tag(name = "Scenarios, Insights & Notifications", description = "Educational ATM failure scenarios, smart insights, and persisted notification center")
public class InsightsScenarioController {
    private final InsightsScenarioService service;

    public InsightsScenarioController(InsightsScenarioService service) {
        this.service = service;
    }

    @GetMapping("/notifications")
    @Operation(summary = "List smart ATM notifications and unread count")
    public ResponseEntity<Map<String, Object>> listNotifications() {
        return ResponseEntity.ok(service.getNotifications());
    }

    @PatchMapping("/notifications/{id}/read")
    @Operation(summary = "Mark a single notification as read")
    public ResponseEntity<Map<String, Object>> markRead(@PathVariable Long id) {
        service.markNotificationRead(id);
        return ResponseEntity.ok(Map.of("id", id, "isRead", true));
    }

    @PostMapping("/notifications/read-all")
    @Operation(summary = "Mark all notifications as read")
    public ResponseEntity<Map<String, Object>> markAllRead() {
        service.markAllNotificationsRead();
        return ResponseEntity.ok(Map.of("updated", true));
    }

    @PostMapping("/scenarios/apply")
    @Operation(summary = "Activate 1 of 6 educational ATM simulation scenarios")
    public ResponseEntity<Map<String, Object>> applyScenario(@RequestBody Map<String, String> body) {
        return ResponseEntity.ok(service.applyScenario(body.get("scenario")));
    }

    @GetMapping("/insights/overview")
    @Operation(summary = "Compute smart transaction inflow/outflow insights")
    public ResponseEntity<Map<String, Object>> insightsOverview() {
        return ResponseEntity.ok(service.getInsightsOverview());
    }
}
