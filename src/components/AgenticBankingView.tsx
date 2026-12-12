import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Clock,
  Play,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { AgentWorkflowRecord, AtmPublicStatus, RealtimeWsEvent } from '../types/atm';
import { DemoSessionGate, SharedAtmSession } from './DemoSessionGate';

interface AgenticBankingViewProps {
  session: SharedAtmSession | null;
  atmStatus: AtmPublicStatus | null;
  onSessionChange: (next: SharedAtmSession | null) => void;
  onRefreshStatus: () => void;
  lastEvent: RealtimeWsEvent | null;
}

const SAMPLE_PROMPTS = [
  'Check my account balance, withdraw ₹300 cash, and transfer ₹250 to Elena Vance.',
  'Verify my remaining daily limit and transfer ₹400 to Marcus Chen for project reimbursement.',
  'Withdraw ₹800 and deposit ₹500 back into my account.',
  'Withdraw ₹95,000 immediately to test validation limits.',
];

export const AgenticBankingView: React.FC<AgenticBankingViewProps> = ({
  session,
  atmStatus,
  onSessionChange,
  onRefreshStatus,
  lastEvent,
}) => {
  const [prompt, setPrompt] = useState(SAMPLE_PROMPTS[0]);
  const [history, setHistory] = useState<AgentWorkflowRecord[]>([]);
  const [activeWorkflow, setActiveWorkflow] = useState<AgentWorkflowRecord | null>(null);
  const [confirmChecked, setConfirmChecked] = useState(false);
  const [planning, setPlanning] = useState(false);
  const [executing, setExecuting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const loadHistory = async () => {
    try {
      const headers: Record<string, string> = {};
      if (session?.token) headers.Authorization = `Bearer ${session.token}`;
      const res = await fetch('/api/agent/history', { headers });
      if (res.ok) {
        const data = await res.json();
        setHistory(data.workflows || []);
      }
    } catch {
      // ignore transient fetch error
    }
  };

  useEffect(() => {
    loadHistory();
  }, [session?.token]);

  useEffect(() => {
    if (lastEvent?.type === 'AGENT_STEP_UPDATED') {
      loadHistory();
    }
  }, [lastEvent]);

  const handleGenerateProposal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session) {
      setErrorMsg('Authenticate with a sandbox ATM card above before generating a customer-scoped workflow.');
      return;
    }
    setPlanning(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    setConfirmChecked(false);
    try {
      const res = await fetch('/api/agent/plan', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.token}`,
        },
        body: JSON.stringify({ prompt }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Unable to generate workflow proposal.');
        return;
      }
      setActiveWorkflow(data.workflow);
      await loadHistory();
    } catch {
      setErrorMsg('Network error communicating with Agentic Banking Planner.');
    } finally {
      setPlanning(false);
    }
  };

  const handleConfirmExecute = async () => {
    if (!session || !activeWorkflow || !confirmChecked) return;
    setExecuting(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await fetch('/api/agent/execute', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.token}`,
        },
        body: JSON.stringify({
          workflowRef: activeWorkflow.workflowRef,
          confirmExecution: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Workflow execution blocked by backend validator.');
        return;
      }
      setActiveWorkflow(data.workflow);
      if (data.account) {
        onSessionChange({ token: session.token, account: data.account });
      }
      setConfirmChecked(false);
      setSuccessMsg(`Workflow ${data.workflow.workflowRef} executed atomically after customer approval.`);
      onRefreshStatus();
      await loadHistory();
    } catch {
      setErrorMsg('Unable to execute workflow.');
    } finally {
      setExecuting(false);
    }
  };

  const handleReject = async () => {
    if (!session || !activeWorkflow) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await fetch(`/api/agent/${encodeURIComponent(activeWorkflow.workflowRef)}/reject`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${session.token}` },
      });
      if (res.ok) {
        setActiveWorkflow({ ...activeWorkflow, status: 'REJECTED' });
        setConfirmChecked(false);
        setSuccessMsg(`Proposal ${activeWorkflow.workflowRef} rejected safely with zero ledger changes.`);
        await loadHistory();
      }
    } catch {
      setErrorMsg('Unable to reject proposal.');
    }
  };

  return (
    <div className="space-y-6 nexus-page-enter">
      {/* Header */}
      <section className="nexus-glass rounded-2xl p-6 flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1.5 max-w-2xl">
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-cyan-600 dark:text-cyan-400">
            <Bot className="w-4 h-4" />
            <span>Agentic Banking Intelligence</span>
          </div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            Human-in-the-Loop AI Workflow Orchestrator
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            Describe multi-step banking instructions in natural language. Gemini generates a structured plan, the deterministic Java-parity validator verifies balances, limits, and cassettes, and no transaction executes without your explicit confirmation.
          </p>
        </div>
        <div className="text-xs font-mono text-slate-500 dark:text-slate-400 space-y-1 text-right">
          <p>AI Authority: Proposal Only</p>
          <p>Execution Gate: Explicit Customer Consent</p>
        </div>
      </section>

      <DemoSessionGate
        session={session}
        atmStatus={atmStatus}
        onSessionChange={onSessionChange}
        title="ATM Card Session"
      />

      {errorMsg && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-50/80 dark:bg-rose-950/35 px-4 py-3 text-xs text-rose-700 dark:text-rose-200 flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {successMsg && (
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-50/80 dark:bg-emerald-950/35 px-4 py-3 text-xs text-emerald-700 dark:text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Planner Form & Sample Prompts */}
        <div className="lg:col-span-5 space-y-4">
          <form onSubmit={handleGenerateProposal} className="nexus-glass rounded-2xl p-5 space-y-4">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              1. Describe Desired Banking Workflow
            </h2>
            <textarea
              rows={4}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="e.g., Check my balance, withdraw ₹300, and transfer ₹200 to Elena Vance..."
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950/90 p-3 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-cyan-500"
            />
            <div className="flex flex-wrap gap-1.5">
              {SAMPLE_PROMPTS.map((sample, idx) => (
                <button
                  key={sample}
                  type="button"
                  onClick={() => setPrompt(sample)}
                  className="text-left px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 hover:border-cyan-500 text-[11px] text-slate-600 dark:text-slate-300 transition-colors cursor-pointer"
                >
                  Preset {idx + 1}
                </button>
              ))}
            </div>
            <button
              type="submit"
              disabled={planning || !session}
              className="nexus-glow-btn w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-600 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
            >
              <Bot className="w-4 h-4" />
              <span>{planning ? 'Planning & Validating...' : 'Generate Validated Action Proposal'}</span>
            </button>
          </form>
        </div>

        {/* Right: Active Proposal & Customer Confirmation Gate */}
        <div className="lg:col-span-7 nexus-glass rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                2. Deterministic Validation & Customer Confirmation
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Every AI-proposed step is checked against server rules before confirmation is unlocked.
              </p>
            </div>
            {activeWorkflow && (
              <span className="font-mono text-xs font-semibold text-cyan-700 dark:text-cyan-400">
                {activeWorkflow.workflowRef} · {activeWorkflow.status}
              </span>
            )}
          </div>

          {!activeWorkflow ? (
            <div className="py-14 text-center text-xs text-slate-500 dark:text-slate-400">
              Submit a natural-language banking request on the left to inspect the structured multi-step proposal.
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <p className="text-slate-700 dark:text-slate-200 font-medium">{activeWorkflow.aiSummary}</p>
                <span
                  className={`font-mono font-semibold text-[11px] ${
                    activeWorkflow.riskAssessment === 'HIGH'
                      ? 'text-rose-500'
                      : activeWorkflow.riskAssessment === 'MEDIUM'
                        ? 'text-amber-500'
                        : 'text-emerald-500'
                  }`}
                >
                  Risk: {activeWorkflow.riskAssessment}
                </span>
              </div>

              <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl">
                {activeWorkflow.steps.map((step) => (
                  <div key={step.stepNumber} className="p-3 flex items-start justify-between gap-3 text-xs">
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-white">
                        <span className="font-mono text-cyan-600 dark:text-cyan-400">#{step.stepNumber}</span>
                        <span>{step.title}</span>
                        <span className="font-mono text-[10px] text-slate-500">[{step.actionType}]</span>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">{step.validationReason}</p>
                      {step.txRef && (
                        <p className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400">
                          Settled Ref: {step.txRef}
                        </p>
                      )}
                    </div>
                    <div className="text-right shrink-0 space-y-0.5">
                      {step.amount !== null && (
                        <p className="font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                          ₹{step.amount.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                        </p>
                      )}
                      <span
                        className={`inline-flex items-center gap-1 text-[11px] font-semibold ${
                          step.executed
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : step.validationStatus === 'BLOCKED'
                              ? 'text-rose-600 dark:text-rose-400'
                              : step.validationStatus === 'WARNING'
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-cyan-600 dark:text-cyan-400'
                        }`}
                      >
                        {step.executed ? (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        ) : step.validationStatus === 'BLOCKED' ? (
                          <XCircle className="w-3.5 h-3.5" />
                        ) : step.validationStatus === 'WARNING' ? (
                          <AlertTriangle className="w-3.5 h-3.5" />
                        ) : (
                          <ShieldCheck className="w-3.5 h-3.5" />
                        )}
                        <span>{step.executed ? 'EXECUTED' : step.validationStatus}</span>
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              {activeWorkflow.status === 'PROPOSED' && (
                <div className="pt-2 space-y-3">
                  <label className="flex items-start gap-2.5 text-xs text-slate-700 dark:text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={confirmChecked}
                      onChange={(e) => setConfirmChecked(e.target.checked)}
                      className="mt-0.5 accent-cyan-600"
                    />
                    <span>
                      I have reviewed every validated step above and explicitly authorize executing this workflow on my fictional sandbox account.
                    </span>
                  </label>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      disabled={!confirmChecked || executing}
                      onClick={handleConfirmExecute}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold disabled:opacity-45 cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>{executing ? 'Executing Atomically...' : 'Confirm & Execute Workflow'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={executing}
                      onClick={handleReject}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 hover:border-rose-500 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Reject Proposal</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Decision & Execution History */}
      <section className="nexus-glass rounded-2xl p-5 space-y-3">
        <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
          <Clock className="w-4 h-4 text-cyan-500" />
          <span>Agentic Decision & Execution Audit History</span>
        </div>
        {history.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">No workflow proposals recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <th className="py-2 pr-3 font-medium">Workflow Ref</th>
                  <th className="py-2 px-3 font-medium">Account</th>
                  <th className="py-2 px-3 font-medium">Instruction</th>
                  <th className="py-2 px-3 font-medium">Steps</th>
                  <th className="py-2 px-3 font-medium">Confirmed</th>
                  <th className="py-2 pl-3 font-medium text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/80">
                {history.map((item) => (
                  <tr
                    key={item.workflowRef}
                    onClick={() => setActiveWorkflow(item)}
                    className="hover:bg-slate-100/70 dark:hover:bg-slate-900/50 cursor-pointer"
                  >
                    <td className="py-2.5 pr-3 font-mono font-semibold text-cyan-700 dark:text-cyan-400">
                      {item.workflowRef}
                    </td>
                    <td className="py-2.5 px-3">{item.holderName}</td>
                    <td className="py-2.5 px-3 max-w-md truncate text-slate-600 dark:text-slate-300">{item.prompt}</td>
                    <td className="py-2.5 px-3 font-mono tabular-nums">{item.steps.length}</td>
                    <td className="py-2.5 px-3 font-mono">{item.confirmedByCustomer ? 'YES' : 'NO'}</td>
                    <td className="py-2.5 pl-3 text-right font-mono font-semibold">
                      <span
                        className={
                          item.status === 'EXECUTED'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : item.status === 'BLOCKED' || item.status === 'REJECTED'
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-amber-600 dark:text-amber-400'
                        }
                      >
                        {item.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
