package com.meridian.atm.controller;

import com.meridian.atm.dto.AtmDtos.*;
import com.meridian.atm.service.SecurityAnalyticsService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
public class SecurityAnalyticsController {
    private final SecurityAnalyticsService service;

    public SecurityAnalyticsController(SecurityAnalyticsService service) {
        this.service = service;
    }

    @GetMapping("/api/security/overview")
    public SecurityOverviewDto securityOverview(@RequestParam(defaultValue = "ALL") String severity) {
        return service.getSecurityOverview(severity);
    }

    @DeleteMapping("/api/security/sessions/{sessionId}")
    public ResponseEntity<Map<String, Object>> revokeSession(@PathVariable String sessionId) {
        boolean removed = service.revokeSession(sessionId);
        if (!removed) return ResponseEntity.notFound().build();
        return ResponseEntity.ok(Map.of("terminated", true, "sessionId", sessionId));
    }

    @GetMapping("/api/analytics/overview")
    public AnalyticsOverviewDto analyticsOverview() {
        return service.getAnalyticsOverview();
    }
}
