import React, { useEffect, useState } from 'react';
import { AlertOctagon, GitFork, RefreshCw, Search, ShieldAlert, Sparkles } from 'lucide-react';
import { FraudAnomalyCluster, FraudGraphNode, FraudGraphResponse, RealtimeWsEvent } from '../types/atm';

interface FraudGraphViewProps {
  lastEvent: RealtimeWsEvent | null;
}

export const FraudGraphView: React.FC<FraudGraphViewProps> = ({ lastEvent }) => {
  const [graph, setGraph] = useState<FraudGraphResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedNode, setSelectedNode] = useState<FraudGraphNode | null>(null);
  const [selectedCluster, setSelectedCluster] = useState<FraudAnomalyCluster | null>(null);
  const [aiExplanation, setAiExplanation] = useState<string | null>(null);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [onlySuspicious, setOnlySuspicious] = useState(false);

  const loadGraph = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/fraud-graph');
      if (res.ok) {
        const data = (await res.json()) as FraudGraphResponse;
        setGraph(data);
        if (!selectedCluster && data.clusters.length > 0) {
          setSelectedCluster(data.clusters[0]);
        }
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadGraph();
  }, []);

  useEffect(() => {
    if (lastEvent?.type === 'TRANSACTION_COMMITTED' || lastEvent?.type === 'SECURITY_ALERT') {
      loadGraph();
    }
  }, [lastEvent]);

  const handleExplain = async (subject: string, context: unknown) => {
    setAiBusy(true);
    setAiError(null);
    try {
      const res = await fetch('/api/fraud-graph/explain', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ subject, context }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAiError(data.error || 'Unable to explain graph pattern.');
        return;
      }
      setAiExplanation(data.explanation);
    } catch {
      setAiError('Unable to reach AI Fraud Explanation endpoint.');
    } finally {
      setAiBusy(false);
    }
  };

  const nodeColor = (level: FraudGraphNode['riskLevel']) => {
    if (level === 'CRITICAL') return '#f43f5e';
    if (level === 'HIGH') return '#f59e0b';
    if (level === 'MEDIUM') return '#38bdf8';
    return '#10b981';
  };

  const visibleEdges = (graph?.edges || []).filter((e) => !onlySuspicious || e.suspicious);

  return (
    <div className="space-y-6 nexus-page-enter">
      <section className="nexus-glass rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1 max-w-2xl">
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-cyan-600 dark:text-cyan-400">
            <GitFork className="w-4 h-4" />
            <span>AI Fraud Intelligence Graph (Simulated Sandbox Entities)</span>
          </div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            Account & Terminal Anomaly Relationship Graph
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Inspect transfer topologies, terminal PIN correlations, and synthetic structuring alerts across fictional accounts. Click any node or anomaly cluster for evidence and AI investigation.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setOnlySuspicious((v) => !v)}
            className={`px-3 py-2 rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
              onlySuspicious
                ? 'border-rose-500 bg-rose-500/15 text-rose-600 dark:text-rose-300'
                : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200'
            }`}
          >
            {onlySuspicious ? 'Showing Flagged Links Only' : 'Filter: Flagged Links'}
          </button>
          <button
            type="button"
            onClick={loadGraph}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Recompute Graph</span>
          </button>
        </div>
      </section>

      {/* Metrics Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Graph Entities', value: graph?.stats.totalNodes ?? 0 },
          { label: 'Observed Links', value: graph?.stats.totalEdges ?? 0 },
          { label: 'Elevated Risk Nodes', value: graph?.stats.flaggedNodes ?? 0 },
          { label: 'Detected Patterns', value: graph?.stats.activeClusters ?? 0 },
        ].map((kpi) => (
          <div key={kpi.label} className="nexus-glass rounded-xl p-4">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">{kpi.label}</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
              {kpi.value}
            </p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Interactive SVG Network Topology */}
        <div className="lg:col-span-8 nexus-glass rounded-2xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs">
            <span className="font-semibold text-slate-900 dark:text-white">
              Interactive Entity Network Canvas
            </span>
            <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" /> Low Risk
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-500" /> Elevated
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-rose-500" /> Flagged Alert
              </span>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-950 overflow-hidden">
            <svg viewBox="0 0 820 470" className="w-full h-[430px] select-none">
              <defs>
                <marker id="arrow-normal" viewBox="0 0 10 10" refX="26" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                  <path d="M 0 1 L 10 5 L 0 9 z" fill="#38bdf8" opacity="0.7" />
                </marker>
                <marker id="arrow-alert" viewBox="0 0 10 10" refX="26" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                  <path d="M 0 1 L 10 5 L 0 9 z" fill="#f43f5e" />
                </marker>
              </defs>

              {/* Edges */}
              {visibleEdges.map((edge) => {
                const src = graph?.nodes.find((n) => n.id === edge.source);
                const dst = graph?.nodes.find((n) => n.id === edge.target);
                if (!src || !dst) return null;
                const mx = (src.x + dst.x) / 2;
                const my = (src.y + dst.y) / 2 - 12;
                return (
                  <g key={edge.id}>
                    <line
                      x1={src.x}
                      y1={src.y}
                      x2={dst.x}
                      y2={dst.y}
                      stroke={edge.suspicious ? '#f43f5e' : '#38bdf8'}
                      strokeWidth={edge.suspicious ? 2.4 : 1.4}
                      strokeDasharray={edge.relationType === 'BENEFICIARY_LINK' ? '5 4' : undefined}
                      opacity={edge.suspicious ? 0.9 : 0.45}
                      markerEnd={edge.suspicious ? 'url(#arrow-alert)' : 'url(#arrow-normal)'}
                    />
                    {edge.amount > 0 && (
                      <text
                        x={mx}
                        y={my}
                        textAnchor="middle"
                        className="fill-slate-300 text-[10px] font-mono"
                      >
                        ₹{edge.amount.toLocaleString('en-US')}
                      </text>
                    )}
                  </g>
                );
              })}

              {/* Nodes */}
              {(graph?.nodes || []).map((node) => {
                const color = nodeColor(node.riskLevel);
                const isSelected = selectedNode?.id === node.id;
                const isClusterNode = selectedCluster?.involvedNodeIds.includes(node.id);
                return (
                  <g
                    key={node.id}
                    transform={`translate(${node.x}, ${node.y})`}
                    onClick={() => {
                      setSelectedNode(node);
                      setAiExplanation(null);
                    }}
                    className="cursor-pointer"
                  >
                    {(isSelected || isClusterNode || node.riskLevel === 'CRITICAL') && (
                      <circle
                        r={30}
                        fill="none"
                        stroke={color}
                        strokeWidth={isSelected ? 2.5 : 1.5}
                        strokeDasharray="4 3"
                        opacity={0.8}
                      />
                    )}
                    <circle
                      r={22}
                      fill="#0b1324"
                      stroke={color}
                      strokeWidth={2.5}
                    />
                    <text
                      y={4}
                      textAnchor="middle"
                      className="fill-white text-[11px] font-mono font-bold"
                    >
                      {node.riskScore}
                    </text>
                    <text
                      y={38}
                      textAnchor="middle"
                      className="fill-slate-200 text-[11px] font-semibold"
                    >
                      {node.label}
                    </text>
                    {node.accountNumber && (
                      <text
                        y={51}
                        textAnchor="middle"
                        className="fill-slate-400 text-[9px] font-mono"
                      >
                        {node.accountNumber}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>
          </div>
        </div>

        {/* Right: Evidence Drawer & Anomaly Clusters */}
        <div className="lg:col-span-4 space-y-4">
          <div className="nexus-glass rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Search className="w-4 h-4 text-cyan-500" />
                <span>{selectedNode ? selectedNode.label : 'Detected Anomaly Clusters'}</span>
              </h2>
              {selectedNode && (
                <button
                  type="button"
                  onClick={() => setSelectedNode(null)}
                  className="text-[11px] text-cyan-600 dark:text-cyan-400 font-semibold cursor-pointer"
                >
                  View Clusters
                </button>
              )}
            </div>

            {selectedNode ? (
              <div className="space-y-3 text-xs">
                <div className="flex items-center justify-between font-mono">
                  <span className="text-slate-500">Type: {selectedNode.nodeType}</span>
                  <span className="font-bold" style={{ color: nodeColor(selectedNode.riskLevel) }}>
                    Risk {selectedNode.riskScore}/100 ({selectedNode.riskLevel})
                  </span>
                </div>
                {selectedNode.balance !== undefined && (
                  <p className="font-mono text-slate-700 dark:text-slate-200">
                    Ledger Balance: ₹{selectedNode.balance.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                  </p>
                )}
                <div className="space-y-1.5">
                  <p className="font-semibold text-slate-800 dark:text-slate-200">Risk Indicators</p>
                  <ul className="list-disc pl-4 space-y-1 text-slate-600 dark:text-slate-300">
                    {selectedNode.flags.map((flag) => (
                      <li key={flag}>{flag}</li>
                    ))}
                  </ul>
                </div>
                <button
                  type="button"
                  disabled={aiBusy}
                  onClick={() => handleExplain(selectedNode.label, selectedNode)}
                  className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{aiBusy ? 'Analyzing Risk Graph...' : 'Explain Risk Pattern with AI'}</span>
                </button>
              </div>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {(graph?.clusters || []).map((cl) => (
                  <div key={cl.clusterId} className="py-3 first:pt-0 last:pb-0 space-y-1.5 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedCluster(cl);
                        setAiExplanation(null);
                      }}
                      className="w-full text-left cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                          <AlertOctagon className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                          <span>{cl.title}</span>
                        </span>
                        <span className="font-mono text-[10px] font-semibold text-rose-500">{cl.severity}</span>
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-1">{cl.summary}</p>
                    </button>
                    {selectedCluster?.clusterId === cl.clusterId && (
                      <div className="pt-2 space-y-2">
                        <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                          {cl.evidence.map((ev) => (
                            <li key={ev}>{ev}</li>
                          ))}
                        </ul>
                        <button
                          type="button"
                          disabled={aiBusy}
                          onClick={() => handleExplain(cl.title, cl)}
                          className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>{aiBusy ? 'Analyzing Pattern...' : 'Generate AI Analyst Summary'}</span>
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {aiError && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-50/80 dark:bg-rose-950/35 p-3.5 text-xs text-rose-700 dark:text-rose-200 flex items-start gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{aiError}</span>
            </div>
          )}

          {aiExplanation && (
            <div className="nexus-glass rounded-2xl p-4 space-y-2 text-xs">
              <div className="flex items-center gap-1.5 font-bold text-cyan-700 dark:text-cyan-400">
                <Sparkles className="w-3.5 h-3.5" />
                <span>AI Fraud Graph Explanation</span>
              </div>
              <p className="text-slate-700 dark:text-slate-200 whitespace-pre-line leading-relaxed">
                {aiExplanation}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
