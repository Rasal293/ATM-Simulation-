import { AtmAnimationMode, AtmComponentId, AtmComponentSpec } from '../types/atm';

export const ATM_COMPONENTS: AtmComponentSpec[] = [
  {
    id: 'display_screen',
    name: 'Display Screen',
    category: 'Customer Interface',
    status: 'Operational',
    shortSummary: 'Anti-glare 15-inch privacy-filtered touchscreen & banking monitor.',
    purpose:
      'Presents menus, account balances, transaction confirmations, and prompts clearly while shielding sensitive numbers from side-angle onlookers.',
    workingPrinciple:
      'Driven directly by the Internal Controller over HDMI/DisplayPort with an integrated capacitive touch digitizer and polarized privacy louver filter.',
    systemConnection: ['Internal Computer / Controller', 'Numeric Keypad', 'Card Reader', 'Receipt Printer'],
    importance: 'Primary visual bridge between the customer and the banking software.',
    impactIfFailed:
      'Customers cannot read prompts, verify balances, or select transaction options—the ATM enters Out-of-Service mode.',
    realWorldExample:
      'When you tap "Withdraw ₹100", the screen updates immediately from the main menu to processing status and displays your updated balance.',
    commonFailures: ['Backlight inverter wear', 'Touch digitizer drift', 'Display cable loose inside upper fascia'],
    animationMode: 'BALANCE_ENQUIRY',
    explodedOffset: [0, 0.25, 0.72],
    cameraFocus: { position: [0.6, 1.55, 2.1], target: [0, 1.45, 0.35] },
  },
  {
    id: 'card_reader',
    name: 'Card Reader',
    category: 'Customer Interface',
    status: 'Operational',
    shortSummary: 'Motorized EMV chip & magnetic-stripe reader with anti-skimming throat.',
    purpose:
      'Reads encrypted EMV chip credentials and cardholder PAN metadata to initiate secure bank authentication.',
    workingPrinciple:
      'Optical entry sensors detect an inserted card, pull it past magnetic/EMV contacts via stepper rollers, perform cryptographic chip handshake, and eject or retain it cleanly.',
    systemConnection: ['Internal Computer / Controller', 'Sensors', 'Network Communication Module'],
    importance: 'Serves as the hardware root of trust for physical debit/credit card verification.',
    impactIfFailed:
      'Physical cards cannot be read or ejected; customers must rely solely on contactless NFC or switch terminals.',
    realWorldExample:
      'Inserting your debit card triggers the green throat LED, draws the card inward, and prompts for your 4-digit PIN.',
    commonFailures: ['Dirty EMV contact pins', 'Worn drive belt', 'Foreign object or card jam in throat'],
    animationMode: 'CARD_AUTH',
    explodedOffset: [0.55, 0.08, 0.78],
    cameraFocus: { position: [0.95, 1.25, 1.85], target: [0.34, 1.18, 0.38] },
  },
  {
    id: 'numeric_keypad',
    name: 'Numeric Keypad (EPP)',
    category: 'Customer Interface',
    status: 'Operational',
    shortSummary: 'Tamper-responsive Encrypting PIN Pad with recessed privacy hood.',
    purpose:
      'Captures the user’s PIN and custom cash amounts while encrypting keystrokes inside hardware before they leave the keypad.',
    workingPrinciple:
      'Uses sealed stainless-steel keys over a tamper-mesh circuit; every PIN digit is encrypted via Triple-DES/AES inside the EPP before reaching the controller.',
    systemConnection: ['Internal Computer / Controller', 'Display Screen', 'Sensors'],
    importance: 'Protects customer PINs from eavesdropping and hardware tampering (PCI-PTS compliance).',
    impactIfFailed:
      'Tamper sensors erase encryption keys immediately, disabling all PIN-authenticated transactions until serviced.',
    realWorldExample:
      'Typing your 4-digit PIN and pressing the green ENTER key sends an encrypted PIN block—never raw digits—to the bank.',
    commonFailures: ['Tamper battery depletion', 'Stuck key actuator', 'Keypad security key zeroization'],
    animationMode: 'KEYPAD_INPUT',
    explodedOffset: [0, -0.05, 0.9],
    cameraFocus: { position: [0.35, 1.25, 1.85], target: [-0.08, 0.92, 0.45] },
  },
  {
    id: 'cash_dispenser',
    name: 'Cash Dispenser',
    category: 'Customer Interface',
    status: 'Operational',
    shortSummary: 'Motorized note presenter shutter that delivers counted banknotes safely.',
    purpose:
      'Presents verified stacks of banknotes from internal cassettes to the customer through a weather-sealed shutter.',
    workingPrinciple:
      'Notes travel from cassettes along friction belts past double-note optical sensors into a presenter stacker; once verified, the shutter opens and pushes notes out.',
    systemConnection: ['Cash Storage Cassettes', 'Sensors', 'Internal Computer / Controller', 'Speaker'],
    importance: 'Executes the core physical output of cash withdrawals safely and accurately.',
    impactIfFailed:
      'Cash withdrawals are disabled (deposit and balance enquiry may still function if configured).',
    realWorldExample:
      'After authorizing ₹200, you hear the dispenser whirr, the shutter lifts, and crisp bills slide out for collection.',
    commonFailures: ['Shutter motor stall', 'Bill transport belt slip', 'Misaligned presenter clamp'],
    animationMode: 'CASH_WITHDRAW',
    explodedOffset: [0, -0.35, 0.88],
    cameraFocus: { position: [0.65, 0.85, 1.9], target: [0, 0.64, 0.42] },
  },
  {
    id: 'cash_deposit_slot',
    name: 'Cash Deposit Slot',
    category: 'Customer Interface',
    status: 'Operational',
    shortSummary: 'Bunch Note Acceptor (BNA) intake tray with counterfeit validation.',
    purpose:
      'Accepts inserted currency notes, verifies authenticity and denomination, and routes valid cash into secure storage.',
    workingPrinciple:
      'Motorized intake rollers separate stacked notes one by one across UV, infrared, magnetic-ink, and thickness sensors before crediting the account.',
    systemConnection: ['Sensors', 'Cash Storage Cassettes', 'Internal Computer / Controller'],
    importance: 'Enables 24/7 automated cash deposits without teller intervention.',
    impactIfFailed:
      'Cash deposit options become unavailable; withdrawals and transfers continue normally.',
    realWorldExample:
      'Placing bills in the glowing green deposit tray pulls them inside, counts the total, and credits your balance instantly.',
    commonFailures: ['Tape or staples jamming intake rollers', 'Dust on UV/IR sensors', 'Folded bill reject'],
    animationMode: 'CASH_DEPOSIT',
    explodedOffset: [0.48, -0.22, 0.82],
    cameraFocus: { position: [0.95, 0.85, 1.85], target: [0.28, 0.64, 0.4] },
  },
  {
    id: 'receipt_printer',
    name: 'Receipt Printer',
    category: 'Customer Interface',
    status: 'Operational',
    shortSummary: 'High-speed 80mm thermal printer with automatic guillotine cutter.',
    purpose:
      'Produces physical transaction slips showing masked account info, reference ID, balance, and QR verification.',
    workingPrinciple:
      'A thermal printhead heats chemically coated paper from an internal roll—requiring no ink—then slices each slip cleanly and feeds it through the bezel slot.',
    systemConnection: ['Internal Computer / Controller', 'Sensors', 'Power Supply Unit'],
    importance: 'Provides immediate paper proof and audit trail for customer peace of mind.',
    impactIfFailed:
      'Transactions can proceed on-screen or via QR receipt, with an on-screen warning that paper receipts are unavailable.',
    realWorldExample:
      'Right after a transfer or withdrawal, the thermal printer zips out a crisp receipt with your TXN ID and timestamp.',
    commonFailures: ['Paper roll empty', 'Cutter blade jam', 'Thermal head overheating'],
    animationMode: 'RECEIPT_PRINT',
    explodedOffset: [-0.58, 0.12, 0.78],
    cameraFocus: { position: [-0.95, 1.25, 1.85], target: [-0.34, 1.18, 0.38] },
  },
  {
    id: 'speaker',
    name: 'Speaker',
    category: 'Customer Interface',
    status: 'Operational',
    shortSummary: 'Audio guidance speaker & tactile alert transducer.',
    purpose:
      'Delivers keypad confirmation tones, cash-reminder chimes, and spoken accessibility guidance via headphone/speaker.',
    workingPrinciple:
      'Receives amplified audio signals from the controller audio codec to emit crisp status chimes and ADA voice prompts.',
    systemConnection: ['Internal Computer / Controller', 'Numeric Keypad', 'Cash Dispenser'],
    importance: 'Critical for accessibility (visually impaired users) and alerting customers not to forget cards or cash.',
    impactIfFailed:
      'Audio cues and accessibility voice prompts stop working, though visual transactions still operate.',
    realWorldExample:
      'Each keypad tap produces a subtle beep, and an urgent chime sounds if you leave your card or cash in the slot.',
    commonFailures: ['Blown speaker cone', 'Disconnected audio jack', 'Muted codec driver'],
    animationMode: 'SPEAKER_AUDIO',
    explodedOffset: [-0.55, 0.45, 0.65],
    cameraFocus: { position: [-0.85, 1.85, 1.85], target: [-0.34, 1.72, 0.35] },
  },
  {
    id: 'nfc_reader',
    name: 'Contactless NFC Reader',
    category: 'Customer Interface',
    status: 'Operational',
    shortSummary: '13.56 MHz ISO/IEC 14443 tap-to-bank contactless pad.',
    purpose:
      'Allows customers to authenticate quickly by tapping a contactless debit card, smartphone wallet, or smartwatch.',
    workingPrinciple:
      'Emits a short-range 13.56 MHz RF field that powers passive card chips or reads tokenized mobile wallets over encrypted NFC handshake.',
    systemConnection: ['Internal Computer / Controller', 'Display Screen', 'Network Communication Module'],
    importance: 'Speeds up login and prevents card skimming or mechanical card jams.',
    impactIfFailed:
      'Tap-to-pay/login is disabled; customers must insert their physical card into the motorized reader.',
    realWorldExample:
      'Tapping your phone on the glowing wave symbol flashes all four green LEDs and opens the PIN prompt immediately.',
    commonFailures: ['RF antenna detuning', 'Shield interference', 'Firmware polling hang'],
    animationMode: 'NFC_TAP',
    explodedOffset: [0.58, 0.3, 0.72],
    cameraFocus: { position: [0.95, 1.48, 1.8], target: [0.34, 1.4, 0.38] },
  },
  {
    id: 'security_camera',
    name: 'Security Camera',
    category: 'Security & Sensing',
    status: 'Operational',
    shortSummary: 'Wide-angle low-light pinhole & fascia surveillance camera.',
    purpose:
      'Captures continuous and transaction-triggered imagery of the ATM user zone for fraud prevention and dispute resolution.',
    workingPrinciple:
      'An HDR CMOS optical sensor mounted behind tinted anti-tamper glass streams encrypted video frames indexed by transaction timestamps to the controller/DVR.',
    systemConnection: ['Internal Computer / Controller', 'Network Communication Module', 'Emergency Button'],
    importance: 'Deters shoulder-surfing, vandalism, and card fraud while providing forensic evidence.',
    impactIfFailed:
      'Loss of visual audit trail; banking compliance alerts the branch security operations center.',
    realWorldExample:
      'When your card enters the slot, the camera snapshots the session start timestamped to your transaction ID.',
    commonFailures: ['Lens smudge or obstruction', 'NVR storage full', 'Low-light IR LED failure'],
    animationMode: 'IDLE',
    explodedOffset: [0, 0.68, 0.6],
    cameraFocus: { position: [0.45, 2.02, 1.75], target: [0, 1.88, 0.35] },
  },
  {
    id: 'fingerprint_scanner',
    name: 'Fingerprint Scanner',
    category: 'Security & Sensing',
    status: 'Operational',
    shortSummary: 'Optical biometric prism sensor for multi-factor identity verification.',
    purpose:
      'Provides optional cardless or high-value transaction biometric verification using live fingerprint ridge matching.',
    workingPrinciple:
      'Illuminates fingertip ridges with cyan/blue LEDs through an optical prism and compares minutiae templates against encrypted bank tokens.',
    systemConnection: ['Internal Computer / Controller', 'Display Screen', 'Network Communication Module'],
    importance: 'Adds strong biometric proof for cardless withdrawals or high-limit transfers.',
    impactIfFailed:
      'Biometric login falls back to standard card + PIN authentication.',
    realWorldExample:
      'Resting a thumb on the illuminated prism scans ridge patterns in under a second to confirm identity.',
    commonFailures: ['Scratched glass prism', 'Dry skin read retries', 'USB biometric bridge timeout'],
    animationMode: 'BIOMETRIC_SCAN',
    explodedOffset: [-0.52, -0.02, 0.82],
    cameraFocus: { position: [-0.85, 1.08, 1.8], target: [-0.34, 0.94, 0.42] },
  },
  {
    id: 'emergency_button',
    name: 'Emergency Button',
    category: 'Security & Sensing',
    status: 'Operational',
    shortSummary: 'High-visibility SOS alert & instant card-eject / branch call trigger.',
    purpose:
      'Lets customers immediately halt a suspicious session, lock cash doors, and trigger an urgent branch security alert.',
    workingPrinciple:
      'A direct hardware interrupt line signals the controller and security relay to freeze cash transport, flag camera footage, and dial the security desk.',
    systemConnection: ['Internal Computer / Controller', 'Security Camera', 'Network Communication Module', 'Speaker'],
    importance: 'Protects customer safety during coercion, medical emergencies, or suspected skimming.',
    impactIfFailed:
      'Customers lose instant physical panic escalation at the terminal.',
    realWorldExample:
      'Pressing the recessed alert key sounds a warning tone, terminates the session, and flags the terminal for branch staff.',
    commonFailures: ['Oxidized contact switch', 'Broken LED indicator', 'Relay line fault'],
    animationMode: 'EMERGENCY_ALERT',
    explodedOffset: [0.56, -0.02, 0.82],
    cameraFocus: { position: [0.88, 1.08, 1.8], target: [0.34, 0.94, 0.42] },
  },
  {
    id: 'atm_cabinet',
    name: 'ATM Cabinet',
    category: 'Security & Sensing',
    status: 'Operational',
    shortSummary: 'UL-291 certified reinforced steel safe & weather-sealed upper enclosure.',
    purpose:
      'Physically houses electronics in the upper service hood and secures stored banknotes inside a heavy armored lower vault.',
    workingPrinciple:
      'Combines a brushed-steel fascia, dual-lock vault door, seismic vibration anchors, and internal cable routing channels.',
    systemConnection: ['Sensors', 'Cash Storage Cassettes', 'Power Supply Unit'],
    importance: 'Provides physical intrusion resistance against drilling, prying, and environmental damage.',
    impactIfFailed:
      'Compromised door latches trigger tamper alarms and immediately put the entire ATM out of service.',
    realWorldExample:
      'While customers interact only with the sleek outer bezel, lakhs of rupees sit safely behind 12mm steel vault walls.',
    commonFailures: ['Vault bolt misalignment', 'Door gasket wear', 'Cabinet seismic sensor false trip'],
    animationMode: 'IDLE',
    explodedOffset: [0, 0, -0.45],
    cameraFocus: { position: [2.2, 1.65, 2.5], target: [0, 1.05, 0] },
  },
  {
    id: 'power_supply',
    name: 'Power Supply Unit',
    category: 'Internal Core',
    status: 'Operational',
    shortSummary: 'Dual-rail industrial PSU with integrated UPS battery backup.',
    purpose:
      'Converts AC mains into regulated 5V, 12V, and 24V DC rails while keeping transactions alive during power dips.',
    workingPrinciple:
      'Switching regulators power logic boards (5V/12V) and high-torque motors (24V), with an automatic battery switchover that completes active dispenses cleanly.',
    systemConnection: ['Internal Computer / Controller', 'Cash Dispenser', 'Receipt Printer', 'Display Screen'],
    importance: 'Prevents half-completed cash dispenses or database corruption during sudden outages.',
    impactIfFailed:
      'The entire ATM shuts down safely after ejecting any inserted card via reserve capacitor power.',
    realWorldExample:
      'If building power flickers mid-withdrawal, the UPS finishes printing your receipt and ejects your card before sleeping.',
    commonFailures: ['Aged UPS lead-acid cells', 'Cooling fan dust buildup', '24V motor rail surge'],
    animationMode: 'IDLE',
    explodedOffset: [-0.85, 0.3, -0.1],
    cameraFocus: { position: [-1.85, 1.55, 1.65], target: [-0.25, 1.25, -0.05] },
  },
  {
    id: 'internal_controller',
    name: 'Internal Computer / Controller',
    category: 'Internal Core',
    status: 'Operational',
    shortSummary: 'Industrial banking PC + Hardware Security Module (HSM) & Java runtime.',
    purpose:
      'Coordinates every peripheral, runs the Spring Boot ATM transaction logic, enforces limits, and manages cryptographic keys.',
    workingPrinciple:
      'An embedded x86 industrial motherboard connects via USB/RS-232/CAN bus to peripherals, executing atomic banking requests with the central core server.',
    systemConnection: [
      'Display Screen',
      'Card Reader',
      'Numeric Keypad',
      'Cash Dispenser',
      'Cash Storage Cassettes',
      'Network Communication Module',
    ],
    importance: 'The central brain orchestrating every authentication check, ledger update, and hardware command.',
    impactIfFailed:
      'All ATM banking services halt completely until the controller reboots or is replaced.',
    realWorldExample:
      'Every time you check your balance or transfer funds, the controller validates your token, talks to the Java backend, and updates the display.',
    commonFailures: ['SSD wear', 'Thermal throttling', 'Peripheral COM-port timeout'],
    animationMode: 'BALANCE_ENQUIRY',
    explodedOffset: [0, 0.45, -0.05],
    cameraFocus: { position: [1.55, 1.75, 1.65], target: [0, 1.38, 0.05] },
  },
  {
    id: 'network_module',
    name: 'Network Communication Module',
    category: 'Internal Core',
    status: 'Operational',
    shortSummary: 'TLS 1.3 Gigabit Ethernet & dual-SIM encrypted banking VPN router.',
    purpose:
      'Maintains an encrypted, fault-tolerant tunnel between the ATM and the bank’s Java Spring Boot + MySQL core servers.',
    workingPrinciple:
      'Routes ISO-8583 / REST API payloads over mutual-TLS Ethernet with automatic 4G/5G cellular failover if fiber drops.',
    systemConnection: ['Internal Computer / Controller', 'Security Camera', 'Emergency Button'],
    importance: 'Ensures real-time balance checks, PIN verification, and atomic transfers stay synchronized.',
    impactIfFailed:
      'Offline mode blocks withdrawals and transfers because live account balances cannot be verified.',
    realWorldExample:
      'When you transfer ₹450 to Elena Vance, the network module transmits the request over TLS so both accounts update in milliseconds.',
    commonFailures: ['Fiber ISP outage', 'Expired TLS certificate', 'Weak cellular failover signal'],
    animationMode: 'BALANCE_ENQUIRY',
    explodedOffset: [0.85, 0.38, -0.05],
    cameraFocus: { position: [1.75, 1.65, 1.5], target: [0.24, 1.38, -0.08] },
  },
  {
    id: 'cash_cassettes',
    name: 'Cash Storage Cassettes',
    category: 'Internal Core',
    status: 'Operational',
    shortSummary: '4 tamper-locked currency cassettes (₹10, ₹20, ₹50, ₹100) + reject bin.',
    purpose:
      'Stores sorted banknotes securely inside the steel vault and feeds exact denominations into the dispenser mechanism.',
    workingPrinciple:
      'Spring-loaded pusher plates keep notes pressed against suction/friction pick rollers that count and extract exact bill combinations.',
    systemConnection: ['Cash Dispenser', 'Cash Deposit Slot', 'Sensors', 'Internal Computer / Controller'],
    importance: 'Guarantees accurate denomination mixing and prevents unauthorized access to vault cash.',
    impactIfFailed:
      'Specific denominations become unavailable or cash dispensing stops entirely when cassettes run empty.',
    realWorldExample:
      'Requesting ₹170 instructs the controller to pull one ₹100 note, one ₹50 note, and one ₹20 note from separate cassettes.',
    commonFailures: ['Empty cassette', 'Stuck pusher plate', 'Damp notes sticking together'],
    animationMode: 'CASH_WITHDRAW',
    explodedOffset: [0, -0.52, 0.15],
    cameraFocus: { position: [1.65, 0.65, 1.75], target: [0, 0.35, 0.05] },
  },
  {
    id: 'sensors',
    name: 'Optical & Tamper Sensors',
    category: 'Security & Sensing',
    status: 'Operational',
    shortSummary: 'Array of optical bill-thickness, jam, cassette-level, and vault tamper sensors.',
    purpose:
      'Monitors bill thickness (preventing double-dispense), detects paper/cash jams, tracks remaining bills, and guards vault integrity.',
    workingPrinciple:
      'Infrared emitter-detector pairs measure light attenuation across moving notes, while micro-switches and accelerometers monitor vault doors.',
    systemConnection: ['Cash Dispenser', 'Cash Storage Cassettes', 'Card Reader', 'Internal Computer / Controller'],
    importance: 'Protects both bank and customer against over-dispensing, jams, and physical tampering.',
    impactIfFailed:
      'The controller blocks cash dispensing for safety to avoid miscounts or unverified note payouts.',
    realWorldExample:
      'If two ₹20 bills stick together during withdrawal, the optical thickness sensor diverts them to the reject bin and picks a clean single bill.',
    commonFailures: ['Paper dust coating IR lenses', 'Calibrated thickness drift', 'Door switch misalignment'],
    animationMode: 'CASH_WITHDRAW',
    explodedOffset: [-0.72, -0.35, 0.32],
    cameraFocus: { position: [-1.55, 0.85, 1.75], target: [-0.15, 0.55, 0.2] },
  },
];

export const ATM_COMPONENT_MAP: Record<AtmComponentId, AtmComponentSpec> = ATM_COMPONENTS.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<AtmComponentId, AtmComponentSpec>
);

export interface PipelineTrace {
  title: string;
  animationMode: AtmAnimationMode;
  activeComponents: AtmComponentId[];
  steps: Array<{ componentId: AtmComponentId; action: string }>;
}

export const SIMULATION_PIPELINES: Record<string, PipelineTrace> = {
  IDLE: {
    title: 'Terminal Ready & Standby',
    animationMode: 'IDLE',
    activeComponents: ['display_screen', 'security_camera'],
    steps: [
      { componentId: 'display_screen', action: 'Rendering Meridian Trust welcome screen and terminal availability.' },
      { componentId: 'security_camera', action: 'Monitoring ATM vestibule in low-power standby.' },
    ],
  },
  CARD_AUTH: {
    title: 'Card & PIN Authentication Pipeline',
    animationMode: 'CARD_AUTH',
    activeComponents: ['card_reader', 'numeric_keypad', 'internal_controller', 'network_module', 'display_screen'],
    steps: [
      { componentId: 'card_reader', action: 'Optical throat detects card and reads EMV chip identifier.' },
      { componentId: 'numeric_keypad', action: 'Encrypting PIN Pad captures 4-digit PIN inside hardware boundary.' },
      { componentId: 'internal_controller', action: 'Packages encrypted login payload for verification.' },
      { componentId: 'network_module', action: 'Verifies BCrypt PIN hash against Spring Boot & database backend.' },
    ],
  },
  NFC_TAP: {
    title: 'Contactless NFC Authentication',
    animationMode: 'NFC_TAP',
    activeComponents: ['nfc_reader', 'internal_controller', 'network_module', 'display_screen'],
    steps: [
      { componentId: 'nfc_reader', action: '13.56 MHz RF field reads tokenized card/mobile wallet.' },
      { componentId: 'internal_controller', action: 'Matches contactless token and prompts PIN verification.' },
      { componentId: 'network_module', action: 'Establishes authenticated session with core banking API.' },
    ],
  },
  BALANCE_ENQUIRY: {
    title: 'Real-Time Balance Enquiry',
    animationMode: 'BALANCE_ENQUIRY',
    activeComponents: ['display_screen', 'internal_controller', 'network_module'],
    steps: [
      { componentId: 'display_screen', action: 'Customer requests available balance & daily limit summary.' },
      { componentId: 'network_module', action: 'Fetches live balance from core database over TLS tunnel.' },
      { componentId: 'internal_controller', action: 'Formats masked account metrics onto the privacy monitor.' },
    ],
  },
  CASH_WITHDRAW: {
    title: 'Atomic Cash Withdrawal Pipeline',
    animationMode: 'CASH_WITHDRAW',
    activeComponents: [
      'display_screen',
      'internal_controller',
      'network_module',
      'cash_cassettes',
      'sensors',
      'cash_dispenser',
      'speaker',
    ],
    steps: [
      { componentId: 'network_module', action: 'Debits account atomically and verifies daily withdrawal limit.' },
      { componentId: 'cash_cassettes', action: 'Picks exact denomination notes from locked vault cassettes.' },
      { componentId: 'sensors', action: 'Optical thickness sensors verify single-bill separation.' },
      { componentId: 'cash_dispenser', action: 'Opens motorized shutter and presents counted cash stack.' },
      { componentId: 'speaker', action: 'Plays cash-collection chime for customer reminder.' },
    ],
  },
  CASH_DEPOSIT: {
    title: 'Automated Cash Deposit Pipeline',
    animationMode: 'CASH_DEPOSIT',
    activeComponents: [
      'display_screen',
      'cash_deposit_slot',
      'sensors',
      'cash_cassettes',
      'internal_controller',
      'network_module',
    ],
    steps: [
      { componentId: 'cash_deposit_slot', action: 'Intake rollers pull notes into the Bunch Note Acceptor.' },
      { componentId: 'sensors', action: 'UV/IR/magnetic sensors validate currency authenticity & count.' },
      { componentId: 'cash_cassettes', action: 'Routes verified notes into vault storage.' },
      { componentId: 'network_module', action: 'Credits customer balance atomically in banking ledger.' },
    ],
  },
  TRANSFER: {
    title: 'Inter-Account Funds Transfer',
    animationMode: 'BALANCE_ENQUIRY',
    activeComponents: ['display_screen', 'numeric_keypad', 'internal_controller', 'network_module'],
    steps: [
      { componentId: 'display_screen', action: 'Validates beneficiary account number and transfer amount.' },
      { componentId: 'internal_controller', action: 'Attaches idempotency key to prevent duplicate execution.' },
      { componentId: 'network_module', action: 'Executes atomic SQL debit + credit across both accounts.' },
    ],
  },
  RECEIPT_PRINT: {
    title: 'QR & Thermal Receipt Generation',
    animationMode: 'RECEIPT_PRINT',
    activeComponents: ['receipt_printer', 'internal_controller', 'display_screen'],
    steps: [
      { componentId: 'internal_controller', action: 'Generates SHA-256 verification signature and QR payload.' },
      { componentId: 'receipt_printer', action: 'Thermal printhead prints slip and cuts paper cleanly.' },
      { componentId: 'display_screen', action: 'Displays matching scannable digital QR receipt.' },
    ],
  },
  PIN_CHANGE: {
    title: 'Encrypted PIN Update',
    animationMode: 'KEYPAD_INPUT',
    activeComponents: ['numeric_keypad', 'internal_controller', 'network_module', 'display_screen'],
    steps: [
      { componentId: 'numeric_keypad', action: 'Captures current and new 4-digit PIN inside EPP.' },
      { componentId: 'network_module', action: 'Re-hashes new PIN with BCrypt (cost 10) on server.' },
      { componentId: 'display_screen', action: 'Confirms credential rotation without storing plaintext.' },
    ],
  },
};
