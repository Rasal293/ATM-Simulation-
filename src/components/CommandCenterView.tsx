import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Banknote,
  CheckCircle2,
  Cpu,
  Play,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Wrench,
} from 'lucide-react';
import { ATM_COMPONENTS, ATM_COMPONENT_MAP } from '../data/atmComponents';
import { SIMULATION_SCENARIOS, ScenarioDefinition } from '../data/scenarios';
import { TranslationBundle } from '../i18n/translations';
import {
  AnalyticsOverviewResponse,
  AppTab,
  AtmComponentId,
  AtmPublicStatus,
  SecurityOverviewResponse,
  SimulationScenarioId,
} from '../types/atm';

interface CommandCenterViewProps {
  atmStatus: AtmPublicStatus | null;
  t: TranslationBundle;
  onNavigate: (tab: AppTab) => void;
  onOpenExplorerWithComponent: (id: AtmComponentId, enableXray?: boolean) => void;
  onRefreshAll: () => Promise<void>;
}

function useAnimatedNumber(target: number, durationMs = 550): number {
  const [display, setDisplay] = useState<number>(target);
  useEffect(() => {
    const start = display;
    const diff = target - start;
    if (Math.abs(diff) < 0.5) {
      setDisplay(target);
      return;
    }
    const startTime = performance.now();
    let raf = 0;
    const step = (now: number) => {
      const progress = Math.min(1, (now - startTime) / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(start + diff * eased);
      if (progress < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target]);
  return display;
}

export const CommandCenterView: React.FC<CommandCenterViewProps> = ({
  atmStatus,
  t,
  onNavigate,
  onOpenExplorerWithComponent,
  onRefreshAll,
}) => {
  const [analytics, setAnalytics] = useState<AnalyticsOverviewResponse | null>(null);
  const [security, setSecurity] = useState<SecurityOverviewResponse | null>(null);
  const [selectedScenario, setSelectedScenario] = useState<ScenarioDefinition>(SIMULATION_SCENARIOS[0]);
  const [busyScenario, setBusyScenario] = useState<SimulationScenarioId | null>(null);
  const [resetBusy, setResetBusy] = useState(false);
  const [bannerMsg, setBannerMsg] = useState<string | null>(null);

  const loadSummary = async () => {
    try {
      const [anaRes, secRes] = await Promise.all([
        fetch('/api/analytics/overview'),
        fetch('/api/security/overview'),
      ]);
      if (anaRes.ok) setAnalytics((await anaRes.json()) as AnalyticsOverviewResponse);
      if (secRes.ok) setSecurity((await secRes.json()) as SecurityOverviewResponse);
    } catch {
      // ignore transient error
    }
  };

  useEffect(() => {
    loadSummary();
  }, [atmStatus]);

  useEffect(() => {
    if (atmStatus?.activeScenario) {
      const match = SIMULATION_SCENARIOS.find((s) => s.id === atmStatus.activeScenario);
      if (match) setSelectedScenario(match);
    }
  }, [atmStatus?.activeScenario]);

  const healthyCount = useMemo(() => {
    const list = atmStatus?.componentHealth || [];
    if (list.length === 0) return ATM_COMPONENTS.length;
    return list.filter((c) => c.status === 'Operational').length;
  }, [atmStatus]);

  const animatedVault = useAnimatedNumber(atmStatus?.cashCassetteBalance ?? 94500);
  const animatedHealthy = useAnimatedNumber(healthyCount);
  const animatedTx = useAnimatedNumber(analytics?.totals.totalTransactions ?? 0);
  const animatedRate = useAnimatedNumber(analytics?.totals.successRatePct ?? 100);

  const handleApplyScenario = async (scenario: ScenarioDefinition) => {
    setBusyScenario(scenario.id);
    setBannerMsg(null);
    try {
      const res = await fetch('/api/scenarios/apply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ scenario: scenario.id }),
      });
      if (res.ok) {
        setSelectedScenario(scenario);
        setBannerMsg(`Activated "${scenario.title}" safely in simulation sandbox.`);
        await onRefreshAll();
        await loadSummary();
      }
    } finally {
      setBusyScenario(null);
    }
  };

  const handleResetDemo = async () => {
    setResetBusy(true);
    setBannerMsg(null);
    try {
      const res = await fetch('/api/demo/reset', { method: 'POST' });
      if (res.ok) {
        setBannerMsg(t.commandCenter.resetDone);
        await onRefreshAll();
        await loadSummary();
      }
    } finally {
      setResetBusy(false);
    }
  };

  return (
    <div className="space-y-6 nexus-page-enter">
      {/* Command Center Hero Banner */}
      <section className="nexus-glass rounded-2xl p-6 relative overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-5 relative z-10">
          <div className="max-w-2xl space-y-1.5">
            <p className="text-xs font-medium text-cyan-600 dark:text-cyan-400">
              {atmStatus?.terminalId || 'MTM-ATM-0428'} · {atmStatus?.branchName || 'Meridian Financial Plaza'}
            </p>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white text-balance">
              {t.commandCenter.title}
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {t.commandCenter.subtitle}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => onNavigate('BANKING')}
              className="nexus-glow-btn inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-600 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5" />
              <span>{t.commandCenter.launchAtm}</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('EXPLORE_3D')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 dark:border-cyan-500/30 bg-white/70 dark:bg-slate-900/70 hover:border-cyan-400 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              <Cpu className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
              <span>{t.commandCenter.launch3D}</span>
            </button>
            <button
              type="button"
              disabled={resetBusy}
              onClick={handleResetDemo}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 hover:border-cyan-500 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className={`w-3.5 h-3.5 ${resetBusy ? 'animate-spin' : ''}`} />
              <span>{t.commandCenter.resetDemo}</span>
            </button>
          </div>
        </div>
      </section>

      {bannerMsg && (
        <div className="rounded-xl border border-cyan-400/50 bg-cyan-50/80 dark:bg-cyan-950/40 px-4 py-3 text-xs text-cyan-900 dark:text-cyan-100 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2 font-medium">
            <Sparkles className="w-4 h-4 text-cyan-600 dark:text-cyan-400 shrink-0" />
            {bannerMsg}
          </span>
        </div>
      )}

      {/* Animated KPI Counter Row */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiMetricCard
          label={t.commandCenter.kpiVault}
          value={`₹${Math.round(animatedVault).toLocaleString('en-US')}`}
          sub={`${atmStatus?.cassettes?.length ?? 4} active cassettes · ${(atmStatus?.cassettes || []).reduce((s, c) => s + c.noteCount, 0).toLocaleString()} notes`}
          icon={Banknote}
          accent="text-cyan-600 dark:text-cyan-400"
        />
        <KpiMetricCard
          label={t.commandCenter.kpiHealth}
          value={`${Math.round(animatedHealthy)} / ${ATM_COMPONENTS.length}`}
          sub={
            healthyCount === ATM_COMPONENTS.length
              ? 'All simulated modules nominal'
              : `${ATM_COMPONENTS.length - healthyCount} module(s) warning or offline`
          }
          icon={Cpu}
          accent={healthyCount === ATM_COMPONENTS.length ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-500'}
        />
        <KpiMetricCard
          label={t.commandCenter.kpiTx}
          value={String(Math.round(animatedTx))}
          sub={`₹${(analytics?.totals.totalWithdrawn ?? 0).toLocaleString('en-US')} withdrawn · ₹${(analytics?.totals.totalDeposited ?? 0).toLocaleString('en-US')} deposited`}
          icon={Activity}
          accent="text-blue-600 dark:text-blue-400"
        />
        <KpiMetricCard
          label={t.commandCenter.kpiSuccess}
          value={`${animatedRate.toFixed(1)}%`}
          sub={`${security?.summary.anomalyAlerts ?? 0} security alerts · ${security?.summary.activeSessions ?? 0} active sessions`}
          icon={CheckCircle2}
          accent="text-emerald-600 dark:text-emerald-400"
        />
      </section>

      {/* Main 2-Column Grid: Simulation Scenarios + Live Timeline */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Educational ATM Simulation Scenarios */}
        <div className="lg:col-span-7 nexus-glass rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">{t.commandCenter.scenariosTitle}</h2>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">{t.commandCenter.scenariosDesc}</p>
            </div>
            <span className="text-xs font-mono text-cyan-700 dark:text-cyan-400 font-semibold">
              Active: {atmStatus?.activeScenario || 'NORMAL'}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {SIMULATION_SCENARIOS.map((sc) => {
              const isActive = (atmStatus?.activeScenario || 'NORMAL') === sc.id;
              const isBusy = busyScenario === sc.id;
              return (
                <div
                  key={sc.id}
                  onClick={() => setSelectedScenario(sc)}
                  className={`rounded-xl border p-3.5 transition-all cursor-pointer space-y-2.5 ${
                    isActive
                      ? 'border-cyan-500 bg-cyan-50/60 dark:bg-cyan-950/30'
                      : selectedScenario.id === sc.id
                        ? 'border-blue-500/70 bg-white/70 dark:bg-slate-900/80'
                        : 'border-slate-200 dark:border-slate-800 bg-white/50 dark:bg-slate-950/50 hover:border-cyan-500/50'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900 dark:text-slate-100">{sc.title}</p>
                      <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-0.5">
                        {sc.severity}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleApplyScenario(sc);
                      }}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold shrink-0 transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-cyan-600 text-white'
                          : 'bg-slate-900 dark:bg-slate-800 text-white hover:bg-cyan-600'
                      }`}
                    >
                      {isBusy ? '...' : isActive ? 'Active' : t.commandCenter.applyScenario}
                    </button>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{sc.summary}</p>
                </div>
              );
            })}
          </div>

          {/* Selected Scenario Educational Explanation & Recovery Suggestions */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/70 p-4 space-y-2.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                {selectedScenario.severity === 'CRITICAL' ? (
                  <ShieldAlert className="w-4 h-4 text-red-500" />
                ) : selectedScenario.severity === 'WARNING' ? (
                  <AlertTriangle className="w-4 h-4 text-amber-500" />
                ) : (
                  <Wrench className="w-4 h-4 text-cyan-500" />
                )}
                <span>Scenario Analysis · {selectedScenario.title}</span>
              </span>
              <button
                type="button"
                onClick={() => {
                  const target = selectedScenario.affectedComponents[0];
                  const isInt = ATM_COMPONENT_MAP[target]?.category === 'Internal Core';
                  onOpenExplorerWithComponent(target, isInt);
                }}
                className="inline-flex items-center gap-1 text-cyan-700 dark:text-cyan-400 font-semibold hover:underline cursor-pointer"
              >
                <span>Inspect affected 3D module</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
            <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{selectedScenario.impactExplanation}</p>
            <div>
              <p className="font-semibold text-slate-800 dark:text-slate-200 mb-1">Recovery Suggestions:</p>
              <ul className="list-disc pl-4 space-y-0.5 text-slate-600 dark:text-slate-400">
                {selectedScenario.recoverySteps.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>

        {/* Live Activity Timeline + Hardware Health Matrix */}
        <div className="lg:col-span-5 space-y-5">
          <div className="nexus-glass rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">{t.commandCenter.timelineTitle}</h2>
              <button
                type="button"
                onClick={() => onNavigate('SECURITY_ANALYTICS')}
                className="text-xs font-semibold text-cyan-700 dark:text-cyan-400 hover:underline cursor-pointer"
              >
                Full Monitor →
              </button>
            </div>

            <div className="space-y-2.5 max-h-[290px] overflow-y-auto pr-1">
              {(security?.events || []).slice(0, 8).map((ev) => (
                <div
                  key={ev.id}
                  className="flex items-start gap-3 rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-white/60 dark:bg-slate-950/60 p-3 text-xs"
                >
                  <div
                    className={`mt-0.5 font-mono text-[10px] font-bold shrink-0 ${
                      ev.severity === 'CRITICAL'
                        ? 'text-red-500'
                        : ev.severity === 'WARNING'
                          ? 'text-amber-500'
                          : 'text-cyan-500'
                    }`}
                  >
                    {ev.severity}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-slate-900 dark:text-slate-100 truncate">{ev.eventType}</p>
                    <p className="text-slate-600 dark:text-slate-400 mt-0.5 leading-snug">{ev.description}</p>
                    <p className="font-mono text-[10px] text-slate-400 mt-1">{ev.createdAt}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="nexus-glass rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">{t.commandCenter.healthMatrixTitle}</h2>
              <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                {healthyCount}/{ATM_COMPONENTS.length} OK
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
              {ATM_COMPONENTS.map((comp) => {
                const live = atmStatus?.componentHealth?.find((h) => h.componentId === comp.id);
                const status = live?.status || 'Operational';
                return (
                  <button
                    key={comp.id}
                    type="button"
                    onClick={() => onOpenExplorerWithComponent(comp.id, comp.category === 'Internal Core')}
                    className={`text-left px-2.5 py-2 rounded-lg border text-[11px] transition-colors cursor-pointer ${
                      status === 'Offline'
                        ? 'border-red-500/60 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-200'
                        : status === 'Warning'
                          ? 'border-amber-500/60 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200'
                          : 'border-slate-200 dark:border-slate-800 bg-white/60 dark:bg-slate-950/60 hover:border-cyan-500 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <p className="font-semibold truncate">{comp.name}</p>
                    <p className="font-mono text-[10px] opacity-80">{status}</p>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};

const KpiMetricCard: React.FC<{
  label: string;
  value: string;
  sub: string;
  icon: React.ComponentType<{ className?: string }>;
  accent: string;
}> = ({ label, value, sub, icon: Icon, accent }) => (
  <div className="nexus-glass rounded-2xl p-4 space-y-1.5">
    <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
      <span>{label}</span>
      <Icon className={`w-4 h-4 ${accent}`} />
    </div>
    <p className="text-2xl font-extrabold font-mono tabular-nums text-slate-900 dark:text-white">{value}</p>
    <p className="text-[11px] text-slate-500 dark:text-slate-400">{sub}</p>
  </div>
);
