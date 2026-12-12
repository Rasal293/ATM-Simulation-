package com.meridian.atm.config;

import io.swagger.v3.oas.annotations.OpenAPIDefinition;
import io.swagger.v3.oas.annotations.enums.SecuritySchemeType;
import io.swagger.v3.oas.annotations.info.Contact;
import io.swagger.v3.oas.annotations.info.Info;
import io.swagger.v3.oas.annotations.security.SecurityScheme;
import org.springframework.context.annotation.Configuration;

@Configuration
@OpenAPIDefinition(
    info = @Info(
        title = "ATM NEXUS X — Smart ATM Simulation API",
        version = "2.0.0",
        description = "Spring Boot 3 + MySQL REST API for Smart ATM banking simulation, 3D Digital Twin telemetry, educational failure scenarios, RBAC administration, and transaction insights.",
        contact = @Contact(name = "ATM NEXUS X Engineering")
    )
)
@SecurityScheme(
    name = "bearerAuth",
    type = SecuritySchemeType.HTTP,
    scheme = "bearer",
    bearerFormat = "OpaqueToken"
)
public class OpenApiConfig {
}
