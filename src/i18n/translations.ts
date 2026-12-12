import { AppLanguage, AppTab } from '../types/atm';

export interface TranslationBundle {
  brandSub: string;
  nav: Record<AppTab, string>;
  header: {
    searchPlaceholder: string;
    noSearchResults: string;
    notifications: string;
    markAllRead: string;
    noNotifications: string;
    voiceAssistant: string;
    accessibility: string;
    lightMode: string;
    darkMode: string;
    inspect3D: string;
    openAtm: string;
    collapseSidebar: string;
    expandSidebar: string;
  };
  status: {
    online: string;
    maintenance: string;
    offline: string;
    vaultCash: string;
    scenario: string;
    simDisclaimer: string;
  };
  a11y: {
    title: string;
    done: string;
    fontSize: string;
    normal: string;
    large: string;
    xlarge: string;
    highContrast: string;
    voiceNarration: string;
    language: string;
    shortcutsHint: string;
  };
  commandCenter: {
    title: string;
    subtitle: string;
    launchAtm: string;
    launch3D: string;
    resetDemo: string;
    resetDone: string;
    kpiVault: string;
    kpiHealth: string;
    kpiTx: string;
    kpiSuccess: string;
    scenariosTitle: string;
    scenariosDesc: string;
    timelineTitle: string;
    healthMatrixTitle: string;
    applyScenario: string;
  };
  atmInstructions: {
    insertCardTitle: string;
    cardAndPin: string;
    nfcTap: string;
    cardNumberLabel: string;
    pinLabel: string;
    authenticateBtn: string;
    verifyingBtn: string;
    securityNote: string;
    welcomeBack: string;
    availableBalance: string;
    dailyLimit: string;
    exitAtm: string;
    overview: string;
    withdraw: string;
    deposit: string;
    balance: string;
    transfer: string;
    statement: string;
    changePin: string;
  };
  languages: Record<AppLanguage, string>;
}

export const TRANSLATIONS: Record<AppLanguage, TranslationBundle> = {
  en: {
    brandSub: 'Intelligent Banking Simulation',
    nav: {
      COMMAND_CENTER: 'Command Center',
      BANKING: 'ATM Terminal',
      EXPLORE_3D: '3D Digital Twin',
      INSIGHTS: 'Smart Insights',
      SECURITY_ANALYTICS: 'Security & Analytics',
      LEARNING: 'Learning & Badges',
      ADMIN_JAVA: 'Admin & Java',
      PRESENTATION: 'Presentation Mode',
      AGENTIC_BANKING: 'Agentic AI Banking',
      FRAUD_GRAPH: 'Fraud Graph AI',
      OFFLINE_CONTINUITY: 'Offline Continuity',
      PRIVACY_IDENTITY: 'Privacy Identity',
      TAMPER_LEDGER: 'Tamper Ledger',
      SCENARIO_LAB: 'Simulation Lab',
      POST_QUANTUM: 'Post-Quantum Lab',
    },
    header: {
      searchPlaceholder: 'Search components, transactions, scenarios...',
      noSearchResults: 'No matching components or tools found.',
      notifications: 'Smart Notifications',
      markAllRead: 'Mark all read',
      noNotifications: 'All caught up — no notifications yet.',
      voiceAssistant: 'Voice AI',
      accessibility: 'Accessibility',
      lightMode: 'Light',
      darkMode: 'Dark',
      inspect3D: 'Inspect 3D',
      openAtm: 'ATM Terminal',
      collapseSidebar: 'Collapse sidebar',
      expandSidebar: 'Expand sidebar',
    },
    status: {
      online: 'Simulated Terminal Online',
      maintenance: 'Maintenance Mode',
      offline: 'Terminal Offline',
      vaultCash: 'Vault Cash',
      scenario: 'Scenario',
      simDisclaimer: 'Educational ATM Simulation · Fictional accounts & simulated sensors only',
    },
    a11y: {
      title: 'Accessibility & Language',
      done: 'Done',
      fontSize: 'Text Size',
      normal: 'Normal',
      large: 'Large',
      xlarge: 'XL',
      highContrast: 'High-Contrast Mode',
      voiceNarration: 'Voice Narration (TTS)',
      language: 'Interface Language',
      shortcutsHint: 'Keyboard: Alt+1..8 switch modules · Alt+V Voice AI · Tab navigates controls.',
    },
    commandCenter: {
      title: 'ATM NEXUS X Command Center',
      subtitle: 'Real-time simulated ATM operations, 3D hardware telemetry, scenario testing, and financial analytics.',
      launchAtm: 'Open ATM Terminal',
      launch3D: 'Inspect 3D Twin',
      resetDemo: 'Reset Demo State',
      resetDone: 'Demo sandbox restored to pristine initial state.',
      kpiVault: 'Simulated Vault Cash',
      kpiHealth: 'Hardware Subsystems Online',
      kpiTx: 'Simulated Transactions',
      kpiSuccess: 'Transaction Success Rate',
      scenariosTitle: 'Educational ATM Simulation Scenarios',
      scenariosDesc: 'Trigger realistic hardware and liquidity conditions safely to observe system protections and recovery guidance.',
      timelineTitle: 'Live Transaction & Security Timeline',
      healthMatrixTitle: 'Subsystem Health Matrix (17 Modules)',
      applyScenario: 'Activate',
    },
    atmInstructions: {
      insertCardTitle: 'Insert Card or Tap Contactless NFC',
      cardAndPin: 'Card & PIN',
      nfcTap: 'NFC Tap',
      cardNumberLabel: 'ATM Card Number (16 digits)',
      pinLabel: '4-Digit Security PIN',
      authenticateBtn: 'Authenticate & Enter ATM',
      verifyingBtn: 'Verifying Credentials...',
      securityNote: 'PINs are verified against server-side BCrypt hashes. 3 incorrect attempts temporarily lock the card.',
      welcomeBack: 'Welcome back',
      availableBalance: 'Available Account Balance',
      dailyLimit: 'Daily Withdrawal Limit',
      exitAtm: 'Exit ATM',
      overview: 'Overview',
      withdraw: 'Withdraw',
      deposit: 'Deposit',
      balance: 'Balance',
      transfer: 'Transfer',
      statement: 'Statement',
      changePin: 'Change PIN',
    },
    languages: {
      en: 'English',
      hi: 'हिन्दी (Hindi)',
      kn: 'ಕನ್ನಡ (Kannada)',
    },
  },
  hi: {
    brandSub: 'स्मार्ट बैंकिंग सिमुलेशन',
    nav: {
      COMMAND_CENTER: 'कमांड सेंटर',
      BANKING: 'एटीएम टर्मिनल',
      EXPLORE_3D: '3D डिजिटल ट्विन',
      INSIGHTS: 'स्मार्ट इनसाइट्स',
      SECURITY_ANALYTICS: 'सुरक्षा व एनालिटिक्स',
      LEARNING: 'लर्निंग व बैज',
      ADMIN_JAVA: 'एडमिन व जावा',
      PRESENTATION: 'प्रेजेंटेशन मोड',
      AGENTIC_BANKING: 'एजेंटिक AI बैंकिंग',
      FRAUD_GRAPH: 'फ्रॉड ग्राफ AI',
      OFFLINE_CONTINUITY: 'ऑफ़लाइन निरंतरता',
      PRIVACY_IDENTITY: 'प्राइवेसी पहचान',
      TAMPER_LEDGER: 'टैम्पर-प्रूफ लेजर',
      SCENARIO_LAB: 'सिमुलेशन लैब',
      POST_QUANTUM: 'पोस्ट-क्वांटम लैब',
    },
    header: {
      searchPlaceholder: 'घटक, लेनदेन या परिदृश्य खोजें...',
      noSearchResults: 'कोई मिलान परिणाम नहीं मिला।',
      notifications: 'स्मार्ट सूचनाएं',
      markAllRead: 'सभी पढ़ा हुआ चिह्नित करें',
      noNotifications: 'कोई नई सूचना नहीं है।',
      voiceAssistant: 'वॉयस AI',
      accessibility: 'सुगम्यता',
      lightMode: 'लाइट',
      darkMode: 'डार्क',
      inspect3D: '3D देखें',
      openAtm: 'एटीएम खोलें',
      collapseSidebar: 'साइडबार छोटा करें',
      expandSidebar: 'साइडबार बड़ा करें',
    },
    status: {
      online: 'सिमुलेटेड टर्मिनल ऑनलाइन',
      maintenance: 'रखरखाव मोड',
      offline: 'टर्मिनल ऑफ़लाइन',
      vaultCash: 'वॉल्ट नकद',
      scenario: 'परिदृश्य',
      simDisclaimer: 'शैक्षिक एटीएम सिमुलेशन · केवल काल्पनिक खाते और सिमुलेटेड सेंसर',
    },
    a11y: {
      title: 'सुगम्यता और भाषा',
      done: 'पूर्ण',
      fontSize: 'फ़ॉन्ट आकार',
      normal: 'सामान्य',
      large: 'बड़ा',
      xlarge: 'अति-बड़ा',
      highContrast: 'हाई-कंट्रास्ट मोड',
      voiceNarration: 'वॉयस निर्देश (TTS)',
      language: 'इंटरफ़ेस भाषा',
      shortcutsHint: 'कीबोर्ड: Alt+1..8 मॉड्यूल बदलें · Alt+V वॉयस AI खोलें।',
    },
    commandCenter: {
      title: 'ATM NEXUS X कमांड सेंटर',
      subtitle: 'सिमुलेटेड एटीएम संचालन, 3D हार्डवेयर टेलीमेट्री, परिदृश्य परीक्षण और वित्तीय विश्लेषण।',
      launchAtm: 'एटीएम टर्मिनल खोलें',
      launch3D: '3D ट्विन देखें',
      resetDemo: 'डेमो रीसेट करें',
      resetDone: 'डेमो सैंडबॉक्स प्रारंभिक स्थिति में पुनर्स्थापित हो गया।',
      kpiVault: 'सिमुलेटेड वॉल्ट नकद',
      kpiHealth: 'ऑनलाइन हार्डवेयर मॉड्यूल',
      kpiTx: 'कुल सिमुलेटेड लेनदेन',
      kpiSuccess: 'लेनदेन सफलता दर',
      scenariosTitle: 'शैक्षिक एटीएम सिमुलेशन परिदृश्य',
      scenariosDesc: 'सिस्टम सुरक्षा और रिकवरी सुझाव देखने के लिए सुरक्षित रूप से विभिन्न हार्डवेयर स्थितियाँ चलाएं।',
      timelineTitle: 'लाइव लेनदेन और सुरक्षा टाइमलाइन',
      healthMatrixTitle: 'सबसिस्टम स्वास्थ्य मैट्रिक्स (17 मॉड्यूल)',
      applyScenario: 'सक्रिय करें',
    },
    atmInstructions: {
      insertCardTitle: 'कार्ड डालें या कॉन्टैक्टलेस NFC टैप करें',
      cardAndPin: 'कार्ड और पिन',
      nfcTap: 'NFC टैप',
      cardNumberLabel: 'एटीएम कार्ड नंबर (16 अंक)',
      pinLabel: '4-अंकीय सुरक्षा पिन',
      authenticateBtn: 'सत्यापित करें और प्रवेश करें',
      verifyingBtn: 'सत्यापन हो रहा है...',
      securityNote: 'पिन BCrypt हैश से सत्यापित होता है। 3 गलत प्रयासों पर कार्ड अस्थायी रूप से लॉक हो जाता है।',
      welcomeBack: 'वापसी पर स्वागत है',
      availableBalance: 'उपलब्ध खाता शेष',
      dailyLimit: 'दैनिक निकासी सीमा',
      exitAtm: 'एटीएम से बाहर निकलें',
      overview: 'सारांश',
      withdraw: 'निकासी',
      deposit: 'जमा',
      balance: 'बैलेंस',
      transfer: 'ट्रांसफर',
      statement: 'स्टेटमेंट',
      changePin: 'पिन बदलें',
    },
    languages: {
      en: 'English',
      hi: 'हिन्दी (Hindi)',
      kn: 'ಕನ್ನಡ (Kannada)',
    },
  },
  kn: {
    brandSub: 'ಸ್ಮಾರ್ಟ್ ಬ್ಯಾಂಕಿಂಗ್ ಸಿಮ್ಯುಲೇಶನ್',
    nav: {
      COMMAND_CENTER: 'ಕಮಾಂಡ್ ಸೆಂಟರ್',
      BANKING: 'ಎಟಿಎಂ ಟರ್ಮಿನಲ್',
      EXPLORE_3D: '3D ಡಿಜಿಟಲ್ ಟ್ವಿನ್',
      INSIGHTS: 'ಸ್ಮಾರ್ಟ್ ಒಳನೋಟಗಳು',
      SECURITY_ANALYTICS: 'ಭದ್ರತೆ ಮತ್ತು ವಿಶ್ಲೇಷಣೆ',
      LEARNING: 'ಕಲಿಕೆ ಮತ್ತು ಬ್ಯಾಡ್ಜ್‌ಗಳು',
      ADMIN_JAVA: 'ಅಡ್ಮಿನ್ ಮತ್ತು ಜಾವಾ',
      PRESENTATION: 'ಪ್ರೆಸೆಂಟೇಶನ್ ಮೋಡ್',
      AGENTIC_BANKING: 'ಏಜೆಂಟಿಕ್ AI ಬ್ಯಾಂಕಿಂಗ್',
      FRAUD_GRAPH: 'ವಂಚನೆ ಗ್ರಾಫ್ AI',
      OFFLINE_CONTINUITY: 'ಆಫ್‌ಲೈನ್ ನಿರಂತರತೆ',
      PRIVACY_IDENTITY: 'ಗೌಪ್ಯತೆ ಗುರುತು',
      TAMPER_LEDGER: 'ಟ್ಯಾಂಪರ್-ಪ್ರೂಫ್ ಲೆಡ್ಜರ್',
      SCENARIO_LAB: 'ಸಿಮ್ಯುಲೇಶನ್ ಲ್ಯಾಬ್',
      POST_QUANTUM: 'ಪೋಸ್ಟ್-ಕ್ವಾಂಟಮ್ ಲ್ಯಾಬ್',
    },
    header: {
      searchPlaceholder: 'ಘಟಕಗಳು, ವಹಿವಾಟುಗಳು, ಸನ್ನಿವೇಶಗಳನ್ನು ಹುಡುಕಿ...',
      noSearchResults: 'ಯಾವುದೇ ಹೊಂದಾಣಿಕೆಯ ಫಲಿತಾಂಶಗಳು ಕಂಡುಬಂದಿಲ್ಲ.',
      notifications: 'ಸ್ಮಾರ್ಟ್ ಅಧಿಸೂಚನೆಗಳು',
      markAllRead: 'ಎಲ್ಲಾ ಓದಿದಂತೆ ಗುರುತಿಸಿ',
      noNotifications: 'ಯಾವುದೇ ಹೊಸ ಅಧಿಸೂಚನೆಗಳಿಲ್ಲ.',
      voiceAssistant: 'ಧ್ವನಿ AI',
      accessibility: 'ಪ್ರವೇಶಸಾಧ್ಯತೆ',
      lightMode: 'ಲೈಟ್',
      darkMode: 'ಡಾರ್ಕ್',
      inspect3D: '3D ವೀಕ್ಷಿಸಿ',
      openAtm: 'ಎಟಿಎಂ ತೆರೆಯಿರಿ',
      collapseSidebar: 'ಸೈಡ್‌ಬಾರ್ ಕುಗ್ಗಿಸಿ',
      expandSidebar: 'ಸೈಡ್‌ಬಾರ್ ವಿಸ್ತರಿಸಿ',
    },
    status: {
      online: 'ಸಿಮ್ಯುಲೇಟೆಡ್ ಟರ್ಮಿನಲ್ ಆನ್‌ಲೈನ್',
      maintenance: 'ನಿರ್ವಹಣಾ ಮೋಡ್',
      offline: 'ಟರ್ಮಿನಲ್ ಆಫ್‌ಲೈನ್',
      vaultCash: 'ವಾಲ್ಟ್ ನಗದು',
      scenario: 'ಸನ್ನಿವೇಶ',
      simDisclaimer: 'ಶೈಕ್ಷಣಿಕ ಎಟಿಎಂ ಸಿಮ್ಯುಲೇಶನ್ · ಕಾಲ್ಪನಿಕ ಖಾತೆಗಳು ಮತ್ತು ಸಿಮ್ಯುಲೇಟೆಡ್ ಸಂವೇದಕಗಳು ಮಾತ್ರ',
    },
    a11y: {
      title: 'ಪ್ರವೇಶಸಾಧ್ಯತೆ ಮತ್ತು ಭಾಷೆ',
      done: 'ಮುಗಿಯಿತು',
      fontSize: 'ಪಠ್ಯ ಗಾತ್ರ',
      normal: 'ಸಾಮಾನ್ಯ',
      large: 'ದೊಡ್ಡದು',
      xlarge: 'ಅತಿ ದೊಡ್ಡದು',
      highContrast: 'ಹೈ-ಕಾಂಟ್ರಾಸ್ಟ್ ಮೋಡ್',
      voiceNarration: 'ಧ್ವನಿ ಮಾರ್ಗದರ್ಶನ (TTS)',
      language: 'ಇಂಟರ್ಫೇಸ್ ಭಾಷೆ',
      shortcutsHint: 'ಕೀಬೋರ್ಡ್: Alt+1..8 ಮಾಡ್ಯೂಲ್ ಬದಲಿಸಿ · Alt+V ಧ್ವನಿ AI ತೆರೆಯಿರಿ.',
    },
    commandCenter: {
      title: 'ATM NEXUS X ಕಮಾಂಡ್ ಸೆಂಟರ್',
      subtitle: 'ಸಿಮ್ಯುಲೇಟೆಡ್ ಎಟಿಎಂ ಕಾರ್ಯಾಚರಣೆಗಳು, 3D ಹಾರ್ಡ್‌ವೇರ್ ಟೆಲಿಮೆಟ್ರಿ, ಸನ್ನಿವೇಶ ಪರೀಕ್ಷೆ ಮತ್ತು ಹಣಕಾಸು ವಿಶ್ಲೇಷಣೆ.',
      launchAtm: 'ಎಟಿಎಂ ಟರ್ಮಿನಲ್ ತೆರೆಯಿರಿ',
      launch3D: '3D ಟ್ವಿನ್ ಪರಿಶೀಲಿಸಿ',
      resetDemo: 'ಡೆಮೊ ಮರುಹೊಂದಿಸಿ',
      resetDone: 'ಡೆಮೊ ಪರಿಸರವನ್ನು ಆರಂಭಿಕ ಸ್ಥಿತಿಗೆ ಮರುಸ್ಥಾಪಿಸಲಾಗಿದೆ.',
      kpiVault: 'ಸಿಮ್ಯುಲೇಟೆಡ್ ವಾಲ್ಟ್ ನಗದು',
      kpiHealth: 'ಆನ್‌ಲೈನ್ ಹಾರ್ಡ್‌ವೇರ್ ಘಟಕಗಳು',
      kpiTx: 'ಒಟ್ಟು ಸಿಮ್ಯುಲೇಟೆಡ್ ವಹಿವಾಟುಗಳು',
      kpiSuccess: 'ವಹಿವಾಟು ಯಶಸ್ಸಿನ ದರ',
      scenariosTitle: 'ಶೈಕ್ಷಣಿಕ ಎಟಿಎಂ ಸಿಮ್ಯುಲೇಶನ್ ಸನ್ನಿವೇಶಗಳು',
      scenariosDesc: 'ಸಿಸ್ಟಮ್ ರಕ್ಷಣೆ ಮತ್ತು ಮರುಪಡೆಯುವಿಕೆ ಸಲಹೆಗಳನ್ನು ನೋಡಲು ವಿವಿಧ ಹಾರ್ಡ್‌ವೇರ್ ಸ್ಥಿತಿಗಳನ್ನು ಸುರಕ್ಷಿತವಾಗಿ ಪರೀಕ್ಷಿಸಿ.',
      timelineTitle: 'ಲೈವ್ ವಹಿವಾಟು ಮತ್ತು ಭದ್ರತಾ ಟೈಮ್‌ಲೈನ್',
      healthMatrixTitle: 'ಸಬ್‌ಸಿಸ್ಟಮ್ ಆರೋಗ್ಯ ಮ್ಯಾಟ್ರಿಕ್ಸ್ (17 ಘಟಕಗಳು)',
      applyScenario: 'ಸಕ್ರಿಯಗೊಳಿಸಿ',
    },
    atmInstructions: {
      insertCardTitle: 'ಕಾರ್ಡ್ ಸೇರಿಸಿ ಅಥವಾ ಕಾಂಟ್ಯಾಕ್ಟ್‌ಲೆಸ್ NFC ಟ್ಯಾಪ್ ಮಾಡಿ',
      cardAndPin: 'ಕಾರ್ಡ್ ಮತ್ತು ಪಿನ್',
      nfcTap: 'NFC ಟ್ಯಾಪ್',
      cardNumberLabel: 'ಎಟಿಎಂ ಕಾರ್ಡ್ ಸಂಖ್ಯೆ (16 ಅಂಕೆಗಳು)',
      pinLabel: '4-ಅಂಕಿಯ ಭದ್ರತಾ ಪಿನ್',
      authenticateBtn: 'ದೃಢೀಕರಿಸಿ ಮತ್ತು ಪ್ರವೇಶಿಸಿ',
      verifyingBtn: 'ಪರಿಶೀಲಿಸಲಾಗುತ್ತಿದೆ...',
      securityNote: 'ಪಿನ್ ಅನ್ನು BCrypt ಹ್ಯಾಶ್‌ನೊಂದಿಗೆ ಪರಿಶೀಲಿಸಲಾಗುತ್ತದೆ. 3 ತಪ್ಪು ಪ್ರಯತ್ನಗಳ ನಂತರ ಕಾರ್ಡ್ ತಾತ್ಕಾಲಿಕವಾಗಿ ಲಾಕ್ ಆಗುತ್ತದೆ.',
      welcomeBack: 'ಮತ್ತೆ ಸ್ವಾಗತ',
      availableBalance: 'ಲಭ್ಯವಿರುವ ಖಾತೆ ಬ್ಯಾಲೆನ್ಸ್',
      dailyLimit: 'ದೈನಂದಿನ ಹಿಂಪಡೆಯುವಿಕೆ ಮಿತಿ',
      exitAtm: 'ಎಟಿಎಂನಿಂದ ನಿರ್ಗಮಿಸಿ',
      overview: 'ಸಾರಾಂಶ',
      withdraw: 'ನಗದು ಪಡೆಯಿರಿ',
      deposit: 'ಠೇವಣಿ',
      balance: 'ಬ್ಯಾಲೆನ್ಸ್',
      transfer: 'ವರ್ಗಾವಣೆ',
      statement: 'ಸ್ಟೇಟ್‌ಮೆಂಟ್',
      changePin: 'ಪಿನ್ ಬದಲಿಸಿ',
    },
    languages: {
      en: 'English',
      hi: 'हिन्दी (Hindi)',
      kn: 'ಕನ್ನಡ (Kannada)',
    },
  },
};
