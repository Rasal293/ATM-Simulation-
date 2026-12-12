import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Cpu,
  Database,
  Layers,
  Presentation,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import { AppTab, AtmComponentId, AtmPublicStatus } from '../types/atm';

interface PresentationModeViewProps {
  atmStatus: AtmPublicStatus | null;
  onNavigate: (tab: AppTab) => void;
  onOpenExplorerWithComponent: (id: AtmComponentId, enableXray?: boolean) => void;
  onRefreshAll: () => Promise<void>;
}

const WALKTHROUGH_STEPS: Array<{
  step: number;
  title: string;
  pitch: string;
  targetTab: AppTab;
  targetComponent?: AtmComponentId;
  xray?: boolean;
}> = [
  {
    step: 1,
    title: '01. Command Center & Live Telemetry',
    pitch:
      'Start at the futuristic ATM NEXUS X Command Center showing live vault liquidity, subsystem health across 17 hardware modules, and safe fault scenario triggers.',
    targetTab: 'COMMAND_CENTER',
  },
  {
    step: 2,
    title: '02. Secure Card / NFC Banking & Exact Bill Dispenser',
    pitch:
      'Demonstrate BCrypt PIN verification (with 3-strike 423 lockout), Contactless NFC tap, atomic cash withdrawals using exact ₹100/₹50/₹20/₹10 cassettes, and QR receipts.',
    targetTab: 'BANKING',
  },
  {
    step: 3,
    title: '03. Interactive 3D Digital Twin & X-Ray Inspection',
    pitch:
      'Explore the 17-component Three.js ATM in 360°, enable X-Ray casing transparency, explode internal modules, or run the narrated Guided Tour.',
    targetTab: 'EXPLORE_3D',
    targetComponent: 'internal_controller',
    xray: true,
  },
  {
    step: 4,
    title: '04. Smart Transaction Insights & Analytics',
    pitch:
      'Show spending category distributions, monthly inflow/outflow trends, and one-click downloadable CSV/JSON/TXT reports generated from live SQL ledger records.',
    targetTab: 'INSIGHTS',
  },
  {
    step: 5,
    title: '05. Security Monitor & Gamified Learning',
    pitch:
      'Highlight failed PIN anomaly tracking, active session revocation, and beginner-to-advanced ATM engineering challenges with XP and badges.',
    targetTab: 'LEARNING',
  },
  {
    step: 6,
    title: '06. Java Spring Boot 3.3, MySQL & OpenAPI Architecture',
    pitch:
      'Present the layered Java Spring Boot backend with BCrypt security, JPA repositories, OpenAPI/Swagger specification, and JUnit integration tests.',
    targetTab: 'ADMIN_JAVA',
  },
  {
    step: 7,
    title: '07. Agentic AI, Fraud Graph & Offline-First Continuity',
    pitch:
      'Demonstrate human-in-the-loop AI workflow planning with mandatory customer confirmation, graph-based anomaly clustering, and idempotent offline queue reconciliation.',
    targetTab: 'AGENTIC_BANKING',
  },
  {
    step: 8,
    title: '08. Selective Identity, Tamper Ledger, Stress Lab & Post-Quantum Crypto',
    pitch:
      'Verify selective-disclosure credentials, inject safe tampering to test SHA-256 chain detection, run vault stress simulations, and benchmark NIST ML-KEM-768 / ML-DSA-65.',
    targetTab: 'TAMPER_LEDGER',
  },
];

export const PresentationModeView: React.FC<PresentationModeViewProps> = ({
  atmStatus,
  onNavigate,
  onOpenExplorerWithComponent,
  onRefreshAll,
}) => {
  const [activeStep, setActiveStep] = useState(0);
  const [resetBusy, setResetBusy] = useState(false);
  const [resetMsg, setResetMsg] = useState<string | null>(null);

  const currentStep = WALKTHROUGH_STEPS[activeStep];

  const handleOneClickReset = async () => {
    setResetBusy(true);
    setResetMsg(null);
    try {
      const res = await fetch('/api/demo/reset', { method: 'POST' });
      if (res.ok) {
        setResetMsg('All fictional accounts, transactions, cassettes, notifications, and 17 sensors restored.');
        await onRefreshAll();
      }
    } finally {
      setResetBusy(false);
    }
  };

  return (
    <div className="space-y-6 nexus-page-enter">
      {/* Hackathon Presentation Hero */}
      <section className="nexus-glass rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1 max-w-2xl">
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-cyan-600 dark:text-cyan-400">
            <Presentation className="w-4 h-4" />
            <span>Hackathon Judge & Presenter Mode</span>
          </div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">
            ATM NEXUS X — Interactive Project Walkthrough & Architecture
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            Use this guided presentation workspace to step judges through every simulation feature, inspect sample credentials, or reset the demo sandbox in one click.
          </p>
        </div>

        <button
          type="button"
          disabled={resetBusy}
          onClick={handleOneClickReset}
          className="nexus-glow-btn inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-600 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
        >
          <RotateCcw className={`w-4 h-4 ${resetBusy ? 'animate-spin' : ''}`} />
          <span>{resetBusy ? 'Resetting Sandbox...' : 'One-Click Demo Reset'}</span>
        </button>
      </section>

      {resetMsg && (
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-50/80 dark:bg-emerald-950/40 px-4 py-3 text-xs text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{resetMsg}</span>
        </div>
      )}

      {/* Guided Project Walkthrough Stepper */}
      <section className="nexus-glass rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">Guided 6-Step Hackathon Walkthrough</h2>
          <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
            Slide {activeStep + 1} / {WALKTHROUGH_STEPS.length}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
          {WALKTHROUGH_STEPS.map((item, idx) => (
            <button
              key={item.step}
              type="button"
              onClick={() => setActiveStep(idx)}
              className={`text-left p-3 rounded-xl border text-xs transition-all cursor-pointer ${
                activeStep === idx
                  ? 'border-cyan-500 bg-cyan-50/70 dark:bg-cyan-950/40 text-slate-900 dark:text-white'
                  : 'border-slate-200 dark:border-slate-800 bg-white/50 dark:bg-slate-950/50 hover:border-cyan-500/50 text-slate-600 dark:text-slate-300'
              }`}
            >
              <p className="font-bold">{item.title}</p>
            </button>
          ))}
        </div>

        <div className="rounded-xl border border-cyan-500/30 bg-slate-50/80 dark:bg-slate-950/70 p-4 flex flex-wrap items-center justify-between gap-4">
          <div className="max-w-2xl space-y-1">
            <p className="text-sm font-bold text-slate-900 dark:text-white">{currentStep.title}</p>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{currentStep.pitch}</p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                if (currentStep.targetComponent) {
                  onOpenExplorerWithComponent(currentStep.targetComponent, Boolean(currentStep.xray));
                } else {
                  onNavigate(currentStep.targetTab);
                }
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold cursor-pointer"
            >
              <span>Launch This Feature</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </section>

      {/* Architecture Stack + Sample Accounts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 nexus-glass rounded-2xl p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-cyan-500" />
            <h2 className="text-base font-bold">System Architecture & Technology Stack</h2>
          </div>

          <div className="space-y-2.5 text-xs">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white/60 dark:bg-slate-950/60 p-3.5">
              <p className="font-bold text-cyan-700 dark:text-cyan-400">1. Presentation & 3D Layer</p>
              <p className="text-slate-600 dark:text-slate-300 mt-1">
                React 19 + Tailwind CSS v4 glassmorphism UI, lazy-loaded Three.js WebGL 17-component Digital Twin with X-Ray shaders, Web Speech STT/TTS, and EN/HI/KN localization.
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white/60 dark:bg-slate-950/60 p-3.5">
              <p className="font-bold text-blue-700 dark:text-blue-400">2. Core Java Banking Engine (Spring Boot 3.3)</p>
              <p className="text-slate-600 dark:text-slate-300 mt-1">
                Layered Controller → Service → JPA Repository architecture with DTO validation, Spring Security BCrypt hashing, RBAC authorization, SLF4J audit logs, and OpenAPI/Swagger UI.
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white/60 dark:bg-slate-950/60 p-3.5">
              <p className="font-bold text-emerald-700 dark:text-emerald-400">3. Persistent Storage & AI Intelligence</p>
              <p className="text-slate-600 dark:text-slate-300 mt-1">
                Indexed relational ledger tables (MySQL 8 schema & live SQLite runtime) with ACID transaction rollback, idempotency keys, and server-side Gemini multimodal voice command routing.
              </p>
            </div>
          </div>
        </div>

        <div className="lg:col-span-6 nexus-glass rounded-2xl p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Database className="w-4 h-4 text-cyan-500" />
            <h2 className="text-base font-bold">Fictional Demo Accounts for Evaluation</h2>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <th className="py-2 pr-2 font-medium">Holder</th>
                  <th className="py-2 px-2 font-medium">Card Number</th>
                  <th className="py-2 px-2 font-medium">Account</th>
                  <th className="py-2 pl-2 font-medium text-right">Demo PIN</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800/80">
                {(atmStatus?.demoAccounts || []).map((acc) => (
                  <tr key={acc.accountNumber}>
                    <td className="py-2 pr-2 font-semibold">{acc.holderName}</td>
                    <td className="py-2 px-2 font-mono">{acc.cardNumber}</td>
                    <td className="py-2 px-2 font-mono">{acc.accountNumber}</td>
                    <td className="py-2 pl-2 text-right font-mono font-bold text-cyan-600 dark:text-cyan-400">
                      {acc.demoPin}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Sample transactions (deposits, fast-cash withdrawals, peer transfers, and balance enquiries) are pre-seeded for instant Transaction Replay and Smart Insights visualization.
          </p>
        </div>
      </div>

      {/* Real-World Applications & Limitations */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="nexus-glass rounded-2xl p-5 space-y-2.5 text-xs">
          <div className="flex items-center gap-2 font-bold text-sm text-emerald-600 dark:text-emerald-400">
            <Cpu className="w-4 h-4" />
            <span>Real-World Applications</span>
          </div>
          <ul className="list-disc pl-4 space-y-1.5 text-slate-600 dark:text-slate-300 leading-relaxed">
            <li>Bank technician onboarding and safe remote diagnostics using 3D X-Ray & fault injection without taking live ATMs offline.</li>
            <li>Accessible multilingual banking UX testing (English, Hindi, Kannada, voice guidance, high contrast) before hardware rollout.</li>
            <li>Financial literacy & cybersecurity training demonstrating PIN hashing, 3-strike lockouts, and ACID ledger integrity.</li>
          </ul>
        </div>

        <div className="nexus-glass rounded-2xl p-5 space-y-2.5 text-xs">
          <div className="flex items-center gap-2 font-bold text-sm text-amber-600 dark:text-amber-400">
            <AlertCircle className="w-4 h-4" />
            <span>Educational Simulation Boundaries & Limitations</span>
          </div>
          <ul className="list-disc pl-4 space-y-1.5 text-slate-600 dark:text-slate-300 leading-relaxed">
            <li>Not connected to physical EMV chip readers, Hardware Security Modules (HSM), CEN/XFS drivers, or ISO-8583 interbank switches.</li>
            <li>All card numbers, balances, QR verification codes, and sensor readings (temperature/voltage/latency) are strictly simulated sandbox data.</li>
            <li>Real production ATM deployments require PCI-PTS certified PIN pads, tamper-response hardware meshes, and mutual TLS network gateways.</li>
          </ul>
        </div>
      </div>
    </div>
  );
};
