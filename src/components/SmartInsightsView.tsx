import React, { useEffect, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  Download,
  FileSpreadsheet,
  Lightbulb,
  PieChart,
  RefreshCw,
  TrendingUp,
} from 'lucide-react';
import { InsightsOverviewResponse } from '../types/atm';

export const SmartInsightsView: React.FC = () => {
  const [data, setData] = useState<InsightsOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const loadInsights = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/insights/overview');
      if (res.ok) {
        setData((await res.json()) as InsightsOverviewResponse);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadInsights();
  }, []);

  const downloadFile = (content: string, filename: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleDownloadCsv = () => {
    if (!data) return;
    const header = 'TxRef,Type,Amount,BalanceAfter,Status,Description,Timestamp';
    const rows = data.recentTransactions.map((tx) =>
      [
        tx.txRef,
        tx.type,
        tx.amount.toFixed(2),
        tx.balanceAfter.toFixed(2),
        tx.status,
        `"${tx.description.replace(/"/g, '""')}"`,
        tx.createdAt,
      ].join(',')
    );
    downloadFile([header, ...rows].join('\n'), `atm-nexus-insights-${Date.now()}.csv`, 'text/csv;charset=utf-8');
  };

  const handleDownloadJson = () => {
    if (!data) return;
    downloadFile(JSON.stringify(data, null, 2), `atm-nexus-insights-${Date.now()}.json`, 'application/json');
  };

  const handleDownloadSummaryTxt = () => {
    if (!data) return;
    const lines = [
      'ATM NEXUS X — SMART TRANSACTION INSIGHTS REPORT (SIMULATED)',
      `Generated: ${data.generatedAt}`,
      `Total Transactions: ${data.transactionCount}`,
      `Total Inflow: ₹${data.totalInflow.toFixed(2)}`,
      `Total Outflow: ₹${data.totalOutflow.toFixed(2)}`,
      `Net Liquidity Flow: ₹${data.netFlow.toFixed(2)}`,
      '',
      'CATEGORY BREAKDOWN:',
      ...data.categories.map((c) => `- ${c.category}: ₹${c.volume.toFixed(2)} (${c.sharePct}%, ${c.count} ops)`),
      '',
      'KEY INSIGHTS:',
      ...data.highlights.map((h) => `* ${h.title}: ${h.detail}`),
    ];
    downloadFile(lines.join('\n'), `atm-nexus-financial-summary-${Date.now()}.txt`, 'text/plain;charset=utf-8');
  };

  // Compute SVG donut arc segments
  const radius = 56;
  const circumference = 2 * Math.PI * radius;
  let cumulativeOffset = 0;

  const maxMonthVal = Math.max(
    100,
    ...(data?.monthlySummaries || []).flatMap((m) => [m.inflow, m.outflow])
  );

  return (
    <div className="space-y-6 nexus-page-enter">
      {/* Header + Report Exports */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">Smart Transaction Insights</h1>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
            Automated spending category analysis, monthly cash-flow summaries, and exportable simulated financial reports.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={loadInsights}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-cyan-500 text-xs font-medium cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadCsv}
            disabled={!data}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-700 hover:bg-cyan-600 text-white text-xs font-semibold cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadJson}
            disabled={!data}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-cyan-500 text-xs font-medium cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>JSON</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadSummaryTxt}
            disabled={!data}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-cyan-500 text-xs font-medium cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Summary TXT</span>
          </button>
        </div>
      </div>

      {/* Top Financial Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="nexus-glass rounded-2xl p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Simulated Monetary Volume</p>
          <p className="text-2xl font-extrabold font-mono tabular-nums mt-1">
            ₹{(data?.totalVolume ?? 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">{data?.transactionCount ?? 0} ledger entries analyzed</p>
        </div>

        <div className="nexus-glass rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Total Credits & Deposits</span>
            <ArrowDownRight className="w-4 h-4 text-emerald-500" />
          </div>
          <p className="text-2xl font-extrabold font-mono tabular-nums text-emerald-600 dark:text-emerald-400 mt-1">
            +₹{(data?.totalInflow ?? 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">Cash deposits + inbound transfers</p>
        </div>

        <div className="nexus-glass rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Total Withdrawals & Outflows</span>
            <ArrowUpRight className="w-4 h-4 text-cyan-500" />
          </div>
          <p className="text-2xl font-extrabold font-mono tabular-nums text-cyan-600 dark:text-cyan-400 mt-1">
            -₹{(data?.totalOutflow ?? 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">Cash dispenses + outbound transfers</p>
        </div>

        <div className="nexus-glass rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Net Flow Delta</span>
            <TrendingUp className="w-4 h-4 text-blue-500" />
          </div>
          <p
            className={`text-2xl font-extrabold font-mono tabular-nums mt-1 ${
              (data?.netFlow ?? 0) >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-500'
            }`}
          >
            {(data?.netFlow ?? 0) >= 0 ? '+' : '-'}₹{Math.abs(data?.netFlow ?? 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">Simulated liquidity balance change</p>
        </div>
      </div>

      {/* Charts Row: Spending Category Donut + Monthly Summary Bars */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 nexus-glass rounded-2xl p-5 space-y-4">
          <div className="flex items-center gap-2">
            <PieChart className="w-4 h-4 text-cyan-500" />
            <h2 className="text-sm font-bold">Spending & Activity Categories</h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
            <div className="sm:col-span-5 flex justify-center">
              <svg viewBox="0 0 150 150" className="w-40 h-40">
                <circle
                  cx="75"
                  cy="75"
                  r={radius}
                  fill="none"
                  stroke="currentColor"
                  className="text-slate-200 dark:text-slate-800"
                  strokeWidth="16"
                />
                {(data?.categories || []).map((cat) => {
                  const segLength = (cat.sharePct / 100) * circumference;
                  const dashArray = `${segLength} ${circumference - segLength}`;
                  const dashOffset = -cumulativeOffset;
                  cumulativeOffset += segLength;
                  if (segLength <= 0) return null;
                  return (
                    <circle
                      key={cat.category}
                      cx="75"
                      cy="75"
                      r={radius}
                      fill="none"
                      stroke={cat.color}
                      strokeWidth="16"
                      strokeDasharray={dashArray}
                      strokeDashoffset={dashOffset}
                      transform="rotate(-90 75 75)"
                    >
                      <title>{`${cat.category}: ₹${cat.volume} (${cat.sharePct}%)`}</title>
                    </circle>
                  );
                })}
                <text x="75" y="72" textAnchor="middle" className="fill-slate-900 dark:fill-white text-xs font-bold font-mono">
                  ₹{Math.round(data?.totalVolume ?? 0).toLocaleString()}
                </text>
                <text x="75" y="88" textAnchor="middle" className="fill-slate-500 text-[9px]">
                  Total Volume
                </text>
              </svg>
            </div>

            <div className="sm:col-span-7 space-y-2.5">
              {(data?.categories || []).map((cat) => (
                <div key={cat.category} className="space-y-1 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-2 font-medium">
                      <span className="w-2.5 h-2.5 rounded-sm inline-block" style={{ backgroundColor: cat.color }} />
                      {cat.category}
                    </span>
                    <span className="font-mono font-semibold tabular-nums">
                      ₹{cat.volume.toLocaleString('en-US')} ({cat.sharePct}%)
                    </span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{ width: `${cat.sharePct}%`, backgroundColor: cat.color }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Monthly Inflow vs Outflow Chart */}
        <div className="lg:col-span-6 nexus-glass rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold">Monthly Summary (Inflow vs Outflow)</h2>
            <div className="flex items-center gap-3 text-[11px]">
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500 inline-block" /> Inflow
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-sm bg-cyan-500 inline-block" /> Outflow
              </span>
            </div>
          </div>

          <svg viewBox="0 0 460 190" className="w-full h-48">
            {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
              const y = 155 - frac * 125;
              return (
                <g key={frac}>
                  <line x1={48} y1={y} x2={445} y2={y} stroke="currentColor" className="text-slate-200 dark:text-slate-800" strokeWidth={1} />
                  <text x={42} y={y + 3} textAnchor="end" className="fill-slate-400 text-[9px] font-mono">
                    ₹{Math.round(maxMonthVal * frac)}
                  </text>
                </g>
              );
            })}
            {(data?.monthlySummaries || []).map((m, idx, arr) => {
              const slot = 380 / Math.max(1, arr.length);
              const x = 65 + idx * slot;
              const barW = Math.min(34, slot * 0.28);
              const hIn = (m.inflow / maxMonthVal) * 125;
              const hOut = (m.outflow / maxMonthVal) * 125;
              return (
                <g key={m.period}>
                  <rect x={x} y={155 - hIn} width={barW} height={Math.max(3, hIn)} rx={4} fill="#10b981">
                    <title>{`${m.period} Inflow: ₹${m.inflow.toFixed(2)}`}</title>
                  </rect>
                  <rect x={x + barW + 6} y={155 - hOut} width={barW} height={Math.max(3, hOut)} rx={4} fill="#06b6d4">
                    <title>{`${m.period} Outflow: ₹${m.outflow.toFixed(2)}`}</title>
                  </rect>
                  <text x={x + barW} y={175} textAnchor="middle" className="fill-slate-500 text-[10px] font-mono">
                    {m.period} ({m.txCount} tx)
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </div>

      {/* Automated Financial Insights */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {(data?.highlights || []).map((h) => (
          <div key={h.title} className="nexus-glass rounded-2xl p-4 space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
              <Lightbulb
                className={`w-4 h-4 shrink-0 ${
                  h.tone === 'positive'
                    ? 'text-emerald-500'
                    : h.tone === 'caution'
                      ? 'text-amber-500'
                      : 'text-cyan-500'
                }`}
              />
              <span>{h.title}</span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{h.detail}</p>
          </div>
        ))}
      </div>
    </div>
  );
};
