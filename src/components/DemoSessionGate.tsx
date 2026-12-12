import React, { useState } from 'react';
import { CreditCard, KeyRound, LogOut, ShieldCheck } from 'lucide-react';
import { AccountSummary, AtmPublicStatus } from '../types/atm';

export interface SharedAtmSession {
  token: string;
  account: AccountSummary;
}

interface DemoSessionGateProps {
  session: SharedAtmSession | null;
  atmStatus: AtmPublicStatus | null;
  onSessionChange: (next: SharedAtmSession | null) => void;
  title?: string;
}

export const DemoSessionGate: React.FC<DemoSessionGateProps> = ({
  session,
  atmStatus,
  onSessionChange,
  title = 'Authenticated Customer Session',
}) => {
  const [busyCard, setBusyCard] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleQuickAuth = async (cardNumber: string, demoPin: string) => {
    setBusyCard(cardNumber);
    setError(null);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          cardNumber,
          pin: demoPin,
          authMethod: 'CARD_PIN',
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Unable to authenticate sandbox card.');
        return;
      }
      onSessionChange({ token: data.token, account: data.account });
    } catch {
      setError('Unable to reach authentication service.');
    } finally {
      setBusyCard(null);
    }
  };

  const handleSignOut = async () => {
    if (session?.token) {
      try {
        await fetch('/api/auth/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${session.token}` },
        });
      } catch {
        // ignore network error on logout
      }
    }
    onSessionChange(null);
  };

  if (session) {
    return (
      <div className="nexus-glass rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
          <div className="text-xs min-w-0">
            <span className="font-semibold text-slate-900 dark:text-white">{session.account.holderName}</span>
            <span className="mx-2 text-slate-400">·</span>
            <span className="font-mono text-slate-600 dark:text-slate-300">{session.account.maskedAccount}</span>
            <span className="mx-2 text-slate-400">·</span>
            <span className="font-mono font-semibold text-cyan-700 dark:text-cyan-400 tabular-nums">
              Balance ₹{session.account.balance.toLocaleString('en-US', { minimumFractionDigits: 2 })}
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={handleSignOut}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-rose-500 hover:text-rose-600 dark:hover:text-rose-400 transition-colors cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>End Session</span>
        </button>
      </div>
    );
  }

  return (
    <div className="nexus-glass rounded-xl p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-white">
          <KeyRound className="w-4 h-4 text-cyan-500" />
          <span>{title} Required for Account Actions</span>
        </div>
        <span className="text-[11px] text-slate-500 dark:text-slate-400">
          Select a fictional sandbox card (PIN verified server-side via BCrypt)
        </span>
      </div>

      {error && (
        <p className="text-xs text-rose-600 dark:text-rose-400 font-medium">{error}</p>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
        {(atmStatus?.demoAccounts || []).slice(0, 4).map((acc) => (
          <button
            key={acc.accountNumber}
            type="button"
            disabled={busyCard !== null || acc.isLocked}
            onClick={() => handleQuickAuth(acc.cardNumber, acc.demoPin)}
            className="flex items-center justify-between gap-2 p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white/70 dark:bg-slate-950/60 hover:border-cyan-500 text-left transition-colors cursor-pointer disabled:opacity-50"
          >
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">{acc.holderName}</p>
              <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                {acc.maskedCard} · PIN {acc.demoPin}
              </p>
            </div>
            <CreditCard className="w-4 h-4 text-cyan-500 shrink-0" />
          </button>
        ))}
      </div>
    </div>
  );
};
