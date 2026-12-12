import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  CloudOff,
  CopyCheck,
  RefreshCw,
  ShieldAlert,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { AtmPublicStatus, OfflineOperationType, OfflineStatusResponse, RealtimeWsEvent } from '../types/atm';
import { DemoSessionGate, SharedAtmSession } from './DemoSessionGate';

interface OfflineContinuityViewProps {
  session: SharedAtmSession | null;
  atmStatus: AtmPublicStatus | null;
  onSessionChange: (next: SharedAtmSession | null) => void;
  onRefreshStatus: () => void;
  lastEvent: RealtimeWsEvent | null;
}

export const OfflineContinuityView: React.FC<OfflineContinuityViewProps> = ({
  session,
  atmStatus,
  onSessionChange,
  onRefreshStatus,
  lastEvent,
}) => {
  const [statusData, setStatusData] = useState<OfflineStatusResponse | null>(null);
  const [opType, setOpType] = useState<OfflineOperationType>('OFFLINE_VOUCHER');
  const [amount, setAmount] = useState('350');
  const [targetAcc, setTargetAcc] = useState('100045003308');
  const [note, setNote] = useState('Emergency offline fallback');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const loadOfflineStatus = async () => {
    try {
      const res = await fetch('/api/offline/status');
      if (res.ok) {
        const data = (await res.json()) as OfflineStatusResponse;
        setStatusData(data);
        localStorage.setItem('nexus_offline_queue_cache', JSON.stringify(data.queue.filter((q) => q.status === 'PENDING')));
      }
    } catch {
      // keep existing state if unreachable
    }
  };

  useEffect(() => {
    loadOfflineStatus();
  }, []);

  useEffect(() => {
    if (lastEvent?.type === 'OFFLINE_RECONCILED' || lastEvent?.type === 'SECURITY_ALERT') {
      loadOfflineStatus();
    }
  }, [lastEvent]);

  const handleToggleOutage = async (offline: boolean) => {
    setBusy(true);
    setErrorMsg(null);
    setInfoMsg(null);
    try {
      const res = await fetch('/api/offline/toggle-outage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ offline }),
      });
      const data = await res.json();
      if (res.ok) {
        setStatusData(data);
        setInfoMsg(
          offline
            ? 'Network uplink simulated OFFLINE. Permitted offline queue operations (<= ₹1,000) active.'
            : 'Network uplink restored. Click Reconcile Queue to settle pending operations cleanly.'
        );
        onRefreshStatus();
      }
    } finally {
      setBusy(false);
    }
  };

  const handleQueueOperation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session) {
      setErrorMsg('Authenticate with a sandbox card above to queue offline operations.');
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    setInfoMsg(null);
    const idempotencyKey = `off-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    try {
      const res = await fetch('/api/offline/queue', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.token}`,
        },
        body: JSON.stringify({
          operationType: opType,
          amount: opType === 'CACHED_BALANCE_ENQUIRY' ? 0 : Number(amount),
          targetAccountNumber: opType === 'QUEUED_TRANSFER' ? targetAcc : null,
          note,
          idempotencyKey,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Operation blocked by offline continuity policy.');
        return;
      }
      setStatusData(data.status);
      setInfoMsg(`Queued offline operation ${data.queueRef} with idempotency key ${idempotencyKey}.`);
    } finally {
      setBusy(false);
    }
  };

  const handleReconcile = async () => {
    if (!session) {
      setErrorMsg('Authenticate with a sandbox card above to reconcile pending items.');
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    setInfoMsg(null);
    try {
      const res = await fetch('/api/offline/reconcile', {
        method: 'POST',
        headers: { Authorization: `Bearer ${session.token}` },
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Unable to reconcile queue.');
        return;
      }
      setStatusData(data.status);
      if (data.account) {
        onSessionChange({ token: session.token, account: data.account });
      }
      setInfoMsg(
        `Reconciliation finished: ${data.summary.settled} settled, ${data.summary.duplicates} duplicate packet(s) blocked, ${data.summary.conflicts} conflict(s).`
      );
      onRefreshStatus();
    } finally {
      setBusy(false);
    }
  };

  const handleSimulateDuplicateReplay = async () => {
    if (!session || !statusData?.queue.length) return;
    const sample = statusData.queue[0];
    setBusy(true);
    setErrorMsg(null);
    setInfoMsg(null);
    try {
      const res = await fetch('/api/offline/queue', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.token}`,
        },
        body: JSON.stringify({
          operationType: sample.operationType,
          amount: sample.amount,
          targetAccountNumber: sample.targetAccountNumber,
          note: 'Replayed duplicate packet test',
          idempotencyKey: sample.idempotencyKey,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setStatusData(data.status);
        setInfoMsg(
          `Duplicate packet guard triggered: blocked replay of idempotency key ${sample.idempotencyKey} without double-charging.`
        );
      }
    } finally {
      setBusy(false);
    }
  };

  const isOffline = statusData?.networkSimulatedOffline ?? false;

  return (
    <div className="space-y-6 nexus-page-enter">
      <section className="nexus-glass rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1 max-w-2xl">
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-cyan-600 dark:text-cyan-400">
            <CloudOff className="w-4 h-4" />
            <span>Offline-First Banking Continuity</span>
          </div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            Outage Survival Queue & Idempotent Reconciliation
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Simulate a terminal uplink outage, enforce strict offline policy caps (₹1,000 max voucher/transfer), queue operations safely with idempotency keys, and reconcile without duplicate charges once reconnected.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => handleToggleOutage(!isOffline)}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold cursor-pointer transition-colors ${
              isOffline
                ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                : 'bg-amber-600 hover:bg-amber-500 text-white'
            }`}
          >
            {isOffline ? <Wifi className="w-4 h-4" /> : <WifiOff className="w-4 h-4" />}
            <span>{isOffline ? 'Restore Network Uplink' : 'Simulate Network Outage'}</span>
          </button>
          <button
            type="button"
            disabled={busy || isOffline || !session || (statusData?.pendingCount ?? 0) === 0}
            onClick={handleReconcile}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold disabled:opacity-45 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${busy ? 'animate-spin' : ''}`} />
            <span>Reconcile Pending ({statusData?.pendingCount ?? 0})</span>
          </button>
        </div>
      </section>

      <DemoSessionGate
        session={session}
        atmStatus={atmStatus}
        onSessionChange={onSessionChange}
        title="Customer Session"
      />

      {errorMsg && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-50/80 dark:bg-rose-950/35 px-4 py-3 text-xs text-rose-700 dark:text-rose-200 flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {infoMsg && (
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-50/80 dark:bg-emerald-950/35 px-4 py-3 text-xs text-emerald-700 dark:text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{infoMsg}</span>
        </div>
      )}

      {/* Continuity KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="nexus-glass rounded-xl p-4">
          <p className="text-[11px] text-slate-500 dark:text-slate-400">Uplink State</p>
          <p className={`text-lg font-bold font-mono mt-1 ${isOffline ? 'text-amber-500' : 'text-emerald-500'}`}>
            {isOffline ? 'OFFLINE QUEUE' : 'ONLINE SYNCED'}
          </p>
        </div>
        <div className="nexus-glass rounded-xl p-4">
          <p className="text-[11px] text-slate-500 dark:text-slate-400">Offline Policy Cap</p>
          <p className="text-lg font-bold font-mono tabular-nums mt-1 text-slate-900 dark:text-white">
            ₹{(statusData?.offlinePolicyCap ?? 1000).toLocaleString('en-US')}
          </p>
        </div>
        <div className="nexus-glass rounded-xl p-4">
          <p className="text-[11px] text-slate-500 dark:text-slate-400">Pending / Reconciled</p>
          <p className="text-lg font-bold font-mono tabular-nums mt-1 text-cyan-600 dark:text-cyan-400">
            {statusData?.pendingCount ?? 0} / {statusData?.reconciledCount ?? 0}
          </p>
        </div>
        <div className="nexus-glass rounded-xl p-4">
          <p className="text-[11px] text-slate-500 dark:text-slate-400">Duplicates Prevented</p>
          <p className="text-lg font-bold font-mono tabular-nums mt-1 text-emerald-600 dark:text-emerald-400">
            {statusData?.duplicateBlockedCount ?? 0}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form onSubmit={handleQueueOperation} className="lg:col-span-5 nexus-glass rounded-2xl p-5 space-y-4">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">
            Permitted Offline Operations
          </h2>
          <div className="space-y-2 text-xs">
            <label className="block font-medium text-slate-600 dark:text-slate-300">Operation Type</label>
            <select
              value={opType}
              onChange={(e) => setOpType(e.target.value as OfflineOperationType)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              <option value="OFFLINE_VOUCHER">Emergency Offline Cash Voucher (Cap ₹1,000)</option>
              <option value="QUEUED_TRANSFER">Queued Peer Transfer (Cap ₹1,000)</option>
              <option value="CACHED_BALANCE_ENQUIRY">Cached Balance Snapshot Verification</option>
            </select>
          </div>

          {opType !== 'CACHED_BALANCE_ENQUIRY' && (
            <div className="space-y-2 text-xs">
              <label className="block font-medium text-slate-600 dark:text-slate-300">Amount (₹ INR)</label>
              <input
                type="number"
                min={1}
                step={10}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
              />
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Try &gt; ₹1,000 to verify policy cap rejection during offline continuity.
              </p>
            </div>
          )}

          {opType === 'QUEUED_TRANSFER' && (
            <div className="space-y-2 text-xs">
              <label className="block font-medium text-slate-600 dark:text-slate-300">Beneficiary Account</label>
              <input
                type="text"
                value={targetAcc}
                onChange={(e) => setTargetAcc(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
              />
            </div>
          )}

          <div className="space-y-2 text-xs">
            <label className="block font-medium text-slate-600 dark:text-slate-300">Audit Note</label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>

          <div className="flex flex-col gap-2 pt-1">
            <button
              type="submit"
              disabled={busy || !session}
              className="nexus-glow-btn py-2.5 px-4 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-600 text-white text-xs font-semibold disabled:opacity-45 cursor-pointer"
            >
              Queue Offline Operation
            </button>
            <button
              type="button"
              disabled={busy || !session || !(statusData?.queue.length)}
              onClick={handleSimulateDuplicateReplay}
              className="inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl border border-slate-300 dark:border-slate-700 hover:border-cyan-500 text-xs font-semibold text-slate-700 dark:text-slate-200 disabled:opacity-45 cursor-pointer"
            >
              <CopyCheck className="w-3.5 h-3.5 text-cyan-500" />
              <span>Test Duplicate Packet Replay Prevention</span>
            </button>
          </div>
        </form>

        {/* Queue & Reconciliation Results */}
        <div className="lg:col-span-7 nexus-glass rounded-2xl p-5 space-y-3">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">
            Pending Queue & Reconciliation Log
          </h2>
          {!(statusData?.queue.length) ? (
            <p className="py-12 text-center text-xs text-slate-500 dark:text-slate-400">
              No offline queue items yet. Queue an operation on the left to test reconciliation.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th className="py-2 pr-2 font-medium">Queue Ref</th>
                    <th className="py-2 px-2 font-medium">Operation</th>
                    <th className="py-2 px-2 font-medium">Amount</th>
                    <th className="py-2 px-2 font-medium">Idempotency Key</th>
                    <th className="py-2 pl-2 font-medium text-right">Status / Settled Ref</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/80">
                  {statusData.queue.map((item) => (
                    <tr key={item.queueRef}>
                      <td className="py-2.5 pr-2 font-mono font-semibold">{item.queueRef}</td>
                      <td className="py-2.5 px-2">
                        <p className="font-medium text-slate-800 dark:text-slate-200">{item.operationType}</p>
                        {item.conflictReason && (
                          <p className="text-[11px] text-amber-600 dark:text-amber-400">{item.conflictReason}</p>
                        )}
                      </td>
                      <td className="py-2.5 px-2 font-mono tabular-nums">
                        ₹{item.amount.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                      </td>
                      <td className="py-2.5 px-2 font-mono text-[11px] text-slate-500">{item.idempotencyKey}</td>
                      <td className="py-2.5 pl-2 text-right font-mono">
                        <span
                          className={`font-semibold ${
                            item.status === 'RECONCILED'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : item.status === 'DUPLICATE_PREVENTED'
                                ? 'text-cyan-600 dark:text-cyan-400'
                                : item.status === 'FAILED_CONFLICT'
                                  ? 'text-rose-600 dark:text-rose-400'
                                  : 'text-amber-600 dark:text-amber-400'
                          }`}
                        >
                          {item.status}
                        </span>
                        {item.settledTxRef && (
                          <p className="text-[10px] text-slate-500">{item.settledTxRef}</p>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
