import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import {
  Accessibility,
  Banknote,
  BookOpen,
  Bot,
  CheckCircle2,
  CloudOff,
  Code2,
  Cpu,
  Fingerprint,
  GitFork,
  Globe,
  LayoutDashboard,
  Link2,
  Lock,
  Menu,
  Mic,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  PieChart,
  Presentation,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Sun,
  Wallet,
  Wrench,
  X,
} from 'lucide-react';
import { AdminConsoleView } from './components/AdminConsoleView';
import { AgenticBankingView } from './components/AgenticBankingView';
import { AtmBankingView, DashboardPanel } from './components/AtmBankingView';
import { CommandCenterView } from './components/CommandCenterView';
import { SharedAtmSession } from './components/DemoSessionGate';
import { FraudGraphView } from './components/FraudGraphView';
import { JavaSourceView } from './components/JavaSourceView';
import { LearningCentreView } from './components/LearningCentreView';
import { NotificationCenter } from './components/NotificationCenter';
import { OfflineContinuityView } from './components/OfflineContinuityView';
import { PostQuantumLabView } from './components/PostQuantumLabView';
import { PresentationModeView } from './components/PresentationModeView';
import { PrivacyIdentityView } from './components/PrivacyIdentityView';
import { ScenarioLabView } from './components/ScenarioLabView';
import { SecurityAnalyticsView } from './components/SecurityAnalyticsView';
import { SmartInsightsView } from './components/SmartInsightsView';
import { TamperLedgerView } from './components/TamperLedgerView';
import { VoiceAssistantDrawer } from './components/VoiceAssistantDrawer';
import { ATM_COMPONENTS } from './data/atmComponents';
import { SIMULATION_SCENARIOS } from './data/scenarios';
import { useRealtimeSocket } from './hooks/useRealtimeSocket';
import { TRANSLATIONS } from './i18n/translations';
import {
  AccessibilitySettings,
  AppLanguage,
  AppTab,
  AtmComponentId,
  AtmPublicStatus,
  FontScale,
  VoiceCommandResponse,
} from './types/atm';

const Explore3DView = React.lazy(() =>
  import('./components/Explore3DView').then((m) => ({ default: m.Explore3DView }))
);

type AdminSubTab = 'ADMIN' | 'JAVA';

interface SearchEntry {
  kind: 'TAB' | 'COMPONENT' | 'SCENARIO';
  id: string;
  label: string;
  sublabel: string;
  action: () => void;
}

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('COMMAND_CENTER');
  const [adminSubTab, setAdminSubTab] = useState<AdminSubTab>('ADMIN');
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(false);
  const [mobileNavOpen, setMobileNavOpen] = useState<boolean>(false);
  const [darkMode, setDarkMode] = useState<boolean>(true);
  const [atmStatus, setAtmStatus] = useState<AtmPublicStatus | null>(null);
  const [sharedSession, setSharedSession] = useState<SharedAtmSession | null>(null);
  const [notifRefreshNonce, setNotifRefreshNonce] = useState<number>(0);

  const [explorerTargetId, setExplorerTargetId] = useState<AtmComponentId | null>(null);
  const [explorerXray, setExplorerXray] = useState<boolean>(false);
  const [explorerStartTour, setExplorerStartTour] = useState<boolean>(false);

  const [voiceOpen, setVoiceOpen] = useState<boolean>(false);
  const [a11yOpen, setA11yOpen] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [searchFocused, setSearchFocused] = useState<boolean>(false);
  const searchBoxRef = useRef<HTMLDivElement | null>(null);

  const [accessibility, setAccessibility] = useState<AccessibilitySettings>({
    largeText: false,
    fontScale: 'normal',
    highContrast: false,
    voiceGuidance: false,
    language: 'en',
  });

  const [voiceAction, setVoiceAction] = useState<{
    panel?: DashboardPanel;
    amount?: number | null;
    nonce: number;
  } | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', darkMode);
    root.classList.toggle('font-large', accessibility.fontScale === 'large');
    root.classList.toggle('font-xlarge', accessibility.fontScale === 'xlarge');
    root.classList.toggle('high-contrast', accessibility.highContrast);
  }, [darkMode, accessibility.fontScale, accessibility.highContrast]);

  // Global keyboard shortcuts (Alt+1..8 for tabs, Alt+V for Voice Assistant)
  useEffect(() => {
    const tabMap: Record<string, AppTab> = {
      '1': 'COMMAND_CENTER',
      '2': 'BANKING',
      '3': 'EXPLORE_3D',
      '4': 'INSIGHTS',
      '5': 'SECURITY_ANALYTICS',
      '6': 'LEARNING',
      '7': 'ADMIN_JAVA',
      '8': 'PRESENTATION',
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (!e.altKey) return;
      if (tabMap[e.key]) {
        setActiveTab(tabMap[e.key]);
      } else if (e.key.toLowerCase() === 'v') {
        setVoiceOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setSearchFocused(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  const fetchAtmStatus = async () => {
    try {
      const res = await fetch('/api/atm/status');
      if (res.ok) {
        const data = (await res.json()) as AtmPublicStatus;
        setAtmStatus(data);
        setNotifRefreshNonce((n) => n + 1);
      }
    } catch {
      // ignore transient poll error
    }
  };

  useEffect(() => {
    fetchAtmStatus();
  }, []);

  const { connected: wsConnected, lastEvent } = useRealtimeSocket((ev) => {
    if (
      ev.type === 'TRANSACTION_COMMITTED' ||
      ev.type === 'OFFLINE_RECONCILED' ||
      ev.type === 'SECURITY_ALERT'
    ) {
      fetchAtmStatus();
    }
  });

  const handleOpenExplorer = (id?: AtmComponentId, enableXray = false) => {
    if (id) setExplorerTargetId(id);
    setExplorerXray(enableXray);
    setExplorerStartTour(false);
    setActiveTab('EXPLORE_3D');
    setMobileNavOpen(false);
  };

  const handleVoiceAction = (cmd: VoiceCommandResponse) => {
    if (cmd.targetTab) setActiveTab(cmd.targetTab);
    if (cmd.intent === 'TOGGLE_XRAY') {
      setExplorerXray(true);
      setActiveTab('EXPLORE_3D');
    }
    if (cmd.intent === 'START_TOUR') {
      setExplorerStartTour(true);
      setActiveTab('EXPLORE_3D');
    }
    if (cmd.targetComponent) {
      setExplorerTargetId(cmd.targetComponent);
      setActiveTab('EXPLORE_3D');
    }
    if (cmd.bankingAction) {
      setActiveTab('BANKING');
      setVoiceAction({
        panel: cmd.bankingAction,
        amount: cmd.amount ?? null,
        nonce: Date.now(),
      });
    }
  };

  const t = TRANSLATIONS[accessibility.language] || TRANSLATIONS.en;

  const navItems: Array<{
    id: AppTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    shortcut: string;
  }> = [
    { id: 'COMMAND_CENTER', label: t.nav.COMMAND_CENTER, icon: LayoutDashboard, shortcut: '1' },
    { id: 'BANKING', label: t.nav.BANKING, icon: Wallet, shortcut: '2' },
    { id: 'EXPLORE_3D', label: t.nav.EXPLORE_3D, icon: Cpu, shortcut: '3' },
    { id: 'INSIGHTS', label: t.nav.INSIGHTS, icon: PieChart, shortcut: '4' },
    { id: 'SECURITY_ANALYTICS', label: t.nav.SECURITY_ANALYTICS, icon: ShieldCheck, shortcut: '5' },
    { id: 'LEARNING', label: t.nav.LEARNING, icon: BookOpen, shortcut: '6' },
    { id: 'ADMIN_JAVA', label: t.nav.ADMIN_JAVA, icon: Code2, shortcut: '7' },
    { id: 'PRESENTATION', label: t.nav.PRESENTATION, icon: Presentation, shortcut: '8' },
  ];

  const innovationNavItems: Array<{
    id: AppTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'AGENTIC_BANKING', label: t.nav.AGENTIC_BANKING, icon: Bot },
    { id: 'FRAUD_GRAPH', label: t.nav.FRAUD_GRAPH, icon: GitFork },
    { id: 'OFFLINE_CONTINUITY', label: t.nav.OFFLINE_CONTINUITY, icon: CloudOff },
    { id: 'PRIVACY_IDENTITY', label: t.nav.PRIVACY_IDENTITY, icon: Fingerprint },
    { id: 'TAMPER_LEDGER', label: t.nav.TAMPER_LEDGER, icon: Link2 },
    { id: 'SCENARIO_LAB', label: t.nav.SCENARIO_LAB, icon: Sliders },
    { id: 'POST_QUANTUM', label: t.nav.POST_QUANTUM, icon: Lock },
  ];

  const searchResults = useMemo<SearchEntry[]>(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const entries: SearchEntry[] = [];

    for (const item of [...navItems, ...innovationNavItems.map((n) => ({ ...n, shortcut: '' }))]) {
      if (item.label.toLowerCase().includes(q) || item.id.toLowerCase().includes(q)) {
        entries.push({
          kind: 'TAB',
          id: `tab-${item.id}`,
          label: item.label,
          sublabel: item.shortcut ? `Module · Alt+${item.shortcut}` : 'Next-Gen Innovation Module',
          action: () => {
            setActiveTab(item.id);
            setSearchQuery('');
            setSearchFocused(false);
          },
        });
      }
    }

    for (const comp of ATM_COMPONENTS) {
      if (
        comp.name.toLowerCase().includes(q) ||
        comp.category.toLowerCase().includes(q) ||
        comp.shortSummary.toLowerCase().includes(q)
      ) {
        entries.push({
          kind: 'COMPONENT',
          id: `comp-${comp.id}`,
          label: comp.name,
          sublabel: `3D Hardware · ${comp.category}`,
          action: () => {
            handleOpenExplorer(comp.id, comp.category === 'Internal Core');
            setSearchQuery('');
            setSearchFocused(false);
          },
        });
      }
    }

    for (const sc of SIMULATION_SCENARIOS) {
      if (sc.title.toLowerCase().includes(q) || sc.summary.toLowerCase().includes(q)) {
        entries.push({
          kind: 'SCENARIO',
          id: `sc-${sc.id}`,
          label: sc.title,
          sublabel: 'Simulation Scenario · Command Center',
          action: () => {
            setActiveTab('COMMAND_CENTER');
            setSearchQuery('');
            setSearchFocused(false);
          },
        });
      }
    }

    return entries.slice(0, 8);
  }, [searchQuery, navItems]);

  const selectTab = (tab: AppTab) => {
    setActiveTab(tab);
    setMobileNavOpen(false);
  };

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900 dark:bg-[#050914] dark:text-slate-100 nexus-grid-bg transition-colors relative overflow-x-clip">
      {/* Subtle Futuristic Particle Layer (decorative, non-intrusive) */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden z-0 hidden dark:block" aria-hidden="true">
        <span className="nexus-particle w-2 h-2 left-[14%] top-[22%]" />
        <span className="nexus-particle w-1.5 h-1.5 left-[48%] top-[14%] [animation-delay:2.5s]" />
        <span className="nexus-particle w-2 h-2 left-[82%] top-[36%] [animation-delay:4.2s]" />
        <span className="nexus-particle w-1.5 h-1.5 left-[66%] top-[74%] [animation-delay:1.8s]" />
      </div>

      {/* Mobile Sidebar Backdrop */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs z-40 lg:hidden"
          onClick={() => setMobileNavOpen(false)}
        />
      )}

      {/* Collapsible Left Navigation Sidebar */}
      <aside
        aria-label="Primary Workspace Navigation"
        className={`fixed lg:sticky top-0 left-0 h-screen z-50 lg:z-20 flex flex-col border-r border-slate-200 dark:border-cyan-500/20 bg-white/95 dark:bg-[#070d1d]/95 backdrop-blur-md transition-all duration-200 shrink-0 ${
          sidebarCollapsed ? 'w-16' : 'w-64'
        } ${mobileNavOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}
      >
        {/* Brand Wordmark */}
        <div className="h-16 px-3.5 flex items-center justify-between border-b border-slate-200 dark:border-slate-800/80">
          <button
            type="button"
            onClick={() => selectTab('COMMAND_CENTER')}
            className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer"
          >
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-cyan-500 to-blue-700 text-white font-mono font-bold text-xs flex items-center justify-center shrink-0">
              NX
            </div>
            {!sidebarCollapsed && (
              <div className="min-w-0">
                <p className="text-sm font-bold tracking-tight text-slate-900 dark:text-white truncate">
                  ATM NEXUS X
                </p>
                <p className="text-[10px] text-cyan-700 dark:text-cyan-400 truncate">{t.brandSub}</p>
              </div>
            )}
          </button>

          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            className="lg:hidden p-1 text-slate-500 hover:text-slate-900 dark:hover:text-white"
            aria-label="Close navigation menu"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 p-2.5 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => selectTab(item.id)}
                title={sidebarCollapsed ? `${item.label} (Alt+${item.shortcut})` : undefined}
                aria-current={active ? 'page' : undefined}
                className={`w-full flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                  active
                    ? 'bg-cyan-600/15 dark:bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border border-cyan-500/40 font-semibold'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-white border border-transparent'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-cyan-500' : ''}`} />
                  {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                </span>
                {!sidebarCollapsed && (
                  <span className="font-mono text-[10px] opacity-45 shrink-0">⌥{item.shortcut}</span>
                )}
              </button>
            );
          })}

          <div className="pt-3 mt-2 border-t border-slate-200 dark:border-slate-800/80 space-y-1">
            {!sidebarCollapsed && (
              <p className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                Next-Gen Innovations
              </p>
            )}
            {innovationNavItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => selectTab(item.id)}
                  title={sidebarCollapsed ? item.label : undefined}
                  aria-current={active ? 'page' : undefined}
                  className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                    active
                      ? 'bg-cyan-600/15 dark:bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border border-cyan-500/40 font-semibold'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-white border border-transparent'
                  }`}
                >
                  <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-cyan-500' : ''}`} />
                  {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                </button>
              );
            })}
          </div>
        </nav>

        {/* Sidebar Collapse Toggle */}
        <div className="p-2.5 border-t border-slate-200 dark:border-slate-800/80 hidden lg:block">
          <button
            type="button"
            onClick={() => setSidebarCollapsed((c) => !c)}
            className="w-full flex items-center justify-center gap-2 py-2 px-2.5 rounded-lg border border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400 hover:border-cyan-500 hover:text-slate-900 dark:hover:text-white transition-colors"
            aria-label={sidebarCollapsed ? t.header.expandSidebar : t.header.collapseSidebar}
          >
            {sidebarCollapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
            {!sidebarCollapsed && <span>{t.header.collapseSidebar}</span>}
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col relative z-10">
        {/* Top Command Bar */}
        <header className="sticky top-0 z-30 border-b border-slate-200 dark:border-cyan-500/20 bg-white/90 dark:bg-[#070d1d]/90 backdrop-blur-md">
          <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 flex-1 min-w-0">
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                className="lg:hidden p-2 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200"
                aria-label="Open navigation menu"
              >
                <Menu className="w-4 h-4" />
              </button>

              {/* Global Search */}
              <div ref={searchBoxRef} className="relative flex-1 max-w-md">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={searchQuery}
                  onFocus={() => setSearchFocused(true)}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setSearchFocused(true);
                  }}
                  placeholder={t.header.searchPlaceholder}
                  aria-label={t.header.searchPlaceholder}
                  className="w-full pl-9 pr-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-950/90 text-xs focus:outline-none focus:ring-2 focus:ring-cyan-500"
                />

                {searchFocused && searchQuery.trim().length > 0 && (
                  <div className="absolute left-0 right-0 mt-1.5 rounded-xl nexus-glass bg-white/95 dark:bg-slate-900/95 shadow-2xl overflow-hidden z-50">
                    {searchResults.length === 0 ? (
                      <p className="p-3 text-xs text-slate-500 dark:text-slate-400">{t.header.noSearchResults}</p>
                    ) : (
                      <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                        {searchResults.map((res) => (
                          <button
                            key={res.id}
                            type="button"
                            onClick={res.action}
                            className="w-full text-left px-3.5 py-2.5 hover:bg-cyan-50 dark:hover:bg-cyan-950/30 transition-colors"
                          >
                            <p className="text-xs font-semibold text-slate-900 dark:text-white">{res.label}</p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">{res.sublabel}</p>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Right Controls */}
            <div className="flex items-center gap-2 shrink-0">
              {/* Language Switcher */}
              <div className="hidden sm:inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700/80 bg-white dark:bg-slate-900/90 text-xs">
                <Globe className="w-3.5 h-3.5 text-cyan-500" />
                <select
                  value={accessibility.language}
                  onChange={(e) =>
                    setAccessibility((a) => ({ ...a, language: e.target.value as AppLanguage }))
                  }
                  aria-label={t.a11y.language}
                  className="bg-transparent font-medium focus:outline-none text-xs"
                >
                  <option value="en">EN</option>
                  <option value="hi">HI</option>
                  <option value="kn">KN</option>
                </select>
              </div>

              <NotificationCenter
                titleLabel={t.header.notifications}
                markAllLabel={t.header.markAllRead}
                emptyLabel={t.header.noNotifications}
                refreshNonce={notifRefreshNonce}
              />

              <button
                type="button"
                onClick={() => setVoiceOpen((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap ${
                  voiceOpen
                    ? 'border-cyan-500 bg-cyan-600 text-white'
                    : 'border-slate-300 dark:border-slate-700/80 bg-white dark:bg-slate-900/90 hover:border-cyan-500'
                }`}
              >
                <Mic className="w-3.5 h-3.5 text-cyan-500" />
                <span className="hidden md:inline">{t.header.voiceAssistant}</span>
              </button>

              {/* Accessibility Popover */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setA11yOpen((v) => !v)}
                  aria-label={t.header.accessibility}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap ${
                    a11yOpen ||
                    accessibility.fontScale !== 'normal' ||
                    accessibility.highContrast ||
                    accessibility.voiceGuidance
                      ? 'border-cyan-500 bg-cyan-500/15 text-cyan-700 dark:text-cyan-300'
                      : 'border-slate-300 dark:border-slate-700/80 bg-white dark:bg-slate-900/90 hover:border-cyan-500'
                  }`}
                >
                  <Accessibility className="w-3.5 h-3.5" />
                  <span className="hidden xl:inline">{t.header.accessibility}</span>
                </button>

                {a11yOpen && (
                  <div className="absolute right-0 mt-2 w-80 rounded-xl nexus-glass bg-white/95 dark:bg-slate-900/95 p-4 shadow-2xl z-50 space-y-3 text-xs">
                    <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2">
                      <span className="font-semibold">{t.a11y.title}</span>
                      <button
                        type="button"
                        onClick={() => setA11yOpen(false)}
                        className="text-cyan-600 dark:text-cyan-400 font-semibold"
                      >
                        {t.a11y.done}
                      </button>
                    </div>

                    <div className="space-y-1.5">
                      <span className="block text-slate-600 dark:text-slate-300 font-medium">{t.a11y.fontSize}</span>
                      <div className="grid grid-cols-3 gap-1.5">
                        {(
                          [
                            { id: 'normal', label: t.a11y.normal },
                            { id: 'large', label: t.a11y.large },
                            { id: 'xlarge', label: t.a11y.xlarge },
                          ] as Array<{ id: FontScale; label: string }>
                        ).map((fs) => (
                          <button
                            key={fs.id}
                            type="button"
                            onClick={() =>
                              setAccessibility((a) => ({
                                ...a,
                                fontScale: fs.id,
                                largeText: fs.id !== 'normal',
                              }))
                            }
                            className={`py-1.5 rounded-lg border text-xs font-semibold transition-colors ${
                              accessibility.fontScale === fs.id
                                ? 'bg-cyan-600 text-white border-cyan-600'
                                : 'border-slate-300 dark:border-slate-700 hover:border-cyan-500'
                            }`}
                          >
                            {fs.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <label className="flex items-center justify-between cursor-pointer">
                      <span>{t.a11y.highContrast}</span>
                      <input
                        type="checkbox"
                        checked={accessibility.highContrast}
                        onChange={(e) => setAccessibility((a) => ({ ...a, highContrast: e.target.checked }))}
                      />
                    </label>

                    <label className="flex items-center justify-between cursor-pointer">
                      <span>{t.a11y.voiceNarration}</span>
                      <input
                        type="checkbox"
                        checked={accessibility.voiceGuidance}
                        onChange={(e) => setAccessibility((a) => ({ ...a, voiceGuidance: e.target.checked }))}
                      />
                    </label>

                    <div className="flex items-center justify-between gap-2">
                      <span>{t.a11y.language}</span>
                      <select
                        value={accessibility.language}
                        onChange={(e) =>
                          setAccessibility((a) => ({ ...a, language: e.target.value as AppLanguage }))
                        }
                        className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                      >
                        <option value="en">{t.languages.en}</option>
                        <option value="hi">{t.languages.hi}</option>
                        <option value="kn">{t.languages.kn}</option>
                      </select>
                    </div>

                    <p className="text-[11px] text-slate-500 dark:text-slate-400 pt-1 border-t border-slate-200 dark:border-slate-800">
                      {t.a11y.shortcutsHint}
                    </p>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => setDarkMode((d) => !d)}
                aria-label={darkMode ? t.header.lightMode : t.header.darkMode}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700/80 bg-white dark:bg-slate-900/90 hover:border-cyan-500 text-xs font-medium transition-colors whitespace-nowrap"
              >
                {darkMode ? <Sun className="w-3.5 h-3.5 text-amber-400" /> : <Moon className="w-3.5 h-3.5 text-sky-700" />}
                <span className="hidden xl:inline">{darkMode ? t.header.lightMode : t.header.darkMode}</span>
              </button>

              <button
                type="button"
                onClick={() => selectTab(activeTab === 'EXPLORE_3D' ? 'BANKING' : 'EXPLORE_3D')}
                className="hidden sm:inline-flex px-3.5 py-1.5 rounded-lg nexus-glow-btn text-white text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
              >
                {activeTab === 'EXPLORE_3D' ? t.header.openAtm : t.header.inspect3D}
              </button>
            </div>
          </div>

          {/* Live System Telemetry Strip */}
          <div className="border-t border-slate-200/80 dark:border-slate-800/80 bg-slate-100/70 dark:bg-slate-950/60">
            <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600 dark:text-slate-400">
              <div className="flex flex-wrap items-center gap-3">
                <span className="font-mono font-semibold text-slate-900 dark:text-slate-200">
                  {atmStatus?.terminalId || 'MTM-ATM-0428'}
                </span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1.5 font-medium">
                  {atmStatus?.status === 'MAINTENANCE' ? (
                    <>
                      <Wrench className="w-3.5 h-3.5 text-amber-500" />
                      <span className="text-amber-600 dark:text-amber-400">{t.status.maintenance}</span>
                    </>
                  ) : atmStatus?.status === 'OFFLINE' ? (
                    <>
                      <ShieldAlert className="w-3.5 h-3.5 text-rose-500" />
                      <span className="text-rose-600 dark:text-rose-400">{t.status.offline}</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                      <span className="text-emerald-700 dark:text-emerald-400">{t.status.online}</span>
                    </>
                  )}
                </span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                  <Banknote className="w-3.5 h-3.5 text-cyan-500" />
                  {t.status.vaultCash}: ₹
                  {(atmStatus?.cashCassetteBalance ?? 94500).toLocaleString('en-US', {
                    minimumFractionDigits: 0,
                  })}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono text-[11px] text-cyan-700 dark:text-cyan-400">
                  {t.status.scenario}: {atmStatus?.activeScenario || 'NORMAL'}
                </span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1.5 font-mono text-[11px]">
                  <span
                    className={`w-2 h-2 rounded-full ${
                      wsConnected ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'
                    }`}
                  />
                  <span>{wsConnected ? 'WS Live' : 'WS Reconnecting'}</span>
                </span>
              </div>
              <span className="hidden md:inline text-[11px]">{t.status.simDisclaimer}</span>
            </div>
          </div>
        </header>

        {/* Main Content Viewport */}
        <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-6">
          {activeTab === 'COMMAND_CENTER' && (
            <CommandCenterView
              atmStatus={atmStatus}
              t={t}
              onNavigate={selectTab}
              onOpenExplorerWithComponent={handleOpenExplorer}
              onRefreshAll={fetchAtmStatus}
            />
          )}
          {activeTab === 'BANKING' && (
            <AtmBankingView
              atmStatus={atmStatus}
              onRefreshStatus={fetchAtmStatus}
              onOpenExplorerWithComponent={(id) => handleOpenExplorer(id, false)}
              voiceAction={voiceAction}
              language={accessibility.language}
              sharedSession={sharedSession}
              onSessionChange={setSharedSession}
            />
          )}
          {activeTab === 'EXPLORE_3D' && (
            <Suspense
              fallback={
                <div className="h-[680px] rounded-xl border border-slate-800 bg-[#060b18] flex flex-col items-center justify-center gap-3 text-cyan-400">
                  <div className="w-8 h-8 rounded-full border-2 border-cyan-500 border-t-transparent animate-spin" />
                  <p className="text-xs font-mono">Loading 3D WebGL Digital Twin...</p>
                </div>
              }
            >
              <Explore3DView
                initialSelectedId={explorerTargetId}
                initialXrayMode={explorerXray}
                initialStartTour={explorerStartTour}
                atmStatus={atmStatus}
                onRefreshStatus={fetchAtmStatus}
                voiceGuidance={accessibility.voiceGuidance}
                language={accessibility.language}
              />
            </Suspense>
          )}
          {activeTab === 'INSIGHTS' && <SmartInsightsView />}
          {activeTab === 'LEARNING' && (
            <LearningCentreView onOpenExplorerWithComponent={handleOpenExplorer} />
          )}
          {activeTab === 'SECURITY_ANALYTICS' && (
            <SecurityAnalyticsView onInventoryUpdated={fetchAtmStatus} />
          )}
          {activeTab === 'ADMIN_JAVA' && (
            <div className="space-y-4">
              <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
                <button
                  type="button"
                  onClick={() => setAdminSubTab('ADMIN')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    adminSubTab === 'ADMIN'
                      ? 'bg-cyan-600 text-white'
                      : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-cyan-500'
                  }`}
                >
                  Admin RBAC Console
                </button>
                <button
                  type="button"
                  onClick={() => setAdminSubTab('JAVA')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    adminSubTab === 'JAVA'
                      ? 'bg-cyan-600 text-white'
                      : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-cyan-500'
                  }`}
                >
                  Java Spring Boot, MySQL & OpenAPI
                </button>
              </div>
              {adminSubTab === 'ADMIN' ? <AdminConsoleView onAtmUpdated={fetchAtmStatus} /> : <JavaSourceView />}
            </div>
          )}
          {activeTab === 'PRESENTATION' && (
            <PresentationModeView
              atmStatus={atmStatus}
              onNavigate={selectTab}
              onOpenExplorerWithComponent={handleOpenExplorer}
              onRefreshAll={fetchAtmStatus}
            />
          )}
          {activeTab === 'AGENTIC_BANKING' && (
            <AgenticBankingView
              session={sharedSession}
              atmStatus={atmStatus}
              onSessionChange={setSharedSession}
              onRefreshStatus={fetchAtmStatus}
              lastEvent={lastEvent}
            />
          )}
          {activeTab === 'FRAUD_GRAPH' && <FraudGraphView lastEvent={lastEvent} />}
          {activeTab === 'OFFLINE_CONTINUITY' && (
            <OfflineContinuityView
              session={sharedSession}
              atmStatus={atmStatus}
              onSessionChange={setSharedSession}
              onRefreshStatus={fetchAtmStatus}
              lastEvent={lastEvent}
            />
          )}
          {activeTab === 'PRIVACY_IDENTITY' && (
            <PrivacyIdentityView
              session={sharedSession}
              atmStatus={atmStatus}
              onSessionChange={setSharedSession}
              lastEvent={lastEvent}
            />
          )}
          {activeTab === 'TAMPER_LEDGER' && <TamperLedgerView lastEvent={lastEvent} />}
          {activeTab === 'SCENARIO_LAB' && <ScenarioLabView lastEvent={lastEvent} />}
          {activeTab === 'POST_QUANTUM' && <PostQuantumLabView />}
        </main>

        <VoiceAssistantDrawer
          open={voiceOpen}
          onClose={() => setVoiceOpen(false)}
          currentTab={activeTab}
          language={accessibility.language}
          onChangeLanguage={(lang) => setAccessibility((a) => ({ ...a, language: lang }))}
          voiceGuidance={accessibility.voiceGuidance}
          onExecuteAction={handleVoiceAction}
        />

        <footer className="border-t border-slate-200 dark:border-slate-800/80 py-4 text-xs text-slate-500 dark:text-slate-400">
          <div className="max-w-[1440px] mx-auto px-4 sm:px-6 flex flex-wrap items-center justify-between gap-3">
            <span>ATM NEXUS X · Educational Simulation Only (Not Connected to Live Banking Networks)</span>
            <span>Java Spring Boot + MySQL + Three.js 3D Digital Twin</span>
          </div>
        </footer>
      </div>
    </div>
  );
}
