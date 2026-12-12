package com.meridian.atm.controller;

import com.meridian.atm.dto.AtmDtos.*;
import com.meridian.atm.security.AtmPrincipal;
import com.meridian.atm.service.AuthService;
import jakarta.validation.Valid;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/auth")
public class AuthController {
    private final AuthService authService;

    public AuthController(AuthService authService) {
        this.authService = authService;
    }

    @PostMapping("/login")
    public LoginResponse login(@Valid @RequestBody LoginRequest request) {
        return authService.login(request);
    }

    @PostMapping("/logout")
    public Map<String, String> logout(@AuthenticationPrincipal AtmPrincipal principal) {
        authService.logout(principal.sessionToken());
        return Map.of("message", "ATM session closed securely.");
    }

    @PostMapping("/session/ping")
    public Map<String, Long> ping(@AuthenticationPrincipal AtmPrincipal principal) {
        return Map.of("expiresAt", principal.expiresAt());
    }
}
