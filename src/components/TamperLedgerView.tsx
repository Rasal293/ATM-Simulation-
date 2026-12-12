import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Link2, RotateCcw, ShieldAlert, ShieldCheck } from 'lucide-react';
import { LedgerAuditRecord, LedgerBlockRecord, LedgerVerifyResult, RealtimeWsEvent } from '../types/atm';

interface TamperLedgerViewProps {
  lastEvent: RealtimeWsEvent | null;
}

export const TamperLedgerView: React.FC<TamperLedgerViewProps> = ({ lastEvent }) => {
  const [blocks, setBlocks] = useState<LedgerBlockRecord[]>([]);
  const [verification, setVerification] = useState<LedgerVerifyResult | null>(null);
  const [auditHistory, setAuditHistory] = useState<LedgerAuditRecord[]>([]);
  const [busy, setBusy] = useState(false);

  const loadOverview = async () => {
    try {
      const res = await fetch('/api/ledger/overview');
      if (res.ok) {
        const data = await res.json();
        setBlocks(data.blocks || []);
        setVerification(data.verification || null);
        setAuditHistory(data.auditHistory || []);
      }
    } catch {
      // ignore transient error
    }
  };

  useEffect(() => {
    loadOverview();
  }, []);

  useEffect(() => {
    if (
      lastEvent?.type === 'TRANSACTION_COMMITTED' ||
      lastEvent?.type === 'LEDGER_VERIFIED' ||
      lastEvent?.type === 'LEDGER_TAMPERED' ||
      lastEvent?.type === 'LEDGER_RESTORED'
    ) {
      loadOverview();
    }
  }, [lastEvent]);

  const runAction = async (endpoint: string, body?: object) => {
    setBusy(true);
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: body ? JSON.stringify(body) : undefined,
      });
      if (res.ok) {
        const data = await res.json();
        setBlocks(data.blocks || []);
        setVerification(data.verification || null);
        setAuditHistory(data.auditHistory || []);
      }
    } finally {
      setBusy(false);
    }
  };

  const hasTamperedBlock = blocks.some((b) => b.isTampered);

  return (
    <div className="space-y-6 nexus-page-enter">
      <section className="nexus-glass rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1 max-w-2xl">
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-cyan-600 dark:text-cyan-400">
            <Link2 className="w-4 h-4" />
            <span>Tamper-Evident Transaction Ledger (SHA-256 Chain)</span>
          </div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            Cryptographic Hash-Linked Audit Ledger & Integrity Verifier
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Every ATM withdrawal, deposit, transfer, and agentic settlement appends an immutable SHA-256 block linked to its predecessor. Inject safe demo tampering to observe immediate detection and restoration.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => runAction('/api/ledger/verify')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold cursor-pointer"
          >
            <ShieldCheck className="w-4 h-4" />
            <span>Verify Full Hash Chain</span>
          </button>
          {!hasTamperedBlock ? (
            <button
              type="button"
              disabled={busy || blocks.length < 2}
              onClick={() => runAction('/api/ledger/simulate-tamper')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-amber-500/50 text-amber-700 dark:text-amber-300 hover:bg-amber-500/10 text-xs font-semibold cursor-pointer"
            >
              <AlertTriangle className="w-4 h-4" />
              <span>Simulate Record Tampering (Demo)</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={() => runAction('/api/ledger/restore')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Restore Ledger Integrity</span>
            </button>
          )}
        </div>
      </section>

      {verification && (
        <div
          className={`rounded-2xl border p-4 flex flex-wrap items-center justify-between gap-3 text-xs ${
            verification.valid
              ? 'border-emerald-500/40 bg-emerald-50/80 dark:bg-emerald-950/35 text-emerald-800 dark:text-emerald-200'
              : 'border-rose-500/50 bg-rose-50/85 dark:bg-rose-950/45 text-rose-800 dark:text-rose-200'
          }`}
        >
          <div className="flex items-center gap-2.5">
            {verification.valid ? <CheckCircle2 className="w-5 h-5 shrink-0" /> : <ShieldAlert className="w-5 h-5 shrink-0" />}
            <div>
              <p className="font-bold">
                {verification.valid
                  ? `CHAIN INTACT (${verification.checkedBlocks} blocks verified)`
                  : `TAMPER DETECTED AT BLOCK #${verification.brokenAtBlock}`}
              </p>
              <p className="opacity-90">{verification.reason}</p>
            </div>
          </div>
          <span className="font-mono text-[11px]">{new Date(verification.verifiedAt).toLocaleTimeString()}</span>
        </div>
      )}

      {/* Hash-Linked Blocks */}
      <section className="nexus-glass rounded-2xl p-5 space-y-3">
        <h2 className="text-sm font-bold text-slate-900 dark:text-white">
          SHA-256 Hash-Linked Transaction Chain ({blocks.length} Blocks)
        </h2>
        <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl">
          {[...blocks].reverse().map((blk) => (
            <div
              key={blk.blockIndex}
              className={`p-3.5 flex flex-wrap items-start justify-between gap-4 text-xs ${
                blk.isTampered ? 'bg-rose-500/10' : ''
              }`}
            >
              <div className="space-y-1 min-w-0 max-w-xl">
                <div className="flex items-center gap-2 font-mono font-bold">
                  <span className="text-cyan-700 dark:text-cyan-400">BLOCK #{blk.blockIndex}</span>
                  <span>·</span>
                  <span className="text-slate-900 dark:text-white">{blk.txRef}</span>
                  <span>·</span>
                  <span className="text-slate-500">{blk.txType}</span>
                  {blk.isTampered && <span className="text-rose-500 font-bold">HASH MISMATCH</span>}
                </div>
                <p className="text-slate-700 dark:text-slate-300">{blk.payloadSummary}</p>
                <div className="font-mono text-[10px] text-slate-500 space-y-0.5 break-all">
                  <p>Prev Hash: {blk.prevHash}</p>
                  <p className={blk.isTampered ? 'text-rose-500 font-semibold' : 'text-emerald-600 dark:text-emerald-400'}>
                    Block SHA-256: {blk.blockHash}
                  </p>
                </div>
              </div>

              <div className="text-right font-mono shrink-0 space-y-1">
                <p className="text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                  ₹{blk.amount.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                </p>
                <p className="text-[11px] text-slate-500 tabular-nums">
                  Bal After: ₹{blk.balanceAfter.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                </p>
                {blk.blockIndex >= 1 && !blk.isTampered && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => runAction('/api/ledger/simulate-tamper', { blockIndex: blk.blockIndex })}
                    className="text-[11px] text-amber-600 dark:text-amber-400 hover:underline cursor-pointer"
                  >
                    Tamper This Block
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Audit History */}
      <section className="nexus-glass rounded-2xl p-5 space-y-3">
        <h2 className="text-sm font-bold text-slate-900 dark:text-white">Ledger Integrity Verification History</h2>
        <div className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
          {auditHistory.map((item) => (
            <div key={item.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span
                  className={`font-mono font-bold ${
                    item.valid ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {item.action}
                </span>
                <span className="text-slate-600 dark:text-slate-300">{item.details}</span>
              </div>
              <span className="font-mono text-[11px] text-slate-500">{item.createdAt}</span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
