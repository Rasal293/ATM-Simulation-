import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Banknote,
  BarChart3,
  Lock,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { AnalyticsOverviewResponse, CashCassetteInventory, SecurityOverviewResponse } from '../types/atm';

interface SecurityAnalyticsViewProps {
  onInventoryUpdated: () => void;
}

export const SecurityAnalyticsView: React.FC<SecurityAnalyticsViewProps> = ({ onInventoryUpdated }) => {
  const [security, setSecurity] = useState<SecurityOverviewResponse | null>(null);
  const [analytics, setAnalytics] = useState<AnalyticsOverviewResponse | null>(null);
  const [severityFilter, setSeverityFilter] = useState<string>('ALL');
  const [busyCassette, setBusyCassette] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const loadData = useCallback(async (sev = severityFilter) => {
    setLoading(true);
    try {
      const [secRes, anaRes] = await Promise.all([
        fetch(`/api/security/overview?severity=${encodeURIComponent(sev)}`),
        fetch('/api/analytics/overview'),
      ]);
      if (secRes.ok) setSecurity((await secRes.json()) as SecurityOverviewResponse);
      if (anaRes.ok) setAnalytics((await anaRes.json()) as AnalyticsOverviewResponse);
    } finally {
      setLoading(false);
    }
  }, [severityFilter]);

  useEffect(() => {
    loadData(severityFilter);
  }, [loadData, severityFilter]);

  const handleRevokeSession = async (sessionId: string) => {
    const res = await fetch(`/api/security/sessions/${encodeURIComponent(sessionId)}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      setStatusMsg(`Terminated ATM session ${sessionId}.`);
      await loadData(severityFilter);
    }
  };

  const handleUpdateCassette = async (cassettes: CashCassetteInventory[], denom: number, delta: number) => {
    setBusyCassette(true);
    try {
      const updated = cassettes.map((c) =>
        c.denomination === denom
          ? { denomination: c.denomination, noteCount: Math.max(0, Math.min(c.capacity, c.noteCount + delta)) }
          : { denomination: c.denomination, noteCount: c.noteCount }
      );
      const res = await fetch('/api/twin/cassettes', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cassettes: updated }),
      });
      if (res.ok) {
        setStatusMsg(`Updated ₹${denom} cassette inventory.`);
        await loadData(severityFilter);
        onInventoryUpdated();
      }
    } finally {
      setBusyCassette(false);
    }
  };

  const maxDailyVal = Math.max(
    100,
    ...(analytics?.dailySeries || []).flatMap((d) => [d.withdrawals, d.deposits, d.transfers])
  );

  return (
    <div className="space-y-6">
      {/* Header + Refresh */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold">Live Analytics, Cash Cassettes & Security Monitoring</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Simulated security audit stream and real-time SQL ledger aggregations (educational simulation environment).
          </p>
        </div>
        <button
          type="button"
          onClick={() => loadData(severityFilter)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-sky-500 text-xs font-medium"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh Telemetry</span>
        </button>
      </div>

      {statusMsg && (
        <div className="rounded-lg border border-sky-300 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/40 px-4 py-2.5 text-xs text-sky-900 dark:text-sky-200">
          {statusMsg}
        </div>
      )}

      {/* Top KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          label="Total Ledger Transactions"
          value={String(analytics?.totals.totalTransactions ?? 0)}
          sub={`${analytics?.totals.successRatePct ?? 100}% Success Rate`}
          icon={BarChart3}
        />
        <KpiCard
          label="Total Cash Withdrawn"
          value={`₹${(analytics?.totals.totalWithdrawn ?? 0).toLocaleString('en-US')}`}
          sub={`Avg ticket ₹${(analytics?.totals.averageTicket ?? 0).toFixed(0)}`}
          icon={Banknote}
        />
        <KpiCard
          label="Total Cash Deposited"
          value={`₹${(analytics?.totals.totalDeposited ?? 0).toLocaleString('en-US')}`}
          sub={`Transfers ₹${(analytics?.totals.totalTransferred ?? 0).toLocaleString('en-US')}`}
          icon={Activity}
        />
        <KpiCard
          label="Security Alerts & Locks"
          value={String(security?.summary.anomalyAlerts ?? 0)}
          sub={`${security?.summary.failedLogins24h ?? 0} failed PINs · ${security?.summary.lockedAccounts ?? 0} locked`}
          icon={ShieldAlert}
        />
      </div>

      {/* Analytics Charts & Cash Availability Simulator */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Interactive Cash Flow SVG Chart */}
        <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold">Cash Flow Breakdown (Withdrawals vs Deposits vs Transfers)</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">Aggregated from live database transactions</p>
            </div>
            <div className="flex items-center gap-3 text-[11px]">
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-sm bg-sky-500 inline-block" /> Withdraw
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500 inline-block" /> Deposit
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-sm bg-indigo-500 inline-block" /> Transfer
              </span>
            </div>
          </div>

          <div className="w-full overflow-x-auto">
            <svg viewBox="0 0 560 210" className="w-full h-52">
              {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
                const y = 175 - frac * 145;
                return (
                  <g key={frac}>
                    <line x1={48} y1={y} x2={545} y2={y} stroke="currentColor" className="text-slate-200 dark:text-slate-800" strokeWidth={1} />
                    <text x={42} y={y + 3} textAnchor="end" className="fill-slate-400 text-[9px] font-mono">
                      ₹{Math.round(maxDailyVal * frac)}
                    </text>
                  </g>
                );
              })}

              {(analytics?.dailySeries || []).map((d, idx, arr) => {
                const slotWidth = 490 / Math.max(1, arr.length);
                const xBase = 55 + idx * slotWidth;
                const barW = Math.min(18, slotWidth * 0.24);
                const hW = (d.withdrawals / maxDailyVal) * 145;
                const hD = (d.deposits / maxDailyVal) * 145;
                const hT = (d.transfers / maxDailyVal) * 145;
                return (
                  <g key={d.day}>
                    <rect x={xBase} y={175 - hW} width={barW} height={Math.max(2, hW)} rx={2} fill="#0ea5e9">
                      <title>{`${d.day} Withdrawals: ₹${d.withdrawals}`}</title>
                    </rect>
                    <rect x={xBase + barW + 3} y={175 - hD} width={barW} height={Math.max(2, hD)} rx={2} fill="#10b981">
                      <title>{`${d.day} Deposits: ₹${d.deposits}`}</title>
                    </rect>
                    <rect x={xBase + (barW + 3) * 2} y={175 - hT} width={barW} height={Math.max(2, hT)} rx={2} fill="#6366f1">
                      <title>{`${d.day} Transfers: ₹${d.transfers}`}</title>
                    </rect>
                    <text x={xBase + barW * 1.5} y={194} textAnchor="middle" className="fill-slate-500 text-[9px] font-mono">
                      {d.day.slice(5)}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          {/* Operation Mix Bars */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-2 border-t border-slate-200 dark:border-slate-800 text-xs">
            {(analytics?.byType || []).map((item) => (
              <div key={item.type} className="rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">{item.type.replace('_', ' ')}</p>
                <p className="font-mono font-semibold mt-0.5">
                  {item.count} ops · ₹{item.volume.toLocaleString('en-US')}
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* Cash Availability Simulator */}
        <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div>
            <h3 className="text-sm font-semibold">Cash Availability Simulator (Cassettes)</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Simulate emptying or restocking individual bill cassettes to observe how ATM withdrawal dispensing adapts.
            </p>
          </div>

          <div className="space-y-3">
            {(analytics?.cassettes || []).map((cass) => {
              const pct = Math.round((cass.noteCount / Math.max(1, cass.capacity)) * 100);
              const value = cass.denomination * cass.noteCount;
              return (
                <div
                  key={cass.denomination}
                  className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 space-y-2"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono font-bold">
                      ₹{cass.denomination} Cassette · {cass.noteCount}/{cass.capacity} notes
                    </span>
                    <span className="font-mono text-sky-700 dark:text-sky-400 font-semibold">
                      ₹{value.toLocaleString('en-US')}
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full transition-all ${
                        pct < 15 ? 'bg-red-500' : pct < 35 ? 'bg-amber-500' : 'bg-emerald-500'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <button
                      type="button"
                      disabled={busyCassette}
                      onClick={() => handleUpdateCassette(analytics!.cassettes, cass.denomination, -cass.noteCount)}
                      className="px-2 py-1 rounded border border-red-300 dark:border-red-900 text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/40"
                    >
                      Empty Cassette
                    </button>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={busyCassette}
                        onClick={() => handleUpdateCassette(analytics!.cassettes, cass.denomination, -50)}
                        className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 hover:border-sky-500"
                      >
                        -50
                      </button>
                      <button
                        type="button"
                        disabled={busyCassette}
                        onClick={() => handleUpdateCassette(analytics!.cassettes, cass.denomination, 100)}
                        className="px-2 py-1 rounded bg-sky-700 hover:bg-sky-800 text-white font-medium"
                      >
                        +100 Notes
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Security Monitoring: Active Sessions + Security Event Log */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Active Sessions Monitor */}
        <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold inline-flex items-center gap-1.5">
              <Lock className="w-4 h-4 text-sky-600 dark:text-sky-400" />
              <span>Active ATM Sessions ({security?.sessions.length ?? 0})</span>
            </h3>
          </div>

          {!security || security.sessions.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-6 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-lg">
              No active customer sessions currently open.
            </p>
          ) : (
            <div className="space-y-2">
              {security.sessions.map((s) => (
                <div
                  key={s.sessionId}
                  className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-semibold truncate">{s.holderName}</p>
                    <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                      {s.maskedAccount} · {s.authMethod}
                    </p>
                    <p className="font-mono text-[10px] text-slate-400">ID: {s.sessionId}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRevokeSession(s.sessionId)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-red-700 hover:bg-red-800 text-white text-[11px] font-medium shrink-0"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Revoke</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Security Event History */}
        <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold inline-flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span>Security Event Stream (Simulated Audit Log)</span>
            </h3>
            <select
              value={severityFilter}
              onChange={(e) => setSeverityFilter(e.target.value)}
              aria-label="Filter security events by severity"
              className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
            >
              <option value="ALL">All Severities</option>
              <option value="CRITICAL">Critical</option>
              <option value="WARNING">Warning</option>
              <option value="INFO">Info</option>
            </select>
          </div>

          <div className="overflow-x-auto max-h-72 overflow-y-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <th className="py-2 pr-2 font-medium">Severity</th>
                  <th className="py-2 px-2 font-medium">Event</th>
                  <th className="py-2 px-2 font-medium">Description</th>
                  <th className="py-2 pl-2 font-medium text-right">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {(security?.events || []).map((ev) => (
                  <tr key={ev.id}>
                    <td className="py-2 pr-2 font-mono font-semibold whitespace-nowrap">
                      <span
                        className={
                          ev.severity === 'CRITICAL'
                            ? 'text-red-600 dark:text-red-400'
                            : ev.severity === 'WARNING'
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-emerald-600 dark:text-emerald-400'
                        }
                      >
                        {ev.severity}
                      </span>
                    </td>
                    <td className="py-2 px-2 font-mono text-[11px] whitespace-nowrap">{ev.eventType}</td>
                    <td className="py-2 px-2 text-slate-600 dark:text-slate-300">
                      {ev.description}
                      {ev.cardMasked ? ` (${ev.cardMasked})` : ''}
                    </td>
                    <td className="py-2 pl-2 text-right font-mono text-[11px] text-slate-400 whitespace-nowrap">
                      {ev.createdAt}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};

const KpiCard: React.FC<{
  label: string;
  value: string;
  sub: string;
  icon: React.ComponentType<{ className?: string }>;
}> = ({ label, value, sub, icon: Icon }) => (
  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
    <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
      <span>{label}</span>
      <Icon className="w-4 h-4 text-sky-600 dark:text-sky-400" />
    </div>
    <p className="text-xl font-bold font-mono tabular-nums mt-1">{value}</p>
    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{sub}</p>
  </div>
);
