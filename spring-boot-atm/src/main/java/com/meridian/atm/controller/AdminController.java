package com.meridian.atm.controller;

import com.meridian.atm.dto.AtmDtos.*;
import com.meridian.atm.entity.AdminRole;
import com.meridian.atm.entity.AtmConfig;
import com.meridian.atm.entity.BankAccount;
import com.meridian.atm.service.AdminService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.EnumSet;
import java.util.Map;

@RestController
@RequestMapping("/api/admin")
@Tag(name = "Admin RBAC", description = "Role-based ATM administration and maintenance history endpoints")
@SecurityRequirement(name = "bearerAuth")
public class AdminController {
    private final AdminService adminService;

    @Value("${atm.admin.passcode:}")
    private String adminPasscode;

    public AdminController(AdminService adminService) {
        this.adminService = adminService;
    }

    private boolean isAuthorized(String header) {
        if (adminPasscode == null || adminPasscode.isBlank()) return false;
        if (header == null || !header.startsWith("Bearer ")) return false;
        String provided = header.substring(7).trim();
        return MessageDigest.isEqual(
                provided.getBytes(StandardCharsets.UTF_8),
                adminPasscode.getBytes(StandardCharsets.UTF_8)
        );
    }

    private AdminRole parseRole(String roleHeader) {
        if (roleHeader == null || roleHeader.isBlank()) return AdminRole.SUPER_ADMIN;
        try {
            return AdminRole.valueOf(roleHeader.trim().toUpperCase());
        } catch (IllegalArgumentException ex) {
            return AdminRole.AUDITOR;
        }
    }

    @GetMapping("/overview")
    @Operation(summary = "Fetch admin overview, cardholder statuses, and maintenance logs")
    public ResponseEntity<?> overview(
            @RequestHeader(value = "Authorization", required = false) String auth,
            @RequestHeader(value = "X-Admin-Role", required = false) String roleHeader
    ) {
        if (!isAuthorized(auth)) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "Admin authorization required."));
        }
        return ResponseEntity.ok(adminService.getOverview(parseRole(roleHeader)));
    }

    @PostMapping("/users")
    @Operation(summary = "Provision a new demo cardholder account (SUPER_ADMIN only)")
    public ResponseEntity<?> createUser(
            @RequestHeader(value = "Authorization", required = false) String auth,
            @RequestHeader(value = "X-Admin-Role", required = false) String roleHeader,
            @Valid @RequestBody AdminCreateUserRequest req
    ) {
        if (!isAuthorized(auth)) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "Admin authorization required."));
        }
        AdminRole role = parseRole(roleHeader);
        if (role != AdminRole.SUPER_ADMIN) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN)
                    .body(Map.of("error", "Role " + role + " cannot provision cardholder accounts."));
        }
        BankAccount acc = adminService.createUser(req, role);
        return ResponseEntity.status(HttpStatus.CREATED).body(Map.of(
                "accountNumber", acc.getAccountNumber(),
                "cardNumber", acc.getCardNumber(),
                "fullName", acc.getUser().getFullName()
        ));
    }

    @PatchMapping("/accounts/{accountId}/lock")
    @Operation(summary = "Lock or unlock a cardholder account (SUPER_ADMIN only)")
    public ResponseEntity<?> toggleLock(
            @RequestHeader(value = "Authorization", required = false) String auth,
            @RequestHeader(value = "X-Admin-Role", required = false) String roleHeader,
            @PathVariable Long accountId,
            @RequestBody Map<String, Boolean> body
    ) {
        if (!isAuthorized(auth)) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "Admin authorization required."));
        }
        AdminRole role = parseRole(roleHeader);
        if (role != AdminRole.SUPER_ADMIN) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN)
                    .body(Map.of("error", "Role " + role + " cannot lock or unlock accounts."));
        }
        boolean locked = Boolean.TRUE.equals(body.get("locked"));
        adminService.setAccountLock(accountId, locked, role);
        return ResponseEntity.ok(Map.of("accountId", accountId, "isLocked", locked));
    }

    @PatchMapping("/atm-status")
    @Operation(summary = "Update ATM terminal availability or replenish cash (SUPER_ADMIN or TECHNICIAN)")
    public ResponseEntity<?> updateStatus(
            @RequestHeader(value = "Authorization", required = false) String auth,
            @RequestHeader(value = "X-Admin-Role", required = false) String roleHeader,
            @RequestBody AtmStatusUpdateRequest req
    ) {
        if (!isAuthorized(auth)) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "Admin authorization required."));
        }
        AdminRole role = parseRole(roleHeader);
        if (!EnumSet.of(AdminRole.SUPER_ADMIN, AdminRole.TECHNICIAN).contains(role)) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN)
                    .body(Map.of("error", "Role " + role + " is read-only for ATM hardware operations."));
        }
        AtmConfig cfg = adminService.updateAtmConfig(req, role);
        return ResponseEntity.ok(Map.of("atmConfig", cfg));
    }
}
