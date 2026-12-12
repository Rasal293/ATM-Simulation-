import { AtmComponentId, SimulationScenarioId } from '../types/atm';

export interface ScenarioDefinition {
  id: SimulationScenarioId;
  title: string;
  severity: 'NOMINAL' | 'WARNING' | 'CRITICAL';
  summary: string;
  affectedComponents: AtmComponentId[];
  impactExplanation: string;
  recoverySteps: string[];
}

export const SIMULATION_SCENARIOS: ScenarioDefinition[] = [
  {
    id: 'NORMAL',
    title: 'Normal ATM Operation',
    severity: 'NOMINAL',
    summary: 'All 17 hardware subsystems Operational, TLS network uplink 98%, and cassettes stocked at ₹94,500.',
    affectedComponents: ['display_screen', 'internal_controller'],
    impactExplanation:
      'All banking workflows—Card & PIN, Contactless NFC, Cash Withdrawal, Cash Deposit, Transfers, and Thermal QR Receipts—run normally.',
    recoverySteps: [
      'No recovery action required; baseline diagnostic check passed.',
      'Periodic cash cassette reconciliation and sensor cleaning scheduled.',
    ],
  },
  {
    id: 'LOW_CASH',
    title: 'Low-Cash Scenario',
    severity: 'WARNING',
    summary: 'Vault cassettes reduced to ₹790 (₹100×2, ₹50×4, ₹20×12, ₹10×15) to test denomination depletion.',
    affectedComponents: ['cash_cassettes'],
    impactExplanation:
      'Small withdrawals succeed using remaining ₹20/₹10 notes, while large requests exceeding available denominations safely reject with HTTP 422 without debiting the customer.',
    recoverySteps: [
      'Dispatch armored cash-in-transit crew to replenish ₹100 and ₹50 cassettes.',
      'Use Cash Availability Simulator or Admin Control Center to restock notes.',
    ],
  },
  {
    id: 'PRINTER_UNAVAILABLE',
    title: 'Receipt Printer Unavailable',
    severity: 'WARNING',
    summary: 'Thermal receipt printer reports paper-out / cutter jam (ERR-PRN-PAPER) while core banking stays online.',
    affectedComponents: ['receipt_printer'],
    impactExplanation:
      'Withdrawals, deposits, and transfers continue safely because ledger integrity is unaffected; the UI notifies the user and displays a digital QR receipt fallback.',
    recoverySteps: [
      'Open upper service fascia and load a fresh 80mm thermal paper roll.',
      'Clear cutter blade path and run printer feed self-test.',
    ],
  },
  {
    id: 'NETWORK_UNAVAILABLE',
    title: 'Network Unavailable',
    severity: 'CRITICAL',
    summary: 'Encrypted TLS communication module offline (ERR-NET-TLS), cutting off host banking validation.',
    affectedComponents: ['network_module'],
    impactExplanation:
      'PIN authentication, withdrawals, deposits, and transfers are blocked immediately to prevent unverified transactions or ledger drift.',
    recoverySteps: [
      'Inspect Ethernet fiber uplink and secondary 4G/LTE cellular failover antenna.',
      'Verify TLS certificate handshake with the Spring Boot banking host.',
    ],
  },
  {
    id: 'DISPENSER_UNAVAILABLE',
    title: 'Cash Dispenser Unavailable',
    severity: 'CRITICAL',
    summary: 'Presenter shutter jam detected on cash dispenser (ERR-DISP-JAM); mechanical cash pick disabled.',
    affectedComponents: ['cash_dispenser'],
    impactExplanation:
      'Cash withdrawals halt safely before account debit. Non-dispenser operations such as Balance Enquiry, Transfers, and Cash Deposits remain usable.',
    recoverySteps: [
      'Unlock vault safe door and inspect bill presenter throat for folded notes.',
      'Clear divert cassette, test optical path sensors, and reset shutter actuator.',
    ],
  },
  {
    id: 'MAINTENANCE_MODE',
    title: 'Maintenance Mode',
    severity: 'WARNING',
    summary: 'Terminal placed into technician service state; internal controller and sensors enter diagnostic mode.',
    affectedComponents: ['internal_controller', 'sensors'],
    impactExplanation:
      'Customer cash withdrawals and deposits pause gracefully while technicians inspect internal components in 3D X-Ray mode.',
    recoverySteps: [
      'Complete firmware verification and optical sensor calibration.',
      'Return terminal to ONLINE status via Admin Control Center or Normal Scenario.',
    ],
  },
];
