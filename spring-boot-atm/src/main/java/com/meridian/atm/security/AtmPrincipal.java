package com.meridian.atm.security;

public record AtmPrincipal(
    Long accountId,
    String sessionToken,
    String authMethod,
    long expiresAt
) {}
