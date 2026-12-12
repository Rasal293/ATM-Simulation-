-- Smart ATM Simulation System - MySQL Schema
CREATE DATABASE IF NOT EXISTS smart_atm_db;
USE smart_atm_db;

CREATE TABLE IF NOT EXISTS users (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    full_name VARCHAR(120) NOT NULL,
    email VARCHAR(160) NOT NULL UNIQUE,
    phone VARCHAR(40) NOT NULL,
    role VARCHAR(24) NOT NULL DEFAULT 'CUSTOMER',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS bank_accounts (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT NOT NULL,
    account_number VARCHAR(20) NOT NULL UNIQUE,
    card_number VARCHAR(20) NOT NULL UNIQUE,
    pin_hash VARCHAR(100) NOT NULL,
    balance DECIMAL(14, 2) NOT NULL DEFAULT 0.00,
    daily_limit DECIMAL(14, 2) NOT NULL DEFAULT 2500.00,
    daily_withdrawn DECIMAL(14, 2) NOT NULL DEFAULT 0.00,
    last_withdrawal_date DATE NULL,
    failed_attempts INT NOT NULL DEFAULT 0,
    is_locked BOOLEAN NOT NULL DEFAULT FALSE,
    locked_until TIMESTAMP NULL,
    card_tier VARCHAR(32) NOT NULL DEFAULT 'Platinum',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_account_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS transactions (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    tx_ref VARCHAR(40) NOT NULL UNIQUE,
    account_id BIGINT NOT NULL,
    target_account_number VARCHAR(20) NULL,
    type VARCHAR(32) NOT NULL,
    amount DECIMAL(14, 2) NOT NULL DEFAULT 0.00,
    balance_after DECIMAL(14, 2) NOT NULL,
    status VARCHAR(24) NOT NULL DEFAULT 'SUCCESS',
    description VARCHAR(255) NOT NULL,
    idempotency_key VARCHAR(80) NULL UNIQUE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_tx_account FOREIGN KEY (account_id) REFERENCES bank_accounts(id) ON DELETE CASCADE,
    INDEX idx_tx_account_created (account_id, created_at DESC)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS beneficiaries (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    owner_account_id BIGINT NOT NULL,
    beneficiary_name VARCHAR(120) NOT NULL,
    beneficiary_account_number VARCHAR(20) NOT NULL,
    bank_name VARCHAR(120) NOT NULL DEFAULT 'Meridian Trust Bank',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_ben_owner FOREIGN KEY (owner_account_id) REFERENCES bank_accounts(id) ON DELETE CASCADE,
    UNIQUE KEY uk_owner_beneficiary (owner_account_id, beneficiary_account_number)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS atm_sessions (
    token VARCHAR(96) PRIMARY KEY,
    account_id BIGINT NOT NULL,
    auth_method VARCHAR(24) NOT NULL DEFAULT 'CARD_PIN',
    expires_at BIGINT NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_session_account FOREIGN KEY (account_id) REFERENCES bank_accounts(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS atm_config (
    id BIGINT PRIMARY KEY,
    terminal_id VARCHAR(40) NOT NULL,
    branch_name VARCHAR(160) NOT NULL,
    status VARCHAR(24) NOT NULL DEFAULT 'ONLINE',
    active_scenario VARCHAR(40) NOT NULL DEFAULT 'NORMAL',
    cash_cassette_balance DECIMAL(14, 2) NOT NULL DEFAULT 94500.00,
    session_timeout_seconds INT NOT NULL DEFAULT 180
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS atm_component_health (
    component_id VARCHAR(48) PRIMARY KEY,
    status VARCHAR(24) NOT NULL DEFAULT 'Operational',
    temperature_c DOUBLE NOT NULL DEFAULT 36.5,
    voltage_v DOUBLE NOT NULL DEFAULT 24.0,
    latency_ms INT NOT NULL DEFAULT 12,
    fault_code VARCHAR(40) NULL,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS cash_cassettes (
    denomination INT PRIMARY KEY,
    note_count INT NOT NULL,
    capacity INT NOT NULL,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS security_events (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    event_type VARCHAR(48) NOT NULL,
    severity VARCHAR(24) NOT NULL DEFAULT 'INFO',
    card_masked VARCHAR(32) NULL,
    account_number VARCHAR(32) NULL,
    description VARCHAR(255) NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_security_created (created_at DESC)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS notifications (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    title VARCHAR(160) NOT NULL,
    message VARCHAR(300) NOT NULL,
    category VARCHAR(32) NOT NULL DEFAULT 'SYSTEM',
    severity VARCHAR(24) NOT NULL DEFAULT 'INFO',
    is_read BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_notif_read (is_read, id DESC)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS maintenance_history (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    action_type VARCHAR(48) NOT NULL,
    target VARCHAR(80) NOT NULL,
    actor_role VARCHAR(32) NOT NULL DEFAULT 'SUPER_ADMIN',
    details VARCHAR(300) NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;
