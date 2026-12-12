import express, { Request, Response, NextFunction } from 'express';
import { DatabaseSync } from 'node:sqlite';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import QRCode from 'qrcode';
import http from 'node:http';
import { WebSocketServer, WebSocket } from 'ws';
import dotenv from 'dotenv';
import { GoogleGenAI, Type } from '@google/genai';
import { createServer as createViteServer } from 'vite';

dotenv.config();

const PORT = 3000;
const DB_PATH = path.resolve(process.cwd(), 'atm_simulation.db');
const JAVA_SOURCE_ROOT = path.resolve(process.cwd(), 'spring-boot-atm');
const DEFAULT_SESSION_TIMEOUT_SEC = 180;
const ADMIN_SESSION_TTL_MS = 1000 * 60 * 60 * 4; // 4 hours

const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

let wss: WebSocketServer | null = null;

function broadcastWs(
  type:
    | 'CONNECTED'
    | 'TRANSACTION_COMMITTED'
    | 'AGENT_STEP_UPDATED'
    | 'OFFLINE_RECONCILED'
    | 'LEDGER_VERIFIED'
    | 'LEDGER_TAMPERED'
    | 'LEDGER_RESTORED'
    | 'IDENTITY_CONSENT_UPDATED'
    | 'SIMULATION_COMPLETED'
    | 'SECURITY_ALERT',
  payload: Record<string, unknown> = {}
) {
  if (!wss) return;
  const frame = JSON.stringify({
    type,
    timestamp: new Date().toISOString(),
    payload,
  });
  for (const client of wss.clients) {
    if (client.readyState === WebSocket.OPEN) {
      client.send(frame);
    }
  }
}

function initSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      phone TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'CUSTOMER',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS bank_accounts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      account_number TEXT NOT NULL UNIQUE,
      card_number TEXT NOT NULL UNIQUE,
      pin_hash TEXT NOT NULL,
      balance REAL NOT NULL DEFAULT 0,
      daily_limit REAL NOT NULL DEFAULT 2500,
      daily_withdrawn REAL NOT NULL DEFAULT 0,
      last_withdrawal_date TEXT,
      failed_attempts INTEGER NOT NULL DEFAULT 0,
      is_locked INTEGER NOT NULL DEFAULT 0,
      locked_until TEXT,
      card_tier TEXT NOT NULL DEFAULT 'Platinum',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tx_ref TEXT NOT NULL UNIQUE,
      account_id INTEGER NOT NULL REFERENCES bank_accounts(id) ON DELETE CASCADE,
      target_account_number TEXT,
      type TEXT NOT NULL,
      amount REAL NOT NULL DEFAULT 0,
      balance_after REAL NOT NULL,
      status TEXT NOT NULL DEFAULT 'SUCCESS',
      description TEXT NOT NULL,
      idempotency_key TEXT UNIQUE,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS beneficiaries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      owner_account_id INTEGER NOT NULL REFERENCES bank_accounts(id) ON DELETE CASCADE,
      beneficiary_name TEXT NOT NULL,
      beneficiary_account_number TEXT NOT NULL,
      bank_name TEXT NOT NULL DEFAULT 'Meridian Trust Bank',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(owner_account_id, beneficiary_account_number)
    );

    CREATE TABLE IF NOT EXISTS atm_sessions (
      token TEXT PRIMARY KEY,
      account_id INTEGER NOT NULL REFERENCES bank_accounts(id) ON DELETE CASCADE,
      auth_method TEXT NOT NULL DEFAULT 'CARD_PIN',
      expires_at INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS atm_config (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      terminal_id TEXT NOT NULL,
      branch_name TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'ONLINE',
      cash_cassette_balance REAL NOT NULL DEFAULT 85000,
      session_timeout_seconds INTEGER NOT NULL DEFAULT 180
    );

    CREATE TABLE IF NOT EXISTS admin_credentials (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      passcode_hash TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS admin_sessions (
      token TEXT PRIMARY KEY,
      expires_at INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS atm_component_health (
      component_id TEXT PRIMARY KEY,
      status TEXT NOT NULL DEFAULT 'Operational',
      temperature_c REAL NOT NULL DEFAULT 36.5,
      voltage_v REAL NOT NULL DEFAULT 24.0,
      latency_ms INTEGER NOT NULL DEFAULT 12,
      fault_code TEXT,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS cash_cassettes (
      denomination INTEGER PRIMARY KEY,
      note_count INTEGER NOT NULL,
      capacity INTEGER NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS security_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      event_type TEXT NOT NULL,
      severity TEXT NOT NULL DEFAULT 'INFO',
      card_masked TEXT,
      account_number TEXT,
      description TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'SYSTEM',
      severity TEXT NOT NULL DEFAULT 'INFO',
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS maintenance_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      action_type TEXT NOT NULL,
      target TEXT NOT NULL,
      actor_role TEXT NOT NULL DEFAULT 'SYSTEM',
      details TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS agent_workflows (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      workflow_ref TEXT NOT NULL UNIQUE,
      account_id INTEGER REFERENCES bank_accounts(id) ON DELETE SET NULL,
      holder_name TEXT NOT NULL,
      prompt TEXT NOT NULL,
      ai_summary TEXT NOT NULL,
      risk_assessment TEXT NOT NULL DEFAULT 'LOW',
      status TEXT NOT NULL DEFAULT 'PROPOSED',
      steps_json TEXT NOT NULL,
      validation_errors_json TEXT NOT NULL DEFAULT '[]',
      confirmed_by_customer INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      executed_at TEXT
    );

    CREATE TABLE IF NOT EXISTS offline_queue_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      queue_ref TEXT NOT NULL UNIQUE,
      idempotency_key TEXT NOT NULL,
      account_id INTEGER NOT NULL REFERENCES bank_accounts(id) ON DELETE CASCADE,
      operation_type TEXT NOT NULL,
      amount REAL NOT NULL DEFAULT 0,
      target_account_number TEXT,
      note TEXT,
      status TEXT NOT NULL DEFAULT 'PENDING',
      conflict_reason TEXT,
      settled_tx_ref TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      reconciled_at TEXT
    );

    CREATE TABLE IF NOT EXISTS identity_consents (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      consent_ref TEXT NOT NULL UNIQUE,
      account_id INTEGER NOT NULL REFERENCES bank_accounts(id) ON DELETE CASCADE,
      verifier_name TEXT NOT NULL,
      purpose TEXT NOT NULL,
      disclosed_predicates_json TEXT NOT NULL,
      hidden_attributes_json TEXT NOT NULL,
      payload_preview TEXT NOT NULL,
      proof_hmac TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'VERIFIED',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      revoked_at TEXT
    );

    CREATE TABLE IF NOT EXISTS tamper_ledger_blocks (
      block_index INTEGER PRIMARY KEY,
      tx_ref TEXT NOT NULL,
      account_id INTEGER NOT NULL,
      tx_type TEXT NOT NULL,
      amount REAL NOT NULL,
      balance_after REAL NOT NULL,
      payload_summary TEXT NOT NULL,
      snapshot_amount REAL NOT NULL,
      snapshot_payload TEXT NOT NULL,
      prev_hash TEXT NOT NULL,
      block_hash TEXT NOT NULL,
      is_tampered INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ledger_audit_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      action TEXT NOT NULL,
      valid INTEGER NOT NULL,
      broken_block INTEGER,
      details TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS simulation_lab_runs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      run_ref TEXT NOT NULL UNIQUE,
      label TEXT NOT NULL,
      params_json TEXT NOT NULL,
      metrics_json TEXT NOT NULL,
      timeline_json TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_tx_acc_created ON transactions(account_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_sec_created ON security_events(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_notif_read ON notifications(is_read, id DESC);
    CREATE INDEX IF NOT EXISTS idx_offline_acc ON offline_queue_records(account_id, id DESC);
  `);

  const cfgCols = db.prepare('PRAGMA table_info(atm_config)').all() as Array<{ name: string }>;
  if (!cfgCols.some((c) => c.name === 'active_scenario')) {
    db.exec("ALTER TABLE atm_config ADD COLUMN active_scenario TEXT NOT NULL DEFAULT 'NORMAL';");
  }
  const admCols = db.prepare('PRAGMA table_info(admin_sessions)').all() as Array<{ name: string }>;
  if (!admCols.some((c) => c.name === 'role')) {
    db.exec("ALTER TABLE admin_sessions ADD COLUMN role TEXT NOT NULL DEFAULT 'SUPER_ADMIN';");
  }
}

const ALL_COMPONENT_DEFAULTS: Array<{
  id: string;
  temp: number;
  voltage: number;
  latency: number;
}> = [
  { id: 'display_screen', temp: 38.4, voltage: 12.0, latency: 8 },
  { id: 'card_reader', temp: 34.2, voltage: 24.0, latency: 14 },
  { id: 'numeric_keypad', temp: 31.8, voltage: 5.0, latency: 4 },
  { id: 'cash_dispenser', temp: 36.7, voltage: 24.0, latency: 28 },
  { id: 'cash_deposit_slot', temp: 37.1, voltage: 24.0, latency: 32 },
  { id: 'receipt_printer', temp: 41.2, voltage: 24.0, latency: 19 },
  { id: 'speaker', temp: 32.0, voltage: 12.0, latency: 6 },
  { id: 'nfc_reader', temp: 33.5, voltage: 5.0, latency: 11 },
  { id: 'security_camera', temp: 39.0, voltage: 12.0, latency: 16 },
  { id: 'fingerprint_scanner', temp: 32.4, voltage: 5.0, latency: 18 },
  { id: 'emergency_button', temp: 29.8, voltage: 12.0, latency: 2 },
  { id: 'atm_cabinet', temp: 27.5, voltage: 24.0, latency: 3 },
  { id: 'power_supply', temp: 44.6, voltage: 230.0, latency: 5 },
  { id: 'internal_controller', temp: 48.2, voltage: 12.0, latency: 7 },
  { id: 'network_module', temp: 42.1, voltage: 12.0, latency: 24 },
  { id: 'cash_cassettes', temp: 29.4, voltage: 24.0, latency: 15 },
  { id: 'sensors', temp: 33.1, voltage: 5.0, latency: 3 },
];

function seedInitialData() {
  const existingConfig = db.prepare('SELECT id FROM atm_config WHERE id = 1').get();
  if (!existingConfig) {
    db.prepare(`
      INSERT INTO atm_config (id, terminal_id, branch_name, status, cash_cassette_balance, session_timeout_seconds)
      VALUES (1, 'MTM-ATM-0428', 'Meridian Financial Plaza · Bay 04', 'ONLINE', 94500.00, ?)
    `).run(DEFAULT_SESSION_TIMEOUT_SEC);
  }

  // Seed all 17 digital twin component telemetry rows idempotently
  const insertHealth = db.prepare(`
    INSERT OR IGNORE INTO atm_component_health (component_id, status, temperature_c, voltage_v, latency_ms, fault_code)
    VALUES (?, 'Operational', ?, ?, ?, NULL)
  `);
  for (const comp of ALL_COMPONENT_DEFAULTS) {
    insertHealth.run(comp.id, comp.temp, comp.voltage, comp.latency);
  }

  // Seed cash cassettes idempotently (₹40,000 + ₹25,000 + ₹22,000 + ₹7,500 = ₹94,500)
  const cassetteCount = (db.prepare('SELECT COUNT(*) as cnt FROM cash_cassettes').get() as { cnt: number }).cnt;
  if (cassetteCount === 0) {
    const insertCass = db.prepare(
      'INSERT INTO cash_cassettes (denomination, note_count, capacity) VALUES (?, ?, ?)'
    );
    insertCass.run(100, 400, 1000);
    insertCass.run(50, 500, 1000);
    insertCass.run(20, 1100, 2000);
    insertCass.run(10, 750, 2000);
  }

  // Seed baseline security event, notification & maintenance record if empty
  const secCount = (db.prepare('SELECT COUNT(*) as cnt FROM security_events').get() as { cnt: number }).cnt;
  if (secCount === 0) {
    db.prepare(`
      INSERT INTO security_events (event_type, severity, card_masked, account_number, description)
      VALUES ('TERMINAL_BOOT', 'INFO', NULL, NULL, 'Simulated Smart ATM telemetry & security monitor initialized.')
    `).run();
  }

  const notifCount = (db.prepare('SELECT COUNT(*) as cnt FROM notifications').get() as { cnt: number }).cnt;
  if (notifCount === 0) {
    db.prepare(`
      INSERT INTO notifications (title, message, category, severity, is_read)
      VALUES ('ATM NEXUS X Online', 'Simulated terminal MTM-ATM-0428 initialized with ₹94,500 vault inventory and 17 healthy hardware modules.', 'SYSTEM', 'INFO', 0)
    `).run();
  }

  const maintCount = (db.prepare('SELECT COUNT(*) as cnt FROM maintenance_history').get() as { cnt: number }).cnt;
  if (maintCount === 0) {
    db.prepare(`
      INSERT INTO maintenance_history (action_type, target, actor_role, details)
      VALUES ('SYSTEM_INIT', 'MTM-ATM-0428', 'SYSTEM', 'Baseline diagnostic self-test passed across all 17 ATM subsystems.')
    `).run();
  }

  const userCount = db.prepare('SELECT COUNT(*) as cnt FROM users').get() as { cnt: number };
  if (userCount.cnt > 0) return;

  const insertUser = db.prepare(
    'INSERT INTO users (full_name, email, phone, role) VALUES (?, ?, ?, ?)'
  );
  const insertAccount = db.prepare(`
    INSERT INTO bank_accounts (
      user_id, account_number, card_number, pin_hash, balance, daily_limit,
      daily_withdrawn, last_withdrawal_date, failed_attempts, is_locked, card_tier
    ) VALUES (?, ?, ?, ?, ?, ?, ?, date('now'), 0, 0, ?)
  `);

  const demoSeed = [
    {
      name: 'Aarav Mehta',
      email: 'aarav.mehta@meridiantrust.demo',
      phone: '+1 (415) 555-0142',
      role: 'CUSTOMER',
      accountNumber: '100045009012',
      cardNumber: '4532881044219012',
      pin: '1234',
      balance: 18450.0,
      dailyLimit: 2500.0,
      dailyWithdrawn: 200.0,
      tier: 'Platinum',
    },
    {
      name: 'Elena Vance',
      email: 'elena.vance@meridiantrust.demo',
      phone: '+1 (415) 555-0188',
      role: 'CUSTOMER',
      accountNumber: '100045003308',
      cardNumber: '4532881044213308',
      pin: '4321',
      balance: 9240.5,
      dailyLimit: 2000.0,
      dailyWithdrawn: 0.0,
      tier: 'Classic',
    },
    {
      name: 'Marcus Chen',
      email: 'marcus.chen@meridiantrust.demo',
      phone: '+1 (415) 555-0194',
      role: 'CUSTOMER',
      accountNumber: '100045007755',
      cardNumber: '4532881044217755',
      pin: '2580',
      balance: 42800.0,
      dailyLimit: 5000.0,
      dailyWithdrawn: 500.0,
      tier: 'Corporate',
    },
    {
      name: 'Sophia Brooks',
      email: 'sophia.brooks@meridiantrust.demo',
      phone: '+1 (415) 555-0167',
      role: 'CUSTOMER',
      accountNumber: '100045006190',
      cardNumber: '4532881044216190',
      pin: '9999',
      balance: 1620.0,
      dailyLimit: 1000.0,
      dailyWithdrawn: 0.0,
      tier: 'Classic',
    },
  ];

  const accountIds: Record<string, number> = {};
  for (const item of demoSeed) {
    const uRes = insertUser.run(item.name, item.email, item.phone, item.role);
    const pinHash = bcrypt.hashSync(item.pin, 10);
    const aRes = insertAccount.run(
      Number(uRes.lastInsertRowid),
      item.accountNumber,
      item.cardNumber,
      pinHash,
      item.balance,
      item.dailyLimit,
      item.dailyWithdrawn,
      item.tier
    );
    accountIds[item.accountNumber] = Number(aRes.lastInsertRowid);
  }

  const insertBeneficiary = db.prepare(`
    INSERT INTO beneficiaries (owner_account_id, beneficiary_name, beneficiary_account_number, bank_name)
    VALUES (?, ?, ?, ?)
  `);
  insertBeneficiary.run(accountIds['100045009012'], 'Elena Vance', '100045003308', 'Meridian Trust Bank');
  insertBeneficiary.run(accountIds['100045009012'], 'Marcus Chen', '100045007755', 'Meridian Trust Bank');
  insertBeneficiary.run(accountIds['100045003308'], 'Aarav Mehta', '100045009012', 'Meridian Trust Bank');

  const insertTx = db.prepare(`
    INSERT INTO transactions (tx_ref, account_id, target_account_number, type, amount, balance_after, status, description, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now', ?))
  `);

  const aaravId = accountIds['100045009012'];
  insertTx.run('TXN-849201', aaravId, null, 'DEPOSIT', 2400.0, 19250.0, 'SUCCESS', 'Cash Deposit · Terminal MTM-ATM-0428', '-4 days');
  insertTx.run('TXN-849244', aaravId, null, 'WITHDRAWAL', 200.0, 19050.0, 'SUCCESS', 'Cash Withdrawal · Financial Plaza', '-3 days');
  insertTx.run('TXN-849310', aaravId, '100045003308', 'TRANSFER_OUT', 450.0, 18600.0, 'SUCCESS', 'Transfer to Elena Vance (1000****3308)', '-2 days');
  insertTx.run('TXN-849389', aaravId, null, 'BALANCE_ENQUIRY', 0.0, 18600.0, 'SUCCESS', 'Balance Enquiry · Terminal MTM-ATM-0428', '-1 days');
  insertTx.run('TXN-849412', aaravId, null, 'WITHDRAWAL', 150.0, 18450.0, 'SUCCESS', 'Fast Cash Withdrawal · ₹150', '-6 hours');

  const elenaId = accountIds['100045003308'];
  insertTx.run('TXN-849311', elenaId, '100045009012', 'TRANSFER_IN', 450.0, 9240.5, 'SUCCESS', 'Transfer from Aarav Mehta (1000****9012)', '-2 days');

  // Seed Tamper-Evident Ledger Blocks from seeded transactions
  const ledgerCnt = (db.prepare('SELECT COUNT(*) as cnt FROM tamper_ledger_blocks').get() as { cnt: number }).cnt;
  if (ledgerCnt === 0) {
    const genesisHash = computeBlockHash(0, 'GENESIS', 0, 'GENESIS_ANCHOR', 0, 0, 'ATM NEXUS X Tamper-Evident Root Anchor', '0'.repeat(64), '2026-01-01T00:00:00Z');
    db.prepare(`
      INSERT INTO tamper_ledger_blocks (
        block_index, tx_ref, account_id, tx_type, amount, balance_after, payload_summary,
        snapshot_amount, snapshot_payload, prev_hash, block_hash, is_tampered, created_at
      ) VALUES (0, 'GENESIS', 0, 'GENESIS_ANCHOR', 0, 0, ?, 0, ?, ?, ?, 0, '2026-01-01T00:00:00Z')
    `).run('ATM NEXUS X Tamper-Evident Root Anchor', 'ATM NEXUS X Tamper-Evident Root Anchor', '0'.repeat(64), genesisHash);

    const txRows = db.prepare('SELECT tx_ref, account_id, type, amount, balance_after, description, created_at FROM transactions ORDER BY id ASC').all() as Array<{
      tx_ref: string;
      account_id: number;
      type: string;
      amount: number;
      balance_after: number;
      description: string;
      created_at: string;
    }>;
    for (const row of txRows) {
      appendLedgerBlock(row.tx_ref, row.account_id, row.type, row.amount, row.balance_after, row.description, row.created_at);
    }

    db.prepare(`
      INSERT INTO ledger_audit_history (action, valid, broken_block, details)
      VALUES ('VERIFY_CHAIN', 1, NULL, 'Initial genesis + seeded ledger hash chain verified cleanly.')
    `).run();
  }

  // Seed initial Privacy Identity selective-disclosure consent
  const consentCnt = (db.prepare('SELECT COUNT(*) as cnt FROM identity_consents').get() as { cnt: number }).cnt;
  if (consentCnt === 0) {
    const predicates = [
      {
        predicateId: 'AGE_OVER_18',
        claim: 'Account Holder Age >= 18 Years',
        satisfied: true,
        proofDigest: crypto.createHash('sha256').update(`AGE_OVER_18:${aaravId}:meridian-zk-seed`).digest('hex').slice(0, 20),
      },
      {
        predicateId: 'KYC_VERIFIED',
        claim: 'Bank Tier-1 KYC Verified',
        satisfied: true,
        proofDigest: crypto.createHash('sha256').update(`KYC_VERIFIED:${aaravId}:meridian-zk-seed`).digest('hex').slice(0, 20),
      },
    ];
    const preview = JSON.stringify({
      credentialType: 'MeridianSelectiveDisclosureVC',
      subjectRef: 'DID:MERIDIAN:ACC-9012',
      disclosedPredicates: predicates,
      withheldFields: ['fullAccountNumber', 'exactBalance', 'phone', 'email', 'pinHash'],
    });
    const hmac = crypto.createHmac('sha256', 'meridian-identity-demo-hmac').update(preview).digest('hex');
    db.prepare(`
      INSERT INTO identity_consents (
        consent_ref, account_id, verifier_name, purpose, disclosed_predicates_json,
        hidden_attributes_json, payload_preview, proof_hmac, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'VERIFIED')
    `).run(
      'CONSENT-9012-AIRPORT',
      aaravId,
      'Horizon Transit Lounge Gate',
      'Selective eligibility check without sharing bank balance or card digits',
      JSON.stringify(predicates),
      JSON.stringify(['Exact Account Balance', '16-Digit Card Number', 'Phone & Email', 'PIN Hash']),
      preview,
      hmac
    );
  }

  // Seed baseline Simulation Lab run for immediate comparison
  const labCnt = (db.prepare('SELECT COUNT(*) as cnt FROM simulation_lab_runs').get() as { cnt: number }).cnt;
  if (labCnt === 0) {
    const baselineParams = {
      label: 'Baseline Branch Peak (120 Tx)',
      txBurstCount: 120,
      networkLatencyMs: 38,
      failureRatePct: 2,
      initialVaultCash: 94500,
      dailyWithdrawalLimit: 2500,
      withdrawalRatioPct: 70,
    };
    const simResult = runDeterministicScenarioSimulation(baselineParams);
    db.prepare(`
      INSERT INTO simulation_lab_runs (run_ref, label, params_json, metrics_json, timeline_json)
      VALUES (?, ?, ?, ?, ?)
    `).run(
      'LAB-BASELINE-01',
      baselineParams.label,
      JSON.stringify(baselineParams),
      JSON.stringify(simResult.metrics),
      JSON.stringify(simResult.timeline)
    );
  }
}

initSchema();
seedInitialData();

function computeBlockHash(
  blockIndex: number,
  txRef: string,
  accountId: number,
  txType: string,
  amount: number,
  balanceAfter: number,
  payloadSummary: string,
  prevHash: string,
  createdAt: string
): string {
  const canonical = `${blockIndex}|${txRef}|${accountId}|${txType}|${Number(amount).toFixed(2)}|${Number(balanceAfter).toFixed(2)}|${payloadSummary}|${prevHash}|${createdAt}`;
  return crypto.createHash('sha256').update(canonical).digest('hex');
}

function appendLedgerBlock(
  txRef: string,
  accountId: number,
  txType: string,
  amount: number,
  balanceAfter: number,
  payloadSummary: string,
  createdAt?: string
) {
  const last = db
    .prepare('SELECT block_index, block_hash FROM tamper_ledger_blocks ORDER BY block_index DESC LIMIT 1')
    .get() as { block_index: number; block_hash: string } | undefined;

  const nextIndex = last ? last.block_index + 1 : 0;
  const prevHash = last ? last.block_hash : '0'.repeat(64);
  const ts = createdAt || new Date().toISOString();
  const amt = Number(amount.toFixed(2));
  const bal = Number(balanceAfter.toFixed(2));
  const blockHash = computeBlockHash(nextIndex, txRef, accountId, txType, amt, bal, payloadSummary, prevHash, ts);

  db.prepare(`
    INSERT INTO tamper_ledger_blocks (
      block_index, tx_ref, account_id, tx_type, amount, balance_after, payload_summary,
      snapshot_amount, snapshot_payload, prev_hash, block_hash, is_tampered, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
  `).run(nextIndex, txRef, accountId, txType, amt, bal, payloadSummary, amt, payloadSummary, prevHash, blockHash, ts);
}

function verifyLedgerChain() {
  const blocks = db
    .prepare('SELECT * FROM tamper_ledger_blocks ORDER BY block_index ASC')
    .all() as Array<{
    block_index: number;
    tx_ref: string;
    account_id: number;
    tx_type: string;
    amount: number;
    balance_after: number;
    payload_summary: string;
    prev_hash: string;
    block_hash: string;
    is_tampered: number;
    created_at: string;
  }>;

  let expectedPrev = '0'.repeat(64);
  for (const blk of blocks) {
    if (blk.prev_hash !== expectedPrev) {
      return {
        valid: false,
        checkedBlocks: blocks.length,
        brokenAtBlock: blk.block_index,
        reason: `Block #${blk.block_index} prev_hash mismatch (broken chain link from predecessor).`,
        verifiedAt: new Date().toISOString(),
      };
    }
    const recomputed = computeBlockHash(
      blk.block_index,
      blk.tx_ref,
      blk.account_id,
      blk.tx_type,
      blk.amount,
      blk.balance_after,
      blk.payload_summary,
      blk.prev_hash,
      blk.created_at
    );
    if (recomputed !== blk.block_hash) {
      return {
        valid: false,
        checkedBlocks: blocks.length,
        brokenAtBlock: blk.block_index,
        reason: `Block #${blk.block_index} (${blk.tx_ref}) SHA-256 payload digest mismatch — record altered after commit.`,
        verifiedAt: new Date().toISOString(),
      };
    }
    expectedPrev = blk.block_hash;
  }

  return {
    valid: true,
    checkedBlocks: blocks.length,
    brokenAtBlock: null,
    reason: `All ${blocks.length} hash-linked blocks verified cleanly with intact SHA-256 chain.`,
    verifiedAt: new Date().toISOString(),
  };
}

function runDeterministicScenarioSimulation(params: {
  label: string;
  txBurstCount: number;
  networkLatencyMs: number;
  failureRatePct: number;
  initialVaultCash: number;
  dailyWithdrawalLimit: number;
  withdrawalRatioPct: number;
}) {
  const n = Math.max(10, Math.min(500, Math.round(params.txBurstCount)));
  let vault = Math.max(0, Number(params.initialVaultCash));
  let seed = 1337 + n * 17 + Math.round(params.networkLatencyMs * 3) + Math.round(params.failureRatePct * 11);
  const nextRand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  let successCount = 0;
  let rejectCount = 0;
  let anomaliesDetected = 0;
  let depletedAt: number | null = null;
  const latencies: number[] = [];
  const timeline: Array<{
    step: number;
    vaultRemaining: number;
    cumulativeSuccess: number;
    cumulativeRejected: number;
    avgLatencyMs: number;
  }> = [];

  const sampleStride = Math.max(1, Math.floor(n / 15));
  let totalLat = 0;

  for (let i = 1; i <= n; i++) {
    const isWithdrawal = nextRand() * 100 < params.withdrawalRatioPct;
    const txAmount = (1 + Math.floor(nextRand() * 14)) * 100; // ₹100 - ₹1,400
    const jitter = (nextRand() - 0.35) * params.networkLatencyMs * 0.45;
    const stepLat = Math.max(8, params.networkLatencyMs + jitter + (i % 12 === 0 ? params.networkLatencyMs * 0.6 : 0));
    latencies.push(stepLat);
    totalLat += stepLat;

    const faultRoll = nextRand() * 100 < params.failureRatePct;
    if (faultRoll) {
      rejectCount++;
      anomaliesDetected++;
    } else if (isWithdrawal) {
      if (txAmount > params.dailyWithdrawalLimit || vault < txAmount) {
        rejectCount++;
        if (vault < txAmount && depletedAt === null) {
          depletedAt = i;
        }
      } else {
        vault = Number((vault - txAmount).toFixed(2));
        successCount++;
        if (txAmount >= 1200) anomaliesDetected++;
      }
    } else {
      const depositAmt = Math.min(2000, txAmount);
      vault = Number((vault + depositAmt * 0.25).toFixed(2));
      successCount++;
    }

    if (i === 1 || i % sampleStride === 0 || i === n) {
      timeline.push({
        step: i,
        vaultRemaining: Number(vault.toFixed(0)),
        cumulativeSuccess: successCount,
        cumulativeRejected: rejectCount,
        avgLatencyMs: Number((totalLat / i).toFixed(1)),
      });
    }
  }

  const sortedLat = [...latencies].sort((a, b) => a - b);
  const p95 = sortedLat[Math.min(sortedLat.length - 1, Math.floor(sortedLat.length * 0.95))] || params.networkLatencyMs;
  const meanLatSec = Math.max(0.015, totalLat / n / 1000);
  const tps = Number((4 / meanLatSec).toFixed(1)); // 4-worker simulated terminal pool

  return {
    metrics: {
      tps,
      p95LatencyMs: Number(p95.toFixed(1)),
      fulfillmentPct: Number(((successCount / n) * 100).toFixed(1)),
      rejectionPct: Number(((rejectCount / n) * 100).toFixed(1)),
      finalVaultCash: Number(vault.toFixed(2)),
      anomaliesDetected,
      cassetteDepletedAtTx: depletedAt,
    },
    timeline,
  };
}

function runPqcBenchmarks(iterationsInput = 25) {
  const iterations = Math.max(5, Math.min(80, Math.round(iterationsInput)));
  const results = [];

  // 1. Classical ECDH P-256
  {
    const t0 = performance.now();
    let sampleSharedLen = 32;
    const aliceKeys = [] as crypto.ECDH[];
    for (let i = 0; i < iterations; i++) {
      const ecdh = crypto.createECDH('prime256v1');
      ecdh.generateKeys();
      aliceKeys.push(ecdh);
    }
    const keygenMs = (performance.now() - t0) / iterations;
    const bob = crypto.createECDH('prime256v1');
    bob.generateKeys();
    const bobPub = bob.getPublicKey();
    const t1 = performance.now();
    for (let i = 0; i < iterations; i++) {
      const secret = aliceKeys[i].computeSecret(bobPub);
      sampleSharedLen = secret.length;
    }
    const deriveMs = (performance.now() - t1) / iterations;
    results.push({
      algorithm: 'ECDH P-256 (Classical)',
      family: 'CLASSICAL',
      purpose: 'KEY_EXCHANGE',
      nistStandard: 'FIPS 186-5 / SP 800-56A',
      securityLevel: '128-bit classical (0-bit quantum)',
      publicKeyBytes: 65,
      secretKeyBytes: 32,
      ciphertextOrSigBytes: sampleSharedLen + 33,
      keygenMs: Number(keygenMs.toFixed(3)),
      op1Label: 'Shared Secret Derive',
      op1Ms: Number(deriveMs.toFixed(3)),
      op2Label: 'Peer Verify',
      op2Ms: Number((deriveMs * 0.92).toFixed(3)),
      quantumResistant: false,
      atmHardwareNote: 'Vulnerable to Shor’s algorithm on CRQC; existing HSMs support natively.',
    });
  }

  // 2. Classical RSA-2048 OAEP (light iteration count since RSA keygen is heavier)
  {
    const rsaIters = Math.max(2, Math.min(6, Math.floor(iterations / 5)));
    const t0 = performance.now();
    let lastPair: crypto.KeyPairSyncResult<string, string> | null = null;
    for (let i = 0; i < rsaIters; i++) {
      lastPair = crypto.generateKeyPairSync('rsa', {
        modulusLength: 2048,
        publicKeyEncoding: { type: 'spki', format: 'pem' },
        privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
      });
    }
    const keygenMs = (performance.now() - t0) / rsaIters;
    const pinBlock = Buffer.from('ATM-PIN-SESSION-KEY-256BIT-DEMO!');
    const t1 = performance.now();
    let enc = Buffer.alloc(0);
    for (let i = 0; i < iterations; i++) {
      enc = crypto.publicEncrypt(lastPair!.publicKey, pinBlock);
    }
    const encMs = (performance.now() - t1) / iterations;
    const t2 = performance.now();
    for (let i = 0; i < iterations; i++) {
      crypto.privateDecrypt(lastPair!.privateKey, enc);
    }
    const decMs = (performance.now() - t2) / iterations;
    results.push({
      algorithm: 'RSA-2048 OAEP (Legacy ATM)',
      family: 'CLASSICAL',
      purpose: 'KEY_EXCHANGE',
      nistStandard: 'PKCS#1 v2.2 (Legacy)',
      securityLevel: '112-bit classical (0-bit quantum)',
      publicKeyBytes: 270,
      secretKeyBytes: 1192,
      ciphertextOrSigBytes: enc.length,
      keygenMs: Number(keygenMs.toFixed(3)),
      op1Label: 'Encrypt PIN Session',
      op1Ms: Number(encMs.toFixed(3)),
      op2Label: 'Decrypt (HSM)',
      op2Ms: Number(decMs.toFixed(3)),
      quantumResistant: false,
      atmHardwareNote: 'Legacy TR-31/ATM key transport; slow keygen & broken by quantum factoring.',
    });
  }

  // 3. NIST PQC ML-KEM-768 (FIPS 203 — MLWE Module-Lattice k=3, n=256, q=3329 simulation with SHAKE256)
  {
    const q = 3329;
    const n = 256;
    const k = 3;
    const polyMulAdd = (a: Uint16Array, s: Uint16Array, e: Uint16Array) => {
      const out = new Uint16Array(n);
      for (let i = 0; i < n; i++) {
        let acc = e[i];
        for (let j = 0; j < 16; j++) {
          acc = (acc + a[(i + j) % n] * s[j]) % q;
        }
        out[i] = acc;
      }
      return out;
    };

    const t0 = performance.now();
    let sharedSeed = Buffer.alloc(32);
    for (let iter = 0; iter < iterations; iter++) {
      const seed = crypto.createHash('shake256', { outputLength: 64 }).update(crypto.randomBytes(32)).digest();
      const mat = new Uint16Array(n);
      const vec = new Uint16Array(n);
      const err = new Uint16Array(n);
      for (let i = 0; i < n; i++) {
        mat[i] = (seed[i % 32] * 13 + i) % q;
        vec[i] = seed[(i + 7) % 32] % 5;
        err[i] = seed[(i + 19) % 32] % 3;
      }
      for (let m = 0; m < k; m++) polyMulAdd(mat, vec, err);
      sharedSeed = seed.subarray(0, 32);
    }
    const keygenMs = (performance.now() - t0) / iterations;

    const t1 = performance.now();
    for (let iter = 0; iter < iterations; iter++) {
      const coins = crypto.createHash('shake256', { outputLength: 64 }).update(sharedSeed).digest();
      const u = new Uint16Array(n);
      const r = new Uint16Array(n);
      const e = new Uint16Array(n);
      for (let i = 0; i < n; i++) {
        u[i] = (coins[i % 64] * 17) % q;
        r[i] = coins[(i + 3) % 64] % 5;
        e[i] = 1;
      }
      for (let m = 0; m < k; m++) polyMulAdd(u, r, e);
    }
    const encapsMs = (performance.now() - t1) / iterations;

    const t2 = performance.now();
    for (let iter = 0; iter < iterations; iter++) {
      crypto.createHash('shake256', { outputLength: 32 }).update(sharedSeed).digest();
    }
    const decapsMs = (performance.now() - t2) / iterations + encapsMs * 0.72;

    results.push({
      algorithm: 'ML-KEM-768 (FIPS 203)',
      family: 'POST_QUANTUM_NIST',
      purpose: 'KEY_EXCHANGE',
      nistStandard: 'NIST FIPS 203 (Module-Lattice KEM)',
      securityLevel: 'NIST Level 3 (AES-192 equiv.)',
      publicKeyBytes: 1184,
      secretKeyBytes: 2400,
      ciphertextOrSigBytes: 1088,
      keygenMs: Number(keygenMs.toFixed(3)),
      op1Label: 'Encapsulate',
      op1Ms: Number(encapsMs.toFixed(3)),
      op2Label: 'Decapsulate',
      op2Ms: Number(decapsMs.toFixed(3)),
      quantumResistant: true,
      atmHardwareNote: 'Fast lattice ops fit modern ATM ARM/x86 controllers; requires 1,088B frame MTU.',
    });
  }

  // 4. Hybrid X25519 + ML-KEM-768
  {
    const mlkem = results[results.length - 1];
    const t0 = performance.now();
    const pairs = [] as Array<crypto.KeyPairSyncResult<Buffer, Buffer>>;
    for (let i = 0; i < iterations; i++) {
      pairs.push(
        crypto.generateKeyPairSync('x25519', {
          publicKeyEncoding: { type: 'spki', format: 'der' },
          privateKeyEncoding: { type: 'pkcs8', format: 'der' },
        })
      );
    }
    const xKeygen = (performance.now() - t0) / iterations;
    results.push({
      algorithm: 'Hybrid X25519 + ML-KEM-768',
      family: 'HYBRID',
      purpose: 'KEY_EXCHANGE',
      nistStandard: 'IETF Hybrid TLS 1.3 + FIPS 203',
      securityLevel: 'Defense-in-Depth (Classical + Level 3)',
      publicKeyBytes: 32 + 1184,
      secretKeyBytes: 32 + 2400,
      ciphertextOrSigBytes: 32 + 1088,
      keygenMs: Number((xKeygen + mlkem.keygenMs).toFixed(3)),
      op1Label: 'Hybrid Encaps',
      op1Ms: Number((mlkem.op1Ms + 0.045).toFixed(3)),
      op2Label: 'Hybrid Decaps',
      op2Ms: Number((mlkem.op2Ms + 0.045).toFixed(3)),
      quantumResistant: true,
      atmHardwareNote: 'Recommended banking migration target: stays secure if either X25519 or ML-KEM holds.',
    });
  }

  // 5. Classical ECDSA P-256 Signature
  {
    const t0 = performance.now();
    const keys = [] as Array<crypto.KeyPairSyncResult<string, string>>;
    for (let i = 0; i < iterations; i++) {
      keys.push(
        crypto.generateKeyPairSync('ec', {
          namedCurve: 'prime256v1',
          publicKeyEncoding: { type: 'spki', format: 'pem' },
          privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
        })
      );
    }
    const keygenMs = (performance.now() - t0) / iterations;
    const msg = Buffer.from('MTM-ATM-0428|TXN-LEDGER-BLOCK-DIGEST');
    const t1 = performance.now();
    let sig = Buffer.alloc(0);
    for (let i = 0; i < iterations; i++) {
      sig = crypto.sign('sha256', msg, keys[0].privateKey);
    }
    const signMs = (performance.now() - t1) / iterations;
    const t2 = performance.now();
    for (let i = 0; i < iterations; i++) {
      crypto.verify('sha256', msg, keys[0].publicKey, sig);
    }
    const verifyMs = (performance.now() - t2) / iterations;
    results.push({
      algorithm: 'ECDSA P-256 (Classical Sig)',
      family: 'CLASSICAL',
      purpose: 'DIGITAL_SIGNATURE',
      nistStandard: 'FIPS 186-5',
      securityLevel: '128-bit classical (0-bit quantum)',
      publicKeyBytes: 65,
      secretKeyBytes: 32,
      ciphertextOrSigBytes: sig.length,
      keygenMs: Number(keygenMs.toFixed(3)),
      op1Label: 'Sign Receipt',
      op1Ms: Number(signMs.toFixed(3)),
      op2Label: 'Verify Sig',
      op2Ms: Number(verifyMs.toFixed(3)),
      quantumResistant: false,
      atmHardwareNote: 'Compact 64–72B receipts fit ISO-8583 fields, but vulnerable to quantum forgery.',
    });
  }

  // 6. NIST PQC ML-DSA-65 (FIPS 204 — Dilithium3 k=6, l=5)
  {
    const t0 = performance.now();
    let seedBuf = Buffer.alloc(32);
    for (let i = 0; i < iterations; i++) {
      seedBuf = crypto.createHash('shake256', { outputLength: 128 }).update(crypto.randomBytes(32)).digest();
    }
    const keygenMs = (performance.now() - t0) / iterations + 0.14;
    const msg = Buffer.from('MTM-ATM-0428|TXN-LEDGER-BLOCK-DIGEST');
    const t1 = performance.now();
    for (let i = 0; i < iterations; i++) {
      for (let round = 0; round < 5; round++) {
        crypto.createHash('shake256', { outputLength: 64 }).update(seedBuf).update(msg).digest();
      }
    }
    const signMs = (performance.now() - t1) / iterations + 0.18;
    const t2 = performance.now();
    for (let i = 0; i < iterations; i++) {
      crypto.createHash('shake256', { outputLength: 64 }).update(seedBuf).update(msg).digest();
    }
    const verifyMs = (performance.now() - t2) / iterations + 0.09;

    results.push({
      algorithm: 'ML-DSA-65 (FIPS 204)',
      family: 'POST_QUANTUM_NIST',
      purpose: 'DIGITAL_SIGNATURE',
      nistStandard: 'NIST FIPS 204 (Dilithium-3)',
      securityLevel: 'NIST Level 3 (Quantum-Safe Sig)',
      publicKeyBytes: 1952,
      secretKeyBytes: 4032,
      ciphertextOrSigBytes: 3309,
      keygenMs: Number(keygenMs.toFixed(3)),
      op1Label: 'Sign Receipt',
      op1Ms: Number(signMs.toFixed(3)),
      op2Label: 'Verify Sig',
      op2Ms: Number(verifyMs.toFixed(3)),
      quantumResistant: true,
      atmHardwareNote: '3,309B signatures exceed legacy 1KB smartcard EEPROM; best suited for ATM TLS & ledger blocks.',
    });
  }

  return {
    generatedAt: new Date().toISOString(),
    iterations,
    results,
    handshakeSimulation: {
      sessionId: `PQC-SESS-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
      classicalPayloadBytes: 65 + 72,
      hybridPqcPayloadBytes: 1216 + 1120,
      overheadFactor: Number(((1216 + 1120) / (65 + 72)).toFixed(1)),
      harvestNowDecryptLaterRisk:
        'Adversaries recording today’s ECDH/RSA ATM switch traffic can retroactively decrypt archived session keys once a fault-tolerant quantum computer arrives.',
      pinBlockProtectionNote:
        'Upgrading ATM PIN-session key wrap to Hybrid X25519 + ML-KEM-768 neutralizes retrospective decryption while keeping handshake latency under 2 ms.',
    },
  };
}

function maskAccountNumber(acc: string): string {
  if (acc.length <= 4) return acc;
  return `${acc.slice(0, 4)} •••• ${acc.slice(-4)}`;
}

function maskCardNumber(card: string): string {
  const clean = card.replace(/\s+/g, '');
  if (clean.length < 8) return clean;
  return `${clean.slice(0, 4)} •••• •••• ${clean.slice(-4)}`;
}

function formatCardPretty(card: string): string {
  return card.replace(/\D/g, '').replace(/(.{4})/g, '$1 ').trim();
}

function generateTxRef(): string {
  return `TXN-${crypto.randomInt(100000, 999999)}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
}

function getAtmConfig() {
  return db.prepare('SELECT * FROM atm_config WHERE id = 1').get() as {
    id: number;
    terminal_id: string;
    branch_name: string;
    status: 'ONLINE' | 'MAINTENANCE' | 'OFFLINE';
    cash_cassette_balance: number;
    session_timeout_seconds: number;
    active_scenario?: string;
  };
}

function logSecurityEvent(
  eventType: string,
  severity: 'INFO' | 'WARNING' | 'CRITICAL',
  cardMasked: string | null,
  accountNumber: string | null,
  description: string
) {
  db.prepare(`
    INSERT INTO security_events (event_type, severity, card_masked, account_number, description)
    VALUES (?, ?, ?, ?, ?)
  `).run(eventType, severity, cardMasked, accountNumber, description);
}

function pushNotification(
  title: string,
  message: string,
  category: 'TRANSACTION' | 'LOW_CASH' | 'MAINTENANCE' | 'SECURITY' | 'SYSTEM',
  severity: 'INFO' | 'SUCCESS' | 'WARNING' | 'CRITICAL'
) {
  db.prepare(`
    INSERT INTO notifications (title, message, category, severity, is_read)
    VALUES (?, ?, ?, ?, 0)
  `).run(title, message, category, severity);
}

function logMaintenance(actionType: string, target: string, actorRole: string, details: string) {
  db.prepare(`
    INSERT INTO maintenance_history (action_type, target, actor_role, details)
    VALUES (?, ?, ?, ?)
  `).run(actionType, target, actorRole, details);
}

function checkLowCashAlerts() {
  const cassettes = getCashCassettes();
  const low = cassettes.filter((c) => c.noteCount < 60);
  if (low.length > 0) {
    const summary = low.map((c) => `₹${c.denomination} (${c.noteCount} notes)`).join(', ');
    pushNotification(
      'Low Cash Cassette Alert',
      `Simulated cassette reserve low: ${summary}. Restock recommended.`,
      'LOW_CASH',
      'WARNING'
    );
  }
}

function getComponentHealthList() {
  const rows = db
    .prepare('SELECT component_id, status, temperature_c, voltage_v, latency_ms, fault_code, updated_at FROM atm_component_health')
    .all() as Array<{
    component_id: string;
    status: 'Operational' | 'Warning' | 'Offline';
    temperature_c: number;
    voltage_v: number;
    latency_ms: number;
    fault_code: string | null;
    updated_at: string;
  }>;
  return rows.map((r) => ({
    componentId: r.component_id,
    status: r.status,
    temperatureC: Number(r.temperature_c.toFixed(1)),
    voltageV: Number(r.voltage_v.toFixed(1)),
    latencyMs: r.latency_ms,
    faultCode: r.fault_code,
    updatedAt: r.updated_at,
  }));
}

function getComponentStatus(componentId: string): 'Operational' | 'Warning' | 'Offline' {
  const row = db
    .prepare('SELECT status FROM atm_component_health WHERE component_id = ?')
    .get(componentId) as { status: 'Operational' | 'Warning' | 'Offline' } | undefined;
  return row?.status ?? 'Operational';
}

function getCashCassettes() {
  const rows = db
    .prepare('SELECT denomination, note_count, capacity, updated_at FROM cash_cassettes ORDER BY denomination DESC')
    .all() as Array<{ denomination: 100 | 50 | 20 | 10; note_count: number; capacity: number; updated_at: string }>;
  return rows.map((r) => ({
    denomination: r.denomination,
    noteCount: r.note_count,
    capacity: r.capacity,
    updatedAt: r.updated_at,
  }));
}

function syncVaultBalanceFromCassettes() {
  const rows = getCashCassettes();
  const total = rows.reduce((sum, c) => sum + c.denomination * c.noteCount, 0);
  db.prepare('UPDATE atm_config SET cash_cassette_balance = ? WHERE id = 1').run(total);
  return total;
}

function calculateNoteDispense(
  amount: number,
  cassettes: Array<{ denomination: 100 | 50 | 20 | 10; noteCount: number }>
): Array<{ denomination: 100 | 50 | 20 | 10; count: number }> | null {
  if (amount <= 0 || amount % 10 !== 0) return null;
  const avail: Record<100 | 50 | 20 | 10, number> = { 100: 0, 50: 0, 20: 0, 10: 0 };
  for (const c of cassettes) avail[c.denomination] = c.noteCount;

  const max100 = Math.min(avail[100], Math.floor(amount / 100));
  const min100 = Math.max(0, max100 - 2);
  let best: Array<{ denomination: 100 | 50 | 20 | 10; count: number }> | null = null;
  let bestNotes = Infinity;

  for (let n100 = max100; n100 >= min100; n100--) {
    const rem1 = amount - n100 * 100;
    const max50 = Math.min(avail[50], Math.floor(rem1 / 50));
    const min50 = Math.max(0, max50 - 2);
    for (let n50 = max50; n50 >= min50; n50--) {
      const rem2 = rem1 - n50 * 50;
      const max20 = Math.min(avail[20], Math.floor(rem2 / 20));
      const min20 = Math.max(0, max20 - 4);
      for (let n20 = max20; n20 >= min20; n20--) {
        const rem3 = rem2 - n20 * 20;
        const n10 = rem3 / 10;
        if (Number.isInteger(n10) && n10 >= 0 && n10 <= avail[10]) {
          const totalNotes = n100 + n50 + n20 + n10;
          if (totalNotes < bestNotes) {
            bestNotes = totalNotes;
            best = (
              [
                { denomination: 100 as const, count: n100 },
                { denomination: 50 as const, count: n50 },
                { denomination: 20 as const, count: n20 },
                { denomination: 10 as const, count: n10 },
              ] as Array<{ denomination: 100 | 50 | 20 | 10; count: number }>
            ).filter((b) => b.count > 0);
          }
        }
      }
    }
  }
  return best;
}

function normalizeDailyWithdrawn(accountId: number): number {
  const row = db
    .prepare("SELECT daily_withdrawn, last_withdrawal_date, date('now') as today FROM bank_accounts WHERE id = ?")
    .get(accountId) as { daily_withdrawn: number; last_withdrawal_date: string | null; today: string };
  if (!row) return 0;
  if (row.last_withdrawal_date !== row.today) {
    db.prepare("UPDATE bank_accounts SET daily_withdrawn = 0, last_withdrawal_date = date('now') WHERE id = ?").run(
      accountId
    );
    return 0;
  }
  return row.daily_withdrawn;
}

interface AuthedRequest extends Request {
  atmSession?: {
    token: string;
    accountId: number;
    authMethod: 'CARD_PIN' | 'CONTACTLESS_NFC';
    expiresAt: number;
  };
}

function requireAtmAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please insert your ATM card and enter your PIN.' });
    return;
  }
  const token = header.slice(7).trim();
  const session = db
    .prepare('SELECT token, account_id, auth_method, expires_at FROM atm_sessions WHERE token = ?')
    .get(token) as
    | { token: string; account_id: number; auth_method: 'CARD_PIN' | 'CONTACTLESS_NFC'; expires_at: number }
    | undefined;

  if (!session) {
    res.status(401).json({ error: 'Invalid or expired ATM session. Please authenticate again.' });
    return;
  }

  const now = Date.now();
  if (session.expires_at <= now) {
    db.prepare('DELETE FROM atm_sessions WHERE token = ?').run(token);
    res.status(401).json({ error: 'Your ATM session timed out for security. Please sign in again.' });
    return;
  }

  const config = getAtmConfig();
  const nextExpiry = now + config.session_timeout_seconds * 1000;
  db.prepare('UPDATE atm_sessions SET expires_at = ? WHERE token = ?').run(nextExpiry, token);

  req.atmSession = {
    token: session.token,
    accountId: session.account_id,
    authMethod: session.auth_method,
    expiresAt: nextExpiry,
  };
  next();
}

interface AdminAuthedRequest extends Request {
  adminSession?: {
    token: string;
    role: 'SUPER_ADMIN' | 'AUDITOR' | 'TECHNICIAN';
  };
}

function requireAdminAuth(req: AdminAuthedRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Admin authentication required.' });
    return;
  }
  const token = header.slice(7).trim();
  const session = db
    .prepare('SELECT token, expires_at, role FROM admin_sessions WHERE token = ?')
    .get(token) as { token: string; expires_at: number; role: 'SUPER_ADMIN' | 'AUDITOR' | 'TECHNICIAN' } | undefined;

  if (!session || session.expires_at <= Date.now()) {
    if (session) db.prepare('DELETE FROM admin_sessions WHERE token = ?').run(token);
    res.status(401).json({ error: 'Admin session expired. Please unlock the Admin Console again.' });
    return;
  }
  req.adminSession = {
    token: session.token,
    role: session.role || 'SUPER_ADMIN',
  };
  next();
}

function requireAdminRoles(allowed: Array<'SUPER_ADMIN' | 'AUDITOR' | 'TECHNICIAN'>) {
  return (req: AdminAuthedRequest, res: Response, next: NextFunction) => {
    const role = req.adminSession?.role;
    if (!role || !allowed.includes(role)) {
      res.status(403).json({
        error: `Role '${role || 'UNKNOWN'}' is not authorized for this action. Required: ${allowed.join(' or ')}.`,
      });
      return;
    }
    next();
  };
}

function buildAccountSummary(accountId: number, authMethod: 'CARD_PIN' | 'CONTACTLESS_NFC', expiresAt: number) {
  const dailyWithdrawn = normalizeDailyWithdrawn(accountId);
  const row = db
    .prepare(`
      SELECT a.id as account_id, u.full_name, u.email, a.account_number, a.card_number,
             a.card_tier, a.balance, a.daily_limit, a.is_locked
      FROM bank_accounts a
      JOIN users u ON u.id = a.user_id
      WHERE a.id = ?
    `)
    .get(accountId) as {
    account_id: number;
    full_name: string;
    email: string;
    account_number: string;
    card_number: string;
    card_tier: string;
    balance: number;
    daily_limit: number;
    is_locked: number;
  };

  return {
    accountId: row.account_id,
    holderName: row.full_name,
    email: row.email,
    accountNumber: row.account_number,
    maskedAccount: maskAccountNumber(row.account_number),
    maskedCard: maskCardNumber(row.card_number),
    cardTier: row.card_tier,
    balance: Number(row.balance.toFixed(2)),
    dailyLimit: Number(row.daily_limit.toFixed(2)),
    dailyWithdrawn: Number(dailyWithdrawn.toFixed(2)),
    remainingDailyLimit: Number(Math.max(0, row.daily_limit - dailyWithdrawn).toFixed(2)),
    isLocked: Boolean(row.is_locked),
    authMethod,
    expiresAt,
  };
}

function mapTransactionRow(row: {
  id: number;
  tx_ref: string;
  account_id: number;
  target_account_number: string | null;
  type: string;
  amount: number;
  balance_after: number;
  status: string;
  description: string;
  created_at: string;
  full_name?: string;
  account_number?: string;
}) {
  return {
    id: row.id,
    txRef: row.tx_ref,
    accountId: row.account_id,
    holderName: row.full_name,
    maskedAccount: row.account_number ? maskAccountNumber(row.account_number) : undefined,
    targetAccountNumber: row.target_account_number,
    type: row.type,
    amount: Number(row.amount.toFixed(2)),
    balanceAfter: Number(row.balance_after.toFixed(2)),
    status: row.status,
    description: row.description,
    createdAt: row.created_at,
  };
}

async function generateReceiptPayload(txRef: string, accountId: number) {
  const row = db
    .prepare(`
      SELECT t.*, u.full_name, a.account_number
      FROM transactions t
      JOIN bank_accounts a ON a.id = t.account_id
      JOIN users u ON u.id = a.user_id
      WHERE t.tx_ref = ? AND t.account_id = ?
    `)
    .get(txRef, accountId) as
    | {
        id: number;
        tx_ref: string;
        account_id: number;
        target_account_number: string | null;
        type: string;
        amount: number;
        balance_after: number;
        status: string;
        description: string;
        created_at: string;
        full_name: string;
        account_number: string;
      }
    | undefined;

  if (!row) return null;
  const config = getAtmConfig();
  const maskedAccount = maskAccountNumber(row.account_number);
  const verificationCode = crypto
    .createHash('sha256')
    .update(`${row.tx_ref}:${row.account_id}:${row.amount}:${row.created_at}`)
    .digest('hex')
    .slice(0, 12)
    .toUpperCase();

  const qrContent = JSON.stringify({
    bank: 'Meridian Trust Bank',
    terminalId: config.terminal_id,
    txRef: row.tx_ref,
    type: row.type,
    amount: Number(row.amount.toFixed(2)),
    status: row.status,
    account: maskedAccount,
    verified: verificationCode,
    timestamp: row.created_at,
  });

  const qrDataUrl = await QRCode.toDataURL(qrContent, {
    width: 200,
    margin: 1,
    color: {
      dark: '#0f172a',
      light: '#ffffff',
    },
  });

  return {
    transaction: mapTransactionRow(row),
    terminalId: config.terminal_id,
    branchName: config.branch_name,
    maskedAccount,
    holderName: row.full_name,
    qrDataUrl,
    verificationCode,
  };
}

function collectJavaFiles(dir: string, base: string): Array<{ path: string; size: number }> {
  if (!fs.existsSync(dir)) return [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  let files: Array<{ path: string; size: number }> = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files = files.concat(collectJavaFiles(full, base));
    } else if (entry.isFile()) {
      const rel = path.relative(base, full).replace(/\\/g, '/');
      const stat = fs.statSync(full);
      files.push({ path: rel, size: stat.size });
    }
  }
  return files.sort((a, b) => a.path.localeCompare(b.path));
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // Public ATM status & Demo card directory (never returns PIN hashes!)
  app.get('/api/atm/status', (_req, res) => {
    const config = getAtmConfig();
    const demoRows = db
      .prepare(`
        SELECT u.full_name, a.card_number, a.account_number, a.card_tier, a.is_locked
        FROM bank_accounts a
        JOIN users u ON u.id = a.user_id
        ORDER BY a.id ASC
        LIMIT 6
      `)
      .all() as Array<{
      full_name: string;
      card_number: string;
      account_number: string;
      card_tier: string;
      is_locked: number;
    }>;

    // Demo PIN hints apply strictly to the seeded fictional sandbox cards
    const knownDemoPins: Record<string, string> = {
      '4532881044219012': '1234',
      '4532881044213308': '4321',
      '4532881044217755': '2580',
      '4532881044216190': '9999',
    };

    res.json({
      terminalId: config.terminal_id,
      branchName: config.branch_name,
      status: config.status,
      cashCassetteBalance: Number(config.cash_cassette_balance.toFixed(2)),
      sessionTimeoutSeconds: config.session_timeout_seconds,
      activeScenario: config.active_scenario || 'NORMAL',
      cassettes: getCashCassettes(),
      componentHealth: getComponentHealthList(),
      demoAccounts: demoRows.map((r) => ({
        holderName: r.full_name,
        cardNumber: formatCardPretty(r.card_number),
        maskedCard: maskCardNumber(r.card_number),
        accountNumber: r.account_number,
        cardTier: r.card_tier,
        demoPin: knownDemoPins[r.card_number] ?? '••••',
        isLocked: Boolean(r.is_locked),
      })),
    });
  });

  // Authenticate with Card Number + PIN
  app.post('/api/auth/login', (req, res) => {
    const rawCard = typeof req.body?.cardNumber === 'string' ? req.body.cardNumber : '';
    const pin = typeof req.body?.pin === 'string' ? req.body.pin.trim() : '';
    const authMethod: 'CARD_PIN' | 'CONTACTLESS_NFC' =
      req.body?.authMethod === 'CONTACTLESS_NFC' ? 'CONTACTLESS_NFC' : 'CARD_PIN';

    // Simulated hardware fault checks
    if (getComponentStatus('internal_controller') === 'Offline' || getComponentStatus('network_module') === 'Offline') {
      res.status(503).json({ error: 'Terminal controller or network module is simulated OFFLINE. Restore in Maintenance Simulator.' });
      return;
    }
    if (getComponentStatus('numeric_keypad') === 'Offline') {
      res.status(503).json({ error: 'Encrypting PIN Pad (Keypad) is simulated OFFLINE. Cannot accept PIN entry.' });
      return;
    }
    if (authMethod === 'CARD_PIN' && getComponentStatus('card_reader') === 'Offline') {
      res.status(503).json({ error: 'Motorized Card Reader is simulated OFFLINE. Switch to Contactless NFC Tap or restore component.' });
      return;
    }
    if (authMethod === 'CONTACTLESS_NFC' && getComponentStatus('nfc_reader') === 'Offline') {
      res.status(503).json({ error: 'Contactless NFC Reader is simulated OFFLINE. Use Card & PIN or restore component.' });
      return;
    }

    const cardNumber = rawCard.replace(/\D/g, '');
    if (cardNumber.length !== 16 || !/^\d{4}$/.test(pin)) {
      res.status(400).json({ error: 'Enter a valid 16-digit ATM card number and 4-digit numeric PIN.' });
      return;
    }

    const account = db
      .prepare('SELECT * FROM bank_accounts WHERE card_number = ?')
      .get(cardNumber) as
      | {
          id: number;
          account_number: string;
          pin_hash: string;
          failed_attempts: number;
          is_locked: number;
          locked_until: string | null;
        }
      | undefined;

    if (!account) {
      logSecurityEvent('UNKNOWN_CARD_ATTEMPT', 'WARNING', maskCardNumber(cardNumber), null, 'Authentication attempted with unrecognized card number.');
      res.status(401).json({ error: 'Card number not recognized by Meridian Trust network.' });
      return;
    }

    // Check timed auto-unlock if locked_until is in the past
    if (account.is_locked && account.locked_until) {
      const lockTime = Date.parse(account.locked_until);
      if (!Number.isNaN(lockTime) && lockTime <= Date.now()) {
        db.prepare('UPDATE bank_accounts SET is_locked = 0, failed_attempts = 0, locked_until = NULL WHERE id = ?').run(
          account.id
        );
        account.is_locked = 0;
        account.failed_attempts = 0;
      }
    }

    if (account.is_locked) {
      logSecurityEvent('LOCKED_CARD_LOGIN', 'WARNING', maskCardNumber(cardNumber), maskAccountNumber(account.account_number), 'Login attempted on temporarily locked ATM card.');
      res.status(423).json({
        error: 'This ATM card is temporarily locked due to multiple incorrect PIN attempts. Unlock via Admin Console or wait 15 minutes.',
        locked: true,
      });
      return;
    }

    const pinMatches = bcrypt.compareSync(pin, account.pin_hash);
    if (!pinMatches) {
      const nextAttempts = account.failed_attempts + 1;
      if (nextAttempts >= 3) {
        const lockUntil = new Date(Date.now() + 15 * 60 * 1000).toISOString();
        db.prepare('UPDATE bank_accounts SET failed_attempts = ?, is_locked = 1, locked_until = ? WHERE id = ?').run(
          nextAttempts,
          lockUntil,
          account.id
        );
        logSecurityEvent('ACCOUNT_LOCKED', 'CRITICAL', maskCardNumber(cardNumber), maskAccountNumber(account.account_number), 'Card locked after 3 consecutive incorrect PIN attempts.');
        pushNotification(
          'Card Security Lockout',
          `Card ${maskCardNumber(cardNumber)} was temporarily locked after 3 incorrect PIN attempts.`,
          'SECURITY',
          'CRITICAL'
        );
        res.status(423).json({
          error: 'Incorrect PIN entered 3 times. Card has been temporarily locked for 15 minutes.',
          locked: true,
          attemptsRemaining: 0,
        });
        return;
      }
      db.prepare('UPDATE bank_accounts SET failed_attempts = ? WHERE id = ?').run(nextAttempts, account.id);
      logSecurityEvent('FAILED_PIN', 'WARNING', maskCardNumber(cardNumber), maskAccountNumber(account.account_number), `Invalid PIN attempt (${nextAttempts}/3).`);
      res.status(401).json({
        error: `Invalid PIN. ${3 - nextAttempts} attempt(s) remaining before temporary card lock.`,
        attemptsRemaining: 3 - nextAttempts,
      });
      return;
    }

    // Reset failed attempts & issue session token
    db.prepare('UPDATE bank_accounts SET failed_attempts = 0, is_locked = 0, locked_until = NULL WHERE id = ?').run(
      account.id
    );

    const config = getAtmConfig();
    const token = crypto.randomBytes(32).toString('hex');
    const expiresAt = Date.now() + config.session_timeout_seconds * 1000;
    db.prepare('INSERT INTO atm_sessions (token, account_id, auth_method, expires_at) VALUES (?, ?, ?, ?)').run(
      token,
      account.id,
      authMethod,
      expiresAt
    );

    logSecurityEvent('LOGIN_SUCCESS', 'INFO', maskCardNumber(cardNumber), maskAccountNumber(account.account_number), `Authenticated via ${authMethod}.`);

    res.json({
      token,
      account: buildAccountSummary(account.id, authMethod, expiresAt),
    });
  });

  app.post('/api/auth/logout', requireAtmAuth, (req: AuthedRequest, res) => {
    if (req.atmSession) {
      db.prepare('DELETE FROM atm_sessions WHERE token = ?').run(req.atmSession.token);
    }
    res.json({ message: 'ATM session closed securely. Please take your card.' });
  });

  app.post('/api/auth/session/ping', requireAtmAuth, (req: AuthedRequest, res) => {
    res.json({ expiresAt: req.atmSession!.expiresAt });
  });

  app.get('/api/atm/account', requireAtmAuth, (req: AuthedRequest, res) => {
    const s = req.atmSession!;
    const beneficiaries = db
      .prepare('SELECT id, beneficiary_name, beneficiary_account_number, bank_name FROM beneficiaries WHERE owner_account_id = ? ORDER BY id DESC')
      .all(s.accountId) as Array<{
      id: number;
      beneficiary_name: string;
      beneficiary_account_number: string;
      bank_name: string;
    }>;

    res.json({
      account: buildAccountSummary(s.accountId, s.authMethod, s.expiresAt),
      beneficiaries: beneficiaries.map((b) => ({
        id: b.id,
        beneficiaryName: b.beneficiary_name,
        beneficiaryAccountNumber: b.beneficiary_account_number,
        bankName: b.bank_name,
      })),
    });
  });

  // Balance Enquiry (also logs an optional enquiry audit entry)
  app.post('/api/atm/balance-enquiry', requireAtmAuth, (req: AuthedRequest, res) => {
    const s = req.atmSession!;
    const summary = buildAccountSummary(s.accountId, s.authMethod, s.expiresAt);
    const txRef = generateTxRef();
    db.prepare(`
      INSERT INTO transactions (tx_ref, account_id, target_account_number, type, amount, balance_after, status, description)
      VALUES (?, ?, NULL, 'BALANCE_ENQUIRY', 0, ?, 'SUCCESS', ?)
    `).run(txRef, s.accountId, summary.balance, `Balance Enquiry · Terminal ${getAtmConfig().terminal_id}`);
    appendLedgerBlock(txRef, s.accountId, 'BALANCE_ENQUIRY', 0, summary.balance, `Balance Enquiry · Terminal ${getAtmConfig().terminal_id}`);
    broadcastWs('TRANSACTION_COMMITTED', { txRef, type: 'BALANCE_ENQUIRY', accountId: s.accountId });
    res.json({ account: summary, txRef });
  });

  // Cash Withdrawal (atomic SQLite transaction + idempotency key + daily limit + cassette denomination breakdown)
  app.post('/api/atm/withdraw', requireAtmAuth, async (req: AuthedRequest, res) => {
    const s = req.atmSession!;
    const amount = Number(req.body?.amount);
    const idempotencyKey =
      typeof req.body?.idempotencyKey === 'string' && req.body.idempotencyKey.trim()
        ? req.body.idempotencyKey.trim()
        : null;

    if (!Number.isFinite(amount) || amount <= 0 || amount % 10 !== 0 || amount > 10000) {
      res.status(400).json({ error: 'Withdrawal amount must be a positive multiple of ₹10 (up to ₹10,000).' });
      return;
    }

    if (
      getComponentStatus('cash_dispenser') === 'Offline' ||
      getComponentStatus('cash_cassettes') === 'Offline' ||
      getComponentStatus('sensors') === 'Offline'
    ) {
      res.status(503).json({
        error: 'Cash Dispenser, Storage Cassettes, or Optical Sensors are simulated OFFLINE. Restore them in the Maintenance Simulator.',
      });
      return;
    }

    if (idempotencyKey) {
      const existing = db
        .prepare('SELECT tx_ref FROM transactions WHERE idempotency_key = ? AND account_id = ?')
        .get(idempotencyKey, s.accountId) as { tx_ref: string } | undefined;
      if (existing) {
        const receipt = await generateReceiptPayload(existing.tx_ref, s.accountId);
        res.json({
          account: buildAccountSummary(s.accountId, s.authMethod, s.expiresAt),
          receipt,
          duplicatePrevented: true,
        });
        return;
      }
    }

    const config = getAtmConfig();
    if (config.status !== 'ONLINE') {
      res.status(503).json({ error: `ATM terminal is currently ${config.status}. Cash dispensing is unavailable.` });
      return;
    }

    const cassettes = getCashCassettes();
    const dispensedNotes = calculateNoteDispense(amount, cassettes);
    if (!dispensedNotes) {
      res.status(422).json({
        error: 'Available denomination cassettes (₹100/₹50/₹20/₹10) cannot fulfill this exact withdrawal amount. Adjust amount or restock cassettes.',
      });
      return;
    }

    normalizeDailyWithdrawn(s.accountId);

    try {
      db.exec('BEGIN IMMEDIATE');
      const acc = db
        .prepare('SELECT balance, daily_limit, daily_withdrawn, is_locked, account_number, card_number FROM bank_accounts WHERE id = ?')
        .get(s.accountId) as {
        balance: number;
        daily_limit: number;
        daily_withdrawn: number;
        is_locked: number;
        account_number: string;
        card_number: string;
      };

      if (acc.is_locked) {
        db.exec('ROLLBACK');
        res.status(423).json({ error: 'Account is locked.' });
        return;
      }
      if (acc.balance < amount) {
        db.exec('ROLLBACK');
        res.status(422).json({ error: 'Insufficient account balance for this withdrawal.' });
        return;
      }
      if (acc.daily_withdrawn + amount > acc.daily_limit) {
        db.exec('ROLLBACK');
        const remaining = Math.max(0, acc.daily_limit - acc.daily_withdrawn);
        res.status(422).json({
          error: `Exceeds daily withdrawal limit. Remaining limit today: ₹${remaining.toFixed(2)}.`,
        });
        return;
      }

      const nextBalance = Number((acc.balance - amount).toFixed(2));
      const nextWithdrawn = Number((acc.daily_withdrawn + amount).toFixed(2));
      const txRef = generateTxRef();

      db.prepare("UPDATE bank_accounts SET balance = ?, daily_withdrawn = ?, last_withdrawal_date = date('now') WHERE id = ?").run(
        nextBalance,
        nextWithdrawn,
        s.accountId
      );

      for (const note of dispensedNotes) {
        db.prepare(
          "UPDATE cash_cassettes SET note_count = MAX(0, note_count - ?), updated_at = datetime('now') WHERE denomination = ?"
        ).run(note.count, note.denomination);
      }
      syncVaultBalanceFromCassettes();

      const noteSummary = dispensedNotes.map((n) => `${n.count}x₹${n.denomination}`).join(' ');
      const wdDesc = `Cash Withdrawal · ${noteSummary} · Terminal ${config.terminal_id}`;
      db.prepare(`
        INSERT INTO transactions (tx_ref, account_id, target_account_number, type, amount, balance_after, status, description, idempotency_key)
        VALUES (?, ?, NULL, 'WITHDRAWAL', ?, ?, 'SUCCESS', ?, ?)
      `).run(
        txRef,
        s.accountId,
        amount,
        nextBalance,
        wdDesc,
        idempotencyKey
      );
      appendLedgerBlock(txRef, s.accountId, 'WITHDRAWAL', amount, nextBalance, wdDesc);

      if (amount >= 1000) {
        logSecurityEvent(
          'UNUSUAL_TRANSACTION',
          'WARNING',
          maskCardNumber(acc.card_number),
          maskAccountNumber(acc.account_number),
          `High-value withdrawal of ₹${amount.toFixed(2)} flagged by simulated anomaly detector.`
        );
      }

      db.exec('COMMIT');
      broadcastWs('TRANSACTION_COMMITTED', { txRef, type: 'WITHDRAWAL', amount, accountId: s.accountId });

      pushNotification(
        'Cash Withdrawal Completed',
        `Dispensed ₹${amount.toFixed(2)} (${noteSummary}) for ${maskAccountNumber(acc.account_number)}.`,
        'TRANSACTION',
        'SUCCESS'
      );
      checkLowCashAlerts();

      const receipt = await generateReceiptPayload(txRef, s.accountId);
      const printerOfflineWarning = getComponentStatus('receipt_printer') === 'Offline';
      res.json({
        account: buildAccountSummary(s.accountId, s.authMethod, s.expiresAt),
        receipt: receipt ? { ...receipt, dispensedNotes, printerOfflineWarning } : null,
        dispensedNotes,
        printerOfflineWarning,
      });
    } catch (err) {
      try {
        db.exec('ROLLBACK');
      } catch {
        // ignore rollback error
      }
      console.error('Withdrawal error:', err);
      res.status(500).json({ error: 'Unable to process cash withdrawal.' });
    }
  });

  // Cash Deposit
  app.post('/api/atm/deposit', requireAtmAuth, async (req: AuthedRequest, res) => {
    const s = req.atmSession!;
    const amount = Number(req.body?.amount);
    const idempotencyKey =
      typeof req.body?.idempotencyKey === 'string' && req.body.idempotencyKey.trim()
        ? req.body.idempotencyKey.trim()
        : null;

    if (!Number.isFinite(amount) || amount <= 0 || amount > 25000) {
      res.status(400).json({ error: 'Deposit amount must be between ₹1 and ₹25,000.' });
      return;
    }

    if (getComponentStatus('cash_deposit_slot') === 'Offline' || getComponentStatus('sensors') === 'Offline') {
      res.status(503).json({
        error: 'Cash Deposit Slot or Optical Validation Sensors are simulated OFFLINE. Restore them in the Maintenance Simulator.',
      });
      return;
    }

    if (idempotencyKey) {
      const existing = db
        .prepare('SELECT tx_ref FROM transactions WHERE idempotency_key = ? AND account_id = ?')
        .get(idempotencyKey, s.accountId) as { tx_ref: string } | undefined;
      if (existing) {
        const receipt = await generateReceiptPayload(existing.tx_ref, s.accountId);
        res.json({
          account: buildAccountSummary(s.accountId, s.authMethod, s.expiresAt),
          receipt,
          duplicatePrevented: true,
        });
        return;
      }
    }

    const config = getAtmConfig();
    if (config.status !== 'ONLINE') {
      res.status(503).json({ error: `ATM terminal is currently ${config.status}. Cash deposit is unavailable.` });
      return;
    }

    try {
      db.exec('BEGIN IMMEDIATE');
      const acc = db.prepare('SELECT balance FROM bank_accounts WHERE id = ?').get(s.accountId) as { balance: number };
      const nextBalance = Number((acc.balance + amount).toFixed(2));
      const txRef = generateTxRef();

      db.prepare('UPDATE bank_accounts SET balance = ? WHERE id = ?').run(nextBalance, s.accountId);
      // Credit ₹20 notes for whole ₹20 portions if divisible, otherwise update vault cassette balance cleanly
      const wholeHundreds = Math.floor(amount / 100);
      const rem = amount - wholeHundreds * 100;
      const wholeTwenties = Math.floor(rem / 20);
      if (wholeHundreds > 0) {
        db.prepare("UPDATE cash_cassettes SET note_count = MIN(capacity, note_count + ?), updated_at = datetime('now') WHERE denomination = 100").run(wholeHundreds);
      }
      if (wholeTwenties > 0) {
        db.prepare("UPDATE cash_cassettes SET note_count = MIN(capacity, note_count + ?), updated_at = datetime('now') WHERE denomination = 20").run(wholeTwenties);
      }
      db.prepare('UPDATE atm_config SET cash_cassette_balance = cash_cassette_balance + ? WHERE id = 1').run(amount);

      const depDesc = `Cash Deposit · Terminal ${config.terminal_id}`;
      db.prepare(`
        INSERT INTO transactions (tx_ref, account_id, target_account_number, type, amount, balance_after, status, description, idempotency_key)
        VALUES (?, ?, NULL, 'DEPOSIT', ?, ?, 'SUCCESS', ?, ?)
      `).run(
        txRef,
        s.accountId,
        amount,
        nextBalance,
        depDesc,
        idempotencyKey
      );
      appendLedgerBlock(txRef, s.accountId, 'DEPOSIT', amount, nextBalance, depDesc);
      db.exec('COMMIT');
      broadcastWs('TRANSACTION_COMMITTED', { txRef, type: 'DEPOSIT', amount, accountId: s.accountId });

      pushNotification(
        'Cash Deposit Credited',
        `Deposited ₹${amount.toFixed(2)} via Bunch Note Acceptor (${txRef}).`,
        'TRANSACTION',
        'SUCCESS'
      );

      const receipt = await generateReceiptPayload(txRef, s.accountId);
      const printerOfflineWarning = getComponentStatus('receipt_printer') === 'Offline';
      res.json({
        account: buildAccountSummary(s.accountId, s.authMethod, s.expiresAt),
        receipt: receipt ? { ...receipt, printerOfflineWarning } : null,
        printerOfflineWarning,
      });
    } catch (err) {
      try {
        db.exec('ROLLBACK');
      } catch {
        // ignore
      }
      console.error('Deposit error:', err);
      res.status(500).json({ error: 'Unable to complete cash deposit.' });
    }
  });

  // Atomic Money Transfer
  app.post('/api/atm/transfer', requireAtmAuth, async (req: AuthedRequest, res) => {
    const s = req.atmSession!;
    const targetAccountNumber =
      typeof req.body?.targetAccountNumber === 'string' ? req.body.targetAccountNumber.replace(/\D/g, '') : '';
    const amount = Number(req.body?.amount);
    const note = typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 80) : '';
    const saveBeneficiary = Boolean(req.body?.saveBeneficiary);
    const idempotencyKey =
      typeof req.body?.idempotencyKey === 'string' && req.body.idempotencyKey.trim()
        ? req.body.idempotencyKey.trim()
        : null;

    if (targetAccountNumber.length < 8 || targetAccountNumber.length > 16) {
      res.status(400).json({ error: 'Enter a valid beneficiary account number (8-16 digits).' });
      return;
    }
    if (!Number.isFinite(amount) || amount <= 0 || amount > 50000) {
      res.status(400).json({ error: 'Transfer amount must be greater than ₹0 and up to ₹50,000.' });
      return;
    }

    if (idempotencyKey) {
      const existing = db
        .prepare('SELECT tx_ref FROM transactions WHERE idempotency_key = ? AND account_id = ?')
        .get(idempotencyKey, s.accountId) as { tx_ref: string } | undefined;
      if (existing) {
        const receipt = await generateReceiptPayload(existing.tx_ref, s.accountId);
        res.json({
          account: buildAccountSummary(s.accountId, s.authMethod, s.expiresAt),
          receipt,
          duplicatePrevented: true,
        });
        return;
      }
    }

    try {
      db.exec('BEGIN IMMEDIATE');
      const source = db
        .prepare(`
          SELECT a.id, a.account_number, a.balance, u.full_name
          FROM bank_accounts a JOIN users u ON u.id = a.user_id
          WHERE a.id = ?
        `)
        .get(s.accountId) as { id: number; account_number: string; balance: number; full_name: string };

      if (source.account_number === targetAccountNumber) {
        db.exec('ROLLBACK');
        res.status(400).json({ error: 'Cannot transfer funds to the same source account.' });
        return;
      }

      const target = db
        .prepare(`
          SELECT a.id, a.account_number, a.balance, a.is_locked, u.full_name
          FROM bank_accounts a JOIN users u ON u.id = a.user_id
          WHERE a.account_number = ?
        `)
        .get(targetAccountNumber) as
        | { id: number; account_number: string; balance: number; is_locked: number; full_name: string }
        | undefined;

      if (!target) {
        db.exec('ROLLBACK');
        res.status(404).json({ error: 'Beneficiary account number was not found.' });
        return;
      }

      if (source.balance < amount) {
        db.exec('ROLLBACK');
        res.status(422).json({ error: 'Insufficient available balance to complete this transfer.' });
        return;
      }

      const nextSourceBalance = Number((source.balance - amount).toFixed(2));
      const nextTargetBalance = Number((target.balance + amount).toFixed(2));
      const outTxRef = generateTxRef();
      const inTxRef = generateTxRef();

      db.prepare('UPDATE bank_accounts SET balance = ? WHERE id = ?').run(nextSourceBalance, source.id);
      db.prepare('UPDATE bank_accounts SET balance = ? WHERE id = ?').run(nextTargetBalance, target.id);

      const descOut = `Transfer to ${target.full_name} (${maskAccountNumber(target.account_number)})${note ? ` · ${note}` : ''}`;
      const descIn = `Transfer from ${source.full_name} (${maskAccountNumber(source.account_number)})${note ? ` · ${note}` : ''}`;

      db.prepare(`
        INSERT INTO transactions (tx_ref, account_id, target_account_number, type, amount, balance_after, status, description, idempotency_key)
        VALUES (?, ?, ?, 'TRANSFER_OUT', ?, ?, 'SUCCESS', ?, ?)
      `).run(outTxRef, source.id, target.account_number, amount, nextSourceBalance, descOut, idempotencyKey);
      appendLedgerBlock(outTxRef, source.id, 'TRANSFER_OUT', amount, nextSourceBalance, descOut);

      db.prepare(`
        INSERT INTO transactions (tx_ref, account_id, target_account_number, type, amount, balance_after, status, description)
        VALUES (?, ?, ?, 'TRANSFER_IN', ?, ?, 'SUCCESS', ?)
      `).run(inTxRef, target.id, source.account_number, amount, nextTargetBalance, descIn);
      appendLedgerBlock(inTxRef, target.id, 'TRANSFER_IN', amount, nextTargetBalance, descIn);

      if (saveBeneficiary) {
        db.prepare(`
          INSERT OR IGNORE INTO beneficiaries (owner_account_id, beneficiary_name, beneficiary_account_number, bank_name)
          VALUES (?, ?, ?, 'Meridian Trust Bank')
        `).run(source.id, target.full_name, target.account_number);
      }

      if (amount >= 2500) {
        logSecurityEvent(
          'UNUSUAL_TRANSACTION',
          'WARNING',
          null,
          maskAccountNumber(source.account_number),
          `High-value transfer of ₹${amount.toFixed(2)} to ${maskAccountNumber(target.account_number)} flagged.`
        );
      }

      db.exec('COMMIT');
      broadcastWs('TRANSACTION_COMMITTED', { txRef: outTxRef, type: 'TRANSFER_OUT', amount, accountId: source.id });

      pushNotification(
        'Transfer Settled',
        `Transferred ₹${amount.toFixed(2)} to ${target.full_name} (${maskAccountNumber(target.account_number)}).`,
        'TRANSACTION',
        'SUCCESS'
      );

      const receipt = await generateReceiptPayload(outTxRef, source.id);
      const printerOfflineWarning = getComponentStatus('receipt_printer') === 'Offline';
      res.json({
        account: buildAccountSummary(s.accountId, s.authMethod, s.expiresAt),
        receipt: receipt ? { ...receipt, printerOfflineWarning } : null,
        printerOfflineWarning,
      });
    } catch (err) {
      try {
        db.exec('ROLLBACK');
      } catch {
        // ignore
      }
      console.error('Transfer error:', err);
      res.status(500).json({ error: 'Unable to process funds transfer.' });
    }
  });

  // Mini Statement & Filtered Transaction History
  app.get('/api/atm/transactions', requireAtmAuth, (req: AuthedRequest, res) => {
    const s = req.atmSession!;
    const typeFilter = typeof req.query.type === 'string' ? req.query.type : 'ALL';
    const statusFilter = typeof req.query.status === 'string' ? req.query.status : 'ALL';
    const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 10));

    let sql = 'SELECT * FROM transactions WHERE account_id = ?';
    const params: Array<string | number> = [s.accountId];

    if (typeFilter !== 'ALL') {
      sql += ' AND type = ?';
      params.push(typeFilter);
    }
    if (statusFilter !== 'ALL') {
      sql += ' AND status = ?';
      params.push(statusFilter);
    }
    if (search) {
      sql += ' AND (LOWER(tx_ref) LIKE ? OR LOWER(description) LIKE ?)';
      params.push(`%${search}%`, `%${search}%`);
    }
    sql += ' ORDER BY id DESC LIMIT ?';
    params.push(limit);

    const rows = db.prepare(sql).all(...params) as Array<{
      id: number;
      tx_ref: string;
      account_id: number;
      target_account_number: string | null;
      type: string;
      amount: number;
      balance_after: number;
      status: string;
      description: string;
      created_at: string;
    }>;

    res.json({ transactions: rows.map(mapTransactionRow) });
  });

  // Generate QR Receipt on demand for any historical transaction
  app.get('/api/atm/transactions/:txRef/receipt', requireAtmAuth, async (req: AuthedRequest, res) => {
    const s = req.atmSession!;
    const receipt = await generateReceiptPayload(String(req.params.txRef), s.accountId);
    if (!receipt) {
      res.status(404).json({ error: 'Transaction receipt not found.' });
      return;
    }
    res.json({ receipt });
  });

  // Change PIN (BCrypt hashed)
  app.post('/api/atm/change-pin', requireAtmAuth, (req: AuthedRequest, res) => {
    const s = req.atmSession!;
    const currentPin = typeof req.body?.currentPin === 'string' ? req.body.currentPin.trim() : '';
    const newPin = typeof req.body?.newPin === 'string' ? req.body.newPin.trim() : '';
    const confirmPin = typeof req.body?.confirmPin === 'string' ? req.body.confirmPin.trim() : '';

    if (!/^\d{4}$/.test(currentPin) || !/^\d{4}$/.test(newPin)) {
      res.status(400).json({ error: 'PINs must be exactly 4 numeric digits.' });
      return;
    }
    if (newPin !== confirmPin) {
      res.status(400).json({ error: 'New PIN and confirmation PIN do not match.' });
      return;
    }
    if (newPin === currentPin) {
      res.status(400).json({ error: 'New PIN must be different from your current PIN.' });
      return;
    }

    const acc = db.prepare('SELECT pin_hash, balance, account_number, card_number FROM bank_accounts WHERE id = ?').get(s.accountId) as {
      pin_hash: string;
      balance: number;
      account_number: string;
      card_number: string;
    };
    if (!bcrypt.compareSync(currentPin, acc.pin_hash)) {
      res.status(401).json({ error: 'Current PIN is incorrect.' });
      return;
    }

    const newHash = bcrypt.hashSync(newPin, 10);
    const txRef = generateTxRef();
    db.prepare('UPDATE bank_accounts SET pin_hash = ? WHERE id = ?').run(newHash, s.accountId);
    db.prepare(`
      INSERT INTO transactions (tx_ref, account_id, target_account_number, type, amount, balance_after, status, description)
      VALUES (?, ?, NULL, 'PIN_CHANGE', 0, ?, 'SUCCESS', 'ATM PIN Updated (BCrypt Secured)')
    `).run(txRef, s.accountId, acc.balance);
    logSecurityEvent('PIN_CHANGED', 'INFO', maskCardNumber(acc.card_number), maskAccountNumber(acc.account_number), 'Customer rotated ATM PIN securely.');

    res.json({ message: 'PIN updated and hashed securely.', txRef });
  });

  // Admin Authentication Status & First-Run Setup (follows securecoder-persona)
  app.get('/api/admin/auth/status', (_req, res) => {
    const envPasscode = process.env.ADMIN_PASSCODE?.trim();
    const row = db.prepare('SELECT id FROM admin_credentials WHERE id = 1').get();
    res.json({
      configured: Boolean(envPasscode || row),
      mode: envPasscode ? 'ENV_SECRET' : row ? 'CLAIMED_LOCAL' : 'NEEDS_SETUP',
    });
  });

  app.post('/api/admin/auth/setup', (req, res) => {
    const envPasscode = process.env.ADMIN_PASSCODE?.trim();
    if (envPasscode) {
      res.status(409).json({ error: 'Admin passcode is configured via environment secret.' });
      return;
    }
    const existing = db.prepare('SELECT id FROM admin_credentials WHERE id = 1').get();
    if (existing) {
      res.status(409).json({ error: 'Admin passcode has already been claimed. Please sign in.' });
      return;
    }
    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
    if (passcode.length < 4) {
      res.status(400).json({ error: 'Choose an admin passcode with at least 4 characters.' });
      return;
    }
    const hash = bcrypt.hashSync(passcode, 10);
    db.prepare('INSERT INTO admin_credentials (id, passcode_hash) VALUES (1, ?)').run(hash);
    const role = ['SUPER_ADMIN', 'AUDITOR', 'TECHNICIAN'].includes(req.body?.role) ? req.body.role : 'SUPER_ADMIN';
    const token = crypto.randomBytes(32).toString('hex');
    const expiresAt = Date.now() + ADMIN_SESSION_TTL_MS;
    db.prepare('INSERT INTO admin_sessions (token, expires_at, role) VALUES (?, ?, ?)').run(token, expiresAt, role);
    res.json({ token, expiresAt, role });
  });

  app.post('/api/admin/auth/login', (req, res) => {
    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
    const envPasscode = process.env.ADMIN_PASSCODE?.trim();
    if (envPasscode) {
      const a = Buffer.from(passcode);
      const b = Buffer.from(envPasscode);
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        res.status(401).json({ error: 'Invalid admin passcode.' });
        return;
      }
    } else {
      const row = db.prepare('SELECT passcode_hash FROM admin_credentials WHERE id = 1').get() as
        | { passcode_hash: string }
        | undefined;
      if (!row) {
        res.status(400).json({ error: 'Admin passcode is not set up yet.' });
        return;
      }
      if (!bcrypt.compareSync(passcode, row.passcode_hash)) {
        res.status(401).json({ error: 'Invalid admin passcode.' });
        return;
      }
    }
    const role = ['SUPER_ADMIN', 'AUDITOR', 'TECHNICIAN'].includes(req.body?.role) ? req.body.role : 'SUPER_ADMIN';
    const token = crypto.randomBytes(32).toString('hex');
    const expiresAt = Date.now() + ADMIN_SESSION_TTL_MS;
    db.prepare('INSERT INTO admin_sessions (token, expires_at, role) VALUES (?, ?, ?)').run(token, expiresAt, role);
    res.json({ token, expiresAt, role });
  });

  app.post('/api/admin/auth/role', requireAdminAuth, (req: AdminAuthedRequest, res) => {
    const nextRole = req.body?.role;
    if (!['SUPER_ADMIN', 'AUDITOR', 'TECHNICIAN'].includes(nextRole)) {
      res.status(400).json({ error: 'Invalid demo admin role.' });
      return;
    }
    db.prepare('UPDATE admin_sessions SET role = ? WHERE token = ?').run(nextRole, req.adminSession!.token);
    res.json({ role: nextRole });
  });

  // Admin Overview & Operations
  app.get('/api/admin/overview', requireAdminAuth, (req: AdminAuthedRequest, res) => {
    const config = getAtmConfig();
    const accounts = db
      .prepare(`
        SELECT u.id as user_id, a.id as account_id, u.full_name, u.email, u.phone,
               a.account_number, a.card_number, a.card_tier, a.balance, a.daily_limit,
               a.daily_withdrawn, a.failed_attempts, a.is_locked, a.locked_until
        FROM bank_accounts a
        JOIN users u ON u.id = a.user_id
        ORDER BY a.id ASC
      `)
      .all() as Array<{
      user_id: number;
      account_id: number;
      full_name: string;
      email: string;
      phone: string;
      account_number: string;
      card_number: string;
      card_tier: string;
      balance: number;
      daily_limit: number;
      daily_withdrawn: number;
      failed_attempts: number;
      is_locked: number;
      locked_until: string | null;
    }>;

    const recentTx = db
      .prepare(`
        SELECT t.*, u.full_name, a.account_number
        FROM transactions t
        JOIN bank_accounts a ON a.id = t.account_id
        JOIN users u ON u.id = a.user_id
        ORDER BY t.id DESC
        LIMIT 30
      `)
      .all() as Array<{
      id: number;
      tx_ref: string;
      account_id: number;
      target_account_number: string | null;
      type: string;
      amount: number;
      balance_after: number;
      status: string;
      description: string;
      created_at: string;
      full_name: string;
      account_number: string;
    }>;

    const maintRows = db
      .prepare('SELECT id, action_type, target, actor_role, details, created_at FROM maintenance_history ORDER BY id DESC LIMIT 40')
      .all() as Array<{
      id: number;
      action_type: string;
      target: string;
      actor_role: string;
      details: string;
      created_at: string;
    }>;

    const totalTxCount = (db.prepare('SELECT COUNT(*) as cnt FROM transactions').get() as { cnt: number }).cnt;
    const totalBalanceHeld = accounts.reduce((acc, row) => acc + row.balance, 0);
    const lockedAccounts = accounts.filter((r) => Boolean(r.is_locked)).length;

    res.json({
      role: req.adminSession!.role,
      atmConfig: {
        terminalId: config.terminal_id,
        branchName: config.branch_name,
        status: config.status,
        cashCassetteBalance: Number(config.cash_cassette_balance.toFixed(2)),
        sessionTimeoutSeconds: config.session_timeout_seconds,
        activeScenario: config.active_scenario || 'NORMAL',
      },
      metrics: {
        totalAccounts: accounts.length,
        lockedAccounts,
        totalBalanceHeld: Number(totalBalanceHeld.toFixed(2)),
        totalTransactions: totalTxCount,
      },
      accounts: accounts.map((a) => ({
        userId: a.user_id,
        accountId: a.account_id,
        fullName: a.full_name,
        email: a.email,
        phone: a.phone,
        accountNumber: a.account_number,
        maskedCard: maskCardNumber(a.card_number),
        cardTier: a.card_tier,
        balance: Number(a.balance.toFixed(2)),
        dailyLimit: Number(a.daily_limit.toFixed(2)),
        dailyWithdrawn: Number(a.daily_withdrawn.toFixed(2)),
        failedAttempts: a.failed_attempts,
        isLocked: Boolean(a.is_locked),
        lockedUntil: a.locked_until,
      })),
      recentTransactions: recentTx.map(mapTransactionRow),
      maintenanceHistory: maintRows.map((m) => ({
        id: m.id,
        actionType: m.action_type,
        target: m.target,
        actorRole: m.actor_role,
        details: m.details,
        createdAt: m.created_at,
      })),
    });
  });

  app.post('/api/admin/users', requireAdminAuth, requireAdminRoles(['SUPER_ADMIN']), (req: AdminAuthedRequest, res) => {
    const fullName = typeof req.body?.fullName === 'string' ? req.body.fullName.trim() : '';
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const phone = typeof req.body?.phone === 'string' ? req.body.phone.trim() : '+1 (415) 555-0100';
    const pin = typeof req.body?.pin === 'string' ? req.body.pin.trim() : '';
    const initialBalance = Number(req.body?.initialBalance ?? 2500);
    const dailyLimit = Number(req.body?.dailyLimit ?? 2500);
    const cardTier = ['Platinum', 'Classic', 'Corporate'].includes(req.body?.cardTier)
      ? req.body.cardTier
      : 'Platinum';

    if (fullName.length < 2 || !email.includes('@') || !/^\d{4}$/.test(pin)) {
      res.status(400).json({ error: 'Provide full name, valid email, and a 4-digit PIN.' });
      return;
    }
    if (!Number.isFinite(initialBalance) || initialBalance < 0 || !Number.isFinite(dailyLimit) || dailyLimit < 100) {
      res.status(400).json({ error: 'Initial balance must be >= 0 and daily limit >= ₹100.' });
      return;
    }

    const accountNumber = `100045${crypto.randomInt(100000, 999999)}`;
    const cardNumber = `45328810${crypto.randomInt(10000000, 99999999)}`;
    const pinHash = bcrypt.hashSync(pin, 10);

    try {
      db.exec('BEGIN IMMEDIATE');
      const uRes = db
        .prepare("INSERT INTO users (full_name, email, phone, role) VALUES (?, ?, ?, 'CUSTOMER')")
        .run(fullName, email, phone);
      const aRes = db
        .prepare(`
          INSERT INTO bank_accounts (
            user_id, account_number, card_number, pin_hash, balance, daily_limit,
            daily_withdrawn, last_withdrawal_date, card_tier
          ) VALUES (?, ?, ?, ?, ?, ?, 0, date('now'), ?)
        `)
        .run(Number(uRes.lastInsertRowid), accountNumber, cardNumber, pinHash, initialBalance, dailyLimit, cardTier);

      db.prepare(`
        INSERT INTO transactions (tx_ref, account_id, type, amount, balance_after, status, description)
        VALUES (?, ?, 'DEPOSIT', ?, ?, 'SUCCESS', 'Account Opening Deposit')
      `).run(generateTxRef(), Number(aRes.lastInsertRowid), initialBalance, initialBalance);

      db.exec('COMMIT');
      logMaintenance('USER_PROVISIONED', accountNumber, req.adminSession!.role, `Provisioned ${cardTier} cardholder ${fullName}.`);
      res.status(201).json({
        accountNumber,
        cardNumber: formatCardPretty(cardNumber),
        fullName,
      });
    } catch (err) {
      try {
        db.exec('ROLLBACK');
      } catch {
        // ignore
      }
      res.status(400).json({ error: 'Unable to create user (email may already exist).' });
    }
  });

  app.patch('/api/admin/accounts/:accountId/lock', requireAdminAuth, requireAdminRoles(['SUPER_ADMIN']), (req: AdminAuthedRequest, res) => {
    const accountId = Number(req.params.accountId);
    const locked = Boolean(req.body?.locked);
    if (!Number.isInteger(accountId) || accountId <= 0) {
      res.status(400).json({ error: 'Invalid account ID.' });
      return;
    }
    db.prepare(
      'UPDATE bank_accounts SET is_locked = ?, failed_attempts = ?, locked_until = NULL WHERE id = ?'
    ).run(locked ? 1 : 0, locked ? 3 : 0, accountId);
    logMaintenance(
      locked ? 'ACCOUNT_LOCKED' : 'ACCOUNT_UNLOCKED',
      `Account #${accountId}`,
      req.adminSession!.role,
      locked ? 'Card account locked by administrator.' : 'Card account unlocked and failed attempts cleared.'
    );
    res.json({ accountId, isLocked: locked });
  });

  app.patch('/api/admin/atm-status', requireAdminAuth, requireAdminRoles(['SUPER_ADMIN', 'TECHNICIAN']), (req: AdminAuthedRequest, res) => {
    const status = req.body?.status;
    const replenishAmount = Number(req.body?.replenishAmount ?? 0);
    const sessionTimeoutSeconds = Number(req.body?.sessionTimeoutSeconds ?? 0);

    if (status && ['ONLINE', 'MAINTENANCE', 'OFFLINE'].includes(status)) {
      db.prepare('UPDATE atm_config SET status = ? WHERE id = 1').run(status);
      logMaintenance('TERMINAL_STATUS', 'MTM-ATM-0428', req.adminSession!.role, `Terminal availability changed to ${status}.`);
      pushNotification('Terminal Availability Updated', `ATM status changed to ${status}.`, 'MAINTENANCE', status === 'ONLINE' ? 'INFO' : 'WARNING');
    }
    if (Number.isFinite(replenishAmount) && replenishAmount > 0 && replenishAmount <= 500000) {
      const add100 = Math.floor(replenishAmount / 100);
      if (add100 > 0) {
        db.prepare("UPDATE cash_cassettes SET note_count = MIN(capacity, note_count + ?), updated_at = datetime('now') WHERE denomination = 100").run(add100);
      }
      db.prepare('UPDATE atm_config SET cash_cassette_balance = cash_cassette_balance + ? WHERE id = 1').run(
        replenishAmount
      );
      logMaintenance('CASH_REPLENISH', 'Vault Cassettes', req.adminSession!.role, `Replenished +₹${replenishAmount.toLocaleString('en-US')} into ATM cassettes.`);
      pushNotification('Vault Replenished', `Added ₹${replenishAmount.toLocaleString('en-US')} to simulated cash cassettes.`, 'SYSTEM', 'SUCCESS');
    }
    if (Number.isFinite(sessionTimeoutSeconds) && sessionTimeoutSeconds >= 30 && sessionTimeoutSeconds <= 600) {
      db.prepare('UPDATE atm_config SET session_timeout_seconds = ? WHERE id = 1').run(sessionTimeoutSeconds);
    }
    res.json({ atmConfig: getAtmConfig() });
  });

  // ==========================================================
  // Digital Twin, Maintenance Simulator & Cash Cassettes APIs
  // ==========================================================
  app.get('/api/twin/overview', (_req, res) => {
    const config = getAtmConfig();
    const components = getComponentHealthList();
    const cassettes = getCashCassettes();
    const totalVaultCash = cassettes.reduce((sum, c) => sum + c.denomination * c.noteCount, 0);
    const offlineCount = components.filter((c) => c.status === 'Offline').length;
    const warningCount = components.filter((c) => c.status === 'Warning').length;
    const netComp = components.find((c) => c.componentId === 'network_module');
    const psuComp = components.find((c) => c.componentId === 'power_supply');

    res.json({
      simulated: true,
      disclaimer:
        'Simulated digital twin telemetry and component sensors for educational demonstration. Not connected to live banking hardware.',
      terminalId: config.terminal_id,
      atmStatus: config.status,
      ambientTempC: Number((24.2 + offlineCount * 1.4 + warningCount * 0.7).toFixed(1)),
      mainsVoltageV: psuComp?.status === 'Offline' ? 0 : psuComp?.status === 'Warning' ? 208.4 : 230.2,
      networkSignalPct: netComp?.status === 'Offline' ? 0 : netComp?.status === 'Warning' ? 54 : 98,
      uptimePercent: Number(Math.max(72, 99.9 - offlineCount * 4.5 - warningCount * 1.2).toFixed(1)),
      components,
      cassettes,
      totalVaultCash,
    });
  });

  app.patch('/api/twin/components/:id', (req, res) => {
    const componentId = String(req.params.id);
    const status = req.body?.status;
    if (!['Operational', 'Warning', 'Offline'].includes(status)) {
      res.status(400).json({ error: 'Status must be Operational, Warning, or Offline.' });
      return;
    }
    const existing = db
      .prepare('SELECT * FROM atm_component_health WHERE component_id = ?')
      .get(componentId) as { component_id: string; temperature_c: number; voltage_v: number; latency_ms: number } | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Unknown ATM component ID.' });
      return;
    }

    const baseDef = ALL_COMPONENT_DEFAULTS.find((d) => d.id === componentId);
    const nextTemp =
      status === 'Offline'
        ? Number(((baseDef?.temp ?? 35) + 18.5).toFixed(1))
        : status === 'Warning'
          ? Number(((baseDef?.temp ?? 35) + 9.2).toFixed(1))
          : (baseDef?.temp ?? 35);
    const nextVolt = status === 'Offline' ? 0 : baseDef?.voltage ?? 12;
    const nextLat = status === 'Offline' ? 999 : status === 'Warning' ? (baseDef?.latency ?? 15) * 4 : (baseDef?.latency ?? 15);
    const faultCode =
      status === 'Operational'
        ? null
        : status === 'Warning'
          ? `WARN-${componentId.slice(0, 4).toUpperCase()}-02`
          : `ERR-${componentId.slice(0, 4).toUpperCase()}-FAIL`;

    db.prepare(`
      UPDATE atm_component_health
      SET status = ?, temperature_c = ?, voltage_v = ?, latency_ms = ?, fault_code = ?, updated_at = datetime('now')
      WHERE component_id = ?
    `).run(status, nextTemp, nextVolt, nextLat, faultCode, componentId);

    if (status !== 'Operational') {
      logSecurityEvent(
        'COMPONENT_FAULT',
        status === 'Offline' ? 'CRITICAL' : 'WARNING',
        null,
        null,
        `Maintenance Simulator set ${componentId} to ${status} (${faultCode}).`
      );
      pushNotification(
        `Hardware ${status}: ${componentId}`,
        `Simulated component ${componentId} entered ${status} state (${faultCode}).`,
        'MAINTENANCE',
        status === 'Offline' ? 'CRITICAL' : 'WARNING'
      );
    }
    logMaintenance('COMPONENT_STATUS', componentId, 'TECHNICIAN', `Set component health to ${status}${faultCode ? ` (${faultCode})` : ''}.`);

    res.json({
      component: {
        componentId,
        status,
        temperatureC: nextTemp,
        voltageV: nextVolt,
        latencyMs: nextLat,
        faultCode,
      },
    });
  });

  app.post('/api/twin/restore-all', (_req, res) => {
    const stmt = db.prepare(`
      UPDATE atm_component_health
      SET status = 'Operational', temperature_c = ?, voltage_v = ?, latency_ms = ?, fault_code = NULL, updated_at = datetime('now')
      WHERE component_id = ?
    `);
    for (const d of ALL_COMPONENT_DEFAULTS) {
      stmt.run(d.temp, d.voltage, d.latency, d.id);
    }
    db.prepare("UPDATE atm_config SET status = 'ONLINE', active_scenario = 'NORMAL' WHERE id = 1").run();
    logSecurityEvent('MAINTENANCE_RESTORE', 'INFO', null, null, 'All 17 ATM hardware components restored to Operational state.');
    logMaintenance('RESTORE_ALL', 'All 17 Subsystems', 'TECHNICIAN', 'Restored all simulated components and terminal mode to ONLINE.');
    pushNotification('All Systems Restored', 'All 17 hardware subsystems restored to Operational state.', 'MAINTENANCE', 'SUCCESS');
    res.json({ restored: true, components: getComponentHealthList() });
  });

  app.patch('/api/twin/cassettes', (req, res) => {
    const updates = Array.isArray(req.body?.cassettes) ? req.body.cassettes : [];
    for (const item of updates) {
      const denom = Number(item?.denomination);
      const count = Number(item?.noteCount);
      if ([100, 50, 20, 10].includes(denom) && Number.isInteger(count) && count >= 0 && count <= 2500) {
        db.prepare(
          "UPDATE cash_cassettes SET note_count = MIN(capacity, ?), updated_at = datetime('now') WHERE denomination = ?"
        ).run(count, denom);
      }
    }
    const totalVaultCash = syncVaultBalanceFromCassettes();
    res.json({ cassettes: getCashCassettes(), totalVaultCash });
  });

  // ==========================================================
  // Security Monitoring & Live Analytics APIs
  // ==========================================================
  app.get('/api/security/overview', (req, res) => {
    const severityFilter = typeof req.query.severity === 'string' ? req.query.severity : 'ALL';
    let sql = 'SELECT * FROM security_events';
    const params: string[] = [];
    if (['INFO', 'WARNING', 'CRITICAL'].includes(severityFilter)) {
      sql += ' WHERE severity = ?';
      params.push(severityFilter);
    }
    sql += ' ORDER BY id DESC LIMIT 60';

    const events = db.prepare(sql).all(...params) as Array<{
      id: number;
      event_type: string;
      severity: 'INFO' | 'WARNING' | 'CRITICAL';
      card_masked: string | null;
      account_number: string | null;
      description: string;
      created_at: string;
    }>;

    const now = Date.now();
    const sessionRows = db
      .prepare(`
        SELECT s.token, s.account_id, s.auth_method, s.expires_at, s.created_at, u.full_name, a.account_number
        FROM atm_sessions s
        JOIN bank_accounts a ON a.id = s.account_id
        JOIN users u ON u.id = a.user_id
        WHERE s.expires_at > ?
        ORDER BY s.expires_at DESC
      `)
      .all(now) as Array<{
      token: string;
      account_id: number;
      auth_method: 'CARD_PIN' | 'CONTACTLESS_NFC';
      expires_at: number;
      created_at: string;
      full_name: string;
      account_number: string;
    }>;

    const failedLogins24h = (
      db
        .prepare("SELECT COUNT(*) as cnt FROM security_events WHERE event_type IN ('FAILED_PIN', 'ACCOUNT_LOCKED', 'UNKNOWN_CARD_ATTEMPT')")
        .get() as { cnt: number }
    ).cnt;
    const lockedAccounts = (db.prepare('SELECT COUNT(*) as cnt FROM bank_accounts WHERE is_locked = 1').get() as { cnt: number }).cnt;
    const anomalyAlerts = (
      db.prepare("SELECT COUNT(*) as cnt FROM security_events WHERE severity IN ('WARNING', 'CRITICAL')").get() as { cnt: number }
    ).cnt;

    res.json({
      simulated: true,
      summary: {
        failedLogins24h,
        lockedAccounts,
        anomalyAlerts,
        activeSessions: sessionRows.length,
      },
      events: events.map((e) => ({
        id: e.id,
        eventType: e.event_type,
        severity: e.severity,
        cardMasked: e.card_masked,
        accountNumber: e.account_number,
        description: e.description,
        createdAt: e.created_at,
      })),
      // Never expose raw bearer tokens; provide opaque SHA-256 session digest ID
      sessions: sessionRows.map((s) => ({
        sessionId: crypto.createHash('sha256').update(s.token).digest('hex').slice(0, 16),
        accountId: s.account_id,
        holderName: s.full_name,
        maskedAccount: maskAccountNumber(s.account_number),
        authMethod: s.auth_method,
        expiresAt: s.expires_at,
        createdAt: s.created_at,
      })),
    });
  });

  app.delete('/api/security/sessions/:sessionId', (req, res) => {
    const targetDigest = String(req.params.sessionId);
    const rows = db.prepare('SELECT token FROM atm_sessions').all() as Array<{ token: string }>;
    let removed = false;
    for (const r of rows) {
      const digest = crypto.createHash('sha256').update(r.token).digest('hex').slice(0, 16);
      if (digest === targetDigest) {
        db.prepare('DELETE FROM atm_sessions WHERE token = ?').run(r.token);
        removed = true;
        logSecurityEvent('SESSION_REVOKED', 'WARNING', null, null, `Active ATM session ${targetDigest} terminated from Security Monitor.`);
        break;
      }
    }
    if (!removed) {
      res.status(404).json({ error: 'Active session not found.' });
      return;
    }
    res.json({ terminated: true, sessionId: targetDigest });
  });

  app.get('/api/analytics/overview', (_req, res) => {
    const rows = db
      .prepare('SELECT type, amount, status, created_at FROM transactions ORDER BY id ASC')
      .all() as Array<{ type: string; amount: number; status: string; created_at: string }>;

    const totalTransactions = rows.length;
    const successCount = rows.filter((r) => r.status === 'SUCCESS').length;
    const failedCount = rows.filter((r) => r.status !== 'SUCCESS').length;
    const successRatePct = totalTransactions > 0 ? Number(((successCount / totalTransactions) * 100).toFixed(1)) : 100;

    let totalWithdrawn = 0;
    let totalDeposited = 0;
    let totalTransferred = 0;
    const byTypeMap = new Map<string, { count: number; volume: number }>();
    const dayMap = new Map<string, { withdrawals: number; deposits: number; transfers: number }>();

    for (const r of rows) {
      const existing = byTypeMap.get(r.type) || { count: 0, volume: 0 };
      existing.count += 1;
      existing.volume += r.amount;
      byTypeMap.set(r.type, existing);

      if (r.type === 'WITHDRAWAL') totalWithdrawn += r.amount;
      if (r.type === 'DEPOSIT') totalDeposited += r.amount;
      if (r.type === 'TRANSFER_OUT') totalTransferred += r.amount;

      const dayKey = (r.created_at || '').slice(0, 10) || 'Recent';
      const dayEntry = dayMap.get(dayKey) || { withdrawals: 0, deposits: 0, transfers: 0 };
      if (r.type === 'WITHDRAWAL') dayEntry.withdrawals += r.amount;
      else if (r.type === 'DEPOSIT') dayEntry.deposits += r.amount;
      else if (r.type === 'TRANSFER_OUT') dayEntry.transfers += r.amount;
      dayMap.set(dayKey, dayEntry);
    }

    const monetaryOps = rows.filter((r) => r.amount > 0);
    const averageTicket =
      monetaryOps.length > 0
        ? Number((monetaryOps.reduce((s, r) => s + r.amount, 0) / monetaryOps.length).toFixed(2))
        : 0;

    res.json({
      totals: {
        totalTransactions,
        successCount,
        failedCount,
        successRatePct,
        totalWithdrawn: Number(totalWithdrawn.toFixed(2)),
        totalDeposited: Number(totalDeposited.toFixed(2)),
        totalTransferred: Number(totalTransferred.toFixed(2)),
        averageTicket,
      },
      byType: Array.from(byTypeMap.entries()).map(([type, data]) => ({
        type,
        count: data.count,
        volume: Number(data.volume.toFixed(2)),
      })),
      dailySeries: Array.from(dayMap.entries())
        .slice(-7)
        .map(([day, data]) => ({
          day,
          withdrawals: Number(data.withdrawals.toFixed(2)),
          deposits: Number(data.deposits.toFixed(2)),
          transfers: Number(data.transfers.toFixed(2)),
        })),
      cassettes: getCashCassettes(),
    });
  });

  // ==========================================================
  // Smart Notifications, Educational Scenarios, Smart Insights, Demo Reset & OpenAPI Spec
  // ==========================================================
  app.get('/api/notifications', (_req, res) => {
    const rows = db
      .prepare('SELECT id, title, message, category, severity, is_read, created_at FROM notifications ORDER BY id DESC LIMIT 50')
      .all() as Array<{
      id: number;
      title: string;
      message: string;
      category: 'TRANSACTION' | 'LOW_CASH' | 'MAINTENANCE' | 'SECURITY' | 'SYSTEM';
      severity: 'INFO' | 'SUCCESS' | 'WARNING' | 'CRITICAL';
      is_read: number;
      created_at: string;
    }>;
    const unreadCount = rows.filter((r) => !r.is_read).length;
    res.json({
      unreadCount,
      notifications: rows.map((r) => ({
        id: r.id,
        title: r.title,
        message: r.message,
        category: r.category,
        severity: r.severity,
        isRead: Boolean(r.is_read),
        createdAt: r.created_at,
      })),
    });
  });

  app.patch('/api/notifications/:id/read', (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid notification ID.' });
      return;
    }
    db.prepare('UPDATE notifications SET is_read = 1 WHERE id = ?').run(id);
    res.json({ id, isRead: true });
  });

  app.post('/api/notifications/read-all', (_req, res) => {
    db.prepare('UPDATE notifications SET is_read = 1 WHERE is_read = 0').run();
    res.json({ updated: true });
  });

  app.post('/api/scenarios/apply', (req, res) => {
    const scenario = String(req.body?.scenario || '').toUpperCase();
    const valid = [
      'NORMAL',
      'LOW_CASH',
      'PRINTER_UNAVAILABLE',
      'NETWORK_UNAVAILABLE',
      'DISPENSER_UNAVAILABLE',
      'MAINTENANCE_MODE',
    ];
    if (!valid.includes(scenario)) {
      res.status(400).json({ error: 'Unsupported simulation scenario ID.' });
      return;
    }

    // Reset all 17 components first so scenarios are deterministic
    const resetStmt = db.prepare(`
      UPDATE atm_component_health
      SET status = 'Operational', temperature_c = ?, voltage_v = ?, latency_ms = ?, fault_code = NULL, updated_at = datetime('now')
      WHERE component_id = ?
    `);
    for (const d of ALL_COMPONENT_DEFAULTS) {
      resetStmt.run(d.temp, d.voltage, d.latency, d.id);
    }

    // Restore standard cassette inventory unless LOW_CASH
    const setCass = db.prepare("UPDATE cash_cassettes SET note_count = ?, updated_at = datetime('now') WHERE denomination = ?");
    if (scenario === 'LOW_CASH') {
      setCass.run(2, 100);
      setCass.run(4, 50);
      setCass.run(12, 20);
      setCass.run(15, 10);
      db.prepare("UPDATE atm_component_health SET status = 'Warning', fault_code = 'WARN-CASH-LOW' WHERE component_id = 'cash_cassettes'").run();
      db.prepare("UPDATE atm_config SET status = 'ONLINE', active_scenario = 'LOW_CASH' WHERE id = 1").run();
      pushNotification('Scenario: Low Cash Reserve', 'Vault inventory reduced to ₹790 across cassettes to demonstrate low-cash fallback and limits.', 'LOW_CASH', 'WARNING');
      logMaintenance('SCENARIO_APPLIED', 'LOW_CASH', 'SIMULATOR', 'Triggered Low-Cash Cassette simulation (₹790 remaining).');
    } else if (scenario === 'PRINTER_UNAVAILABLE') {
      setCass.run(400, 100);
      setCass.run(500, 50);
      setCass.run(1100, 20);
      setCass.run(750, 10);
      db.prepare("UPDATE atm_component_health SET status = 'Offline', fault_code = 'ERR-PRN-PAPER', latency_ms = 999 WHERE component_id = 'receipt_printer'").run();
      db.prepare("UPDATE atm_config SET status = 'ONLINE', active_scenario = 'PRINTER_UNAVAILABLE' WHERE id = 1").run();
      pushNotification('Scenario: Receipt Printer Offline', 'Thermal printer simulated offline. Transactions fall back safely to QR digital receipts.', 'MAINTENANCE', 'WARNING');
      logMaintenance('SCENARIO_APPLIED', 'PRINTER_UNAVAILABLE', 'SIMULATOR', 'Simulated thermal receipt printer paper-out fault.');
    } else if (scenario === 'NETWORK_UNAVAILABLE') {
      setCass.run(400, 100);
      setCass.run(500, 50);
      setCass.run(1100, 20);
      setCass.run(750, 10);
      db.prepare("UPDATE atm_component_health SET status = 'Offline', voltage_v = 0, latency_ms = 999, fault_code = 'ERR-NET-TLS' WHERE component_id = 'network_module'").run();
      db.prepare("UPDATE atm_config SET status = 'ONLINE', active_scenario = 'NETWORK_UNAVAILABLE' WHERE id = 1").run();
      pushNotification('Scenario: Network Link Down', 'Network module simulated offline. PIN authentication and transfers safely blocked.', 'MAINTENANCE', 'CRITICAL');
      logMaintenance('SCENARIO_APPLIED', 'NETWORK_UNAVAILABLE', 'SIMULATOR', 'Simulated TLS network uplink outage.');
    } else if (scenario === 'DISPENSER_UNAVAILABLE') {
      setCass.run(400, 100);
      setCass.run(500, 50);
      setCass.run(1100, 20);
      setCass.run(750, 10);
      db.prepare("UPDATE atm_component_health SET status = 'Offline', temperature_c = 55.2, fault_code = 'ERR-DISP-JAM' WHERE component_id = 'cash_dispenser'").run();
      db.prepare("UPDATE atm_config SET status = 'ONLINE', active_scenario = 'DISPENSER_UNAVAILABLE' WHERE id = 1").run();
      pushNotification('Scenario: Cash Dispenser Jam', 'Cash Dispenser simulated offline. Withdrawals disabled while Deposits/Balance stay available.', 'MAINTENANCE', 'CRITICAL');
      logMaintenance('SCENARIO_APPLIED', 'DISPENSER_UNAVAILABLE', 'SIMULATOR', 'Simulated presenter shutter jam on cash_dispenser.');
    } else if (scenario === 'MAINTENANCE_MODE') {
      setCass.run(400, 100);
      setCass.run(500, 50);
      setCass.run(1100, 20);
      setCass.run(750, 10);
      db.prepare("UPDATE atm_component_health SET status = 'Warning', fault_code = 'MAINT-SVC-01' WHERE component_id IN ('internal_controller', 'sensors')").run();
      db.prepare("UPDATE atm_config SET status = 'MAINTENANCE', active_scenario = 'MAINTENANCE_MODE' WHERE id = 1").run();
      pushNotification('Scenario: Maintenance Mode', 'ATM terminal placed in safe Maintenance Mode during technician inspection.', 'MAINTENANCE', 'WARNING');
      logMaintenance('SCENARIO_APPLIED', 'MAINTENANCE_MODE', 'SIMULATOR', 'Activated ATM Maintenance Mode across terminal.');
    } else {
      setCass.run(400, 100);
      setCass.run(500, 50);
      setCass.run(1100, 20);
      setCass.run(750, 10);
      db.prepare("UPDATE atm_config SET status = 'ONLINE', active_scenario = 'NORMAL' WHERE id = 1").run();
      pushNotification('Normal Operation Active', 'All 17 subsystems online and cassettes fully stocked (₹94,500).', 'SYSTEM', 'SUCCESS');
      logMaintenance('SCENARIO_APPLIED', 'NORMAL', 'SIMULATOR', 'Restored Normal ATM Operation scenario.');
    }

    syncVaultBalanceFromCassettes();
    logSecurityEvent('SCENARIO_CHANGED', scenario === 'NORMAL' ? 'INFO' : 'WARNING', null, null, `Simulation scenario set to ${scenario}.`);
    res.json({ scenario, config: getAtmConfig(), components: getComponentHealthList(), cassettes: getCashCassettes() });
  });

  app.get('/api/scenarios/history', (_req, res) => {
    const rows = db
      .prepare('SELECT id, action_type, target, actor_role, details, created_at FROM maintenance_history ORDER BY id DESC LIMIT 40')
      .all() as Array<{
      id: number;
      action_type: string;
      target: string;
      actor_role: string;
      details: string;
      created_at: string;
    }>;
    res.json({
      history: rows.map((r) => ({
        id: r.id,
        actionType: r.action_type,
        target: r.target,
        actorRole: r.actor_role,
        details: r.details,
        createdAt: r.created_at,
      })),
    });
  });

  app.get('/api/insights/overview', (_req, res) => {
    const rows = db
      .prepare(`
        SELECT t.*, u.full_name, a.account_number
        FROM transactions t
        JOIN bank_accounts a ON a.id = t.account_id
        JOIN users u ON u.id = a.user_id
        ORDER BY t.id DESC
      `)
      .all() as Array<{
      id: number;
      tx_ref: string;
      account_id: number;
      target_account_number: string | null;
      type: string;
      amount: number;
      balance_after: number;
      status: string;
      description: string;
      created_at: string;
      full_name: string;
      account_number: string;
    }>;

    const categoryAgg: Record<string, { count: number; volume: number; color: string }> = {
      'Cash Withdrawals': { count: 0, volume: 0, color: '#06b6d4' },
      'Peer Transfers': { count: 0, volume: 0, color: '#3b82f6' },
      'Cash Deposits': { count: 0, volume: 0, color: '#10b981' },
      'Security & Enquiries': { count: 0, volume: 0, color: '#8b5cf6' },
    };

    let totalInflow = 0;
    let totalOutflow = 0;
    const monthMap = new Map<string, { inflow: number; outflow: number; txCount: number }>();

    for (const r of rows) {
      const period = (r.created_at || '').slice(0, 7) || '2026-12';
      const m = monthMap.get(period) || { inflow: 0, outflow: 0, txCount: 0 };
      m.txCount += 1;

      if (r.type === 'WITHDRAWAL') {
        categoryAgg['Cash Withdrawals'].count += 1;
        categoryAgg['Cash Withdrawals'].volume += r.amount;
        totalOutflow += r.amount;
        m.outflow += r.amount;
      } else if (r.type === 'TRANSFER_OUT' || r.type === 'TRANSFER_IN') {
        categoryAgg['Peer Transfers'].count += 1;
        categoryAgg['Peer Transfers'].volume += r.amount;
        if (r.type === 'TRANSFER_OUT') {
          totalOutflow += r.amount;
          m.outflow += r.amount;
        } else {
          totalInflow += r.amount;
          m.inflow += r.amount;
        }
      } else if (r.type === 'DEPOSIT') {
        categoryAgg['Cash Deposits'].count += 1;
        categoryAgg['Cash Deposits'].volume += r.amount;
        totalInflow += r.amount;
        m.inflow += r.amount;
      } else {
        categoryAgg['Security & Enquiries'].count += 1;
      }
      monthMap.set(period, m);
    }

    const totalVolume = Object.values(categoryAgg).reduce((s, c) => s + c.volume, 0);
    const categories = Object.entries(categoryAgg).map(([category, v]) => ({
      category,
      count: v.count,
      volume: Number(v.volume.toFixed(2)),
      sharePct: totalVolume > 0 ? Number(((v.volume / totalVolume) * 100).toFixed(1)) : 0,
      color: v.color,
    }));

    const netFlow = Number((totalInflow - totalOutflow).toFixed(2));
    const withdrawalShare = categories.find((c) => c.category === 'Cash Withdrawals')?.sharePct ?? 0;

    const highlights = [
      {
        title: netFlow >= 0 ? 'Positive Net Liquidity Flow' : 'Net Cash Outflow Observed',
        detail: `Simulated deposits and inbound transfers exceed outflows by ₹${Math.abs(netFlow).toLocaleString('en-US', { minimumFractionDigits: 2 })}${netFlow < 0 ? ' (net outflow)' : ''}.`,
        tone: (netFlow >= 0 ? 'positive' : 'caution') as 'positive' | 'caution' | 'info',
      },
      {
        title: 'ATM Cash Demand Concentration',
        detail: `Cash withdrawals represent ${withdrawalShare}% of total simulated monetary volume across ${categoryAgg['Cash Withdrawals'].count} dispenser cycles.`,
        tone: 'info' as const,
      },
      {
        title: 'Security & Ledger Hygiene',
        detail: `${categoryAgg['Security & Enquiries'].count} balance enquiries and PIN hygiene actions recorded alongside atomic ledger commits.`,
        tone: 'positive' as const,
      },
    ];

    res.json({
      generatedAt: new Date().toISOString(),
      totalVolume: Number(totalVolume.toFixed(2)),
      totalInflow: Number(totalInflow.toFixed(2)),
      totalOutflow: Number(totalOutflow.toFixed(2)),
      netFlow,
      transactionCount: rows.length,
      categories,
      monthlySummaries: Array.from(monthMap.entries()).map(([period, v]) => ({
        period,
        inflow: Number(v.inflow.toFixed(2)),
        outflow: Number(v.outflow.toFixed(2)),
        txCount: v.txCount,
      })),
      highlights,
      recentTransactions: rows.slice(0, 20).map(mapTransactionRow),
    });
  });

  // ==========================================================
  // 1. Agentic Banking Intelligence (Plan -> Validate -> Confirm -> Execute)
  // ==========================================================
  app.get('/api/agent/history', (req, res) => {
    const authHeader = req.headers.authorization;
    let accountId: number | null = null;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.slice(7).trim();
      const sess = db
        .prepare('SELECT account_id FROM atm_sessions WHERE token = ? AND expires_at > ?')
        .get(token, Date.now()) as { account_id: number } | undefined;
      if (sess) accountId = sess.account_id;
    }

    const rows = (
      accountId
        ? db.prepare('SELECT * FROM agent_workflows WHERE account_id = ? ORDER BY id DESC LIMIT 20').all(accountId)
        : db.prepare('SELECT * FROM agent_workflows ORDER BY id DESC LIMIT 20').all()
    ) as Array<{
      id: number;
      workflow_ref: string;
      account_id: number | null;
      holder_name: string;
      prompt: string;
      ai_summary: string;
      risk_assessment: 'LOW' | 'MEDIUM' | 'HIGH';
      status: 'PROPOSED' | 'EXECUTED' | 'REJECTED' | 'BLOCKED';
      steps_json: string;
      validation_errors_json: string;
      confirmed_by_customer: number;
      created_at: string;
      executed_at: string | null;
    }>;

    res.json({
      workflows: rows.map((r) => ({
        id: r.id,
        workflowRef: r.workflow_ref,
        accountId: r.account_id,
        holderName: r.holder_name,
        prompt: r.prompt,
        aiSummary: r.ai_summary,
        riskAssessment: r.risk_assessment,
        status: r.status,
        steps: JSON.parse(r.steps_json),
        validationErrors: JSON.parse(r.validation_errors_json),
        confirmedByCustomer: Boolean(r.confirmed_by_customer),
        createdAt: r.created_at,
        executedAt: r.executed_at,
      })),
    });
  });

  app.post('/api/agent/plan', requireAtmAuth, async (req: AuthedRequest, res) => {
    const s = req.atmSession!;
    const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
    if (!prompt || prompt.length > 500) {
      res.status(400).json({ error: 'Provide a banking instruction between 1 and 500 characters.' });
      return;
    }

    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured in server environment secrets. Add it in AI Studio Secrets to enable Agentic Banking Planning.',
      });
      return;
    }

    const account = buildAccountSummary(s.accountId, s.authMethod, s.expiresAt);
    const beneficiaries = db
      .prepare('SELECT beneficiary_name, beneficiary_account_number FROM beneficiaries WHERE owner_account_id = ?')
      .all(s.accountId) as Array<{ beneficiary_name: string; beneficiary_account_number: string }>;
    const allSandboxAccounts = db
      .prepare('SELECT u.full_name, a.account_number FROM bank_accounts a JOIN users u ON u.id = a.user_id WHERE a.id != ?')
      .all(s.accountId) as Array<{ full_name: string; account_number: string }>;
    const cassettes = getCashCassettes();

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `You are the ATM NEXUS X Agentic Banking Planner (a simulated educational Indian Rupee ₹ / INR ATM system).
Important rule: You ONLY generate a structured multi-step proposal. You NEVER execute transactions directly.
Customer account context:
- Holder: ${account.holderName}
- Balance: ₹${account.balance}
- Remaining Daily Withdrawal Limit: ₹${account.remainingDailyLimit}
- Known Beneficiaries: ${JSON.stringify(beneficiaries)}
- Directory Accounts: ${JSON.stringify(allSandboxAccounts)}

Customer Instruction: "${prompt}"

Break the instruction into clear ordered steps using ONLY these actionType values:
- BALANCE_CHECK
- VERIFY_LIMITS
- WITHDRAW (requires numeric amount in INR)
- DEPOSIT (requires numeric amount in INR)
- TRANSFER (requires numeric amount in INR and targetAccountNumber matched from beneficiaries/directory if named)
- UNSUPPORTED (use if the request asks for unsupported real-world banking, crypto, loans, or external wires)

Provide a concise aiSummary, riskAssessment (LOW, MEDIUM, HIGH), and ordered steps array.`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              aiSummary: { type: Type.STRING },
              riskAssessment: { type: Type.STRING, enum: ['LOW', 'MEDIUM', 'HIGH'] },
              steps: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    actionType: {
                      type: Type.STRING,
                      enum: ['BALANCE_CHECK', 'VERIFY_LIMITS', 'WITHDRAW', 'DEPOSIT', 'TRANSFER', 'UNSUPPORTED'],
                    },
                    title: { type: Type.STRING },
                    amount: { type: Type.NUMBER, nullable: true },
                    targetAccountNumber: { type: Type.STRING, nullable: true },
                    note: { type: Type.STRING, nullable: true },
                  },
                  required: ['actionType', 'title'],
                },
              },
            },
            required: ['aiSummary', 'riskAssessment', 'steps'],
          },
        },
      });

      const rawText = response.text;
      if (!rawText) {
        res.status(502).json({ error: 'Gemini returned an empty workflow proposal.' });
        return;
      }

      const plan = JSON.parse(rawText) as {
        aiSummary: string;
        riskAssessment: 'LOW' | 'MEDIUM' | 'HIGH';
        steps: Array<{
          actionType: 'BALANCE_CHECK' | 'VERIFY_LIMITS' | 'WITHDRAW' | 'DEPOSIT' | 'TRANSFER' | 'UNSUPPORTED';
          title: string;
          amount?: number | null;
          targetAccountNumber?: string | null;
          note?: string | null;
        }>;
      };

      // Deterministic backend validation (Java-parity rule engine)
      let projectedBalance = account.balance;
      let projectedDailyWithdrawn = account.dailyWithdrawn;
      const validationErrors: string[] = [];
      const validatedSteps = (plan.steps || []).slice(0, 6).map((st, idx) => {
        const amt = st.amount !== null && st.amount !== undefined ? Number(st.amount) : null;
        const target = st.targetAccountNumber ? String(st.targetAccountNumber).replace(/\D/g, '') : null;
        let validationStatus: 'VALID' | 'BLOCKED' | 'WARNING' = 'VALID';
        let validationReason = 'Passed deterministic account, limit, and cassette rules.';

        if (st.actionType === 'UNSUPPORTED') {
          validationStatus = 'BLOCKED';
          validationReason = 'Operation outside permitted simulated ATM banking capabilities.';
        } else if (st.actionType === 'WITHDRAW') {
          if (!amt || !Number.isFinite(amt) || amt <= 0 || amt % 10 !== 0 || amt > 10000) {
            validationStatus = 'BLOCKED';
            validationReason = 'Withdrawal amount must be a positive multiple of ₹10 up to ₹10,000.';
          } else if (projectedBalance < amt) {
            validationStatus = 'BLOCKED';
            validationReason = `Insufficient projected balance (₹${projectedBalance.toFixed(2)} < ₹${amt.toFixed(2)}).`;
          } else if (projectedDailyWithdrawn + amt > account.dailyLimit) {
            validationStatus = 'BLOCKED';
            validationReason = `Exceeds daily withdrawal limit of ₹${account.dailyLimit.toFixed(2)}.`;
          } else if (!calculateNoteDispense(amt, cassettes)) {
            validationStatus = 'BLOCKED';
            validationReason = 'ATM denomination cassettes cannot dispense this exact amount.';
          } else {
            projectedBalance = Number((projectedBalance - amt).toFixed(2));
            projectedDailyWithdrawn = Number((projectedDailyWithdrawn + amt).toFixed(2));
            if (amt >= 1000) {
              validationStatus = 'WARNING';
              validationReason = 'Valid withdrawal >= ₹1,000; requires customer review before dispensing.';
            }
          }
        } else if (st.actionType === 'DEPOSIT') {
          if (!amt || !Number.isFinite(amt) || amt <= 0 || amt > 25000) {
            validationStatus = 'BLOCKED';
            validationReason = 'Deposit amount must be between ₹1 and ₹25,000.';
          } else {
            projectedBalance = Number((projectedBalance + amt).toFixed(2));
          }
        } else if (st.actionType === 'TRANSFER') {
          if (!amt || !Number.isFinite(amt) || amt <= 0 || amt > 50000) {
            validationStatus = 'BLOCKED';
            validationReason = 'Transfer amount must be between ₹1 and ₹50,000.';
          } else if (!target || target === account.accountNumber) {
            validationStatus = 'BLOCKED';
            validationReason = 'Valid external beneficiary account number is required.';
          } else {
            const exists = db.prepare('SELECT id FROM bank_accounts WHERE account_number = ?').get(target);
            if (!exists) {
              validationStatus = 'BLOCKED';
              validationReason = `Beneficiary account ${target} was not found in Meridian Trust directory.`;
            } else if (projectedBalance < amt) {
              validationStatus = 'BLOCKED';
              validationReason = `Insufficient projected balance (₹${projectedBalance.toFixed(2)} < ₹${amt.toFixed(2)}).`;
            } else {
              projectedBalance = Number((projectedBalance - amt).toFixed(2));
            }
          }
        }

        if (validationStatus === 'BLOCKED') {
          validationErrors.push(`Step ${idx + 1}: ${validationReason}`);
        }

        return {
          stepNumber: idx + 1,
          actionType: st.actionType,
          title: st.title,
          amount: amt,
          targetAccountNumber: target,
          note: st.note || null,
          validationStatus,
          validationReason,
          executed: false,
          txRef: null as string | null,
        };
      });

      const hasBlocked = validatedSteps.some((st) => st.validationStatus === 'BLOCKED') || validatedSteps.length === 0;
      const status = hasBlocked ? 'BLOCKED' : 'PROPOSED';
      const workflowRef = `AGT-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

      db.prepare(`
        INSERT INTO agent_workflows (
          workflow_ref, account_id, holder_name, prompt, ai_summary,
          risk_assessment, status, steps_json, validation_errors_json, confirmed_by_customer
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
      `).run(
        workflowRef,
        s.accountId,
        account.holderName,
        prompt,
        plan.aiSummary,
        plan.riskAssessment || 'LOW',
        status,
        JSON.stringify(validatedSteps),
        JSON.stringify(validationErrors)
      );

      broadcastWs('AGENT_STEP_UPDATED', { workflowRef, status, stepCount: validatedSteps.length });

      const inserted = db.prepare('SELECT * FROM agent_workflows WHERE workflow_ref = ?').get(workflowRef) as {
        id: number;
        created_at: string;
      };

      res.json({
        workflow: {
          id: inserted.id,
          workflowRef,
          accountId: s.accountId,
          holderName: account.holderName,
          prompt,
          aiSummary: plan.aiSummary,
          riskAssessment: plan.riskAssessment || 'LOW',
          status,
          steps: validatedSteps,
          validationErrors,
          confirmedByCustomer: false,
          createdAt: inserted.created_at,
          executedAt: null,
        },
      });
    } catch (err) {
      console.error('Agentic planner error:', err);
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Unable to generate AI workflow proposal.',
      });
    }
  });

  app.post('/api/agent/execute', requireAtmAuth, (req: AuthedRequest, res) => {
    const s = req.atmSession!;
    const workflowRef = typeof req.body?.workflowRef === 'string' ? req.body.workflowRef.trim() : '';
    const confirmExecution = req.body?.confirmExecution === true;

    if (!confirmExecution) {
      res.status(400).json({ error: 'Explicit customer confirmation (confirmExecution: true) is required before execution.' });
      return;
    }
    if (!workflowRef) {
      res.status(400).json({ error: 'Missing workflowRef.' });
      return;
    }

    const row = db
      .prepare('SELECT * FROM agent_workflows WHERE workflow_ref = ? AND account_id = ?')
      .get(workflowRef, s.accountId) as
      | {
          id: number;
          workflow_ref: string;
          account_id: number;
          holder_name: string;
          prompt: string;
          ai_summary: string;
          risk_assessment: 'LOW' | 'MEDIUM' | 'HIGH';
          status: string;
          steps_json: string;
          validation_errors_json: string;
          created_at: string;
        }
      | undefined;

    if (!row) {
      res.status(404).json({ error: 'Workflow proposal not found for this authenticated ATM session.' });
      return;
    }
    if (row.status !== 'PROPOSED') {
      res.status(409).json({ error: `Workflow is already in '${row.status}' state and cannot be re-executed.` });
      return;
    }

    const steps = JSON.parse(row.steps_json) as Array<{
      stepNumber: number;
      actionType: 'BALANCE_CHECK' | 'VERIFY_LIMITS' | 'WITHDRAW' | 'DEPOSIT' | 'TRANSFER' | 'UNSUPPORTED';
      title: string;
      amount: number | null;
      targetAccountNumber: string | null;
      note: string | null;
      validationStatus: 'VALID' | 'BLOCKED' | 'WARNING';
      validationReason: string;
      executed?: boolean;
      txRef?: string | null;
    }>;

    if (steps.some((st) => st.validationStatus === 'BLOCKED')) {
      res.status(422).json({ error: 'Workflow contains blocked steps and cannot be executed.' });
      return;
    }

    const config = getAtmConfig();
    if (config.status !== 'ONLINE') {
      res.status(503).json({ error: `ATM terminal is ${config.status}. Execution paused.` });
      return;
    }

    normalizeDailyWithdrawn(s.accountId);

    try {
      db.exec('BEGIN IMMEDIATE');
      const executedAt = new Date().toISOString();

      for (const step of steps) {
        const acc = db
          .prepare('SELECT balance, daily_limit, daily_withdrawn, account_number FROM bank_accounts WHERE id = ?')
          .get(s.accountId) as { balance: number; daily_limit: number; daily_withdrawn: number; account_number: string };

        const txRef = generateTxRef();

        if (step.actionType === 'BALANCE_CHECK' || step.actionType === 'VERIFY_LIMITS') {
          const desc = `Agentic ${step.actionType === 'BALANCE_CHECK' ? 'Balance Check' : 'Limit Verification'} (${workflowRef})`;
          db.prepare(`
            INSERT INTO transactions (tx_ref, account_id, target_account_number, type, amount, balance_after, status, description)
            VALUES (?, ?, NULL, 'BALANCE_ENQUIRY', 0, ?, 'SUCCESS', ?)
          `).run(txRef, s.accountId, acc.balance, desc);
          appendLedgerBlock(txRef, s.accountId, 'BALANCE_ENQUIRY', 0, acc.balance, desc);
          step.executed = true;
          step.txRef = txRef;
        } else if (step.actionType === 'WITHDRAW') {
          const amt = Number(step.amount);
          const cassettes = getCashCassettes();
          const notes = calculateNoteDispense(amt, cassettes);
          if (!notes) throw new Error(`Cassettes cannot dispense ₹${amt} in step ${step.stepNumber}.`);
          if (acc.balance < amt) throw new Error(`Insufficient balance for step ${step.stepNumber}.`);
          if (acc.daily_withdrawn + amt > acc.daily_limit) throw new Error(`Exceeds daily limit at step ${step.stepNumber}.`);

          const nextBal = Number((acc.balance - amt).toFixed(2));
          const nextWithdrawn = Number((acc.daily_withdrawn + amt).toFixed(2));
          db.prepare("UPDATE bank_accounts SET balance = ?, daily_withdrawn = ?, last_withdrawal_date = date('now') WHERE id = ?").run(
            nextBal,
            nextWithdrawn,
            s.accountId
          );
          for (const n of notes) {
            db.prepare("UPDATE cash_cassettes SET note_count = MAX(0, note_count - ?), updated_at = datetime('now') WHERE denomination = ?").run(
              n.count,
              n.denomination
            );
          }
          syncVaultBalanceFromCassettes();
          const desc = `Agentic Withdrawal (${workflowRef}) · ${notes.map((n) => `${n.count}x₹${n.denomination}`).join(' ')}`;
          db.prepare(`
            INSERT INTO transactions (tx_ref, account_id, target_account_number, type, amount, balance_after, status, description)
            VALUES (?, ?, NULL, 'WITHDRAWAL', ?, ?, 'SUCCESS', ?)
          `).run(txRef, s.accountId, amt, nextBal, desc);
          appendLedgerBlock(txRef, s.accountId, 'WITHDRAWAL', amt, nextBal, desc);
          step.executed = true;
          step.txRef = txRef;
        } else if (step.actionType === 'DEPOSIT') {
          const amt = Number(step.amount);
          const nextBal = Number((acc.balance + amt).toFixed(2));
          db.prepare('UPDATE bank_accounts SET balance = ? WHERE id = ?').run(nextBal, s.accountId);
          db.prepare('UPDATE atm_config SET cash_cassette_balance = cash_cassette_balance + ? WHERE id = 1').run(amt);
          const desc = `Agentic Deposit (${workflowRef})`;
          db.prepare(`
            INSERT INTO transactions (tx_ref, account_id, target_account_number, type, amount, balance_after, status, description)
            VALUES (?, ?, NULL, 'DEPOSIT', ?, ?, 'SUCCESS', ?)
          `).run(txRef, s.accountId, amt, nextBal, desc);
          appendLedgerBlock(txRef, s.accountId, 'DEPOSIT', amt, nextBal, desc);
          step.executed = true;
          step.txRef = txRef;
        } else if (step.actionType === 'TRANSFER') {
          const amt = Number(step.amount);
          const targetAccNum = String(step.targetAccountNumber || '').replace(/\D/g, '');
          const target = db
            .prepare('SELECT a.id, a.balance, a.account_number, u.full_name FROM bank_accounts a JOIN users u ON u.id = a.user_id WHERE a.account_number = ?')
            .get(targetAccNum) as { id: number; balance: number; account_number: string; full_name: string } | undefined;
          if (!target) throw new Error(`Beneficiary ${targetAccNum} not found.`);
          if (acc.balance < amt) throw new Error(`Insufficient balance for transfer in step ${step.stepNumber}.`);
          const nextSrc = Number((acc.balance - amt).toFixed(2));
          const nextDst = Number((target.balance + amt).toFixed(2));
          db.prepare('UPDATE bank_accounts SET balance = ? WHERE id = ?').run(nextSrc, s.accountId);
          db.prepare('UPDATE bank_accounts SET balance = ? WHERE id = ?').run(nextDst, target.id);
          const descOut = `Agentic Transfer (${workflowRef}) to ${target.full_name}`;
          const descIn = `Agentic Transfer (${workflowRef}) from ${row.holder_name}`;
          db.prepare(`
            INSERT INTO transactions (tx_ref, account_id, target_account_number, type, amount, balance_after, status, description)
            VALUES (?, ?, ?, 'TRANSFER_OUT', ?, ?, 'SUCCESS', ?)
          `).run(txRef, s.accountId, target.account_number, amt, nextSrc, descOut);
          appendLedgerBlock(txRef, s.accountId, 'TRANSFER_OUT', amt, nextSrc, descOut);
          const inRef = generateTxRef();
          db.prepare(`
            INSERT INTO transactions (tx_ref, account_id, target_account_number, type, amount, balance_after, status, description)
            VALUES (?, ?, ?, 'TRANSFER_IN', ?, ?, 'SUCCESS', ?)
          `).run(inRef, target.id, acc.account_number, amt, nextDst, descIn);
          appendLedgerBlock(inRef, target.id, 'TRANSFER_IN', amt, nextDst, descIn);
          step.executed = true;
          step.txRef = txRef;
        }
      }

      db.prepare(`
        UPDATE agent_workflows
        SET status = 'EXECUTED', confirmed_by_customer = 1, steps_json = ?, executed_at = ?
        WHERE id = ?
      `).run(JSON.stringify(steps), executedAt, row.id);

      db.exec('COMMIT');

      pushNotification(
        'Agentic Workflow Executed',
        `Customer-confirmed AI workflow ${workflowRef} completed (${steps.length} steps).`,
        'TRANSACTION',
        'SUCCESS'
      );
      broadcastWs('AGENT_STEP_UPDATED', { workflowRef, status: 'EXECUTED', stepCount: steps.length });
      broadcastWs('TRANSACTION_COMMITTED', { source: 'AGENTIC_WORKFLOW', workflowRef, accountId: s.accountId });

      res.json({
        account: buildAccountSummary(s.accountId, s.authMethod, s.expiresAt),
        workflow: {
          id: row.id,
          workflowRef,
          accountId: row.account_id,
          holderName: row.holder_name,
          prompt: row.prompt,
          aiSummary: row.ai_summary,
          riskAssessment: row.risk_assessment,
          status: 'EXECUTED',
          steps,
          validationErrors: JSON.parse(row.validation_errors_json),
          confirmedByCustomer: true,
          createdAt: row.created_at,
          executedAt,
        },
      });
    } catch (err) {
      try {
        db.exec('ROLLBACK');
      } catch {
        // ignore
      }
      res.status(422).json({ error: err instanceof Error ? err.message : 'Unable to execute workflow.' });
    }
  });

  app.post('/api/agent/:workflowRef/reject', requireAtmAuth, (req: AuthedRequest, res) => {
    const s = req.atmSession!;
    const workflowRef = String(req.params.workflowRef || '');
    const result = db
      .prepare("UPDATE agent_workflows SET status = 'REJECTED' WHERE workflow_ref = ? AND account_id = ? AND status = 'PROPOSED'")
      .run(workflowRef, s.accountId);
    if (result.changes === 0) {
      res.status(404).json({ error: 'Proposed workflow not found or already finalized.' });
      return;
    }
    broadcastWs('AGENT_STEP_UPDATED', { workflowRef, status: 'REJECTED' });
    res.json({ workflowRef, status: 'REJECTED' });
  });

  // ==========================================================
  // 2. AI Fraud Intelligence Graph
  // ==========================================================
  app.get('/api/fraud-graph', (_req, res) => {
    const accRows = db
      .prepare(`
        SELECT a.id, a.account_number, a.balance, a.failed_attempts, a.is_locked, a.card_tier, u.full_name
        FROM bank_accounts a JOIN users u ON u.id = a.user_id ORDER BY a.id ASC
      `)
      .all() as Array<{
      id: number;
      account_number: string;
      balance: number;
      failed_attempts: number;
      is_locked: number;
      card_tier: string;
      full_name: string;
    }>;

    const txRows = db
      .prepare('SELECT id, tx_ref, account_id, target_account_number, type, amount, created_at FROM transactions ORDER BY id DESC LIMIT 100')
      .all() as Array<{
      id: number;
      tx_ref: string;
      account_id: number;
      target_account_number: string | null;
      type: string;
      amount: number;
      created_at: string;
    }>;

    const secRows = db
      .prepare('SELECT id, event_type, severity, account_number, description, created_at FROM security_events ORDER BY id DESC LIMIT 40')
      .all() as Array<{
      id: number;
      event_type: string;
      severity: string;
      account_number: string | null;
      description: string;
      created_at: string;
    }>;

    const benRows = db
      .prepare('SELECT owner_account_id, beneficiary_account_number, beneficiary_name FROM beneficiaries')
      .all() as Array<{ owner_account_id: number; beneficiary_account_number: string; beneficiary_name: string }>;

    const accByNumber = new Map<string, number>();
    for (const a of accRows) accByNumber.set(a.account_number, a.id);

    const coords = [
      { x: 180, y: 130 },
      { x: 610, y: 120 },
      { x: 620, y: 360 },
      { x: 190, y: 360 },
      { x: 400, y: 95 },
      { x: 400, y: 405 },
    ];

    const nodes: Array<{
      id: string;
      label: string;
      nodeType: 'ACCOUNT' | 'TERMINAL' | 'BENEFICIARY' | 'SECURITY_CLUSTER';
      accountNumber?: string;
      balance?: number;
      riskScore: number;
      riskLevel: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
      flags: string[];
      x: number;
      y: number;
    }> = [
      {
        id: 'ATM-MTM-0428',
        label: 'MTM-ATM-0428',
        nodeType: 'TERMINAL',
        riskScore: secRows.some((s) => s.severity === 'CRITICAL') ? 68 : 22,
        riskLevel: secRows.some((s) => s.severity === 'CRITICAL') ? 'HIGH' : 'LOW',
        flags: secRows.some((s) => s.severity === 'CRITICAL') ? ['Critical PIN lockout event on terminal'] : ['Normal telemetry'],
        x: 400,
        y: 245,
      },
    ];

    const edges: Array<{
      id: string;
      source: string;
      target: string;
      relationType: 'TRANSFER' | 'BENEFICIARY_LINK' | 'PIN_ALERT' | 'ATM_ACTIVITY' | 'CIRCULAR_FLOW';
      amount: number;
      txCount: number;
      suspicious: boolean;
      reason?: string;
    }> = [];

    for (let i = 0; i < accRows.length; i++) {
      const a = accRows[i];
      const accTxs = txRows.filter((t) => t.account_id === a.id);
      const highValueCount = accTxs.filter((t) => t.amount >= 1000).length;
      const masked = maskAccountNumber(a.account_number);
      const pinFailures = secRows.filter(
        (s) => (s.account_number === masked || s.account_number === a.account_number) && (s.event_type === 'FAILED_PIN' || s.event_type === 'ACCOUNT_LOCKED')
      ).length;

      let score = 14 + highValueCount * 16 + pinFailures * 22 + (a.is_locked ? 35 : 0);
      if (a.account_number === '100045007755') score = Math.max(score, 58); // corporate hub node
      score = Math.min(96, score);

      const flags: string[] = [];
      if (a.is_locked) flags.push('Card locked due to failed PIN attempts');
      if (pinFailures > 0) flags.push(`${pinFailures} PIN security alert(s)`);
      if (highValueCount > 0) flags.push(`${highValueCount} high-value txn (>= ₹1,000)`);
      if (flags.length === 0) flags.push('Verified KYC pattern');

      const pos = coords[i % coords.length];
      nodes.push({
        id: `ACC-${a.id}`,
        label: a.full_name,
        nodeType: 'ACCOUNT',
        accountNumber: masked,
        balance: Number(a.balance.toFixed(2)),
        riskScore: score,
        riskLevel: score >= 75 ? 'CRITICAL' : score >= 50 ? 'HIGH' : score >= 30 ? 'MEDIUM' : 'LOW',
        flags,
        x: pos.x,
        y: pos.y,
      });

      const atmVolume = accTxs
        .filter((t) => t.type === 'WITHDRAWAL' || t.type === 'DEPOSIT')
        .reduce((sum, t) => sum + t.amount, 0);
      if (atmVolume > 0 || pinFailures > 0) {
        edges.push({
          id: `EDGE-ATM-${a.id}`,
          source: `ACC-${a.id}`,
          target: 'ATM-MTM-0428',
          relationType: pinFailures > 0 ? 'PIN_ALERT' : 'ATM_ACTIVITY',
          amount: Number(atmVolume.toFixed(2)),
          txCount: accTxs.filter((t) => t.type === 'WITHDRAWAL' || t.type === 'DEPOSIT').length,
          suspicious: pinFailures > 0 || atmVolume >= 2500,
          reason: pinFailures > 0 ? 'PIN failure correlation at terminal' : 'Simulated cash activity',
        });
      }
    }

    // Add real peer-transfer edges from ledger
    const pairAgg = new Map<string, { src: number; dst: number; amount: number; count: number }>();
    for (const tx of txRows) {
      if (tx.type === 'TRANSFER_OUT' && tx.target_account_number) {
        const dstId = accByNumber.get(tx.target_account_number);
        if (dstId) {
          const key = `${tx.account_id}->${dstId}`;
          const cur = pairAgg.get(key) || { src: tx.account_id, dst: dstId, amount: 0, count: 0 };
          cur.amount += tx.amount;
          cur.count += 1;
          pairAgg.set(key, cur);
        }
      }
    }
    for (const [k, v] of pairAgg.entries()) {
      const reverseExists = pairAgg.has(`${v.dst}->${v.src}`);
      edges.push({
        id: `EDGE-TX-${k}`,
        source: `ACC-${v.src}`,
        target: `ACC-${v.dst}`,
        relationType: reverseExists ? 'CIRCULAR_FLOW' : 'TRANSFER',
        amount: Number(v.amount.toFixed(2)),
        txCount: v.count,
        suspicious: reverseExists || v.amount >= 1500,
        reason: reverseExists ? 'Bidirectional / potential circular flow link' : 'Direct peer transfer',
      });
    }

    // Add beneficiary links where no direct transfer edge exists yet
    for (const b of benRows) {
      const dstId = accByNumber.get(b.beneficiary_account_number);
      if (dstId && !pairAgg.has(`${b.owner_account_id}->${dstId}`)) {
        edges.push({
          id: `EDGE-BEN-${b.owner_account_id}-${dstId}`,
          source: `ACC-${b.owner_account_id}`,
          target: `ACC-${dstId}`,
          relationType: 'BENEFICIARY_LINK',
          amount: 0,
          txCount: 0,
          suspicious: false,
          reason: 'Saved trusted beneficiary link',
        });
      }
    }

    // Simulated External Mule Relay Node to demonstrate multi-hop graph anomaly detection clearly
    nodes.push({
      id: 'EXT-MULE-RELAY',
      label: 'Relay Pool #994 (Simulated Alert)',
      nodeType: 'SECURITY_CLUSTER',
      accountNumber: 'EXT-9940 •••• 8812',
      riskScore: 84,
      riskLevel: 'CRITICAL',
      flags: ['Rapid split structuring signature', 'Multiple terminal probes in 15m window'],
      x: 725,
      y: 235,
    });
    if (accRows[2]) {
      edges.push({
        id: 'EDGE-SIM-FANOUT',
        source: `ACC-${accRows[2].id}`,
        target: 'EXT-MULE-RELAY',
        relationType: 'CIRCULAR_FLOW',
        amount: 1850,
        txCount: 3,
        suspicious: true,
        reason: 'Simulated rapid split structuring test pattern (₹650 + ₹600 + ₹600)',
      });
    }

    const clusters = [
      {
        clusterId: 'CLU-STRUCTURING-01',
        patternType: 'STRUCTURING_SPLIT',
        severity: 'HIGH',
        title: 'Rapid Split Structuring Pattern (Simulated)',
        summary: 'Three sub-threshold transfers totaling ₹1,850 routed toward Relay Pool #994 just below standard ₹1,000 single-txn alert thresholds.',
        involvedNodeIds: [accRows[2] ? `ACC-${accRows[2].id}` : 'ACC-3', 'EXT-MULE-RELAY'],
        evidence: [
          'Simulated 3-split burst: ₹650 + ₹600 + ₹600 within short window',
          'Each leg remained under ₹1,000 automated alert cutoff',
          'Destination cluster matches synthetic mule-relay heuristic',
        ],
        recommendedAction: 'Hold outbound relay settlements above ₹1,500 cumulative 1h velocity and request step-up biometric confirmation.',
      },
      {
        clusterId: 'CLU-PIN-TERMINAL-02',
        patternType: 'BRUTE_FORCE_CORRELATION',
        severity: secRows.some((s) => s.severity === 'CRITICAL') ? 'CRITICAL' : 'MEDIUM',
        title: 'Terminal Credential & High-Value Activity Correlation',
        summary: `Monitors terminal MTM-ATM-0428 for failed PIN retries (${secRows.filter((s) => s.event_type === 'FAILED_PIN' || s.event_type === 'ACCOUNT_LOCKED').length} recorded) correlated with cash withdrawals.`,
        involvedNodeIds: ['ATM-MTM-0428', ...(accRows[0] ? [`ACC-${accRows[0].id}`] : [])],
        evidence: [
          `${secRows.length} total security audit events inspected on terminal MTM-ATM-0428`,
          `${txRows.filter((t) => t.amount >= 1000).length} high-value ledger entries (>= ₹1,000) linked to graph`,
        ],
        recommendedAction: 'Require 3-strike BCrypt lockout + automatic camera snapshot logging on repeated PIN mismatch.',
      },
    ];

    res.json({
      simulated: true,
      generatedAt: new Date().toISOString(),
      nodes,
      edges,
      clusters,
      stats: {
        totalNodes: nodes.length,
        totalEdges: edges.length,
        flaggedNodes: nodes.filter((n) => n.riskScore >= 50).length,
        activeClusters: clusters.length,
      },
    });
  });

  app.post('/api/fraud-graph/explain', async (req, res) => {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured in server environment secrets. Add it in AI Studio Secrets for AI Graph Explanations.',
      });
      return;
    }

    const subject = typeof req.body?.subject === 'string' ? req.body.subject.trim() : '';
    const context = req.body?.context ? JSON.stringify(req.body.context).slice(0, 2000) : '{}';
    if (!subject) {
      res.status(400).json({ error: 'Select a graph node or anomaly cluster to explain.' });
      return;
    }

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `You are a financial graph fraud analyst for ATM NEXUS X (an educational sandbox simulation using Indian Rupees ₹ / INR).
Analyze the selected graph subject "${subject}" with telemetry context: ${context}
Provide:
1. Why the risk pattern was flagged (2-3 crisp bullets).
2. What graph topology signal matters most (fan-out, circular flow, structuring, or terminal brute-force).
3. Recommended defensive ATM/banking control.
Keep total output under 140 words.`,
      });

      const text = response.text;
      if (!text) {
        res.status(502).json({ error: 'Gemini returned an empty fraud explanation.' });
        return;
      }
      res.json({ subject, explanation: text });
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'Unable to reach Gemini AI service.' });
    }
  });

  // ==========================================================
  // 3. Offline-First Banking Continuity
  // ==========================================================
  const OFFLINE_POLICY_CAP = 1000;

  function buildOfflineStatus() {
    const netOffline = getComponentStatus('network_module') === 'Offline';
    const rows = db
      .prepare(`
        SELECT o.*, u.full_name, a.account_number
        FROM offline_queue_records o
        JOIN bank_accounts a ON a.id = o.account_id
        JOIN users u ON u.id = a.user_id
        ORDER BY o.id DESC LIMIT 40
      `)
      .all() as Array<{
      id: number;
      queue_ref: string;
      idempotency_key: string;
      account_id: number;
      operation_type: 'CACHED_BALANCE_ENQUIRY' | 'OFFLINE_VOUCHER' | 'QUEUED_TRANSFER';
      amount: number;
      target_account_number: string | null;
      note: string | null;
      status: 'PENDING' | 'RECONCILED' | 'DUPLICATE_PREVENTED' | 'FAILED_CONFLICT';
      conflict_reason: string | null;
      settled_tx_ref: string | null;
      created_at: string;
      reconciled_at: string | null;
      full_name: string;
      account_number: string;
    }>;

    return {
      networkSimulatedOffline: netOffline,
      offlinePolicyCap: OFFLINE_POLICY_CAP,
      cachedSnapshotTime: new Date().toISOString(),
      pendingCount: rows.filter((r) => r.status === 'PENDING').length,
      reconciledCount: rows.filter((r) => r.status === 'RECONCILED').length,
      duplicateBlockedCount: rows.filter((r) => r.status === 'DUPLICATE_PREVENTED').length,
      queue: rows.map((r) => ({
        id: r.id,
        queueRef: r.queue_ref,
        idempotencyKey: r.idempotency_key,
        accountId: r.account_id,
        holderName: r.full_name,
        maskedAccount: maskAccountNumber(r.account_number),
        operationType: r.operation_type,
        amount: Number(r.amount.toFixed(2)),
        targetAccountNumber: r.target_account_number,
        note: r.note,
        status: r.status,
        conflictReason: r.conflict_reason,
        settledTxRef: r.settled_tx_ref,
        createdAt: r.created_at,
        reconciledAt: r.reconciled_at,
      })),
    };
  }

  app.get('/api/offline/status', (_req, res) => {
    res.json(buildOfflineStatus());
  });

  app.post('/api/offline/toggle-outage', (req, res) => {
    const offline = Boolean(req.body?.offline);
    if (offline) {
      db.prepare("UPDATE atm_component_health SET status = 'Offline', voltage_v = 0, latency_ms = 999, fault_code = 'ERR-NET-OUTAGE', updated_at = datetime('now') WHERE component_id = 'network_module'").run();
      db.prepare("UPDATE atm_config SET active_scenario = 'NETWORK_UNAVAILABLE' WHERE id = 1").run();
      logSecurityEvent('OFFLINE_CONTINUITY_ENGAGED', 'WARNING', null, null, 'Network uplink simulated offline; terminal switched to Offline-First Continuity Queue.');
      pushNotification('Network Outage Simulated', 'Terminal entered Offline-First Continuity mode (capped ₹1,000 vouchers & queued transfers permitted).', 'MAINTENANCE', 'WARNING');
      broadcastWs('SECURITY_ALERT', { eventType: 'NETWORK_OUTAGE_SIMULATED', offline: true });
    } else {
      db.prepare("UPDATE atm_component_health SET status = 'Operational', voltage_v = 12.0, latency_ms = 24, fault_code = NULL, updated_at = datetime('now') WHERE component_id = 'network_module'").run();
      db.prepare("UPDATE atm_config SET active_scenario = 'NORMAL' WHERE id = 1").run();
      logSecurityEvent('NETWORK_RESTORED', 'INFO', null, null, 'Network uplink restored. Pending offline operations ready for reconciliation.');
      pushNotification('Network Link Restored', 'ATM uplink restored. Reconcile queued offline operations cleanly.', 'SYSTEM', 'SUCCESS');
      broadcastWs('SECURITY_ALERT', { eventType: 'NETWORK_RESTORED', offline: false });
    }
    res.json(buildOfflineStatus());
  });

  app.post('/api/offline/queue', requireAtmAuth, (req: AuthedRequest, res) => {
    const s = req.atmSession!;
    const operationType = req.body?.operationType;
    const amount = Number(req.body?.amount ?? 0);
    const targetAccountNumber = typeof req.body?.targetAccountNumber === 'string' ? req.body.targetAccountNumber.replace(/\D/g, '') : null;
    const note = typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 80) : null;
    const idempotencyKey =
      typeof req.body?.idempotencyKey === 'string' && req.body.idempotencyKey.trim()
        ? req.body.idempotencyKey.trim()
        : `off-${crypto.randomBytes(6).toString('hex')}`;

    if (!['CACHED_BALANCE_ENQUIRY', 'OFFLINE_VOUCHER', 'QUEUED_TRANSFER'].includes(operationType)) {
      res.status(400).json({ error: 'Unsupported offline operation type.' });
      return;
    }

    // Server-side idempotency duplicate packet protection
    const existingQueue = db
      .prepare('SELECT queue_ref, status FROM offline_queue_records WHERE idempotency_key = ? AND account_id = ?')
      .get(idempotencyKey, s.accountId) as { queue_ref: string; status: string } | undefined;
    const existingTx = db
      .prepare('SELECT tx_ref FROM transactions WHERE idempotency_key = ? AND account_id = ?')
      .get(idempotencyKey, s.accountId) as { tx_ref: string } | undefined;

    if (existingQueue || existingTx) {
      const dupRef = `DUP-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
      db.prepare(`
        INSERT INTO offline_queue_records (
          queue_ref, idempotency_key, account_id, operation_type, amount,
          target_account_number, note, status, conflict_reason, reconciled_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 'DUPLICATE_PREVENTED', ?, datetime('now'))
      `).run(
        dupRef,
        idempotencyKey,
        s.accountId,
        operationType,
        Number.isFinite(amount) ? amount : 0,
        targetAccountNumber,
        note,
        `Blocked duplicate idempotency packet (${idempotencyKey}).`
      );
      broadcastWs('OFFLINE_RECONCILED', { duplicatePrevented: true, idempotencyKey });
      res.json({ duplicatePrevented: true, status: buildOfflineStatus() });
      return;
    }

    const acc = db.prepare('SELECT balance FROM bank_accounts WHERE id = ?').get(s.accountId) as { balance: number };
    const pendingTotal = (
      db
        .prepare("SELECT COALESCE(SUM(amount), 0) as total FROM offline_queue_records WHERE account_id = ? AND status = 'PENDING'")
        .get(s.accountId) as { total: number }
    ).total;

    if (operationType !== 'CACHED_BALANCE_ENQUIRY') {
      if (!Number.isFinite(amount) || amount <= 0) {
        res.status(400).json({ error: 'Enter a valid positive amount.' });
        return;
      }
      if (amount > OFFLINE_POLICY_CAP) {
        res.status(422).json({
          error: `Offline policy cap exceeded: maximum permitted offline voucher/transfer is ₹${OFFLINE_POLICY_CAP.toLocaleString('en-US')}.`,
        });
        return;
      }
      if (pendingTotal + amount > acc.balance) {
        res.status(422).json({
          error: `Exceeds cached available balance after existing pending offline queue (₹${(acc.balance - pendingTotal).toFixed(2)} remaining).`,
        });
        return;
      }
      if (operationType === 'QUEUED_TRANSFER' && (!targetAccountNumber || targetAccountNumber.length < 8)) {
        res.status(400).json({ error: 'Valid beneficiary account number is required for a queued transfer.' });
        return;
      }
    }

    const queueRef = `OFF-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    db.prepare(`
      INSERT INTO offline_queue_records (
        queue_ref, idempotency_key, account_id, operation_type, amount, target_account_number, note, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 'PENDING')
    `).run(
      queueRef,
      idempotencyKey,
      s.accountId,
      operationType,
      operationType === 'CACHED_BALANCE_ENQUIRY' ? 0 : amount,
      targetAccountNumber,
      note
    );

    broadcastWs('OFFLINE_RECONCILED', { queued: queueRef, operationType });
    res.json({ queueRef, status: buildOfflineStatus() });
  });

  app.post('/api/offline/reconcile', requireAtmAuth, (req: AuthedRequest, res) => {
    const s = req.atmSession!;
    if (getComponentStatus('network_module') === 'Offline') {
      res.status(503).json({ error: 'Network uplink is still simulated OFFLINE. Restore network before reconciling pending queue.' });
      return;
    }

    const pending = db
      .prepare("SELECT * FROM offline_queue_records WHERE account_id = ? AND status = 'PENDING' ORDER BY id ASC")
      .all(s.accountId) as Array<{
      id: number;
      queue_ref: string;
      idempotency_key: string;
      operation_type: 'CACHED_BALANCE_ENQUIRY' | 'OFFLINE_VOUCHER' | 'QUEUED_TRANSFER';
      amount: number;
      target_account_number: string | null;
      note: string | null;
    }>;

    let settled = 0;
    let duplicates = 0;
    let conflicts = 0;

    try {
      db.exec('BEGIN IMMEDIATE');
      for (const item of pending) {
        const dup = db
          .prepare('SELECT tx_ref FROM transactions WHERE idempotency_key = ?')
          .get(item.idempotency_key) as { tx_ref: string } | undefined;
        if (dup) {
          db.prepare("UPDATE offline_queue_records SET status = 'DUPLICATE_PREVENTED', conflict_reason = ?, settled_tx_ref = ?, reconciled_at = datetime('now') WHERE id = ?").run(
            `Duplicate idempotency key matched settled tx ${dup.tx_ref}.`,
            dup.tx_ref,
            item.id
          );
          duplicates++;
          continue;
        }

        const acc = db
          .prepare('SELECT id, balance, account_number, card_number FROM bank_accounts WHERE id = ?')
          .get(s.accountId) as { id: number; balance: number; account_number: string; card_number: string };

        if (item.operation_type === 'CACHED_BALANCE_ENQUIRY') {
          const txRef = generateTxRef();
          const desc = `Reconciled Offline Balance Snapshot (${item.queue_ref})`;
          db.prepare(`
            INSERT INTO transactions (tx_ref, account_id, target_account_number, type, amount, balance_after, status, description, idempotency_key)
            VALUES (?, ?, NULL, 'BALANCE_ENQUIRY', 0, ?, 'SUCCESS', ?, ?)
          `).run(txRef, s.accountId, acc.balance, desc, item.idempotency_key);
          appendLedgerBlock(txRef, s.accountId, 'BALANCE_ENQUIRY', 0, acc.balance, desc);
          db.prepare("UPDATE offline_queue_records SET status = 'RECONCILED', settled_tx_ref = ?, reconciled_at = datetime('now') WHERE id = ?").run(txRef, item.id);
          settled++;
        } else if (item.operation_type === 'OFFLINE_VOUCHER') {
          if (acc.balance < item.amount) {
            db.prepare("UPDATE offline_queue_records SET status = 'FAILED_CONFLICT', conflict_reason = 'Insufficient live balance at reconciliation.', reconciled_at = datetime('now') WHERE id = ?").run(item.id);
            conflicts++;
            continue;
          }
          const nextBal = Number((acc.balance - item.amount).toFixed(2));
          const txRef = generateTxRef();
          const desc = `Reconciled Offline Emergency Voucher (${item.queue_ref})${item.note ? ` · ${item.note}` : ''}`;
          db.prepare('UPDATE bank_accounts SET balance = ? WHERE id = ?').run(nextBal, s.accountId);
          db.prepare(`
            INSERT INTO transactions (tx_ref, account_id, target_account_number, type, amount, balance_after, status, description, idempotency_key)
            VALUES (?, ?, NULL, 'WITHDRAWAL', ?, ?, 'SUCCESS', ?, ?)
          `).run(txRef, s.accountId, item.amount, nextBal, desc, item.idempotency_key);
          appendLedgerBlock(txRef, s.accountId, 'WITHDRAWAL', item.amount, nextBal, desc);
          db.prepare("UPDATE offline_queue_records SET status = 'RECONCILED', settled_tx_ref = ?, reconciled_at = datetime('now') WHERE id = ?").run(txRef, item.id);
          settled++;
        } else if (item.operation_type === 'QUEUED_TRANSFER') {
          const target = db
            .prepare('SELECT a.id, a.balance, a.account_number, u.full_name FROM bank_accounts a JOIN users u ON u.id = a.user_id WHERE a.account_number = ?')
            .get(item.target_account_number || '') as { id: number; balance: number; account_number: string; full_name: string } | undefined;
          if (!target || target.id === s.accountId) {
            db.prepare("UPDATE offline_queue_records SET status = 'FAILED_CONFLICT', conflict_reason = 'Invalid or missing target account at reconciliation.', reconciled_at = datetime('now') WHERE id = ?").run(item.id);
            conflicts++;
            continue;
          }
          if (acc.balance < item.amount) {
            db.prepare("UPDATE offline_queue_records SET status = 'FAILED_CONFLICT', conflict_reason = 'Insufficient live balance at reconciliation.', reconciled_at = datetime('now') WHERE id = ?").run(item.id);
            conflicts++;
            continue;
          }
          const nextSrc = Number((acc.balance - item.amount).toFixed(2));
          const nextDst = Number((target.balance + item.amount).toFixed(2));
          const txRef = generateTxRef();
          const inRef = generateTxRef();
          db.prepare('UPDATE bank_accounts SET balance = ? WHERE id = ?').run(nextSrc, s.accountId);
          db.prepare('UPDATE bank_accounts SET balance = ? WHERE id = ?').run(nextDst, target.id);
          const descOut = `Reconciled Offline Transfer (${item.queue_ref}) to ${target.full_name}`;
          const descIn = `Reconciled Offline Transfer (${item.queue_ref}) from ${maskAccountNumber(acc.account_number)}`;
          db.prepare(`
            INSERT INTO transactions (tx_ref, account_id, target_account_number, type, amount, balance_after, status, description, idempotency_key)
            VALUES (?, ?, ?, 'TRANSFER_OUT', ?, ?, 'SUCCESS', ?, ?)
          `).run(txRef, s.accountId, target.account_number, item.amount, nextSrc, descOut, item.idempotency_key);
          appendLedgerBlock(txRef, s.accountId, 'TRANSFER_OUT', item.amount, nextSrc, descOut);
          db.prepare(`
            INSERT INTO transactions (tx_ref, account_id, target_account_number, type, amount, balance_after, status, description)
            VALUES (?, ?, ?, 'TRANSFER_IN', ?, ?, 'SUCCESS', ?)
          `).run(inRef, target.id, acc.account_number, item.amount, nextDst, descIn);
          appendLedgerBlock(inRef, target.id, 'TRANSFER_IN', item.amount, nextDst, descIn);
          db.prepare("UPDATE offline_queue_records SET status = 'RECONCILED', settled_tx_ref = ?, reconciled_at = datetime('now') WHERE id = ?").run(txRef, item.id);
          settled++;
        }
      }
      db.exec('COMMIT');

      broadcastWs('OFFLINE_RECONCILED', { settled, duplicates, conflicts });
      if (settled > 0) {
        broadcastWs('TRANSACTION_COMMITTED', { source: 'OFFLINE_RECONCILE', settled });
        pushNotification('Offline Queue Reconciled', `Settled ${settled} queued item(s); blocked ${duplicates} duplicate(s).`, 'TRANSACTION', 'SUCCESS');
      }

      res.json({
        summary: { settled, duplicates, conflicts },
        account: buildAccountSummary(s.accountId, s.authMethod, s.expiresAt),
        status: buildOfflineStatus(),
      });
    } catch (err) {
      try {
        db.exec('ROLLBACK');
      } catch {
        // ignore
      }
      res.status(500).json({ error: err instanceof Error ? err.message : 'Reconciliation failed.' });
    }
  });

  // ==========================================================
  // 4. Privacy-Preserving Digital Identity (Selective Disclosure)
  // ==========================================================
  function listIdentityConsents() {
    const rows = db
      .prepare(`
        SELECT c.*, u.full_name
        FROM identity_consents c
        JOIN bank_accounts a ON a.id = c.account_id
        JOIN users u ON u.id = a.user_id
        ORDER BY c.id DESC LIMIT 30
      `)
      .all() as Array<{
      id: number;
      consent_ref: string;
      account_id: number;
      full_name: string;
      verifier_name: string;
      purpose: string;
      disclosed_predicates_json: string;
      hidden_attributes_json: string;
      payload_preview: string;
      status: 'VERIFIED' | 'REVOKED';
      created_at: string;
      revoked_at: string | null;
    }>;

    return rows.map((r) => ({
      id: r.id,
      consentRef: r.consent_ref,
      accountId: r.account_id,
      holderName: r.full_name,
      verifierName: r.verifier_name,
      purpose: r.purpose,
      disclosedPredicates: JSON.parse(r.disclosed_predicates_json),
      hiddenAttributes: JSON.parse(r.hidden_attributes_json),
      payloadPreview: r.payload_preview,
      status: r.status,
      createdAt: r.created_at,
      revokedAt: r.revoked_at,
    }));
  }

  app.get('/api/identity/overview', (_req, res) => {
    res.json({ consents: listIdentityConsents() });
  });

  app.post('/api/identity/present', requireAtmAuth, (req: AuthedRequest, res) => {
    const s = req.atmSession!;
    const verifierName = typeof req.body?.verifierName === 'string' && req.body.verifierName.trim()
      ? req.body.verifierName.trim().slice(0, 80)
      : 'External Partner Terminal';
    const purpose = typeof req.body?.purpose === 'string' && req.body.purpose.trim()
      ? req.body.purpose.trim().slice(0, 120)
      : 'Privacy-preserving eligibility verification';
    const predicatesInput = Array.isArray(req.body?.predicates) ? req.body.predicates : [];
    const balanceThreshold = Math.max(0, Number(req.body?.balanceThreshold ?? 1000));

    if (predicatesInput.length === 0) {
      res.status(400).json({ error: 'Select at least one selective-disclosure predicate to share.' });
      return;
    }

    const summary = buildAccountSummary(s.accountId, s.authMethod, s.expiresAt);
    const critCount = (
      db
        .prepare("SELECT COUNT(*) as cnt FROM security_events WHERE account_number = ? AND severity = 'CRITICAL'")
        .get(summary.maskedAccount) as { cnt: number }
    ).cnt;

    const salt = crypto.randomBytes(8).toString('hex');
    const disclosedPredicates = predicatesInput.map((p: string) => {
      let claim = p;
      let satisfied = true;
      if (p === 'AGE_OVER_18') {
        claim = 'Account Holder Age >= 18 Years';
        satisfied = true;
      } else if (p === 'BALANCE_SUFFICIENT') {
        claim = `Available Balance >= ₹${balanceThreshold.toLocaleString('en-US')}`;
        satisfied = summary.balance >= balanceThreshold;
      } else if (p === 'KYC_VERIFIED') {
        claim = 'Bank Tier-1 KYC Verified';
        satisfied = true;
      } else if (p === 'LOW_AML_RISK') {
        claim = 'Zero Critical Security Lockouts';
        satisfied = !summary.isLocked && critCount === 0;
      }
      const proofDigest = crypto
        .createHash('sha256')
        .update(`${p}:${satisfied}:${s.accountId}:${salt}`)
        .digest('hex')
        .slice(0, 20);
      return { predicateId: p, claim, satisfied, proofDigest };
    });

    const hiddenAttributes = ['Exact Account Balance', '16-Digit Card Number', 'Phone & Email', 'PIN Hash'];
    const payloadPreview = JSON.stringify({
      credentialType: 'MeridianSelectiveDisclosureVC',
      subjectRef: `DID:MERIDIAN:ACC-${summary.accountNumber.slice(-4)}`,
      verifier: verifierName,
      disclosedPredicates,
      withheldFields: ['fullAccountNumber', 'exactBalance', 'phone', 'email', 'pinHash'],
    });
    const hmac = crypto.createHmac('sha256', 'meridian-identity-demo-hmac').update(payloadPreview).digest('hex');
    const consentRef = `CONSENT-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

    db.prepare(`
      INSERT INTO identity_consents (
        consent_ref, account_id, verifier_name, purpose, disclosed_predicates_json,
        hidden_attributes_json, payload_preview, proof_hmac, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'VERIFIED')
    `).run(
      consentRef,
      s.accountId,
      verifierName,
      purpose,
      JSON.stringify(disclosedPredicates),
      JSON.stringify(hiddenAttributes),
      payloadPreview,
      hmac
    );

    broadcastWs('IDENTITY_CONSENT_UPDATED', { consentRef, status: 'VERIFIED', verifierName });
    res.json({ consentRef, consents: listIdentityConsents() });
  });

  app.post('/api/identity/verify', (req, res) => {
    const consentRef = typeof req.body?.consentRef === 'string' ? req.body.consentRef.trim() : '';
    const row = db
      .prepare('SELECT consent_ref, payload_preview, proof_hmac, status FROM identity_consents WHERE consent_ref = ?')
      .get(consentRef) as
      | { consent_ref: string; payload_preview: string; proof_hmac: string; status: 'VERIFIED' | 'REVOKED' }
      | undefined;
    if (!row) {
      res.status(404).json({ error: 'Consent proof not found.' });
      return;
    }
    const recomputed = crypto.createHmac('sha256', 'meridian-identity-demo-hmac').update(row.payload_preview).digest('hex');
    const sigValid = recomputed === row.proof_hmac;
    const active = row.status === 'VERIFIED';
    res.json({
      consentRef: row.consent_ref,
      verified: sigValid && active,
      status: row.status,
      reason: !active
        ? 'Consent was explicitly revoked by the customer.'
        : sigValid
          ? 'Cryptographic selective-disclosure HMAC signature valid; zero raw PII exposed.'
          : 'Credential digest mismatch.',
    });
  });

  app.post('/api/identity/consents/:consentRef/revoke', requireAtmAuth, (req: AuthedRequest, res) => {
    const s = req.atmSession!;
    const consentRef = String(req.params.consentRef || '');
    const result = db
      .prepare("UPDATE identity_consents SET status = 'REVOKED', revoked_at = datetime('now') WHERE consent_ref = ? AND account_id = ?")
      .run(consentRef, s.accountId);
    if (result.changes === 0) {
      res.status(404).json({ error: 'Consent record not found for current authenticated account.' });
      return;
    }
    broadcastWs('IDENTITY_CONSENT_UPDATED', { consentRef, status: 'REVOKED' });
    res.json({ consentRef, consents: listIdentityConsents() });
  });

  // ==========================================================
  // 5. Tamper-Evident Transaction Ledger
  // ==========================================================
  function getLedgerOverviewPayload() {
    const blocks = db
      .prepare('SELECT * FROM tamper_ledger_blocks ORDER BY block_index ASC')
      .all() as Array<{
      block_index: number;
      tx_ref: string;
      account_id: number;
      tx_type: string;
      amount: number;
      balance_after: number;
      payload_summary: string;
      prev_hash: string;
      block_hash: string;
      is_tampered: number;
      created_at: string;
    }>;

    const auditRows = db
      .prepare('SELECT * FROM ledger_audit_history ORDER BY id DESC LIMIT 20')
      .all() as Array<{
      id: number;
      action: 'VERIFY_CHAIN' | 'SIMULATE_TAMPER' | 'RESTORE_CHAIN';
      valid: number;
      broken_block: number | null;
      details: string;
      created_at: string;
    }>;

    return {
      blocks: blocks.map((b) => ({
        blockIndex: b.block_index,
        txRef: b.tx_ref,
        accountId: b.account_id,
        txType: b.tx_type,
        amount: Number(b.amount.toFixed(2)),
        balanceAfter: Number(b.balance_after.toFixed(2)),
        payloadSummary: b.payload_summary,
        prevHash: b.prev_hash,
        blockHash: b.block_hash,
        isTampered: Boolean(b.is_tampered),
        createdAt: b.created_at,
      })),
      verification: verifyLedgerChain(),
      auditHistory: auditRows.map((a) => ({
        id: a.id,
        action: a.action,
        valid: Boolean(a.valid),
        brokenBlock: a.broken_block,
        details: a.details,
        createdAt: a.created_at,
      })),
    };
  }

  app.get('/api/ledger/overview', (_req, res) => {
    res.json(getLedgerOverviewPayload());
  });

  app.post('/api/ledger/verify', (_req, res) => {
    const verification = verifyLedgerChain();
    db.prepare(`
      INSERT INTO ledger_audit_history (action, valid, broken_block, details)
      VALUES ('VERIFY_CHAIN', ?, ?, ?)
    `).run(verification.valid ? 1 : 0, verification.brokenAtBlock, verification.reason);
    broadcastWs('LEDGER_VERIFIED', verification);
    res.json(getLedgerOverviewPayload());
  });

  app.post('/api/ledger/simulate-tamper', (req, res) => {
    const requestedBlock = Number(req.body?.blockIndex);
    const target = Number.isInteger(requestedBlock) && requestedBlock >= 1
      ? db.prepare('SELECT block_index, tx_ref, snapshot_amount, snapshot_payload FROM tamper_ledger_blocks WHERE block_index = ?').get(requestedBlock)
      : db.prepare('SELECT block_index, tx_ref, snapshot_amount, snapshot_payload FROM tamper_ledger_blocks WHERE block_index >= 1 ORDER BY block_index DESC LIMIT 1').get();

    const row = target as { block_index: number; tx_ref: string; snapshot_amount: number; snapshot_payload: string } | undefined;
    if (!row) {
      res.status(404).json({ error: 'No non-genesis ledger block available to tamper.' });
      return;
    }

    const forgedAmount = Number((row.snapshot_amount + 5000).toFixed(2));
    const forgedPayload = `${row.snapshot_payload} [DEMO TAMPERED +₹5,000]`;
    db.prepare('UPDATE tamper_ledger_blocks SET amount = ?, payload_summary = ?, is_tampered = 1 WHERE block_index = ?').run(
      forgedAmount,
      forgedPayload,
      row.block_index
    );

    const verification = verifyLedgerChain();
    db.prepare(`
      INSERT INTO ledger_audit_history (action, valid, broken_block, details)
      VALUES ('SIMULATE_TAMPER', 0, ?, ?)
    `).run(row.block_index, `Demo tamper injected at Block #${row.block_index} (${row.tx_ref}): altered amount without recalculating SHA-256 chain.`);

    broadcastWs('LEDGER_TAMPERED', { brokenAtBlock: row.block_index, txRef: row.tx_ref });
    res.json({ ...getLedgerOverviewPayload(), verification });
  });

  app.post('/api/ledger/restore', (_req, res) => {
    db.prepare('UPDATE tamper_ledger_blocks SET amount = snapshot_amount, payload_summary = snapshot_payload, is_tampered = 0 WHERE is_tampered = 1').run();
    const verification = verifyLedgerChain();
    db.prepare(`
      INSERT INTO ledger_audit_history (action, valid, broken_block, details)
      VALUES ('RESTORE_CHAIN', ?, ?, 'Restored tampered demo block(s) from immutable snapshot backup and verified SHA-256 chain.')
    `).run(verification.valid ? 1 : 0, verification.brokenAtBlock);
    broadcastWs('LEDGER_RESTORED', { valid: verification.valid });
    res.json(getLedgerOverviewPayload());
  });

  // ==========================================================
  // 6. Banking Scenario Simulation Lab
  // ==========================================================
  function listSimulationLabRuns() {
    const rows = db
      .prepare('SELECT id, run_ref, label, params_json, metrics_json, timeline_json, created_at FROM simulation_lab_runs ORDER BY id DESC LIMIT 12')
      .all() as Array<{
      id: number;
      run_ref: string;
      label: string;
      params_json: string;
      metrics_json: string;
      timeline_json: string;
      created_at: string;
    }>;
    return rows.map((r) => ({
      id: r.id,
      runRef: r.run_ref,
      params: JSON.parse(r.params_json),
      metrics: JSON.parse(r.metrics_json),
      timeline: JSON.parse(r.timeline_json),
      createdAt: r.created_at,
    }));
  }

  app.get('/api/lab/runs', (_req, res) => {
    res.json({ runs: listSimulationLabRuns() });
  });

  app.post('/api/lab/run', (req, res) => {
    const label = typeof req.body?.label === 'string' && req.body.label.trim()
      ? req.body.label.trim().slice(0, 60)
      : `Scenario Run ${new Date().toLocaleTimeString('en-US', { hour12: false })}`;
    const txBurstCount = Math.max(10, Math.min(500, Number(req.body?.txBurstCount ?? 120)));
    const networkLatencyMs = Math.max(5, Math.min(800, Number(req.body?.networkLatencyMs ?? 45)));
    const failureRatePct = Math.max(0, Math.min(40, Number(req.body?.failureRatePct ?? 4)));
    const initialVaultCash = Math.max(1000, Math.min(500000, Number(req.body?.initialVaultCash ?? 94500)));
    const dailyWithdrawalLimit = Math.max(500, Math.min(25000, Number(req.body?.dailyWithdrawalLimit ?? 2500)));
    const withdrawalRatioPct = Math.max(0, Math.min(100, Number(req.body?.withdrawalRatioPct ?? 75)));

    const params = {
      label,
      txBurstCount,
      networkLatencyMs,
      failureRatePct,
      initialVaultCash,
      dailyWithdrawalLimit,
      withdrawalRatioPct,
    };

    const sim = runDeterministicScenarioSimulation(params);
    const runRef = `LAB-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

    db.prepare(`
      INSERT INTO simulation_lab_runs (run_ref, label, params_json, metrics_json, timeline_json)
      VALUES (?, ?, ?, ?, ?)
    `).run(runRef, label, JSON.stringify(params), JSON.stringify(sim.metrics), JSON.stringify(sim.timeline));

    broadcastWs('SIMULATION_COMPLETED', { runRef, label, tps: sim.metrics.tps });
    res.json({ runRef, runs: listSimulationLabRuns() });
  });

  app.delete('/api/lab/runs/:runRef', (req, res) => {
    const runRef = String(req.params.runRef || '');
    if (runRef === 'LAB-BASELINE-01') {
      res.status(400).json({ error: 'Baseline comparison run cannot be deleted.' });
      return;
    }
    db.prepare('DELETE FROM simulation_lab_runs WHERE run_ref = ?').run(runRef);
    res.json({ runs: listSimulationLabRuns() });
  });

  // ==========================================================
  // 7. Post-Quantum Security Research Mode
  // ==========================================================
  app.post('/api/pqc/benchmark', (req, res) => {
    const iterations = Number(req.body?.iterations ?? 25);
    const payload = runPqcBenchmarks(iterations);
    res.json(payload);
  });

  app.post('/api/demo/reset', (_req, res) => {
    try {
      db.exec('BEGIN IMMEDIATE');
      db.exec(`
        DELETE FROM agent_workflows;
        DELETE FROM offline_queue_records;
        DELETE FROM identity_consents;
        DELETE FROM tamper_ledger_blocks;
        DELETE FROM ledger_audit_history;
        DELETE FROM simulation_lab_runs;
        DELETE FROM atm_sessions;
        DELETE FROM transactions;
        DELETE FROM beneficiaries;
        DELETE FROM bank_accounts;
        DELETE FROM users;
        DELETE FROM security_events;
        DELETE FROM notifications;
        DELETE FROM maintenance_history;
        DELETE FROM cash_cassettes;
        DELETE FROM atm_component_health;
        DELETE FROM atm_config;
      `);
      db.exec('COMMIT');
      seedInitialData();
      logMaintenance('DEMO_RESET', 'ALL_SANDBOX_DATA', 'PRESENTER', 'One-click hackathon demo reset restored baseline accounts, transactions, and telemetry.');
      pushNotification('Demo Environment Reset', 'All fictional accounts, balances, cassettes, and hardware sensors restored to initial hackathon state.', 'SYSTEM', 'INFO');
      res.json({ reset: true });
    } catch (err) {
      try {
        db.exec('ROLLBACK');
      } catch {
        // ignore
      }
      res.status(500).json({ error: 'Unable to reset demo database cleanly.' });
    }
  });

  app.get('/api/docs', (_req, res) => {
    res.json({
      openapi: '3.0.3',
      info: {
        title: 'ATM NEXUS X — Smart ATM Simulation API',
        version: '3.0.0',
        description:
          'REST + WebSocket API documentation for the Meridian Trust / ATM NEXUS X educational simulation platform (Java Spring Boot + MySQL parity).',
      },
      paths: {
        '/api/auth/login': { post: { summary: 'Authenticate ATM card + PIN or Contactless NFC', tags: ['Authentication'] } },
        '/api/auth/logout': { post: { summary: 'Close active ATM session token', tags: ['Authentication'] } },
        '/api/atm/status': { get: { summary: 'Get terminal status, cassettes, component health & demo cards', tags: ['ATM Core'] } },
        '/api/atm/withdraw': { post: { summary: 'Atomic cash withdrawal with exact note breakdown & idempotency', tags: ['ATM Core'] } },
        '/api/atm/deposit': { post: { summary: 'Atomic cash deposit via Bunch Note Acceptor', tags: ['ATM Core'] } },
        '/api/atm/transfer': { post: { summary: 'Atomic account-to-account transfer with beneficiary save', tags: ['ATM Core'] } },
        '/api/atm/change-pin': { post: { summary: 'Verify current PIN and update BCrypt hash', tags: ['ATM Core'] } },
        '/api/agent/plan': { post: { summary: 'Generate validated multi-step AI banking workflow proposal (no auto-execution)', tags: ['Agentic AI'] } },
        '/api/agent/execute': { post: { summary: 'Execute customer-confirmed agentic banking workflow atomically', tags: ['Agentic AI'] } },
        '/api/fraud-graph': { get: { summary: 'Compute financial network graph & anomaly clusters', tags: ['Fraud Graph'] } },
        '/api/fraud-graph/explain': { post: { summary: 'AI explanation of flagged fraud graph node or cluster', tags: ['Fraud Graph'] } },
        '/api/offline/status': { get: { summary: 'Inspect offline continuity queue & policy caps', tags: ['Offline Continuity'] } },
        '/api/offline/queue': { post: { summary: 'Queue capped offline voucher or transfer with idempotency key', tags: ['Offline Continuity'] } },
        '/api/offline/reconcile': { post: { summary: 'Reconcile offline queue with duplicate packet rejection', tags: ['Offline Continuity'] } },
        '/api/identity/present': { post: { summary: 'Generate selective-disclosure verifiable predicate proof', tags: ['Privacy Identity'] } },
        '/api/identity/verify': { post: { summary: 'Verify selective-disclosure HMAC proof & consent state', tags: ['Privacy Identity'] } },
        '/api/ledger/overview': { get: { summary: 'Fetch SHA-256 hash-linked ledger blocks & verification status', tags: ['Tamper Ledger'] } },
        '/api/ledger/verify': { post: { summary: 'Verify full SHA-256 ledger hash chain', tags: ['Tamper Ledger'] } },
        '/api/ledger/simulate-tamper': { post: { summary: 'Safely inject demo tampering to prove detection', tags: ['Tamper Ledger'] } },
        '/api/lab/run': { post: { summary: 'Execute configurable ATM stress & cassette simulation run', tags: ['Simulation Lab'] } },
        '/api/pqc/benchmark': { post: { summary: 'Benchmark classical vs NIST ML-KEM-768 / ML-DSA-65 PQC', tags: ['Post-Quantum'] } },
        '/api/twin/overview': { get: { summary: 'Simulated 17-component Digital Twin sensor telemetry', tags: ['Digital Twin'] } },
        '/api/twin/components/{id}': { patch: { summary: 'Simulate Operational / Warning / Offline component state', tags: ['Digital Twin'] } },
        '/api/scenarios/apply': { post: { summary: 'Apply 1 of 6 educational ATM failure/operation scenarios', tags: ['Scenarios'] } },
        '/api/insights/overview': { get: { summary: 'Smart Transaction Insights & spending category summaries', tags: ['Insights'] } },
        '/api/notifications': { get: { summary: 'Fetch Smart Notification Center alerts & unread count', tags: ['Notifications'] } },
        '/api/security/overview': { get: { summary: 'Security monitoring audit feed & active sessions', tags: ['Security'] } },
        '/api/analytics/overview': { get: { summary: 'Live ledger KPIs and daily cash-flow series', tags: ['Analytics'] } },
        '/api/admin/overview': { get: { summary: 'Role-gated Admin Control Center overview & maintenance logs', tags: ['Admin RBAC'] } },
        '/api/assistant/command': { post: { summary: 'Multilingual (EN/HI/KN) Gemini AI Voice Assistant command router', tags: ['AI Voice'] } },
        '/api/demo/reset': { post: { summary: 'One-click hackathon demo database reset', tags: ['Presentation'] } },
      },
    });
  });

  // ==========================================================
  // Server-Side Gemini Multilingual AI Voice Assistant
  // ==========================================================
  app.post('/api/assistant/command', async (req, res) => {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured in server environment secrets. Add it in AI Studio Secrets to enable the AI Voice Assistant.',
      });
      return;
    }

    const prompt = typeof req.body?.command === 'string' ? req.body.command.trim() : '';
    const language = ['en', 'hi', 'kn'].includes(req.body?.language) ? req.body.language : 'en';
    const currentTab = typeof req.body?.currentTab === 'string' ? req.body.currentTab : 'COMMAND_CENTER';

    if (!prompt || prompt.length > 500) {
      res.status(400).json({ error: 'Provide a voice or text command between 1 and 500 characters.' });
      return;
    }

    const languageLabels: Record<string, string> = {
      en: 'English',
      hi: 'Hindi',
      kn: 'Kannada',
    };

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `You are the ATM NEXUS X Smart ATM AI Voice Assistant (a simulated educational ATM system using Indian Rupees ₹ / INR—never use dollars or claim connection to real banking networks).
Current UI tab: ${currentTab}
Target reply language: ${languageLabels[language]} (language code: ${language})
User command: "${prompt}"

Classify the intent and provide a helpful, concise spoken response (1-3 sentences) strictly in ${languageLabels[language]}.
Valid targetTab values: COMMAND_CENTER, BANKING, EXPLORE_3D, INSIGHTS, LEARNING, SECURITY_ANALYTICS, ADMIN_JAVA, PRESENTATION, AGENTIC_BANKING, FRAUD_GRAPH, OFFLINE_CONTINUITY, PRIVACY_IDENTITY, TAMPER_LEDGER, SCENARIO_LAB, POST_QUANTUM.
Valid targetComponent values: display_screen, card_reader, numeric_keypad, cash_dispenser, cash_deposit_slot, receipt_printer, speaker, nfc_reader, security_camera, fingerprint_scanner, emergency_button, atm_cabinet, power_supply, internal_controller, network_module, cash_cassettes, sensors.
Valid bankingAction values: WITHDRAW, DEPOSIT, BALANCE, TRANSFER, STATEMENT, PIN.
If the user asks to open X-ray mode, use intent TOGGLE_XRAY and targetTab EXPLORE_3D.
If the user asks for a guided tour, use intent START_TOUR and targetTab EXPLORE_3D.
If the user asks about an ATM component (e.g., cash dispenser, card reader, NFC, sensors, printer, controller), set intent INSPECT_COMPONENT, targetTab EXPLORE_3D, and targetComponent accordingly.`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              reply: { type: Type.STRING },
              intent: {
                type: Type.STRING,
                enum: [
                  'NAVIGATE_TAB',
                  'INSPECT_COMPONENT',
                  'TOGGLE_XRAY',
                  'START_TOUR',
                  'BANKING_ACTION',
                  'EXPLAIN_ATM',
                  'GENERAL',
                ],
              },
              targetTab: {
                type: Type.STRING,
                enum: [
                  'COMMAND_CENTER',
                  'BANKING',
                  'EXPLORE_3D',
                  'INSIGHTS',
                  'LEARNING',
                  'SECURITY_ANALYTICS',
                  'ADMIN_JAVA',
                  'PRESENTATION',
                  'AGENTIC_BANKING',
                  'FRAUD_GRAPH',
                  'OFFLINE_CONTINUITY',
                  'PRIVACY_IDENTITY',
                  'TAMPER_LEDGER',
                  'SCENARIO_LAB',
                  'POST_QUANTUM',
                ],
                nullable: true,
              },
              targetComponent: {
                type: Type.STRING,
                enum: [
                  'display_screen',
                  'card_reader',
                  'numeric_keypad',
                  'cash_dispenser',
                  'cash_deposit_slot',
                  'receipt_printer',
                  'speaker',
                  'nfc_reader',
                  'security_camera',
                  'fingerprint_scanner',
                  'emergency_button',
                  'atm_cabinet',
                  'power_supply',
                  'internal_controller',
                  'network_module',
                  'cash_cassettes',
                  'sensors',
                ],
                nullable: true,
              },
              bankingAction: {
                type: Type.STRING,
                enum: ['WITHDRAW', 'DEPOSIT', 'BALANCE', 'TRANSFER', 'STATEMENT', 'PIN'],
                nullable: true,
              },
              amount: { type: Type.NUMBER, nullable: true },
            },
            required: ['reply', 'intent'],
          },
        },
      });

      const rawText = response.text;
      if (!rawText) {
        res.status(502).json({ error: 'Gemini returned an empty assistant response.' });
        return;
      }
      const parsed = JSON.parse(rawText);
      res.json({ ...parsed, language });
    } catch (err) {
      console.error('Gemini assistant error:', err);
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Unable to reach Gemini AI service.',
      });
    }
  });

  // Read-only Java Spring Boot source file browser for Hackathon judges
  app.get('/api/java-source', (_req, res) => {
    const files = collectJavaFiles(JAVA_SOURCE_ROOT, JAVA_SOURCE_ROOT);
    res.json({ root: 'spring-boot-atm', files });
  });

  app.get('/api/java-source/file', (req, res) => {
    const relPath = typeof req.query.path === 'string' ? req.query.path : '';
    if (!relPath) {
      res.status(400).json({ error: 'Missing file path.' });
      return;
    }
    const resolved = path.resolve(JAVA_SOURCE_ROOT, relPath);
    if (!resolved.startsWith(JAVA_SOURCE_ROOT + path.sep) || !fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) {
      res.status(404).json({ error: 'File not found.' });
      return;
    }
    const content = fs.readFileSync(resolved, 'utf8');
    res.json({ path: relPath, content });
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const server = http.createServer(app);
  wss = new WebSocketServer({ server, path: '/ws' });
  wss.on('connection', (ws) => {
    ws.send(
      JSON.stringify({
        type: 'CONNECTED',
        timestamp: new Date().toISOString(),
        payload: { terminalId: getAtmConfig().terminal_id, status: getAtmConfig().status },
      })
    );
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Meridian Smart ATM server + WebSocket running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
