-- Sample MySQL Seed Data (PINs are BCrypt-hashed; plaintext demo PINs listed in README.md)
USE smart_atm_db;

INSERT INTO atm_config (id, terminal_id, branch_name, status, cash_cassette_balance, session_timeout_seconds)
VALUES (1, 'MTM-ATM-0428', 'Meridian Financial Plaza · Bay 04', 'ONLINE', 94500.00, 180)
ON DUPLICATE KEY UPDATE terminal_id = VALUES(terminal_id);

-- Note: DataSeeder.java automatically seeds BCrypt-hashed demo accounts,
-- beneficiaries, and sample ledger transactions on application startup if empty.
