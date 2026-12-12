export type AtmStatus = 'ONLINE' | 'MAINTENANCE' | 'OFFLINE';

export type TransactionType =
  | 'WITHDRAWAL'
  | 'DEPOSIT'
  | 'TRANSFER_OUT'
  | 'TRANSFER_IN'
  | 'BALANCE_ENQUIRY'
  | 'PIN_CHANGE';

export type TransactionStatus = 'SUCCESS' | 'FAILED' | 'REVERSED';

export type AuthMethod = 'CARD_PIN' | 'CONTACTLESS_NFC';

export interface DemoAccountHint {
  holderName: string;
  cardNumber: string;
  maskedCard: string;
  accountNumber: string;
  cardTier: string;
  demoPin: string;
  isLocked: boolean;
}

export type AtmComponentHealthStatus = 'Operational' | 'Warning' | 'Offline';

export type AppLanguage = 'en' | 'hi' | 'kn';

export type FontScale = 'normal' | 'large' | 'xlarge';

export interface AccessibilitySettings {
  largeText: boolean;
  fontScale: FontScale;
  highContrast: boolean;
  voiceGuidance: boolean;
  language: AppLanguage;
}

export type AppTab =
  | 'COMMAND_CENTER'
  | 'BANKING'
  | 'EXPLORE_3D'
  | 'INSIGHTS'
  | 'LEARNING'
  | 'SECURITY_ANALYTICS'
  | 'ADMIN_JAVA'
  | 'PRESENTATION'
  | 'AGENTIC_BANKING'
  | 'FRAUD_GRAPH'
  | 'OFFLINE_CONTINUITY'
  | 'PRIVACY_IDENTITY'
  | 'TAMPER_LEDGER'
  | 'SCENARIO_LAB'
  | 'POST_QUANTUM';

export type AdminRole = 'SUPER_ADMIN' | 'AUDITOR' | 'TECHNICIAN';

export interface DenominationBreakdown {
  denomination: 100 | 50 | 20 | 10;
  count: number;
}

export interface CashCassetteInventory {
  denomination: 100 | 50 | 20 | 10;
  noteCount: number;
  capacity: number;
  updatedAt: string;
}

export interface ComponentHealthRecord {
  componentId: AtmComponentId;
  status: AtmComponentHealthStatus;
  temperatureC: number;
  voltageV: number;
  latencyMs: number;
  faultCode: string | null;
  updatedAt: string;
}

export interface DigitalTwinOverview {
  simulated: boolean;
  disclaimer: string;
  terminalId: string;
  atmStatus: AtmStatus;
  ambientTempC: number;
  mainsVoltageV: number;
  networkSignalPct: number;
  uptimePercent: number;
  components: ComponentHealthRecord[];
  cassettes: CashCassetteInventory[];
  totalVaultCash: number;
}

export type SecurityEventSeverity = 'INFO' | 'WARNING' | 'CRITICAL';

export interface SecurityEventRecord {
  id: number;
  eventType: string;
  severity: SecurityEventSeverity;
  cardMasked: string | null;
  accountNumber: string | null;
  description: string;
  createdAt: string;
}

export interface ActiveSessionInfo {
  sessionId: string;
  accountId: number;
  holderName: string;
  maskedAccount: string;
  authMethod: AuthMethod;
  expiresAt: number;
  createdAt: string;
}

export interface SecurityOverviewResponse {
  simulated: boolean;
  summary: {
    failedLogins24h: number;
    lockedAccounts: number;
    anomalyAlerts: number;
    activeSessions: number;
  };
  events: SecurityEventRecord[];
  sessions: ActiveSessionInfo[];
}

export interface AnalyticsOverviewResponse {
  totals: {
    totalTransactions: number;
    successCount: number;
    failedCount: number;
    successRatePct: number;
    totalWithdrawn: number;
    totalDeposited: number;
    totalTransferred: number;
    averageTicket: number;
  };
  byType: Array<{
    type: TransactionType;
    count: number;
    volume: number;
  }>;
  dailySeries: Array<{
    day: string;
    withdrawals: number;
    deposits: number;
    transfers: number;
  }>;
  cassettes: CashCassetteInventory[];
}

export interface NotificationRecord {
  id: number;
  title: string;
  message: string;
  category: 'TRANSACTION' | 'LOW_CASH' | 'MAINTENANCE' | 'SECURITY' | 'SYSTEM';
  severity: 'INFO' | 'SUCCESS' | 'WARNING' | 'CRITICAL';
  isRead: boolean;
  createdAt: string;
}

export type SimulationScenarioId =
  | 'NORMAL'
  | 'LOW_CASH'
  | 'PRINTER_UNAVAILABLE'
  | 'NETWORK_UNAVAILABLE'
  | 'DISPENSER_UNAVAILABLE'
  | 'MAINTENANCE_MODE';

export interface MaintenanceLogRecord {
  id: number;
  actionType: string;
  target: string;
  actorRole: string;
  details: string;
  createdAt: string;
}

export interface InsightsCategoryItem {
  category: string;
  count: number;
  volume: number;
  sharePct: number;
  color: string;
}

export interface InsightsMonthlyItem {
  period: string;
  inflow: number;
  outflow: number;
  txCount: number;
}

export interface InsightsOverviewResponse {
  generatedAt: string;
  totalVolume: number;
  totalInflow: number;
  totalOutflow: number;
  netFlow: number;
  transactionCount: number;
  categories: InsightsCategoryItem[];
  monthlySummaries: InsightsMonthlyItem[];
  highlights: Array<{
    title: string;
    detail: string;
    tone: 'positive' | 'caution' | 'info';
  }>;
  recentTransactions: TransactionRecord[];
}

export type VoiceCommandIntent =
  | 'NAVIGATE_TAB'
  | 'INSPECT_COMPONENT'
  | 'TOGGLE_XRAY'
  | 'START_TOUR'
  | 'BANKING_ACTION'
  | 'EXPLAIN_ATM'
  | 'GENERAL';

export interface VoiceCommandResponse {
  reply: string;
  intent: VoiceCommandIntent;
  targetTab?: AppTab;
  targetComponent?: AtmComponentId | null;
  bankingAction?: 'WITHDRAW' | 'DEPOSIT' | 'BALANCE' | 'TRANSFER' | 'STATEMENT' | 'PIN' | null;
  amount?: number | null;
  language: AppLanguage;
}

export interface AtmPublicStatus {
  terminalId: string;
  branchName: string;
  status: AtmStatus;
  cashCassetteBalance: number;
  sessionTimeoutSeconds: number;
  activeScenario?: SimulationScenarioId;
  demoAccounts: DemoAccountHint[];
  cassettes?: CashCassetteInventory[];
  componentHealth?: ComponentHealthRecord[];
}

export interface AccountSummary {
  accountId: number;
  holderName: string;
  email: string;
  accountNumber: string;
  maskedAccount: string;
  maskedCard: string;
  cardTier: string;
  balance: number;
  dailyLimit: number;
  dailyWithdrawn: number;
  remainingDailyLimit: number;
  isLocked: boolean;
  authMethod: AuthMethod;
  expiresAt: number;
}

export interface BeneficiaryItem {
  id: number;
  beneficiaryName: string;
  beneficiaryAccountNumber: string;
  bankName: string;
}

export interface TransactionRecord {
  id: number;
  txRef: string;
  accountId: number;
  holderName?: string;
  maskedAccount?: string;
  targetAccountNumber: string | null;
  type: TransactionType;
  amount: number;
  balanceAfter: number;
  status: TransactionStatus;
  description: string;
  createdAt: string;
}

export interface ReceiptData {
  transaction: TransactionRecord;
  terminalId: string;
  branchName: string;
  maskedAccount: string;
  holderName: string;
  qrDataUrl: string;
  verificationCode: string;
  dispensedNotes?: DenominationBreakdown[];
  printerOfflineWarning?: boolean;
}

export interface AdminUserAccount {
  userId: number;
  accountId: number;
  fullName: string;
  email: string;
  phone: string;
  accountNumber: string;
  maskedCard: string;
  cardTier: string;
  balance: number;
  dailyLimit: number;
  dailyWithdrawn: number;
  failedAttempts: number;
  isLocked: boolean;
  lockedUntil: string | null;
}

export interface AdminOverviewResponse {
  role: AdminRole;
  atmConfig: {
    terminalId: string;
    branchName: string;
    status: AtmStatus;
    cashCassetteBalance: number;
    sessionTimeoutSeconds: number;
    activeScenario?: SimulationScenarioId;
  };
  metrics: {
    totalAccounts: number;
    lockedAccounts: number;
    totalBalanceHeld: number;
    totalTransactions: number;
  };
  accounts: AdminUserAccount[];
  recentTransactions: TransactionRecord[];
  maintenanceHistory: MaintenanceLogRecord[];
}

export type AtmComponentId =
  | 'display_screen'
  | 'card_reader'
  | 'numeric_keypad'
  | 'cash_dispenser'
  | 'cash_deposit_slot'
  | 'receipt_printer'
  | 'speaker'
  | 'nfc_reader'
  | 'security_camera'
  | 'fingerprint_scanner'
  | 'emergency_button'
  | 'atm_cabinet'
  | 'power_supply'
  | 'internal_controller'
  | 'network_module'
  | 'cash_cassettes'
  | 'sensors';

export type AtmAnimationMode =
  | 'IDLE'
  | 'CARD_AUTH'
  | 'NFC_TAP'
  | 'KEYPAD_INPUT'
  | 'BALANCE_ENQUIRY'
  | 'CASH_WITHDRAW'
  | 'CASH_DEPOSIT'
  | 'RECEIPT_PRINT'
  | 'SPEAKER_AUDIO'
  | 'BIOMETRIC_SCAN'
  | 'EMERGENCY_ALERT';

export type CameraPreset = 'FRONT' | 'BACK' | 'INTERNAL' | 'EXPLODED' | 'ANGLE';

export interface AtmComponentSpec {
  id: AtmComponentId;
  name: string;
  category: 'Customer Interface' | 'Security & Sensing' | 'Internal Core';
  status: 'Operational' | 'Warning' | 'Offline';
  shortSummary: string;
  purpose: string;
  workingPrinciple: string;
  systemConnection: string[];
  importance: string;
  impactIfFailed: string;
  realWorldExample: string;
  commonFailures: string[];
  animationMode: AtmAnimationMode;
  explodedOffset: [number, number, number];
  cameraFocus: {
    position: [number, number, number];
    target: [number, number, number];
  };
}

// ==========================================================
// Next-Gen Innovation Modules & WebSocket Real-Time Types
// ==========================================================

export interface RealtimeWsEvent {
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
    | 'SECURITY_ALERT';
  timestamp: string;
  payload: Record<string, unknown>;
}

// 1. Agentic Banking Intelligence
export type AgentStepActionType =
  | 'BALANCE_CHECK'
  | 'WITHDRAW'
  | 'DEPOSIT'
  | 'TRANSFER'
  | 'VERIFY_LIMITS'
  | 'UNSUPPORTED';

export interface AgentProposalStep {
  stepNumber: number;
  actionType: AgentStepActionType;
  title: string;
  amount: number | null;
  targetAccountNumber: string | null;
  note: string | null;
  validationStatus: 'VALID' | 'BLOCKED' | 'WARNING';
  validationReason: string;
  executed?: boolean;
  txRef?: string | null;
}

export interface AgentWorkflowRecord {
  id: number;
  workflowRef: string;
  accountId: number | null;
  holderName: string;
  prompt: string;
  aiSummary: string;
  riskAssessment: 'LOW' | 'MEDIUM' | 'HIGH';
  status: 'PROPOSED' | 'EXECUTED' | 'REJECTED' | 'BLOCKED';
  steps: AgentProposalStep[];
  validationErrors: string[];
  confirmedByCustomer: boolean;
  createdAt: string;
  executedAt: string | null;
}

// 2. AI Fraud Intelligence Graph
export interface FraudGraphNode {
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
}

export interface FraudGraphEdge {
  id: string;
  source: string;
  target: string;
  relationType: 'TRANSFER' | 'BENEFICIARY_LINK' | 'PIN_ALERT' | 'ATM_ACTIVITY' | 'CIRCULAR_FLOW';
  amount: number;
  txCount: number;
  suspicious: boolean;
  reason?: string;
}

export interface FraudAnomalyCluster {
  clusterId: string;
  patternType: 'FAN_OUT' | 'CIRCULAR_LOOP' | 'STRUCTURING_SPLIT' | 'BRUTE_FORCE_CORRELATION';
  severity: 'MEDIUM' | 'HIGH' | 'CRITICAL';
  title: string;
  summary: string;
  involvedNodeIds: string[];
  evidence: string[];
  recommendedAction: string;
}

export interface FraudGraphResponse {
  simulated: boolean;
  generatedAt: string;
  nodes: FraudGraphNode[];
  edges: FraudGraphEdge[];
  clusters: FraudAnomalyCluster[];
  stats: {
    totalNodes: number;
    totalEdges: number;
    flaggedNodes: number;
    activeClusters: number;
  };
}

// 3. Offline-First Banking Continuity
export type OfflineOperationType = 'CACHED_BALANCE_ENQUIRY' | 'OFFLINE_VOUCHER' | 'QUEUED_TRANSFER';

export interface OfflineQueueItem {
  id: number;
  queueRef: string;
  idempotencyKey: string;
  accountId: number;
  holderName: string;
  maskedAccount: string;
  operationType: OfflineOperationType;
  amount: number;
  targetAccountNumber: string | null;
  note: string | null;
  status: 'PENDING' | 'RECONCILED' | 'DUPLICATE_PREVENTED' | 'FAILED_CONFLICT';
  conflictReason: string | null;
  settledTxRef: string | null;
  createdAt: string;
  reconciledAt: string | null;
}

export interface OfflineStatusResponse {
  networkSimulatedOffline: boolean;
  offlinePolicyCap: number;
  cachedSnapshotTime: string;
  pendingCount: number;
  reconciledCount: number;
  duplicateBlockedCount: number;
  queue: OfflineQueueItem[];
}

// 4. Privacy-Preserving Digital Identity
export interface SelectivePredicateChoice {
  predicateId: 'AGE_OVER_18' | 'BALANCE_SUFFICIENT' | 'KYC_VERIFIED' | 'LOW_AML_RISK';
  label: string;
  thresholdValue?: number;
  enabled: boolean;
}

export interface IdentityConsentRecord {
  id: number;
  consentRef: string;
  accountId: number;
  holderName: string;
  verifierName: string;
  purpose: string;
  disclosedPredicates: Array<{
    predicateId: string;
    claim: string;
    satisfied: boolean;
    proofDigest: string;
  }>;
  hiddenAttributes: string[];
  payloadPreview: string;
  status: 'VERIFIED' | 'REVOKED';
  createdAt: string;
  revokedAt: string | null;
}

// 5. Tamper-Evident Transaction Ledger
export interface LedgerBlockRecord {
  blockIndex: number;
  txRef: string;
  accountId: number;
  txType: string;
  amount: number;
  balanceAfter: number;
  payloadSummary: string;
  prevHash: string;
  blockHash: string;
  isTampered: boolean;
  createdAt: string;
}

export interface LedgerVerifyResult {
  valid: boolean;
  checkedBlocks: number;
  brokenAtBlock: number | null;
  reason: string;
  verifiedAt: string;
}

export interface LedgerAuditRecord {
  id: number;
  action: 'VERIFY_CHAIN' | 'SIMULATE_TAMPER' | 'RESTORE_CHAIN';
  valid: boolean;
  brokenBlock: number | null;
  details: string;
  createdAt: string;
}

// 6. Banking Scenario Simulation Lab
export interface SimulationLabParams {
  label: string;
  txBurstCount: number;
  networkLatencyMs: number;
  failureRatePct: number;
  initialVaultCash: number;
  dailyWithdrawalLimit: number;
  withdrawalRatioPct: number;
}

export interface SimulationLabStepPoint {
  step: number;
  vaultRemaining: number;
  cumulativeSuccess: number;
  cumulativeRejected: number;
  avgLatencyMs: number;
}

export interface SimulationLabRun {
  id: number;
  runRef: string;
  params: SimulationLabParams;
  metrics: {
    tps: number;
    p95LatencyMs: number;
    fulfillmentPct: number;
    rejectionPct: number;
    finalVaultCash: number;
    anomaliesDetected: number;
    cassetteDepletedAtTx: number | null;
  };
  timeline: SimulationLabStepPoint[];
  createdAt: string;
}

// 7. Post-Quantum Security Research Mode
export interface PqcAlgorithmResult {
  algorithm: string;
  family: 'CLASSICAL' | 'POST_QUANTUM_NIST' | 'HYBRID';
  purpose: 'KEY_EXCHANGE' | 'DIGITAL_SIGNATURE';
  nistStandard: string;
  securityLevel: string;
  publicKeyBytes: number;
  secretKeyBytes: number;
  ciphertextOrSigBytes: number;
  keygenMs: number;
  op1Label: string;
  op1Ms: number;
  op2Label: string;
  op2Ms: number;
  quantumResistant: boolean;
  atmHardwareNote: string;
}

export interface PqcBenchmarkResponse {
  generatedAt: string;
  iterations: number;
  results: PqcAlgorithmResult[];
  handshakeSimulation: {
    sessionId: string;
    classicalPayloadBytes: number;
    hybridPqcPayloadBytes: number;
    overheadFactor: number;
    harvestNowDecryptLaterRisk: string;
    pinBlockProtectionNote: string;
  };
}
