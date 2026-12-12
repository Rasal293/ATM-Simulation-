import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Cpu,
  Eye,
  Layers,
  Pause,
  Play,
  RotateCcw,
  Scan,
  Tag,
  Thermometer,
  Volume2,
  VolumeX,
  Wifi,
  Wrench,
  Zap,
} from 'lucide-react';
import { ATM_COMPONENTS, ATM_COMPONENT_MAP } from '../data/atmComponents';
import { AtmSceneCanvas } from '../three/AtmSceneCanvas';
import {
  AppLanguage,
  AtmAnimationMode,
  AtmComponentHealthStatus,
  AtmComponentId,
  AtmPublicStatus,
  CameraPreset,
  DigitalTwinOverview,
} from '../types/atm';

interface Explore3DViewProps {
  initialSelectedId?: AtmComponentId | null;
  initialXrayMode?: boolean;
  initialStartTour?: boolean;
  atmStatus: AtmPublicStatus | null;
  onRefreshStatus: () => void;
  voiceGuidance?: boolean;
  language?: AppLanguage;
}

type InspectorTab = 'INSPECTOR' | 'DIGITAL_TWIN' | 'MAINTENANCE';

const EXPLORED_STORAGE_KEY = 'meridian_atm_explored_components_v1';

const IMPACT_RULES: Partial<Record<AtmComponentId, { impactedOps: string; troubleshoot: string }>> = {
  card_reader: {
    impactedOps: 'Physical Card & PIN login disabled (Contactless NFC remains available).',
    troubleshoot: 'Inspect optical throat for jammed card or debris; clean EMV contact pins and run stepper self-test.',
  },
  nfc_reader: {
    impactedOps: 'Contactless NFC tap login disabled (physical EMV Card & PIN still operates).',
    troubleshoot: 'Verify 13.56 MHz antenna continuity and controller USB/RS-232 link.',
  },
  numeric_keypad: {
    impactedOps: 'All PIN authentication and PIN changes blocked (EPP zeroized for security).',
    troubleshoot: 'Check tamper-mesh battery voltage and re-inject encrypted master keys.',
  },
  cash_dispenser: {
    impactedOps: 'Cash Withdrawals disabled; Balance Enquiry, Deposit, and Transfers remain online.',
    troubleshoot: 'Clear bill diverter path, calibrate shutter servo limit switch, and test presenter rollers.',
  },
  cash_cassettes: {
    impactedOps: 'Cash Withdrawals disabled due to locked/unreadable vault cassette state.',
    troubleshoot: 'Re-seat locked currency cassettes in vault rail and verify cassette micro-switches.',
  },
  sensors: {
    impactedOps: 'Withdrawals and Cash Deposits blocked (cannot verify note thickness or counterfeit security).',
    troubleshoot: 'Clean UV/IR optical lenses along transport track and run sensor gain calibration.',
  },
  cash_deposit_slot: {
    impactedOps: 'Cash Deposits disabled; Withdrawals and Transfers unaffected.',
    troubleshoot: 'Inspect Bunch Note Acceptor intake rollers for staples/tape and reset shutter motor.',
  },
  receipt_printer: {
    impactedOps: 'Paper slip printing disabled; transactions succeed with digital QR receipt fallback.',
    troubleshoot: 'Replace 80mm thermal paper roll and clear guillotine cutter jam.',
  },
  internal_controller: {
    impactedOps: 'Complete terminal Out-of-Service; all banking transactions halted.',
    troubleshoot: 'Inspect industrial PC temperatures, SSD boot integrity, and HSM cryptographic bus.',
  },
  network_module: {
    impactedOps: 'All online banking operations blocked (cannot verify PIN or post ledger transactions).',
    troubleshoot: 'Check TLS VPN tunnel, primary Ethernet/4G failover antenna, and Spring Boot host ping.',
  },
};

function playAtmFeedbackChime(mode: AtmAnimationMode) {
  try {
    const AudioCtx =
      window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = mode === 'EMERGENCY_ALERT' ? 'sawtooth' : 'sine';
    const baseFreq =
      mode === 'EMERGENCY_ALERT'
        ? 660
        : mode === 'CASH_WITHDRAW'
          ? 523.25
          : mode === 'NFC_TAP'
            ? 880
            : 587.33;
    osc.frequency.setValueAtTime(baseFreq, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.25, ctx.currentTime + 0.12);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.26);
    setTimeout(() => ctx.close(), 400);
  } catch {
    // ignore audio restrictions
  }
}

function speakText(text: string, lang: AppLanguage) {
  try {
    if (!('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    const localeMap: Record<AppLanguage, string> = {
      en: 'en-US',
      hi: 'hi-IN',
      kn: 'kn-IN',
    };
    utter.lang = localeMap[lang] || 'en-US';
    utter.rate = 1.0;
    window.speechSynthesis.speak(utter);
  } catch {
    // ignore TTS unsupported
  }
}

export const Explore3DView: React.FC<Explore3DViewProps> = ({
  initialSelectedId,
  initialXrayMode = false,
  initialStartTour = false,
  atmStatus,
  onRefreshStatus,
  voiceGuidance = false,
  language = 'en',
}) => {
  const [selectedId, setSelectedId] = useState<AtmComponentId>(initialSelectedId || 'display_screen');
  const [explodedAmount, setExplodedAmount] = useState<number>(0);
  const [xrayMode, setXrayMode] = useState<boolean>(initialXrayMode);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('ANGLE');
  const [cameraNonce, setCameraNonce] = useState<number>(0);
  const [showLabels, setShowLabels] = useState<boolean>(true);
  const [hudExpanded, setHudExpanded] = useState<boolean>(true);
  const [animationMode, setAnimationMode] = useState<AtmAnimationMode>('IDLE');
  const [audioEnabled, setAudioEnabled] = useState<boolean>(false);
  const [sideTab, setSideTab] = useState<InspectorTab>('INSPECTOR');

  // Digital Twin live telemetry state
  const [twinData, setTwinData] = useState<DigitalTwinOverview | null>(null);
  const [twinBusyId, setTwinBusyId] = useState<string | null>(null);

  // Guided Tour state
  const [tourActive, setTourActive] = useState<boolean>(initialStartTour);
  const [tourAutoPlay, setTourAutoPlay] = useState<boolean>(initialStartTour);
  const [tourIndex, setTourIndex] = useState<number>(0);

  // Component Learning Mode progress tracker
  const [exploredIds, setExploredIds] = useState<AtmComponentId[]>(() => {
    try {
      const raw = localStorage.getItem(EXPLORED_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as AtmComponentId[];
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore storage failure
    }
    return ['display_screen'];
  });

  const fetchTwinOverview = useCallback(async () => {
    try {
      const res = await fetch('/api/twin/overview');
      if (res.ok) {
        const data = (await res.json()) as DigitalTwinOverview;
        setTwinData(data);
      }
    } catch {
      // ignore transient error
    }
  }, []);

  useEffect(() => {
    fetchTwinOverview();
  }, [fetchTwinOverview]);

  useEffect(() => {
    if (initialXrayMode) setXrayMode(true);
  }, [initialXrayMode]);

  useEffect(() => {
    if (initialStartTour) {
      setTourActive(true);
      setTourAutoPlay(true);
      setTourIndex(0);
    }
  }, [initialStartTour]);

  const markExplored = (id: AtmComponentId) => {
    setExploredIds((prev) => {
      if (prev.includes(id)) return prev;
      const next = [...prev, id];
      try {
        localStorage.setItem(EXPLORED_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const selectAndInspect = useCallback(
    (id: AtmComponentId) => {
      setSelectedId(id);
      markExplored(id);
      const spec = ATM_COMPONENT_MAP[id];
      setAnimationMode(spec.animationMode);
      if (spec.category === 'Internal Core' && !xrayMode && explodedAmount < 0.35) {
        setXrayMode(true);
      }
      if (audioEnabled) {
        playAtmFeedbackChime(spec.animationMode);
      }
      if (voiceGuidance) {
        speakText(`${spec.name}. ${spec.shortSummary} ${spec.purpose}`, language);
      }
    },
    [audioEnabled, explodedAmount, language, voiceGuidance, xrayMode]
  );

  useEffect(() => {
    if (initialSelectedId) {
      selectAndInspect(initialSelectedId);
    }
  }, [initialSelectedId]);

  useEffect(() => {
    if (!tourActive) return;
    const comp = ATM_COMPONENTS[tourIndex];
    if (comp) {
      selectAndInspect(comp.id);
    }
  }, [tourActive, tourIndex]);

  // Auto-advance guided tour when tourAutoPlay is enabled
  useEffect(() => {
    if (!tourActive || !tourAutoPlay) return;
    const timer = window.setInterval(() => {
      setTourIndex((i) => (i + 1) % ATM_COMPONENTS.length);
    }, 3800);
    return () => window.clearInterval(timer);
  }, [tourActive, tourAutoPlay]);

  const componentHealthMap = useMemo(() => {
    const map: Partial<Record<AtmComponentId, AtmComponentHealthStatus>> = {};
    const list = twinData?.components || atmStatus?.componentHealth || [];
    for (const c of list) {
      map[c.componentId] = c.status;
    }
    return map;
  }, [twinData, atmStatus]);

  const selectedSpec = ATM_COMPONENT_MAP[selectedId];
  const selectedTelemetry = twinData?.components.find((c) => c.componentId === selectedId);
  const progressPct = Math.round((exploredIds.length / ATM_COMPONENTS.length) * 100);

  const effectiveStatus: AtmComponentHealthStatus = useMemo(() => {
    if (atmStatus?.status === 'OFFLINE') return 'Offline';
    if (selectedTelemetry?.status) return selectedTelemetry.status;
    if (atmStatus?.status === 'MAINTENANCE' && selectedSpec.category === 'Internal Core') return 'Warning';
    return selectedSpec.status;
  }, [atmStatus, selectedSpec, selectedTelemetry]);

  const handleSetComponentStatus = async (componentId: AtmComponentId, status: AtmComponentHealthStatus) => {
    setTwinBusyId(componentId);
    try {
      const res = await fetch(`/api/twin/components/${encodeURIComponent(componentId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      if (res.ok) {
        await fetchTwinOverview();
        onRefreshStatus();
        setSelectedId(componentId);
        if (ATM_COMPONENT_MAP[componentId].category === 'Internal Core' && !xrayMode) {
          setXrayMode(true);
        }
      }
    } finally {
      setTwinBusyId(null);
    }
  };

  const handleRestoreAll = async () => {
    setTwinBusyId('ALL');
    try {
      const res = await fetch('/api/twin/restore-all', { method: 'POST' });
      if (res.ok) {
        await fetchTwinOverview();
        onRefreshStatus();
      }
    } finally {
      setTwinBusyId(null);
    }
  };

  const handlePreset = (preset: CameraPreset) => {
    setCameraPreset(preset);
    setCameraNonce((n) => n + 1);
    if (preset === 'EXPLODED') {
      setExplodedAmount(1);
    } else if (preset === 'INTERNAL') {
      setExplodedAmount(0.45);
      setXrayMode(true);
    } else if (preset === 'FRONT' || preset === 'BACK' || preset === 'ANGLE') {
      setExplodedAmount(0);
    }
  };

  const faultedCount = (twinData?.components || []).filter((c) => c.status !== 'Operational').length;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
      {/* LEFT / CENTER: Full-Viewport 3D ATM Stage + Collapsible Bottom Dock */}
      <div className="lg:col-span-8 relative rounded-xl border border-slate-800 bg-[#060b18] h-[680px] overflow-hidden">
        <AtmSceneCanvas
          selectedId={selectedId}
          highlightedIds={[selectedId]}
          animationMode={animationMode}
          explodedAmount={explodedAmount}
          xrayMode={xrayMode}
          componentHealthMap={componentHealthMap}
          cameraPreset={cameraPreset}
          cameraRequestNonce={cameraNonce}
          showLabels={showLabels}
          onSelectComponent={selectAndInspect}
        />

        {/* Minimal Top-Left Title & Interaction Hint */}
        <div className="pointer-events-none absolute top-4 left-4 z-10 max-w-sm">
          <p className="text-xs font-semibold text-sky-400">
            Interactive 3D ATM Digital Twin {xrayMode ? '· X-Ray Active' : ''}
          </p>
          <p className="text-[11px] text-slate-300 mt-0.5">
            Drag to rotate 360° · Scroll to zoom · Click any component to inspect
          </p>
        </div>

        {/* Simulated Fault Alert Banner inside Viewport only when a fault exists */}
        {faultedCount > 0 && (
          <div className="absolute top-4 right-4 z-10 flex items-center gap-2 px-3 py-1.5 rounded-lg bg-red-950/90 border border-red-500/70 text-xs text-red-100">
            <AlertTriangle className="w-3.5 h-3.5 text-red-400 shrink-0" />
            <span>{faultedCount} simulated fault(s) active</span>
          </div>
        )}

        {/* Collapsible Bottom Control Dock */}
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center max-w-[96%]">
          <button
            type="button"
            onClick={() => setHudExpanded((v) => !v)}
            className="flex items-center gap-1.5 px-3 py-1 rounded-t-lg bg-slate-900/95 border border-b-0 border-slate-700 text-[11px] font-medium text-slate-200 hover:text-white transition-colors"
          >
            {hudExpanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
            <span>{hudExpanded ? 'Hide Controls' : 'Show Controls'}</span>
          </button>

          {hudExpanded && (
            <div className="flex flex-wrap items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-slate-900/95 border border-slate-700/90 text-xs text-slate-200 shadow-2xl">
              {/* Exploded Slider */}
              <div className="flex items-center gap-2 pr-2 border-r border-slate-700">
                <Layers className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                <span className="text-[11px] font-medium whitespace-nowrap">Explode</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(explodedAmount * 100)}
                  onChange={(e) => setExplodedAmount(Number(e.target.value) / 100)}
                  aria-label="Exploded view separation"
                  className="w-16 accent-sky-400 cursor-pointer"
                />
                <span className="font-mono text-[11px] w-8 text-right tabular-nums">
                  {Math.round(explodedAmount * 100)}%
                </span>
              </div>

              {/* Camera Presets */}
              <div className="flex items-center gap-1 pr-2 border-r border-slate-700">
                {(
                  [
                    { id: 'FRONT', label: 'Front' },
                    { id: 'BACK', label: 'Back' },
                    { id: 'INTERNAL', label: 'Internal' },
                    { id: 'EXPLODED', label: 'Exploded' },
                    { id: 'ANGLE', label: 'Reset' },
                  ] as Array<{ id: CameraPreset; label: string }>
                ).map((cam) => (
                  <button
                    key={cam.id}
                    type="button"
                    onClick={() => handlePreset(cam.id)}
                    className={`px-2 py-1 rounded text-[11px] font-medium transition-colors whitespace-nowrap ${
                      cameraPreset === cam.id
                        ? 'bg-sky-500 text-slate-950 font-semibold'
                        : 'hover:bg-slate-800 text-slate-300'
                    }`}
                  >
                    {cam.id === 'ANGLE' ? (
                      <span className="inline-flex items-center gap-1">
                        <RotateCcw className="w-3 h-3" />
                        {cam.label}
                      </span>
                    ) : (
                      cam.label
                    )}
                  </button>
                ))}
              </div>

              {/* X-Ray Mode, Labels, Audio & Guided Tour */}
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setXrayMode((v) => !v)}
                  className={`flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium border transition-colors whitespace-nowrap ${
                    xrayMode
                      ? 'border-cyan-400 bg-cyan-950/90 text-cyan-200 font-semibold'
                      : 'border-slate-700 text-slate-300 hover:text-white'
                  }`}
                >
                  <Scan className="w-3 h-3" />
                  <span>X-Ray</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowLabels((v) => !v)}
                  className={`flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium border transition-colors whitespace-nowrap ${
                    showLabels
                      ? 'border-sky-500/60 bg-sky-950/70 text-sky-300'
                      : 'border-slate-700 text-slate-400 hover:text-white'
                  }`}
                >
                  <Tag className="w-3 h-3" />
                  <span>Labels</span>
                </button>

                <button
                  type="button"
                  onClick={() => setAudioEnabled((v) => !v)}
                  title="Toggle procedural ATM chime audio"
                  className={`p-1.5 rounded border transition-colors ${
                    audioEnabled
                      ? 'border-sky-500/60 bg-sky-950/70 text-sky-300'
                      : 'border-slate-700 text-slate-400 hover:text-white'
                  }`}
                >
                  {audioEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                </button>

                {!tourActive ? (
                  <button
                    type="button"
                    onClick={() => {
                      setTourActive(true);
                      setTourAutoPlay(true);
                      setTourIndex(0);
                    }}
                    className="flex items-center gap-1 px-2.5 py-1 rounded bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-semibold whitespace-nowrap transition-colors"
                  >
                    <Eye className="w-3 h-3" />
                    <span>Guided Tour</span>
                  </button>
                ) : (
                  <div className="flex items-center gap-1 bg-slate-800 rounded px-1.5 py-0.5">
                    <button
                      type="button"
                      onClick={() => setTourAutoPlay((v) => !v)}
                      className="p-0.5 text-sky-300 hover:text-white"
                      aria-label={tourAutoPlay ? 'Pause auto tour' : 'Resume auto tour'}
                    >
                      {tourAutoPlay ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setTourAutoPlay(false);
                        setTourIndex((i) => (i - 1 + ATM_COMPONENTS.length) % ATM_COMPONENTS.length);
                      }}
                      className="p-0.5 hover:text-sky-400"
                      aria-label="Previous component"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    <span className="font-mono text-[11px] px-1">
                      {tourIndex + 1}/{ATM_COMPONENTS.length}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setTourAutoPlay(false);
                        setTourIndex((i) => (i + 1) % ATM_COMPONENTS.length);
                      }}
                      className="p-0.5 hover:text-sky-400"
                      aria-label="Next component"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setTourActive(false);
                        setTourAutoPlay(false);
                      }}
                      className="ml-1 text-[10px] text-slate-300 hover:text-white px-1"
                    >
                      Exit
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* RIGHT: Component Inspector, Digital Twin Telemetry & Maintenance Simulator */}
      <div className="lg:col-span-4 flex flex-col gap-3 h-[680px]">
        {/* Learning Progress + Mode Switcher */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shrink-0 space-y-3">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold">Exploration Progress</span>
            <span className="font-mono font-semibold text-sky-700 dark:text-sky-400 tabular-nums">
              {exploredIds.length} / {ATM_COMPONENTS.length} ({progressPct}%)
            </span>
          </div>
          <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-sky-600 dark:bg-sky-400 transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>

          <div className="grid grid-cols-3 gap-1.5 pt-1">
            {(
              [
                { id: 'INSPECTOR', label: 'Inspector', icon: Cpu },
                { id: 'DIGITAL_TWIN', label: 'Digital Twin', icon: Activity },
                { id: 'MAINTENANCE', label: 'Maintenance', icon: Wrench },
              ] as Array<{ id: InspectorTab; label: string; icon: React.ComponentType<{ className?: string }> }>
            ).map((t) => {
              const Icon = t.icon;
              const active = sideTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSideTab(t.id)}
                  className={`flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg text-[11px] font-semibold border transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-sky-700 text-white border-sky-700'
                      : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-sky-500'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Tab 1: Component Inspector */}
        {sideTab === 'INSPECTOR' && (
          <div className="flex-1 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <select
              value={selectedId}
              onChange={(e) => selectAndInspect(e.target.value as AtmComponentId)}
              aria-label="Select ATM component"
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-medium"
            >
              {ATM_COMPONENTS.map((c, idx) => (
                <option key={c.id} value={c.id}>
                  {idx + 1}. {c.name} ({componentHealthMap[c.id] || c.status}) {exploredIds.includes(c.id) ? '✓' : ''}
                </option>
              ))}
            </select>

            <div className="flex items-start justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3.5">
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {selectedSpec.category} ·{' '}
                  <span
                    className={
                      effectiveStatus === 'Operational'
                        ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                        : effectiveStatus === 'Warning'
                          ? 'text-amber-600 dark:text-amber-400 font-semibold'
                          : 'text-red-600 dark:text-red-400 font-semibold'
                    }
                  >
                    {effectiveStatus}
                  </span>
                </p>
                <h3 className="text-lg font-bold mt-0.5">{selectedSpec.name}</h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setAnimationMode(selectedSpec.animationMode);
                  if (audioEnabled) playAtmFeedbackChime(selectedSpec.animationMode);
                  if (voiceGuidance) speakText(`${selectedSpec.name}. ${selectedSpec.workingPrinciple}`, language);
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold shrink-0 transition-colors"
              >
                <Play className="w-3.5 h-3.5" />
                <span>Animate</span>
              </button>
            </div>

            {selectedTelemetry && (
              <div className="grid grid-cols-3 gap-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-2.5 text-[11px]">
                <div>
                  <span className="text-slate-500 dark:text-slate-400 block">Sim Temp</span>
                  <span className="font-mono font-semibold">{selectedTelemetry.temperatureC}°C</span>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400 block">Sim Bus</span>
                  <span className="font-mono font-semibold">{selectedTelemetry.voltageV}V</span>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400 block">Latency</span>
                  <span className="font-mono font-semibold">{selectedTelemetry.latencyMs}ms</span>
                </div>
              </div>
            )}

            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{selectedSpec.shortSummary}</p>

            <div className="space-y-3 text-xs leading-relaxed">
              <InfoSection label="Purpose" body={selectedSpec.purpose} />
              <InfoSection label="Working Principle" body={selectedSpec.workingPrinciple} />

              <div>
                <p className="font-semibold text-slate-900 dark:text-slate-100 mb-1">System Connection</p>
                <div className="flex flex-wrap gap-1.5">
                  {selectedSpec.systemConnection.map((connName) => {
                    const target = ATM_COMPONENTS.find((c) => c.name.startsWith(connName.split(' (')[0]));
                    return (
                      <button
                        key={connName}
                        type="button"
                        onClick={() => target && selectAndInspect(target.id)}
                        className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:border-sky-500 text-[11px] font-medium transition-colors"
                      >
                        {connName}
                      </button>
                    );
                  })}
                </div>
              </div>

              <InfoSection label="Importance to the ATM" body={selectedSpec.importance} />

              <div className="rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30 p-3">
                <div className="flex items-center gap-1.5 font-semibold text-amber-800 dark:text-amber-300 mb-1">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  <span>Impact if Component Fails</span>
                </div>
                <p className="text-amber-900/90 dark:text-amber-200/90">{selectedSpec.impactIfFailed}</p>
              </div>

              <InfoSection label="Real-World Example" body={selectedSpec.realWorldExample} />

              <div>
                <p className="font-semibold text-slate-900 dark:text-slate-100 mb-1">Common Failure Conditions</p>
                <ul className="list-disc pl-4 space-y-0.5 text-slate-600 dark:text-slate-400">
                  {selectedSpec.commonFailures.map((f) => (
                    <li key={f}>{f}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        )}

        {/* Tab 2: ATM Digital Twin Telemetry */}
        {sideTab === 'DIGITAL_TWIN' && (
          <div className="flex-1 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <div className="rounded-lg border border-sky-200 dark:border-sky-900/70 bg-sky-50/70 dark:bg-sky-950/30 p-3 text-[11px] text-sky-900 dark:text-sky-200">
              <p className="font-semibold">Simulated Digital Twin Sensor Telemetry</p>
              <p className="mt-0.5 opacity-90">
                All temperature, power, voltage, and latency figures below are simulated educational metrics, not live banking hardware sensors.
              </p>
            </div>

            {twinData && (
              <>
                <div className="grid grid-cols-2 gap-2.5 text-xs">
                  <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3">
                    <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                      <Thermometer className="w-3.5 h-3.5 text-amber-500" />
                      <span>Cabinet Temp</span>
                    </div>
                    <p className="font-mono font-bold text-base mt-1">{twinData.ambientTempC}°C</p>
                  </div>
                  <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3">
                    <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                      <Zap className="w-3.5 h-3.5 text-emerald-500" />
                      <span>Mains Power</span>
                    </div>
                    <p className="font-mono font-bold text-base mt-1">{twinData.mainsVoltageV}V AC</p>
                  </div>
                  <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3">
                    <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                      <Wifi className="w-3.5 h-3.5 text-sky-500" />
                      <span>TLS Link</span>
                    </div>
                    <p className="font-mono font-bold text-base mt-1">{twinData.networkSignalPct}%</p>
                  </div>
                  <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3">
                    <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                      <span>Sim Uptime</span>
                    </div>
                    <p className="font-mono font-bold text-base mt-1">{twinData.uptimePercent}%</p>
                  </div>
                </div>

                <div className="space-y-1.5">
                  {twinData.components.map((c) => {
                    const spec = ATM_COMPONENT_MAP[c.componentId];
                    return (
                      <button
                        key={c.componentId}
                        type="button"
                        onClick={() => selectAndInspect(c.componentId)}
                        className={`w-full text-left flex items-center justify-between gap-2 px-3 py-2 rounded-lg border text-xs transition-colors ${
                          selectedId === c.componentId
                            ? 'border-sky-500 bg-sky-50 dark:bg-sky-950/30'
                            : 'border-slate-200 dark:border-slate-800 hover:border-sky-400'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="font-medium truncate">{spec?.name || c.componentId}</p>
                          <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                            {c.temperatureC}°C · {c.voltageV}V · {c.latencyMs}ms
                          </p>
                        </div>
                        <span
                          className={`text-[11px] font-semibold shrink-0 ${
                            c.status === 'Operational'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : c.status === 'Warning'
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-red-600 dark:text-red-400'
                          }`}
                        >
                          {c.status}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        )}

        {/* Tab 3: ATM Maintenance & Fault Simulator */}
        {sideTab === 'MAINTENANCE' && (
          <div className="flex-1 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold">ATM Maintenance Simulator</h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Simulate component failures and test live banking impact.
                </p>
              </div>
              <button
                type="button"
                disabled={twinBusyId === 'ALL'}
                onClick={handleRestoreAll}
                className="px-2.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-semibold whitespace-nowrap transition-colors"
              >
                Restore All
              </button>
            </div>

            {IMPACT_RULES[selectedId] && (
              <div className="rounded-lg border border-amber-200 dark:border-amber-900/70 bg-amber-50/70 dark:bg-amber-950/30 p-3 text-xs space-y-1">
                <p className="font-semibold text-amber-900 dark:text-amber-200">
                  Troubleshooting Guide · {selectedSpec.name}
                </p>
                <p className="text-amber-800 dark:text-amber-300/90">
                  <span className="font-medium">Operation Impact:</span> {IMPACT_RULES[selectedId]!.impactedOps}
                </p>
                <p className="text-amber-800 dark:text-amber-300/90">
                  <span className="font-medium">Technician Action:</span> {IMPACT_RULES[selectedId]!.troubleshoot}
                </p>
              </div>
            )}

            <div className="space-y-2">
              {(twinData?.components || []).map((comp) => {
                const spec = ATM_COMPONENT_MAP[comp.componentId];
                const busy = twinBusyId === comp.componentId;
                return (
                  <div
                    key={comp.componentId}
                    className="rounded-lg border border-slate-200 dark:border-slate-800 p-2.5 space-y-2 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => selectAndInspect(comp.componentId)}
                        className="font-semibold text-left hover:text-sky-500 truncate"
                      >
                        {spec?.name || comp.componentId}
                      </button>
                      {comp.faultCode && (
                        <span className="font-mono text-[10px] text-red-600 dark:text-red-400">{comp.faultCode}</span>
                      )}
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(['Operational', 'Warning', 'Offline'] as AtmComponentHealthStatus[]).map((st) => (
                        <button
                          key={st}
                          type="button"
                          disabled={busy}
                          onClick={() => handleSetComponentStatus(comp.componentId, st)}
                          className={`py-1 rounded text-[11px] font-medium border transition-colors ${
                            comp.status === st
                              ? st === 'Operational'
                                ? 'bg-emerald-700 text-white border-emerald-700'
                                : st === 'Warning'
                                  ? 'bg-amber-600 text-white border-amber-600'
                                  : 'bg-red-700 text-white border-red-700'
                              : 'border-slate-200 dark:border-slate-800 hover:border-sky-500 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {st}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

const InfoSection: React.FC<{ label: string; body: string }> = ({ label, body }) => (
  <div>
    <p className="font-semibold text-slate-900 dark:text-slate-100 mb-0.5">{label}</p>
    <p className="text-slate-600 dark:text-slate-400">{body}</p>
  </div>
);
