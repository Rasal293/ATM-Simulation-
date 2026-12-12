import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Download,
  History,
  Lock,
  Plus,
  RefreshCw,
  Shield,
  Sliders,
  Unlock,
  UserCog,
  Wrench,
} from 'lucide-react';
import { SIMULATION_SCENARIOS } from '../data/scenarios';
import { AdminOverviewResponse, AdminRole, AtmStatus, SimulationScenarioId } from '../types/atm';

interface AdminConsoleViewProps {
  onAtmUpdated: () => void;
}

const ROLE_DESCRIPTIONS: Record<AdminRole, string> = {
  SUPER_ADMIN: 'Full Access · Provision accounts, lock/unlock cards, control terminal hardware, and export reports.',
  TECHNICIAN: 'Hardware Ops · Change ATM availability, replenish cassettes, and run failure scenarios (account edits restricted).',
  AUDITOR: 'Read-Only Compliance · Inspect cardholder status, audit ledger, maintenance logs, and export reports.',
};

export const AdminConsoleView: React.FC<AdminConsoleViewProps> = ({ onAtmUpdated }) => {
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [activeRole, setActiveRole] = useState<AdminRole>('SUPER_ADMIN');
  const [selectedLoginRole, setSelectedLoginRole] = useState<AdminRole>('SUPER_ADMIN');
  const [authMode, setAuthMode] = useState<'LOADING' | 'NEEDS_SETUP' | 'LOCKED'>('LOADING');
  const [passcodeInput, setPasscodeInput] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [actionBanner, setActionBanner] = useState<{ tone: 'error' | 'info'; text: string } | null>(null);

  const [overview, setOverview] = useState<AdminOverviewResponse | null>(null);
  const [loadingOverview, setLoadingOverview] = useState(false);

  // Create demo user form
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('+1 (415) 555-0199');
  const [pin, setPin] = useState('');
  const [initialBalance, setInitialBalance] = useState('3500');
  const [dailyLimit, setDailyLimit] = useState('2500');
  const [cardTier, setCardTier] = useState('Platinum');
  const [createMsg, setCreateMsg] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/admin/auth/status')
      .then((r) => r.json())
      .then((d) => {
        setAuthMode(d.mode === 'NEEDS_SETUP' ? 'NEEDS_SETUP' : 'LOCKED');
      })
      .catch(() => setAuthMode('LOCKED'));
  }, []);

  const fetchOverview = async (token: string) => {
    setLoadingOverview(true);
    try {
      const res = await fetch('/api/admin/overview', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401) {
        setAdminToken(null);
        return;
      }
      const data = (await res.json()) as AdminOverviewResponse;
      setOverview(data);
      if (data.role) setActiveRole(data.role);
    } finally {
      setLoadingOverview(false);
    }
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    const endpoint = authMode === 'NEEDS_SETUP' ? '/api/admin/auth/setup' : '/api/admin/auth/login';
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ passcode: passcodeInput, role: selectedLoginRole }),
    });
    const data = await res.json();
    if (!res.ok) {
      setAuthError(data.error || 'Authentication failed.');
      return;
    }
    setAdminToken(data.token);
    setActiveRole(data.role || selectedLoginRole);
    setPasscodeInput('');
    setAuthMode('LOCKED');
    await fetchOverview(data.token);
  };

  const handleSwitchRole = async (nextRole: AdminRole) => {
    if (!adminToken) return;
    setActionBanner(null);
    const res = await fetch('/api/admin/auth/role', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ role: nextRole }),
    });
    const data = await res.json();
    if (res.ok) {
      setActiveRole(data.role);
      setActionBanner({ tone: 'info', text: `Demo RBAC role switched to ${data.role}.` });
      await fetchOverview(adminToken);
    } else {
      setActionBanner({ tone: 'error', text: data.error || 'Failed to switch role.' });
    }
  };

  const handleToggleLock = async (accountId: number, locked: boolean) => {
    if (!adminToken) return;
    setActionBanner(null);
    const res = await fetch(`/api/admin/accounts/${accountId}/lock`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ locked }),
    });
    const data = await res.json();
    if (!res.ok) {
      setActionBanner({ tone: 'error', text: data.error || 'Operation restricted for your role.' });
      return;
    }
    await fetchOverview(adminToken);
    onAtmUpdated();
  };

  const handleAtmStatusChange = async (status?: AtmStatus, replenishAmount?: number) => {
    if (!adminToken) return;
    setActionBanner(null);
    const res = await fetch('/api/admin/atm-status', {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ status, replenishAmount }),
    });
    const data = await res.json();
    if (!res.ok) {
      setActionBanner({ tone: 'error', text: data.error || 'Operation restricted for your role.' });
      return;
    }
    await fetchOverview(adminToken);
    onAtmUpdated();
  };

  const handleApplyScenario = async (scenario: SimulationScenarioId) => {
    if (!adminToken) return;
    setActionBanner(null);
    if (activeRole === 'AUDITOR') {
      setActionBanner({
        tone: 'error',
        text: 'AUDITOR role is read-only. Switch to SUPER_ADMIN or TECHNICIAN to trigger simulation scenarios.',
      });
      return;
    }
    const res = await fetch('/api/scenarios/apply', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ scenario }),
    });
    if (res.ok) {
      setActionBanner({ tone: 'info', text: `Scenario ${scenario} activated across simulated ATM hardware.` });
      await fetchOverview(adminToken);
      onAtmUpdated();
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminToken) return;
    setCreateMsg(null);
    setActionBanner(null);
    const res = await fetch('/api/admin/users', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        fullName,
        email,
        phone,
        pin,
        initialBalance: Number(initialBalance),
        dailyLimit: Number(dailyLimit),
        cardTier,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setCreateMsg(data.error || 'Failed to create demo user.');
      return;
    }
    setCreateMsg(`Created card ${data.cardNumber} for ${data.fullName} (Account ${data.accountNumber}).`);
    setFullName('');
    setEmail('');
    setPin('');
    await fetchOverview(adminToken);
    onAtmUpdated();
  };

  const handleExportReport = (format: 'json' | 'csv') => {
    if (!overview) return;
    if (format === 'json') {
      const blob = new Blob([JSON.stringify(overview, null, 2)], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `atm-nexus-system-report-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      return;
    }

    const lines = [
      'Section,Reference,ActorOrAccount,TypeOrAction,AmountOrStatus,Details,Timestamp',
      ...overview.recentTransactions.map((tx) =>
        [
          'TRANSACTION',
          tx.txRef,
          `"${(tx.holderName || '').replace(/"/g, '""')} (${tx.maskedAccount || ''})"`,
          tx.type,
          tx.amount.toFixed(2),
          `"${tx.description.replace(/"/g, '""')}"`,
          tx.createdAt,
        ].join(',')
      ),
      ...overview.maintenanceHistory.map((m) =>
        [
          'MAINTENANCE',
          `M-${m.id}`,
          m.actorRole,
          m.actionType,
          m.target,
          `"${m.details.replace(/"/g, '""')}"`,
          m.createdAt,
        ].join(',')
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `atm-nexus-system-report-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!adminToken) {
    return (
      <div className="max-w-md mx-auto rounded-xl nexus-glass bg-white dark:bg-slate-900/80 p-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-lg bg-cyan-500/15 text-cyan-600 dark:text-cyan-400">
            <Shield className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold">
              {authMode === 'NEEDS_SETUP' ? 'Claim Admin Console Passcode' : 'Admin Control Center Sign In'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {authMode === 'NEEDS_SETUP'
                ? 'Set an initial admin passcode to manage demo accounts, RBAC roles, and ATM hardware.'
                : 'Enter your admin passcode and select a demo RBAC role to inspect system operations.'}
            </p>
          </div>
        </div>

        {authError && (
          <div className="rounded-lg border border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/50 px-3.5 py-2 text-xs text-red-700 dark:text-red-300">
            {authError}
          </div>
        )}

        <form onSubmit={handleAuthSubmit} className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Demo Operator Role (RBAC)
            </label>
            <select
              value={selectedLoginRole}
              onChange={(e) => setSelectedLoginRole(e.target.value as AdminRole)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-medium"
            >
              <option value="SUPER_ADMIN">SUPER_ADMIN (Full Access)</option>
              <option value="TECHNICIAN">TECHNICIAN (Hardware & Cassettes)</option>
              <option value="AUDITOR">AUDITOR (Read-Only Compliance)</option>
            </select>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
              {ROLE_DESCRIPTIONS[selectedLoginRole]}
            </p>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              {authMode === 'NEEDS_SETUP' ? 'Choose Admin Passcode (min 4 chars)' : 'Admin Passcode'}
            </label>
            <input
              type="password"
              value={passcodeInput}
              onChange={(e) => setPasscodeInput(e.target.value)}
              placeholder="••••••••"
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
              required
            />
          </div>
          <button
            type="submit"
            disabled={authMode === 'LOADING'}
            className="w-full py-2.5 px-4 rounded-lg nexus-glow-btn text-white text-sm font-semibold transition-colors"
          >
            {authMode === 'NEEDS_SETUP' ? 'Claim & Open Admin Console' : 'Unlock Admin Console'}
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="space-y-6 nexus-page-enter">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold">ATM Operations & RBAC Control Center</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Role-gated demo administration, maintenance history auditing, cassette management, and system exports.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs">
            <UserCog className="w-3.5 h-3.5 text-cyan-500" />
            <span className="text-slate-500 dark:text-slate-400">Role:</span>
            <select
              value={activeRole}
              onChange={(e) => handleSwitchRole(e.target.value as AdminRole)}
              aria-label="Switch demo admin RBAC role"
              className="bg-transparent font-mono font-semibold text-slate-900 dark:text-white focus:outline-none"
            >
              <option value="SUPER_ADMIN">SUPER_ADMIN</option>
              <option value="TECHNICIAN">TECHNICIAN</option>
              <option value="AUDITOR">AUDITOR</option>
            </select>
          </div>

          <button
            type="button"
            onClick={() => handleExportReport('csv')}
            disabled={!overview}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium hover:border-cyan-500 disabled:opacity-40"
          >
            <Download className="w-3.5 h-3.5 text-cyan-500" />
            <span>CSV Report</span>
          </button>
          <button
            type="button"
            onClick={() => handleExportReport('json')}
            disabled={!overview}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium hover:border-cyan-500 disabled:opacity-40"
          >
            <Download className="w-3.5 h-3.5 text-cyan-500" />
            <span>JSON</span>
          </button>

          <button
            type="button"
            onClick={() => fetchOverview(adminToken)}
            disabled={loadingOverview}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium hover:border-cyan-500"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => setAdminToken(null)}
            className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium hover:border-rose-500"
          >
            Lock Console
          </button>
        </div>
      </div>

      {/* RBAC Role Scope Info */}
      <div className="rounded-xl border border-cyan-500/30 bg-cyan-50/70 dark:bg-cyan-950/25 px-4 py-2.5 text-xs text-cyan-900 dark:text-cyan-200 flex flex-wrap items-center justify-between gap-2">
        <span>
          <strong className="font-mono">{activeRole}</strong> · {ROLE_DESCRIPTIONS[activeRole]}
        </span>
        <span className="font-mono text-[11px] opacity-80">Server-enforced RBAC</span>
      </div>

      {actionBanner && (
        <div
          className={`flex items-center gap-2 rounded-xl border px-4 py-2.5 text-xs ${
            actionBanner.tone === 'error'
              ? 'border-rose-300 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200'
              : 'border-cyan-300 dark:border-cyan-900 bg-cyan-50 dark:bg-cyan-950/40 text-cyan-800 dark:text-cyan-200'
          }`}
        >
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{actionBanner.text}</span>
        </div>
      )}

      {overview && (
        <>
          {/* KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <MetricCard label="Total Card Accounts" value={String(overview.metrics.totalAccounts)} />
            <MetricCard label="Locked Cards" value={String(overview.metrics.lockedAccounts)} />
            <MetricCard
              label="Total Ledger Balances"
              value={`₹${overview.metrics.totalBalanceHeld.toLocaleString('en-US', { minimumFractionDigits: 2 })}`}
            />
            <MetricCard
              label="ATM Cash Cassette"
              value={`₹${overview.atmConfig.cashCassetteBalance.toLocaleString('en-US', { minimumFractionDigits: 2 })}`}
            />
          </div>

          {/* Hardware Availability, Scenarios & Create User */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-5 rounded-xl nexus-glass bg-white dark:bg-slate-900/75 p-5 space-y-4">
              <div className="flex items-center gap-2">
                <Wrench className="w-4 h-4 text-cyan-500" />
                <h3 className="text-sm font-semibold">Terminal Availability & Cash Cassette</h3>
              </div>
              <div className="flex items-center gap-2">
                {(['ONLINE', 'MAINTENANCE', 'OFFLINE'] as AtmStatus[]).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => handleAtmStatusChange(st)}
                    className={`flex-1 py-2 px-2 rounded-lg border text-xs font-semibold transition-colors ${
                      overview.atmConfig.status === st
                        ? 'bg-cyan-600 text-white border-cyan-600'
                        : 'border-slate-200 dark:border-slate-800 hover:border-cyan-500'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => handleAtmStatusChange(undefined, 10000)}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium hover:border-cyan-500"
                >
                  Replenish +₹10,000
                </button>
                <button
                  type="button"
                  onClick={() => handleAtmStatusChange(undefined, 25000)}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium hover:border-cyan-500"
                >
                  Replenish +₹25,000
                </button>
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                  <Sliders className="w-3.5 h-3.5 text-cyan-500" />
                  <span>Quick Scenario Launcher ({overview.atmConfig.activeScenario || 'NORMAL'})</span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {SIMULATION_SCENARIOS.map((sc) => (
                    <button
                      key={sc.id}
                      type="button"
                      onClick={() => handleApplyScenario(sc.id)}
                      className={`px-2 py-1.5 rounded-lg border text-[11px] font-medium text-left truncate transition-colors ${
                        overview.atmConfig.activeScenario === sc.id
                          ? 'border-cyan-500 bg-cyan-500/15 text-cyan-700 dark:text-cyan-300'
                          : 'border-slate-200 dark:border-slate-800 hover:border-cyan-500'
                      }`}
                    >
                      {sc.title}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <form
              onSubmit={handleCreateUser}
              className="lg:col-span-7 rounded-xl nexus-glass bg-white dark:bg-slate-900/75 p-5 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Plus className="w-4 h-4 text-cyan-500" />
                  <h3 className="text-sm font-semibold">Provision New Demo Cardholder</h3>
                </div>
                {activeRole !== 'SUPER_ADMIN' && (
                  <span className="text-[11px] text-amber-600 dark:text-amber-400 font-medium">
                    Requires SUPER_ADMIN
                  </span>
                )}
              </div>
              {createMsg && (
                <p className="text-xs text-cyan-700 dark:text-cyan-400 font-medium">{createMsg}</p>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Full Name"
                  className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
                  required
                />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Email address"
                  className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
                  required
                />
                <input
                  type="password"
                  maxLength={4}
                  inputMode="numeric"
                  value={pin}
                  onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  placeholder="4-digit PIN"
                  className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-xs"
                  required
                />
                <input
                  type="number"
                  value={initialBalance}
                  onChange={(e) => setInitialBalance(e.target.value)}
                  placeholder="Initial Balance"
                  className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-xs"
                  required
                />
                <input
                  type="number"
                  value={dailyLimit}
                  onChange={(e) => setDailyLimit(e.target.value)}
                  placeholder="Daily Limit"
                  className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-xs"
                  required
                />
                <select
                  value={cardTier}
                  onChange={(e) => setCardTier(e.target.value)}
                  className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
                >
                  <option value="Platinum">Platinum</option>
                  <option value="Classic">Classic</option>
                  <option value="Corporate">Corporate</option>
                </select>
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg nexus-glow-btn text-white text-xs font-semibold transition-colors"
                >
                  Create Demo Account
                </button>
              </div>
            </form>
          </div>

          {/* Demo Accounts Table */}
          <div className="rounded-xl nexus-glass bg-white dark:bg-slate-900/75 p-5">
            <h3 className="text-sm font-semibold mb-3">Registered Cardholder Accounts</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th className="py-2 pr-3 font-medium">Holder</th>
                    <th className="py-2 px-3 font-medium">Account No.</th>
                    <th className="py-2 px-3 font-medium">Card</th>
                    <th className="py-2 px-3 font-medium text-right">Balance</th>
                    <th className="py-2 px-3 font-medium text-right">Daily Used</th>
                    <th className="py-2 px-3 font-medium">Status</th>
                    <th className="py-2 pl-3 font-medium text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {overview.accounts.map((acc) => (
                    <tr key={acc.accountId}>
                      <td className="py-2.5 pr-3">
                        <p className="font-semibold">{acc.fullName}</p>
                        <p className="text-[11px] text-slate-500">{acc.email}</p>
                      </td>
                      <td className="py-2.5 px-3 font-mono">{acc.accountNumber}</td>
                      <td className="py-2.5 px-3 font-mono">{acc.maskedCard}</td>
                      <td className="py-2.5 px-3 text-right font-mono font-semibold tabular-nums">
                        ₹{acc.balance.toFixed(2)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        ₹{acc.dailyWithdrawn.toFixed(0)} / ₹{acc.dailyLimit.toFixed(0)}
                      </td>
                      <td className="py-2.5 px-3">
                        <span
                          className={
                            acc.isLocked
                              ? 'text-red-600 dark:text-red-400 font-semibold'
                              : 'text-emerald-600 dark:text-emerald-400 font-semibold'
                          }
                        >
                          {acc.isLocked ? `Locked (${acc.failedAttempts} fails)` : 'Active'}
                        </span>
                      </td>
                      <td className="py-2.5 pl-3 text-right">
                        <button
                          type="button"
                          onClick={() => handleToggleLock(acc.accountId, !acc.isLocked)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 hover:border-cyan-500 text-[11px] font-medium"
                        >
                          {acc.isLocked ? <Unlock className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
                          <span>{acc.isLocked ? 'Unlock' : 'Lock'}</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Maintenance & Scenario Audit Log */}
          <div className="rounded-xl nexus-glass bg-white dark:bg-slate-900/75 p-5">
            <div className="flex items-center gap-2 mb-3">
              <History className="w-4 h-4 text-cyan-500" />
              <h3 className="text-sm font-semibold">Maintenance & Scenario History Log</h3>
            </div>
            {overview.maintenanceHistory && overview.maintenanceHistory.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                      <th className="py-2 pr-3 font-medium">Action</th>
                      <th className="py-2 px-3 font-medium">Target</th>
                      <th className="py-2 px-3 font-medium">Actor Role</th>
                      <th className="py-2 px-3 font-medium">Details</th>
                      <th className="py-2 pl-3 font-medium">Timestamp</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {overview.maintenanceHistory.map((m) => (
                      <tr key={m.id}>
                        <td className="py-2 pr-3 font-mono font-semibold whitespace-nowrap">{m.actionType}</td>
                        <td className="py-2 px-3 font-mono whitespace-nowrap">{m.target}</td>
                        <td className="py-2 px-3 whitespace-nowrap text-cyan-700 dark:text-cyan-400">{m.actorRole}</td>
                        <td className="py-2 px-3 text-slate-600 dark:text-slate-300">{m.details}</td>
                        <td className="py-2 pl-3 font-mono text-slate-500 whitespace-nowrap">{m.createdAt}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No maintenance or scenario changes recorded yet.
              </p>
            )}
          </div>

          {/* System-Wide Audit Ledger */}
          <div className="rounded-xl nexus-glass bg-white dark:bg-slate-900/75 p-5">
            <h3 className="text-sm font-semibold mb-3">Recent System-Wide Transactions</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th className="py-2 pr-3 font-medium">Reference</th>
                    <th className="py-2 px-3 font-medium">Account</th>
                    <th className="py-2 px-3 font-medium">Type</th>
                    <th className="py-2 px-3 font-medium text-right">Amount</th>
                    <th className="py-2 px-3 font-medium">Description</th>
                    <th className="py-2 pl-3 font-medium">Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {overview.recentTransactions.map((tx) => (
                    <tr key={tx.txRef}>
                      <td className="py-2 pr-3 font-mono whitespace-nowrap">{tx.txRef}</td>
                      <td className="py-2 px-3 whitespace-nowrap">
                        {tx.holderName} · <span className="font-mono">{tx.maskedAccount}</span>
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap">{tx.type}</td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                        ₹{tx.amount.toFixed(2)}
                      </td>
                      <td className="py-2 px-3 text-slate-500 dark:text-slate-400">{tx.description}</td>
                      <td className="py-2 pl-3 font-mono text-slate-500 whitespace-nowrap">{tx.createdAt}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
};

const MetricCard: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <div className="rounded-xl nexus-glass bg-white dark:bg-slate-900/75 p-4">
    <p className="text-xs text-slate-500 dark:text-slate-400">{label}</p>
    <p className="text-xl font-bold font-mono tabular-nums mt-1">{value}</p>
  </div>
);
