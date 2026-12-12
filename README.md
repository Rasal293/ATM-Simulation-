# Smart ATM Simulation System (Java Spring Boot + MySQL + Three.js)

A full-stack banking simulation, interactive 3D ATM hardware explorer, Digital Twin, and security analytics platform built with **Java 17**, **Spring Boot 3.3**, **Spring Security (BCrypt)**, **Spring Data JPA**, **MySQL 8**, **Bootstrap 5**, and **Three.js**.

> **Simulation Notice:** All ATM sensors, thermal/voltage telemetry, cash cassette counts, security events, and banking balances are simulated for educational and demonstration purposes and are not connected to live banking infrastructure.

---

## 1. Project Folder Structure

```text
spring-boot-atm/
├── pom.xml
├── README.md
└── src/main/
    ├── java/com/meridian/atm/
    │   ├── SmartAtmApplication.java
    │   ├── config/
    │   │   ├── CorsConfig.java
    │   │   └── DataSeeder.java
    │   ├── controller/
    │   │   ├── AdminController.java
    │   │   ├── AtmController.java
    │   │   ├── AuthController.java
    │   │   ├── DigitalTwinController.java
    │   │   ├── SecurityAnalyticsController.java
    │   │   └── VoiceAssistantController.java
    │   ├── dto/
    │   │   └── AtmDtos.java
    │   ├── entity/
    │   │   ├── AtmConfig.java
    │   │   ├── AtmSession.java
    │   │   ├── AtmStatus.java
    │   │   ├── BankAccount.java
    │   │   ├── Beneficiary.java
    │   │   ├── CashCassette.java
    │   │   ├── ComponentHealth.java
    │   │   ├── Role.java
    │   │   ├── SecurityEvent.java
    │   │   ├── Transaction.java
    │   │   ├── TransactionStatus.java
    │   │   ├── TransactionType.java
    │   │   └── User.java
    │   ├── exception/
    │   │   ├── AtmExceptions.java
    │   │   └── GlobalExceptionHandler.java
    │   ├── repository/
    │   │   ├── AtmConfigRepository.java
    │   │   ├── AtmSessionRepository.java
    │   │   ├── BankAccountRepository.java
    │   │   ├── BeneficiaryRepository.java
    │   │   ├── CashCassetteRepository.java
    │   │   ├── ComponentHealthRepository.java
    │   │   ├── SecurityEventRepository.java
    │   │   ├── TransactionRepository.java
    │   │   └── UserRepository.java
    │   ├── security/
    │   │   ├── AtmPrincipal.java
    │   │   ├── SecurityConfig.java
    │   │   └── SessionAuthFilter.java
    │   └── service/
    │       ├── AdminService.java
    │       ├── AtmService.java
    │       ├── AuthService.java
    │       ├── DigitalTwinService.java
    │       └── SecurityAnalyticsService.java
    └── resources/
        ├── application.properties
        ├── schema.sql
        ├── data.sql
        └── static/
            ├── index.html
            ├── css/atm.css
            └── js/atm.js
```

---

## 2. Installation & MySQL Setup

1. Install **Java 17+**, **Maven 3.9+**, and **MySQL 8.0+**.
2. Create the database schema (9 tables including `atm_component_health`, `cash_cassettes`, and `security_events`):
   ```bash
   mysql -u root -p < src/main/resources/schema.sql
   ```
3. Configure MySQL and optional Gemini Assistant credentials via environment variables:
   ```bash
   export ATM_DB_URL="jdbc:mysql://localhost:3306/smart_atm_db?useSSL=false&allowPublicKeyRetrieval=true&serverTimezone=UTC"
   export ATM_DB_USER="root"
   export ATM_DB_PASSWORD="your_mysql_password"
   export ADMIN_PASSCODE="your_admin_passcode"
   export GEMINI_API_KEY="your_gemini_api_key"
   ```

---

## 3. Running the Java Spring Boot Application

```bash
cd spring-boot-atm
mvn clean spring-boot:run
```

Open your browser to: `http://localhost:8080`

On first startup, `DataSeeder.java` automatically populates BCrypt-hashed fictional demo accounts, saved beneficiaries, historical ledger entries, all 17 simulated ATM component health sensors, 4 denomination cash cassettes (`₹100`, `₹50`, `₹20`, `₹10`), and an initial `TERMINAL_BOOT` security event.

---

## 4. Sample Demo ATM Login Credentials

| Account Holder | Card Number | Account Number | Demo PIN | Balance | Daily Limit |
| :--- | :--- | :--- | :--- | :--- | :--- |
| Aarav Mehta | `4532 8810 4421 9012` | `100045009012` | `1234` | `₹18,450.00` | `₹2,500.00` |
| Elena Vance | `4532 8810 4421 3308` | `100045003308` | `4321` | `₹9,240.50` | `₹2,000.00` |
| Marcus Chen | `4532 8810 4421 7755` | `100045007755` | `2580` | `₹42,800.00` | `₹5,000.00` |
| Sophia Brooks | `4532 8810 4421 6190` | `100045006190` | `9999` | `₹1,620.00` | `₹1,000.00` |

> **Security Note:** All PINs are stored exclusively as salted BCrypt hashes (`BCryptPasswordEncoder`) in MySQL.

---

## 5. REST API Reference & Advanced Features

### Core Banking Endpoints
- `POST /api/auth/login` & `POST /api/auth/logout` — Card/PIN & NFC auth with 3-strike account lockout (`423 Locked`) and fault-aware hardware checks.
- `GET /api/atm/status` & `GET /api/atm/account` — Public terminal status, cassette inventory, component health, and account balances.
- `POST /api/atm/withdraw` — Atomic cash withdrawal with exact denomination cassette solver (`₹100/₹50/₹20/₹10`), idempotency keys, and QR receipt.
- `POST /api/atm/deposit` & `POST /api/atm/transfer` — Atomic deposits and transfers with anomaly detection logging.
- `GET /api/atm/transactions` & `GET /api/atm/transactions/{txRef}/receipt` — Filterable mini statement and QR receipt verification.

### Digital Twin, Maintenance, Security & AI Assistant Endpoints
- `GET /api/twin/overview` — Simulated thermal, voltage, network signal, and 17-component telemetry.
- `PATCH /api/twin/components/{id}` & `POST /api/twin/restore-all` — Fault simulation (`Operational` / `Warning` / `Offline`) affecting live banking operations.
- `PATCH /api/twin/cassettes` — Denomination-level cassette note inventory simulator.
- `GET /api/security/overview` & `DELETE /api/security/sessions/{sessionId}` — Security audit events, failed PIN alerts, and active session revocation.
- `GET /api/analytics/overview` — Transaction volume, success rates, daily series, and operation mix.
- `POST /api/assistant/command` — Multilingual AI voice/text assistant proxy using server-side `GEMINI_API_KEY`.

### Scenarios, Smart Insights, Notifications, RBAC & OpenAPI Docs
- `POST /api/scenarios/apply` — Trigger 1 of 6 educational scenarios (`NORMAL`, `LOW_CASH`, `PRINTER_UNAVAILABLE`, `NETWORK_UNAVAILABLE`, `DISPENSER_UNAVAILABLE`, `MAINTENANCE_MODE`).
- `GET /api/insights/overview` — Spending category summaries, inflow/outflow analysis, and financial highlights.
- `GET /api/notifications`, `PATCH /api/notifications/{id}/read`, `POST /api/notifications/read-all` — Persisted smart notification feed.
- `GET /api/admin/overview`, `POST /api/admin/users`, `PATCH /api/admin/atm-status` — Enforces demo RBAC (`SUPER_ADMIN`, `TECHNICIAN`, `AUDITOR`) via `X-Admin-Role`.
- **Swagger UI / OpenAPI 3:** Available at `http://localhost:8080/swagger-ui.html` (powered by `springdoc-openapi-starter-webmvc-ui`).

---

## 6. Running Automated JUnit 5 Tests

```bash
cd spring-boot-atm
mvn test
```

Includes unit and MockMvc integration tests in `src/test/java/com/meridian/atm/`:
- `AtmServiceTest` — Denomination note-mix solver, daily withdrawal limit enforcement, and atomic account transfers.
- `AuthServiceTest` — BCrypt PIN verification, 3-strike account lockout, and hardware offline interlocks.
- `AtmIntegrationTest` — MockMvc verification of RBAC `403 Forbidden` guards, scenario activation, and notifications.

