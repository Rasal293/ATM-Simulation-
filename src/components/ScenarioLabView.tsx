import React, { useEffect, useState } from 'react';
import { Activity, Play, Sliders, Trash2 } from 'lucide-react';
import { RealtimeWsEvent, SimulationLabParams, SimulationLabRun } from '../types/atm';

interface ScenarioLabViewProps {
  lastEvent: RealtimeWsEvent | null;
}

export const ScenarioLabView: React.FC<ScenarioLabViewProps> = ({ lastEvent }) => {
  const [runs, setRuns] = useState<SimulationLabRun[]>([]);
  const [params, setParams] = useState<SimulationLabParams>({
    label: 'Festival Cash Rush Stress Test',
    txBurstCount: 160,
    networkLatencyMs: 95,
    failureRatePct: 6,
    initialVaultCash: 75000,
    dailyWithdrawalLimit: 2500,
    withdrawalRatioPct: 82,
  });
  const [selectedRunRef, setSelectedRunRef] = useState<string | null>(null);
  const [replayIdx, setReplayIdx] = useState<number>(0);
  const [busy, setBusy] = useState(false);

  const loadRuns = async () => {
    try {
      const res = await fetch('/api/lab/runs');
      if (res.ok) {
        const data = await res.json();
        const list = (data.runs || []) as SimulationLabRun[];
        setRuns(list);
        if (list.length > 0 && !selectedRunRef) {
          setSelectedRunRef(list[0].runRef);
          setReplayIdx(Math.max(0, list[0].timeline.length - 1));
        }
      }
    } catch {
      // ignore transient error
    }
  };

  useEffect(() => {
    loadRuns();
  }, []);

  useEffect(() => {
    if (lastEvent?.type === 'SIMULATION_COMPLETED') {
      loadRuns();
    }
  }, [lastEvent]);

  const handleRunSimulation = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch('/api/lab/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
      });
      if (res.ok) {
        const data = await res.json();
        const list = (data.runs || []) as SimulationLabRun[];
        setRuns(list);
        setSelectedRunRef(data.runRef);
        const created = list.find((r) => r.runRef === data.runRef);
        if (created) setReplayIdx(Math.max(0, created.timeline.length - 1));
      }
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (runRef: string) => {
    const res = await fetch(`/api/lab/runs/${encodeURIComponent(runRef)}`, { method: 'DELETE' });
    if (res.ok) {
      const data = await res.json();
      setRuns(data.runs || []);
    }
  };

  const activeRun = runs.find((r) => r.runRef === selectedRunRef) || runs[0] || null;
  const maxVault = activeRun
    ? Math.max(activeRun.params.initialVaultCash, ...activeRun.timeline.map((t) => t.vaultRemaining), 1)
    : 100000;
  const activeStepPoint = activeRun?.timeline[Math.min(replayIdx, Math.max(0, activeRun.timeline.length - 1))] || null;

  return (
    <div className="space-y-6 nexus-page-enter">
      <section className="nexus-glass rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1 max-w-2xl">
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-cyan-600 dark:text-cyan-400">
            <Sliders className="w-4 h-4" />
            <span>Banking Scenario Simulation Lab</span>
          </div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            Configurable ATM Throughput, Vault Depletion & Fault Lab
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Configure hypothetical burst volumes, latency, fault percentages, and vault cash levels to compare quantitative ATM behavior side by side.
          </p>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Simulation Parameter Controls */}
        <form onSubmit={handleRunSimulation} className="lg:col-span-5 nexus-glass rounded-2xl p-5 space-y-3.5 text-xs">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">Configure Simulation Run</h2>

          <div>
            <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">Scenario Label</label>
            <input
              type="text"
              value={params.label}
              onChange={(e) => setParams({ ...params, label: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                Tx Burst Count ({params.txBurstCount})
              </label>
              <input
                type="range"
                min={20}
                max={400}
                step={10}
                value={params.txBurstCount}
                onChange={(e) => setParams({ ...params, txBurstCount: Number(e.target.value) })}
                className="w-full accent-cyan-500"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                Network Latency ({params.networkLatencyMs} ms)
              </label>
              <input
                type="range"
                min={10}
                max={450}
                step={5}
                value={params.networkLatencyMs}
                onChange={(e) => setParams({ ...params, networkLatencyMs: Number(e.target.value) })}
                className="w-full accent-cyan-500"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                Fault Rate ({params.failureRatePct}%)
              </label>
              <input
                type="range"
                min={0}
                max={30}
                step={1}
                value={params.failureRatePct}
                onChange={(e) => setParams({ ...params, failureRatePct: Number(e.target.value) })}
                className="w-full accent-cyan-500"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                Withdrawal Share ({params.withdrawalRatioPct}%)
              </label>
              <input
                type="range"
                min={10}
                max={100}
                step={5}
                value={params.withdrawalRatioPct}
                onChange={(e) => setParams({ ...params, withdrawalRatioPct: Number(e.target.value) })}
                className="w-full accent-cyan-500"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">Initial Vault (₹)</label>
              <input
                type="number"
                min={5000}
                max={500000}
                step={5000}
                value={params.initialVaultCash}
                onChange={(e) => setParams({ ...params, initialVaultCash: Number(e.target.value) })}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">Daily Limit (₹)</label>
              <input
                type="number"
                min={500}
                max={25000}
                step={500}
                value={params.dailyWithdrawalLimit}
                onChange={(e) => setParams({ ...params, dailyWithdrawalLimit: Number(e.target.value) })}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={busy}
            className="nexus-glow-btn w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-600 text-white font-semibold cursor-pointer"
          >
            <Play className="w-4 h-4" />
            <span>{busy ? 'Executing Simulation...' : 'Execute Stress Simulation'}</span>
          </button>
        </form>

        {/* Right: Depletion Curve & Timeline Replay Scrubber */}
        <div className="lg:col-span-7 nexus-glass rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Activity className="w-4 h-4 text-cyan-500" />
                <span>{activeRun ? activeRun.params.label : 'Vault Depletion & Throughput Curve'}</span>
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Inspect cassette depletion progression across simulated transactions.
              </p>
            </div>
            {activeRun && (
              <span className="font-mono text-xs text-cyan-700 dark:text-cyan-400">
                {activeRun.metrics.tps} TPS · P95 {activeRun.metrics.p95LatencyMs} ms
              </span>
            )}
          </div>

          {activeRun ? (
            <>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-950 p-3">
                <svg viewBox="0 0 600 180" className="w-full h-44">
                  <polyline
                    fill="none"
                    stroke="#06b6d4"
                    strokeWidth={2.5}
                    points={activeRun.timeline
                      .map((pt, idx) => {
                        const x = (idx / Math.max(1, activeRun.timeline.length - 1)) * 560 + 20;
                        const y = 160 - (pt.vaultRemaining / maxVault) * 135;
                        return `${x},${y}`;
                      })
                      .join(' ')}
                  />
                  {activeRun.timeline.map((pt, idx) => {
                    const x = (idx / Math.max(1, activeRun.timeline.length - 1)) * 560 + 20;
                    const y = 160 - (pt.vaultRemaining / maxVault) * 135;
                    const isFocused = idx === replayIdx;
                    return (
                      <circle
                        key={pt.step}
                        cx={x}
                        cy={y}
                        r={isFocused ? 5.5 : 3}
                        fill={isFocused ? '#f59e0b' : '#38bdf8'}
                        onClick={() => setReplayIdx(idx)}
                        className="cursor-pointer"
                      />
                    );
                  })}
                </svg>
              </div>

              <div className="space-y-1.5 text-xs">
                <div className="flex items-center justify-between font-mono text-[11px] text-slate-500">
                  <span>Timeline Replay Scrubber</span>
                  <span>
                    Tx #{activeStepPoint?.step ?? 0} · Vault ₹
                    {(activeStepPoint?.vaultRemaining ?? 0).toLocaleString('en-US')} · Ok {activeStepPoint?.cumulativeSuccess ?? 0} / Rejected{' '}
                    {activeStepPoint?.cumulativeRejected ?? 0}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={Math.max(0, activeRun.timeline.length - 1)}
                  value={replayIdx}
                  onChange={(e) => setReplayIdx(Number(e.target.value))}
                  className="w-full accent-amber-500"
                />
              </div>
            </>
          ) : (
            <p className="py-12 text-center text-xs text-slate-500">Run a simulation to visualize results.</p>
          )}
        </div>
      </div>

      {/* Side-by-Side Scenario Comparison Table */}
      <section className="nexus-glass rounded-2xl p-5 space-y-3">
        <h2 className="text-sm font-bold text-slate-900 dark:text-white">
          Multi-Run Scenario Comparison Matrix
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                <th className="py-2 pr-2 font-medium">Scenario</th>
                <th className="py-2 px-2 font-medium">Burst</th>
                <th className="py-2 px-2 font-medium">TPS</th>
                <th className="py-2 px-2 font-medium">P95 Latency</th>
                <th className="py-2 px-2 font-medium">Fulfillment</th>
                <th className="py-2 px-2 font-medium">Final Vault</th>
                <th className="py-2 px-2 font-medium">Anomalies</th>
                <th className="py-2 pl-2 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/80">
              {runs.map((r) => (
                <tr
                  key={r.runRef}
                  onClick={() => {
                    setSelectedRunRef(r.runRef);
                    setReplayIdx(Math.max(0, r.timeline.length - 1));
                  }}
                  className={`cursor-pointer ${
                    activeRun?.runRef === r.runRef ? 'bg-cyan-500/10' : 'hover:bg-slate-100/70 dark:hover:bg-slate-900/50'
                  }`}
                >
                  <td className="py-2.5 pr-2 font-semibold text-slate-900 dark:text-white">{r.params.label}</td>
                  <td className="py-2.5 px-2 font-mono tabular-nums">{r.params.txBurstCount}</td>
                  <td className="py-2.5 px-2 font-mono tabular-nums text-cyan-600 dark:text-cyan-400">{r.metrics.tps}</td>
                  <td className="py-2.5 px-2 font-mono tabular-nums">{r.metrics.p95LatencyMs} ms</td>
                  <td className="py-2.5 px-2 font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                    {r.metrics.fulfillmentPct}%
                  </td>
                  <td className="py-2.5 px-2 font-mono tabular-nums">
                    ₹{r.metrics.finalVaultCash.toLocaleString('en-US')}
                  </td>
                  <td className="py-2.5 px-2 font-mono tabular-nums text-amber-600 dark:text-amber-400">
                    {r.metrics.anomaliesDetected}
                  </td>
                  <td className="py-2.5 pl-2 text-right">
                    {r.runRef !== 'LAB-BASELINE-01' && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDelete(r.runRef);
                        }}
                        className="text-slate-400 hover:text-rose-500 cursor-pointer"
                        aria-label={`Delete ${r.params.label}`}
                      >
                        <Trash2 className="w-3.5 h-3.5 inline" />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
