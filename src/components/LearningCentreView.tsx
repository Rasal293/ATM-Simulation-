import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  BookOpen,
  CheckCircle2,
  Eye,
  Flame,
  HelpCircle,
  Lock,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trophy,
  XCircle,
} from 'lucide-react';
import { ATM_COMPONENTS, SIMULATION_PIPELINES } from '../data/atmComponents';
import { AtmComponentId } from '../types/atm';

interface LearningCentreViewProps {
  onOpenExplorerWithComponent: (id: AtmComponentId, enableXray?: boolean) => void;
}

type LearningLevel = 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED';

interface QuizQuestion {
  id: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  relatedComponent: AtmComponentId;
}

interface EngineeringChallenge {
  id: string;
  level: LearningLevel;
  xp: number;
  title: string;
  scenario: string;
  question: string;
  options: string[];
  correctIndex: number;
  takeaway: string;
  relatedComponent: AtmComponentId;
}

const QUIZ_QUESTIONS: QuizQuestion[] = [
  {
    id: 'q1',
    prompt: 'Which ATM component encrypts your 4-digit PIN inside tamper-resistant hardware before sending it to the controller?',
    options: ['Display Screen', 'Numeric Keypad (EPP)', 'Receipt Printer', 'Security Camera'],
    correctIndex: 1,
    explanation:
      'The Encrypting PIN Pad (EPP) seals keystrokes inside a tamper-mesh boundary and outputs an encrypted PIN block—plaintext digits never traverse internal bus cables.',
    relatedComponent: 'numeric_keypad',
  },
  {
    id: 'q2',
    prompt: 'How do Optical Sensors inside the cash transport track prevent dispensing two stuck bills as one?',
    options: [
      'By weighing the entire ATM cabinet',
      'By measuring bill thickness and optical opacity across infrared beams',
      'By asking the customer on the screen',
      'By scanning the EMV chip on the debit card',
    ],
    correctIndex: 1,
    explanation:
      'Double-note optical and mechanical thickness sensors measure light transmission and deflection on every bill exiting the cassettes, diverting doubles to a reject bin.',
    relatedComponent: 'sensors',
  },
  {
    id: 'q3',
    prompt: 'What security hashing algorithm should store customer ATM PINs in MySQL/SQLite?',
    options: ['Plaintext VARCHAR', 'Base64 encoding', 'BCrypt adaptive salted hashing', 'MD5 without salt'],
    correctIndex: 2,
    explanation:
      'BCrypt generates a unique cryptographic salt per account and applies an adjustable work factor, defeating rainbow tables and brute-force attacks.',
    relatedComponent: 'internal_controller',
  },
  {
    id: 'q4',
    prompt: 'If the Thermal Receipt Printer runs out of paper or goes Offline, what happens during a transaction?',
    options: [
      'The user account is locked permanently',
      'Withdrawals and deposits still execute safely with a digital QR receipt fallback',
      'The ATM loses mains AC power',
      'Cash cassettes unlock automatically',
    ],
    correctIndex: 1,
    explanation:
      'Receipt printing is non-critical to ledger integrity; the ATM logs the transaction atomically and provides an on-screen QR verification digest.',
    relatedComponent: 'receipt_printer',
  },
  {
    id: 'q5',
    prompt: 'What frequency does the Contactless NFC Reader use to authenticate tap-to-pay cards and mobile wallets?',
    options: ['13.56 MHz RF', '2.4 GHz Wi-Fi', '900 MHz UHF', '60 Hz AC Mains'],
    correctIndex: 0,
    explanation:
      'EMV contactless readers operate over an ISO/IEC 14443 13.56 MHz near-field RF link for short-range tokenized authentication.',
    relatedComponent: 'nfc_reader',
  },
  {
    id: 'q6',
    prompt: 'Why must an ATM Money Transfer execute inside an atomic database transaction?',
    options: [
      'To animate the 3D cash dispenser faster',
      'To ensure debiting the sender and crediting the recipient either both succeed or both roll back',
      'To bypass the daily withdrawal limit',
      'To print two thermal receipts',
    ],
    correctIndex: 1,
    explanation:
      'ACID atomicity guarantees money is never deducted from the sender without being credited to the beneficiary, even during a power or network failure.',
    relatedComponent: 'network_module',
  },
  {
    id: 'q7',
    prompt: 'What protects the ATM computer from corrupting an active cash dispense if building mains power drops suddenly?',
    options: [
      'The top illuminated header sign',
      'The Power Supply Unit (PSU) & backup UPS battery',
      'The speaker chime module',
      'The privacy louver on the display',
    ],
    correctIndex: 1,
    explanation:
      'The internal UPS battery inside the Power Supply Unit provides hold-up power to complete an active note cycle, retract cash safely, and flush ledger logs.',
    relatedComponent: 'power_supply',
  },
  {
    id: 'q8',
    prompt: 'Which sensors validate bills inserted into the Cash Deposit Slot (Bunch Note Acceptor)?',
    options: [
      'UV, infrared, magnetic-ink, and optical thickness sensors',
      'Fingerprint capacitive ridges only',
      'Ambient room thermometer',
      'Acoustic speaker feedback',
    ],
    correctIndex: 0,
    explanation:
      'Multi-spectral UV, IR, magnetic, and thickness detectors verify currency security features and reject counterfeit or damaged notes.',
    relatedComponent: 'cash_deposit_slot',
  },
];

const CHALLENGES: EngineeringChallenge[] = [
  {
    id: 'c_beg_1',
    level: 'BEGINNER',
    xp: 40,
    title: 'Hardware Safety Interlock',
    scenario: 'A customer inserts a card when the Motorized Card Reader is simulated Offline.',
    question: 'Which alternative authentication hardware allows the customer to sign in safely?',
    options: [
      'Thermal Receipt Printer',
      'Contactless NFC Reader (13.56 MHz Tap)',
      'Emergency Alarm Button',
    ],
    correctIndex: 1,
    takeaway: 'Contactless NFC provides an independent tokenized card-tap pathway when the motorized reader throat is offline.',
    relatedComponent: 'nfc_reader',
  },
  {
    id: 'c_beg_2',
    level: 'BEGINNER',
    xp: 40,
    title: 'Three-Strike Brute Force Protection',
    scenario: 'Someone enters the wrong 4-digit PIN three times in a row at the ATM terminal.',
    question: 'How does the backend defend the cardholder account?',
    options: [
      'Resets the balance to zero',
      'Temporarily locks the card for 15 minutes and logs a CRITICAL security alert',
      'Prints the real PIN on the receipt',
    ],
    correctIndex: 1,
    takeaway: 'Rate-limited lockout after 3 invalid attempts prevents brute-forcing 10,000 possible 4-digit PINs.',
    relatedComponent: 'numeric_keypad',
  },
  {
    id: 'c_int_1',
    level: 'INTERMEDIATE',
    xp: 70,
    title: 'Graceful Printer Degradation',
    scenario: 'The 80mm Thermal Receipt Printer runs out of paper during peak hours.',
    question: 'What is the industry-standard ATM behavior implemented in ATM NEXUS X?',
    options: [
      'Block all cash withdrawals and transfers completely',
      'Process the withdrawal normally and provide a SHA-256 QR digital receipt',
      'Dispense extra notes instead of paper',
    ],
    correctIndex: 1,
    takeaway: 'Non-critical peripherals fail gracefully so customers still access cash while receiving cryptographic QR proof.',
    relatedComponent: 'receipt_printer',
  },
  {
    id: 'c_int_2',
    level: 'INTERMEDIATE',
    xp: 70,
    title: 'Greedy Denomination Mix',
    scenario: 'A user withdraws ₹180 while the ₹100 cassette has only 1 note left, and ₹50/₹20/₹10 cassettes are full.',
    question: 'Which exact note combination does the Spring Boot dispenser algorithm select?',
    options: [
      '1×₹100 + 1×₹50 + 1×₹20 + 1×₹10',
      '18×₹10 notes only',
      'Reject transaction immediately',
    ],
    correctIndex: 0,
    takeaway: 'The constrained note-mix solver adapts dynamically to live cassette counts without stalling on depleted denominations.',
    relatedComponent: 'cash_cassettes',
  },
  {
    id: 'c_adv_1',
    level: 'ADVANCED',
    xp: 110,
    title: 'Idempotent Retry Safety',
    scenario: 'A customer taps Withdraw ₹200 twice rapidly due to a brief network hiccup.',
    question: 'How does the backend guarantee the account is debited only once?',
    options: [
      'By disabling the submit button in CSS only',
      'By checking a unique client idempotencyKey inside the atomic database transaction',
      'By requiring two different PINs',
    ],
    correctIndex: 1,
    takeaway: 'Server-side idempotency keys paired with `BEGIN IMMEDIATE` / `@Transactional` locking eliminate double-spend bugs.',
    relatedComponent: 'internal_controller',
  },
  {
    id: 'c_adv_2',
    level: 'ADVANCED',
    xp: 110,
    title: 'Vault Power-Fail Protection',
    scenario: 'A city power brownout occurs mid-cycle while the presenter is staging bills.',
    question: 'Which two internal systems cooperate to prevent lost cash or torn ledger state?',
    options: [
      'PSU Backup UPS Battery + ACID Database Rollback/Commit',
      'Security Camera + Speaker Chime',
      'Header Sign + Display Privacy Louver',
    ],
    correctIndex: 0,
    takeaway: 'UPS hold-up power completes mechanical retraction while ACID database transactions preserve strict ledger consistency.',
    relatedComponent: 'power_supply',
  },
];

const EXPLORED_STORAGE_KEY = 'meridian_atm_explored_components_v1';
const QUIZ_BEST_STORAGE_KEY = 'meridian_atm_quiz_best_v1';
const CHALLENGES_SOLVED_KEY = 'nexus_atm_solved_challenges_v1';

export const LearningCentreView: React.FC<LearningCentreViewProps> = ({ onOpenExplorerWithComponent }) => {
  const [activeTutorialKey, setActiveTutorialKey] = useState<string>('CASH_WITHDRAW');
  const [quizIndex, setQuizIndex] = useState<number>(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [quizSubmitted, setQuizSubmitted] = useState<boolean>(false);
  const [exploredCount, setExploredCount] = useState<number>(1);
  const [bestScore, setBestScore] = useState<number>(0);
  const [levelFilter, setLevelFilter] = useState<LearningLevel>('BEGINNER');
  const [solvedChallenges, setSolvedChallenges] = useState<string[]>([]);
  const [challengePicks, setChallengePicks] = useState<Record<string, number>>({});

  useEffect(() => {
    try {
      const raw = localStorage.getItem(EXPLORED_STORAGE_KEY);
      if (raw) {
        const arr = JSON.parse(raw);
        if (Array.isArray(arr)) setExploredCount(arr.length);
      }
      const rawBest = localStorage.getItem(QUIZ_BEST_STORAGE_KEY);
      if (rawBest) setBestScore(Number(rawBest) || 0);
      const rawChallenges = localStorage.getItem(CHALLENGES_SOLVED_KEY);
      if (rawChallenges) {
        const parsed = JSON.parse(rawChallenges);
        if (Array.isArray(parsed)) setSolvedChallenges(parsed);
      }
    } catch {
      // ignore storage failure
    }
  }, []);

  const currentQuestion = QUIZ_QUESTIONS[quizIndex];
  const score = QUIZ_QUESTIONS.reduce((acc, q) => acc + (answers[q.id] === q.correctIndex ? 1 : 0), 0);

  const handleSelectAnswer = (optionIdx: number) => {
    if (quizSubmitted) return;
    setAnswers((prev) => ({ ...prev, [currentQuestion.id]: optionIdx }));
  };

  const handleSubmitQuiz = () => {
    setQuizSubmitted(true);
    if (score > bestScore) {
      setBestScore(score);
      try {
        localStorage.setItem(QUIZ_BEST_STORAGE_KEY, String(score));
      } catch {
        // ignore
      }
    }
  };

  const handleResetQuiz = () => {
    setAnswers({});
    setQuizIndex(0);
    setQuizSubmitted(false);
  };

  const handlePickChallenge = (ch: EngineeringChallenge, optIdx: number) => {
    setChallengePicks((prev) => ({ ...prev, [ch.id]: optIdx }));
    if (optIdx === ch.correctIndex && !solvedChallenges.includes(ch.id)) {
      const next = [...solvedChallenges, ch.id];
      setSolvedChallenges(next);
      try {
        localStorage.setItem(CHALLENGES_SOLVED_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
    }
  };

  const totalXp = useMemo(() => {
    const exploreXp = exploredCount * 15;
    const quizXp = bestScore * 25;
    const challengeXp = CHALLENGES.reduce((acc, c) => acc + (solvedChallenges.includes(c.id) ? c.xp : 0), 0);
    return exploreXp + quizXp + challengeXp;
  }, [exploredCount, bestScore, solvedChallenges]);

  const learnerRank =
    totalXp >= 650
      ? 'Principal ATM Architect'
      : totalXp >= 350
        ? 'Systems Specialist'
        : totalXp >= 150
          ? 'Hardware Explorer'
          : 'Cadet Engineer';

  const badges = useMemo(
    () => [
      {
        id: 'b1',
        title: 'First Inspection',
        desc: 'Explore 5+ components in 3D Twin',
        unlocked: exploredCount >= 5,
      },
      {
        id: 'b2',
        title: 'Vault Master',
        desc: 'Explore all 17 ATM subsystems',
        unlocked: exploredCount >= ATM_COMPONENTS.length,
      },
      {
        id: 'b3',
        title: 'Quiz Scholar',
        desc: 'Score 6/8+ on Hardware Quiz',
        unlocked: bestScore >= 6,
      },
      {
        id: 'b4',
        title: 'Beginner Ready',
        desc: 'Solve both Beginner challenges',
        unlocked: CHALLENGES.filter((c) => c.level === 'BEGINNER').every((c) => solvedChallenges.includes(c.id)),
      },
      {
        id: 'b5',
        title: 'Fault Responder',
        desc: 'Solve both Intermediate challenges',
        unlocked: CHALLENGES.filter((c) => c.level === 'INTERMEDIATE').every((c) => solvedChallenges.includes(c.id)),
      },
      {
        id: 'b6',
        title: 'ACID & Security Ace',
        desc: 'Solve both Advanced challenges',
        unlocked: CHALLENGES.filter((c) => c.level === 'ADVANCED').every((c) => solvedChallenges.includes(c.id)),
      },
    ],
    [exploredCount, bestScore, solvedChallenges]
  );

  const tutorialEntries = Object.entries(SIMULATION_PIPELINES).filter(([key]) => key !== 'IDLE');
  const currentTutorial = SIMULATION_PIPELINES[activeTutorialKey] || SIMULATION_PIPELINES.CASH_WITHDRAW;
  const levelChallenges = CHALLENGES.filter((c) => c.level === levelFilter);

  return (
    <div className="space-y-6 nexus-page-enter">
      {/* Gamified Progress Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl nexus-glass bg-white dark:bg-slate-900/75 p-4">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>XP & Engineering Rank</span>
            <Flame className="w-4 h-4 text-cyan-500" />
          </div>
          <p className="text-2xl font-bold font-mono tabular-nums mt-1 text-slate-900 dark:text-white">
            {totalXp} XP
          </p>
          <p className="text-xs font-medium text-cyan-700 dark:text-cyan-400 mt-1">{learnerRank}</p>
        </div>

        <div className="rounded-xl nexus-glass bg-white dark:bg-slate-900/75 p-4">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>3D Components Explored</span>
            <BookOpen className="w-4 h-4 text-sky-600 dark:text-sky-400" />
          </div>
          <p className="text-2xl font-bold font-mono tabular-nums mt-1">
            {exploredCount} / {ATM_COMPONENTS.length}
          </p>
          <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 mt-2 overflow-hidden">
            <div
              className="h-full bg-cyan-500 transition-all duration-300"
              style={{ width: `${Math.round((exploredCount / ATM_COMPONENTS.length) * 100)}%` }}
            />
          </div>
        </div>

        <div className="rounded-xl nexus-glass bg-white dark:bg-slate-900/75 p-4">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Best Hardware Quiz</span>
            <Award className="w-4 h-4 text-emerald-500" />
          </div>
          <p className="text-2xl font-bold font-mono tabular-nums mt-1">
            {bestScore} / {QUIZ_QUESTIONS.length}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {badges.filter((b) => b.unlocked).length} / {badges.length} Badges Unlocked
          </p>
        </div>

        <div className="rounded-xl nexus-glass bg-white dark:bg-slate-900/75 p-4 flex flex-col justify-between">
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Interactive Hardware Reference</p>
            <p className="text-sm font-semibold mt-1">Inspect Internal Vault in 3D X-Ray</p>
          </div>
          <button
            type="button"
            onClick={() => onOpenExplorerWithComponent('internal_controller', true)}
            className="mt-3 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg nexus-glow-btn text-white text-xs font-semibold transition-colors"
          >
            <Eye className="w-3.5 h-3.5" />
            <span>Open 3D X-Ray View</span>
          </button>
        </div>
      </div>

      {/* Achievement Badges & Track Levels */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT: Level-Based Interactive Troubleshooting Challenges */}
        <div className="lg:col-span-7 rounded-xl nexus-glass bg-white dark:bg-slate-900/75 p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold inline-flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-cyan-500" />
                <span>Interactive Engineering Challenges</span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Progress through Beginner, Intermediate, and Advanced ATM fault-handling scenarios to earn XP.
              </p>
            </div>
            <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-950/90 border border-slate-200 dark:border-slate-800">
              {(['BEGINNER', 'INTERMEDIATE', 'ADVANCED'] as LearningLevel[]).map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setLevelFilter(lvl)}
                  className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors ${
                    levelFilter === lvl
                      ? 'bg-cyan-600 text-white'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {lvl.charAt(0) + lvl.slice(1).toLowerCase()}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-4">
            {levelChallenges.map((ch) => {
              const picked = challengePicks[ch.id];
              const isSolved = solvedChallenges.includes(ch.id);
              return (
                <div
                  key={ch.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/80 p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-[11px] font-mono text-cyan-700 dark:text-cyan-400">
                        {ch.level} · +{ch.xp} XP {isSolved ? '· Completed' : ''}
                      </p>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">{ch.title}</h3>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onOpenExplorerWithComponent(
                          ch.relatedComponent,
                          ATM_COMPONENTS.find((c) => c.id === ch.relatedComponent)?.category === 'Internal Core'
                        )
                      }
                      className="text-[11px] font-medium text-cyan-700 dark:text-cyan-400 hover:underline shrink-0"
                    >
                      Inspect 3D →
                    </button>
                  </div>

                  <p className="text-xs text-slate-600 dark:text-slate-300">{ch.scenario}</p>
                  <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">{ch.question}</p>

                  <div className="space-y-1.5">
                    {ch.options.map((opt, idx) => {
                      const chosen = picked === idx;
                      const correct = idx === ch.correctIndex;
                      let cls =
                        'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-cyan-500';
                      if (chosen && correct) {
                        cls = 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200';
                      } else if (chosen && !correct) {
                        cls = 'border-rose-500 bg-rose-50 dark:bg-rose-950/40 text-rose-900 dark:text-rose-200';
                      } else if (isSolved && correct) {
                        cls = 'border-emerald-500/70 bg-emerald-50/60 dark:bg-emerald-950/20';
                      }

                      return (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => handlePickChallenge(ch, idx)}
                          className={`w-full text-left flex items-center justify-between gap-2 px-3 py-2 rounded-lg border text-xs font-medium transition-colors ${cls}`}
                        >
                          <span>{opt}</span>
                          {((chosen && correct) || (isSolved && correct)) && (
                            <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                          )}
                          {chosen && !correct && <XCircle className="w-4 h-4 text-rose-500 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>

                  {(picked === ch.correctIndex || isSolved) && (
                    <p className="text-xs text-emerald-700 dark:text-emerald-300 pt-1 border-t border-slate-200 dark:border-slate-800">
                      {ch.takeaway}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* RIGHT: Unlockable Achievement Badges */}
        <div className="lg:col-span-5 rounded-xl nexus-glass bg-white dark:bg-slate-900/75 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold inline-flex items-center gap-2">
                <Trophy className="w-4 h-4 text-amber-500" />
                <span>Achievement Badges</span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Saved automatically as you inspect 3D modules, pass the quiz, and solve challenges.
              </p>
            </div>
            <span className="font-mono text-xs font-semibold text-cyan-600 dark:text-cyan-400">
              {badges.filter((b) => b.unlocked).length}/{badges.length}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {badges.map((b) => (
              <div
                key={b.id}
                className={`rounded-xl border p-3.5 transition-colors ${
                  b.unlocked
                    ? 'border-cyan-500/60 bg-cyan-50/70 dark:bg-cyan-950/30'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/60 opacity-65'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-900 dark:text-white">{b.title}</span>
                  {b.unlocked ? (
                    <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
                  ) : (
                    <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  )}
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-1">{b.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Main 2-Column Learning Workspace: Tutorials + Knowledge Quiz */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT: Step-by-Step ATM Working Process Tutorials */}
        <div className="lg:col-span-6 rounded-xl nexus-glass bg-white dark:bg-slate-900/75 p-6 space-y-4">
          <div>
            <h2 className="text-base font-bold">How an ATM Works · Step-by-Step Tutorials</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Select a banking workflow to inspect every hardware module involved and jump straight to its 3D model.
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {tutorialEntries.map(([key, item]) => (
              <button
                key={key}
                type="button"
                onClick={() => setActiveTutorialKey(key)}
                className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
                  activeTutorialKey === key
                    ? 'bg-cyan-600 text-white border-cyan-600'
                    : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 hover:border-cyan-500'
                }`}
              >
                {item.title.replace(' Pipeline', '')}
              </button>
            ))}
          </div>

          <div className="space-y-2.5 pt-2">
            {currentTutorial.steps.map((step, idx) => {
              const comp = ATM_COMPONENTS.find((c) => c.id === step.componentId);
              const isInternal = comp?.category === 'Internal Core';
              return (
                <div
                  key={`${step.componentId}-${idx}`}
                  className="flex items-start justify-between gap-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3.5"
                >
                  <div className="flex items-start gap-3">
                    <span className="w-6 h-6 rounded bg-cyan-600 text-white font-mono text-xs font-bold flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <div className="text-xs space-y-1">
                      <p className="font-semibold text-slate-900 dark:text-slate-100">{comp?.name}</p>
                      <p className="text-slate-600 dark:text-slate-300">{step.action}</p>
                      {comp && (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Principle: {comp.workingPrinciple}
                        </p>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenExplorerWithComponent(step.componentId, isInternal)}
                    className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 hover:border-cyan-500 text-[11px] font-medium whitespace-nowrap shrink-0"
                  >
                    View 3D
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* RIGHT: Interactive ATM Hardware & Security Quiz */}
        <div className="lg:col-span-6 rounded-xl nexus-glass bg-white dark:bg-slate-900/75 p-6 space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold inline-flex items-center gap-2">
                <HelpCircle className="w-4 h-4 text-cyan-500" />
                <span>Smart ATM Knowledge Quiz</span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Question {quizIndex + 1} of {QUIZ_QUESTIONS.length}
              </p>
            </div>
            <button
              type="button"
              onClick={handleResetQuiz}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium hover:border-cyan-500"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          </div>

          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 space-y-3">
            <p className="text-sm font-semibold leading-snug">{currentQuestion.prompt}</p>
            <div className="space-y-2">
              {currentQuestion.options.map((opt, idx) => {
                const chosen = answers[currentQuestion.id] === idx;
                const isCorrect = idx === currentQuestion.correctIndex;
                let style =
                  'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-cyan-500';
                if (quizSubmitted) {
                  if (isCorrect) {
                    style = 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200';
                  } else if (chosen) {
                    style = 'border-red-500 bg-red-50 dark:bg-red-950/40 text-red-900 dark:text-red-200';
                  }
                } else if (chosen) {
                  style = 'border-cyan-600 bg-cyan-50 dark:bg-cyan-950/40 text-cyan-900 dark:text-cyan-100';
                }

                return (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => handleSelectAnswer(idx)}
                    className={`w-full text-left flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-lg border text-xs font-medium transition-colors ${style}`}
                  >
                    <span>
                      {String.fromCharCode(65 + idx)}. {opt}
                    </span>
                    {quizSubmitted && isCorrect && <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />}
                    {quizSubmitted && chosen && !isCorrect && <XCircle className="w-4 h-4 text-red-500 shrink-0" />}
                  </button>
                );
              })}
            </div>

            {(quizSubmitted || answers[currentQuestion.id] !== undefined) && (
              <div className="pt-2 border-t border-slate-200 dark:border-slate-800 text-xs space-y-2">
                {quizSubmitted && (
                  <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{currentQuestion.explanation}</p>
                )}
                <button
                  type="button"
                  onClick={() =>
                    onOpenExplorerWithComponent(
                      currentQuestion.relatedComponent,
                      ATM_COMPONENTS.find((c) => c.id === currentQuestion.relatedComponent)?.category === 'Internal Core'
                    )
                  }
                  className="text-cyan-700 dark:text-cyan-400 font-semibold hover:underline"
                >
                  Inspect related 3D component →
                </button>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={quizIndex === 0}
                onClick={() => setQuizIndex((i) => Math.max(0, i - 1))}
                className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium disabled:opacity-40"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={quizIndex === QUIZ_QUESTIONS.length - 1}
                onClick={() => setQuizIndex((i) => Math.min(QUIZ_QUESTIONS.length - 1, i + 1))}
                className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium disabled:opacity-40"
              >
                Next
              </button>
            </div>

            {!quizSubmitted ? (
              <button
                type="button"
                onClick={handleSubmitQuiz}
                className="px-4 py-2 rounded-lg nexus-glow-btn text-white text-xs font-semibold transition-colors"
              >
                Grade Quiz ({Object.keys(answers).length}/{QUIZ_QUESTIONS.length} answered)
              </button>
            ) : (
              <span className="text-xs font-mono font-bold text-emerald-600 dark:text-emerald-400">
                Score: {score} / {QUIZ_QUESTIONS.length} ({Math.round((score / QUIZ_QUESTIONS.length) * 100)}%)
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
