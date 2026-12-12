import React, { Suspense, useEffect, useMemo, useState } from 'react';
import {
  ArrowDownToLine,
  ArrowLeftRight,
  ArrowUpFromLine,
  Banknote,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Eye,
  FileText,
  KeyRound,
  Lock,
  LogOut,
  Nfc,
  Pause,
  Play,
  RefreshCw,
  Scan,
  Search,
  ShieldAlert,
  Sparkles,
  Timer,
  UserCheck,
  Wallet,
} from 'lucide-react';
import { ATM_COMPONENT_MAP, SIMULATION_PIPELINES } from '../data/atmComponents';
import { TRANSLATIONS } from '../i18n/translations';
import {
  AccountSummary,
  AppLanguage,
  AtmComponentHealthStatus,
  AtmComponentId,
  AtmPublicStatus,
  AuthMethod,
  BeneficiaryItem,
  DenominationBreakdown,
  ReceiptData,
  TransactionRecord,
  TransactionType,
} from '../types/atm';
import { ReceiptModal } from './ReceiptModal';

const AtmSceneCanvas = React.lazy(() =>
  import('../three/AtmSceneCanvas').then((m) => ({ default: m.AtmSceneCanvas }))
);

export type DashboardPanel = 'HOME' | 'WITHDRAW' | 'DEPOSIT' | 'BALANCE' | 'TRANSFER' | 'STATEMENT' | 'PIN';

interface AtmBankingViewProps {
  atmStatus: AtmPublicStatus | null;
  onRefreshStatus: () => void;
  onOpenExplorerWithComponent: (id?: AtmComponentId) => void;
  voiceAction?: { panel?: DashboardPanel; amount?: number | null; nonce: number } | null;
  language?: AppLanguage;
  sharedSession?: { token: string; account: AccountSummary } | null;
  onSessionChange?: (next: { token: string; account: AccountSummary } | null) => void;
}

export const AtmBankingView: React.FC<AtmBankingViewProps> = ({
  atmStatus,
  onRefreshStatus,
  onOpenExplorerWithComponent,
  voiceAction,
  language = 'en',
  sharedSession,
  onSessionChange,
}) => {
  const t = (TRANSLATIONS[language] || TRANSLATIONS.en).atmInstructions;
  // Auth token kept strictly in React memory (never localStorage)
  const [token, setToken] = useState<string | null>(sharedSession?.token ?? null);
  const [account, setAccount] = useState<AccountSummary | null>(sharedSession?.account ?? null);
  const [beneficiaries, setBeneficiaries] = useState<BeneficiaryItem[]>([]);
  const [panel, setPanel] = useState<DashboardPanel>('HOME');

  // Login form state
  const [cardInput, setCardInput] = useState('4532 8810 4421 9012');
  const [pinInput, setPinInput] = useState('');
  const [authMethod, setAuthMethod] = useState<AuthMethod>('CARD_PIN');
  const [authLoading, setAuthLoading] = useState(false);

  // Feedback alerts
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Operation forms
  const [withdrawAmount, setWithdrawAmount] = useState('100');
  const [depositAmount, setDepositAmount] = useState('250');
  const [transferTarget, setTransferTarget] = useState('100045003308');
  const [transferAmount, setTransferAmount] = useState('150');
  const [transferNote, setTransferNote] = useState('');
  const [saveBeneficiary, setSaveBeneficiary] = useState(true);

  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [opBusy, setOpBusy] = useState(false);

  // Transactions & filtering
  const [transactions, setTransactions] = useState<TransactionRecord[]>([]);
  const [txLoading, setTxLoading] = useState(false);
  const [txTypeFilter, setTxTypeFilter] = useState('ALL');
  const [txStatusFilter, setTxStatusFilter] = useState('ALL');
  const [txSearch, setTxSearch] = useState('');
  const [txLimit, setTxLimit] = useState(10);

  // Receipt modal
  const [activeReceipt, setActiveReceipt] = useState<ReceiptData | null>(null);

  // Session countdown timer
  const [secondsLeft, setSecondsLeft] = useState<number>(0);

  // Synchronized 3D ATM Digital Twin pipeline & Transaction Replay state
  const [pipelineKey, setPipelineKey] = useState<string>('IDLE');
  const [twinSelectedId, setTwinSelectedId] = useState<AtmComponentId | null>('display_screen');
  const [twinXray, setTwinXray] = useState<boolean>(false);
  const [lastDispensedNotes, setLastDispensedNotes] = useState<DenominationBreakdown[] | null>(null);
  const [replayTx, setReplayTx] = useState<TransactionRecord | null>(null);
  const [replayStepIdx, setReplayStepIdx] = useState<number>(0);
  const [replayPlaying, setReplayPlaying] = useState<boolean>(false);

  const activePipeline = SIMULATION_PIPELINES[pipelineKey] || SIMULATION_PIPELINES.IDLE;

  const componentHealthMap = useMemo(() => {
    const map: Partial<Record<AtmComponentId, AtmComponentHealthStatus>> = {};
    for (const c of atmStatus?.componentHealth || []) {
      map[c.componentId] = c.status;
    }
    return map;
  }, [atmStatus]);

  const offlineComponents = useMemo(
    () => (atmStatus?.componentHealth || []).filter((c) => c.status === 'Offline'),
    [atmStatus]
  );

  // Sync voice commands to banking tabs/amounts
  useEffect(() => {
    if (!voiceAction) return;
    if (voiceAction.panel && account) {
      setPanel(voiceAction.panel);
      if (voiceAction.panel === 'WITHDRAW') setPipelineKey('CASH_WITHDRAW');
      if (voiceAction.panel === 'DEPOSIT') setPipelineKey('CASH_DEPOSIT');
      if (voiceAction.panel === 'TRANSFER') setPipelineKey('TRANSFER');
      if (voiceAction.panel === 'STATEMENT') setPipelineKey('RECEIPT_PRINT');
      if (voiceAction.panel === 'PIN') setPipelineKey('PIN_CHANGE');
      if (voiceAction.panel === 'BALANCE') handleBalanceEnquiry();
    }
    if (voiceAction.amount && voiceAction.amount > 0) {
      if (voiceAction.panel === 'DEPOSIT') setDepositAmount(String(voiceAction.amount));
      else if (voiceAction.panel === 'TRANSFER') setTransferAmount(String(voiceAction.amount));
      else setWithdrawAmount(String(voiceAction.amount));
    }
  }, [voiceAction]);

  // Step-by-step Transaction Replay timer
  useEffect(() => {
    if (!replayTx) return;
    const step = activePipeline.steps[replayStepIdx];
    if (step) {
      setTwinSelectedId(step.componentId);
      const spec = ATM_COMPONENT_MAP[step.componentId];
      if (spec?.category === 'Internal Core') {
        setTwinXray(true);
      }
    }
  }, [replayTx, replayStepIdx, activePipeline]);

  useEffect(() => {
    if (!replayTx || !replayPlaying) return;
    const timer = window.setInterval(() => {
      setReplayStepIdx((prev) => {
        if (prev + 1 >= activePipeline.steps.length) {
          setReplayPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, 1800);
    return () => window.clearInterval(timer);
  }, [replayTx, replayPlaying, activePipeline.steps.length]);

  const startTransactionReplay = (tx: TransactionRecord) => {
    const mapTypeToPipeline: Record<TransactionType, string> = {
      WITHDRAWAL: 'CASH_WITHDRAW',
      DEPOSIT: 'CASH_DEPOSIT',
      TRANSFER_OUT: 'TRANSFER',
      TRANSFER_IN: 'TRANSFER',
      BALANCE_ENQUIRY: 'BALANCE_ENQUIRY',
      PIN_CHANGE: 'PIN_CHANGE',
    };
    const nextPipe = mapTypeToPipeline[tx.type] || 'IDLE';
    setPipelineKey(nextPipe);
    setReplayTx(tx);
    setReplayStepIdx(0);
    setReplayPlaying(true);
  };

  useEffect(() => {
    if (!account || !token) return;
    const updateTimer = () => {
      const rem = Math.max(0, Math.floor((account.expiresAt - Date.now()) / 1000));
      setSecondsLeft(rem);
      if (rem === 0) {
        setToken(null);
        setAccount(null);
        setPanel('HOME');
        setPipelineKey('IDLE');
        setErrorMsg('Your ATM session timed out automatically due to inactivity.');
      }
    };
    updateTimer();
    const id = window.setInterval(updateTimer, 1000);
    return () => window.clearInterval(id);
  }, [account, token]);

  const fetchAccountAndTransactions = async (
    authToken: string,
    type = txTypeFilter,
    status = txStatusFilter,
    search = txSearch,
    limit = txLimit
  ) => {
    setTxLoading(true);
    try {
      const [accRes, txRes] = await Promise.all([
        fetch('/api/atm/account', {
          headers: { Authorization: `Bearer ${authToken}` },
        }),
        fetch(
          `/api/atm/transactions?type=${encodeURIComponent(type)}&status=${encodeURIComponent(
            status
          )}&search=${encodeURIComponent(search)}&limit=${limit}`,
          {
            headers: { Authorization: `Bearer ${authToken}` },
          }
        ),
      ]);
      if (accRes.status === 401 || txRes.status === 401) {
        setToken(null);
        setAccount(null);
        setErrorMsg('Session expired. Please sign in again.');
        return;
      }
      const accData = await accRes.json();
      const txData = await txRes.json();
      if (accData.account) setAccount(accData.account);
      if (accData.beneficiaries) setBeneficiaries(accData.beneficiaries);
      if (txData.transactions) setTransactions(txData.transactions);
    } finally {
      setTxLoading(false);
    }
  };

  useEffect(() => {
    if (sharedSession && sharedSession.token !== token) {
      setToken(sharedSession.token);
      setAccount(sharedSession.account);
      fetchAccountAndTransactions(sharedSession.token);
    } else if (!sharedSession && token) {
      setToken(null);
      setAccount(null);
      setTransactions([]);
    }
  }, [sharedSession?.token]);

  useEffect(() => {
    if (token) {
      fetchAccountAndTransactions(token, txTypeFilter, txStatusFilter, txSearch, txLimit);
    }
  }, [txTypeFilter, txStatusFilter, txSearch, txLimit]);

  const handleLogin = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setPipelineKey(authMethod === 'CONTACTLESS_NFC' ? 'NFC_TAP' : 'CARD_AUTH');
    setAuthLoading(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          cardNumber: cardInput,
          pin: pinInput,
          authMethod,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Authentication failed.');
        onRefreshStatus();
        return;
      }
      setToken(data.token);
      setAccount(data.account);
      onSessionChange?.({ token: data.token, account: data.account });
      setPinInput('');
      setPanel('HOME');
      setSuccessMsg(`Welcome back, ${data.account.holderName}. Session secured via ${authMethod === 'CONTACTLESS_NFC' ? 'Contactless NFC' : 'EMV Chip & PIN'}.`);
      await fetchAccountAndTransactions(data.token);
      onRefreshStatus();
    } catch {
      setErrorMsg('Network error communicating with ATM backend.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = async () => {
    if (token) {
      try {
        await fetch('/api/auth/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        });
      } catch {
        // ignore network error on logout
      }
    }
    setToken(null);
    setAccount(null);
    onSessionChange?.(null);
    setTransactions([]);
    setPanel('HOME');
    setPipelineKey('IDLE');
    setErrorMsg(null);
    setSuccessMsg('Card ejected and session closed safely.');
  };

  const handleExtendSession = async () => {
    if (!token) return;
    const res = await fetch('/api/auth/session/ping', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await res.json();
    if (res.ok && account) {
      setAccount({ ...account, expiresAt: data.expiresAt });
    }
  };

  const handleBalanceEnquiry = async () => {
    if (!token) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setPipelineKey('BALANCE_ENQUIRY');
    setPanel('BALANCE');
    const res = await fetch('/api/atm/balance-enquiry', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await res.json();
    if (res.ok) {
      setAccount(data.account);
      await fetchAccountAndTransactions(token);
    }
  };

  const handleWithdraw = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || opBusy) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setPipelineKey('CASH_WITHDRAW');
    setOpBusy(true);
    const idempotencyKey = `wd-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    try {
      const res = await fetch('/api/atm/withdraw', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ amount: Number(withdrawAmount), idempotencyKey }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Cash withdrawal failed.');
        return;
      }
      setAccount(data.account);
      setLastDispensedNotes(data.dispensedNotes || null);
      const noteText =
        Array.isArray(data.dispensedNotes) && data.dispensedNotes.length > 0
          ? ` (${data.dispensedNotes.map((n: DenominationBreakdown) => `${n.count}x₹${n.denomination}`).join(' + ')})`
          : '';
      setSuccessMsg(
        `Dispensed ₹${Number(withdrawAmount).toFixed(2)}${noteText}.${
          data.printerOfflineWarning ? ' Printer simulated offline—digital QR receipt ready.' : ' Collect your notes and QR receipt.'
        }`
      );
      if (data.receipt) {
        setActiveReceipt(data.receipt);
        setPipelineKey('RECEIPT_PRINT');
      }
      await fetchAccountAndTransactions(token);
      onRefreshStatus();
    } finally {
      setOpBusy(false);
    }
  };

  const handleDeposit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || opBusy) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setPipelineKey('CASH_DEPOSIT');
    setOpBusy(true);
    const idempotencyKey = `dep-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    try {
      const res = await fetch('/api/atm/deposit', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ amount: Number(depositAmount), idempotencyKey }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Cash deposit failed.');
        return;
      }
      setAccount(data.account);
      setSuccessMsg(`Deposited ₹${Number(depositAmount).toFixed(2)} into your account.`);
      if (data.receipt) {
        setActiveReceipt(data.receipt);
        setPipelineKey('RECEIPT_PRINT');
      }
      await fetchAccountAndTransactions(token);
      onRefreshStatus();
    } finally {
      setOpBusy(false);
    }
  };

  const handleTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || opBusy) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setPipelineKey('TRANSFER');
    setOpBusy(true);
    const idempotencyKey = `trf-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    try {
      const res = await fetch('/api/atm/transfer', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          targetAccountNumber: transferTarget,
          amount: Number(transferAmount),
          note: transferNote,
          saveBeneficiary,
          idempotencyKey,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Money transfer failed.');
        return;
      }
      setAccount(data.account);
      setTransferNote('');
      setSuccessMsg(`Transferred ₹${Number(transferAmount).toFixed(2)} successfully.`);
      if (data.receipt) {
        setActiveReceipt(data.receipt);
        setPipelineKey('RECEIPT_PRINT');
      }
      await fetchAccountAndTransactions(token);
    } finally {
      setOpBusy(false);
    }
  };

  const handleChangePin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || opBusy) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setPipelineKey('PIN_CHANGE');
    setOpBusy(true);
    try {
      const res = await fetch('/api/atm/change-pin', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ currentPin, newPin, confirmPin }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'PIN update failed.');
        return;
      }
      setCurrentPin('');
      setNewPin('');
      setConfirmPin('');
      setSuccessMsg(data.message);
      await fetchAccountAndTransactions(token);
    } finally {
      setOpBusy(false);
    }
  };

  const handleOpenReceipt = async (txRef: string) => {
    if (!token) return;
    setPipelineKey('RECEIPT_PRINT');
    const res = await fetch(`/api/atm/transactions/${encodeURIComponent(txRef)}/receipt`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await res.json();
    if (res.ok && data.receipt) {
      setActiveReceipt(data.receipt);
    }
  };

  const appendPinDigit = (d: string) => {
    if (pinInput.length < 4) setPinInput((p) => p + d);
  };

  const dailyPct = useMemo(() => {
    if (!account || account.dailyLimit <= 0) return 0;
    return Math.min(100, Math.round((account.dailyWithdrawn / account.dailyLimit) * 100));
  }, [account]);

  const formatCountdown = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* LEFT: ATM Banking Terminal */}
      <div className="lg:col-span-7 space-y-5">
        {offlineComponents.length > 0 && (
          <div className="flex items-start justify-between gap-3 rounded-lg border border-amber-300 dark:border-amber-900/80 bg-amber-50 dark:bg-amber-950/40 px-4 py-3 text-xs text-amber-900 dark:text-amber-200">
            <div className="flex items-start gap-2">
              <ShieldAlert className="w-4 h-4 mt-0.5 shrink-0 text-amber-600 dark:text-amber-400" />
              <span>
                <strong>Simulated Fault Active:</strong>{' '}
                {offlineComponents.map((c) => ATM_COMPONENT_MAP[c.componentId]?.name || c.componentId).join(', ')}{' '}
                currently offline in Maintenance Simulator.
              </span>
            </div>
            <button
              type="button"
              onClick={() => onOpenExplorerWithComponent(offlineComponents[0].componentId)}
              className="font-semibold underline shrink-0"
            >
              Inspect
            </button>
          </div>
        )}
        {errorMsg && (
          <div className="flex items-start gap-2.5 rounded-lg border border-red-300 dark:border-red-900/80 bg-red-50 dark:bg-red-950/50 px-4 py-3 text-sm text-red-800 dark:text-red-200">
            <ShieldAlert className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}
        {successMsg && (
          <div className="flex items-start gap-2.5 rounded-lg border border-emerald-300 dark:border-emerald-900/80 bg-emerald-50 dark:bg-emerald-950/50 px-4 py-3 text-sm text-emerald-800 dark:text-emerald-200">
            <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        {!account ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            {/* Hero Auth Header */}
            <div className="px-6 py-5 bg-gradient-to-r from-slate-900 via-blue-950 to-slate-900 text-white border-b border-slate-800">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs text-sky-300 font-medium">Encrypted Terminal Authentication</p>
                  <h2 className="text-xl font-bold tracking-tight mt-0.5">
                    {t.insertCardTitle}
                  </h2>
                </div>
                <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-950/70 border border-slate-700/80">
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMethod('CARD_PIN');
                      setPipelineKey('CARD_AUTH');
                    }}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                      authMethod === 'CARD_PIN'
                        ? 'bg-sky-600 text-white'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    <CreditCard className="w-3.5 h-3.5" />
                    <span>{t.cardAndPin}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMethod('CONTACTLESS_NFC');
                      setPipelineKey('NFC_TAP');
                    }}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                      authMethod === 'CONTACTLESS_NFC'
                        ? 'bg-sky-600 text-white'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    <Nfc className="w-3.5 h-3.5" />
                    <span>{t.nfcTap}</span>
                  </button>
                </div>
              </div>
            </div>

            <div className="p-6 grid grid-cols-1 md:grid-cols-12 gap-6">
              <form onSubmit={handleLogin} className="md:col-span-7 space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                    {t.cardNumberLabel}
                  </label>
                  <input
                    type="text"
                    value={cardInput}
                    onChange={(e) => setCardInput(e.target.value)}
                    placeholder="4532 8810 4421 9012"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                    {t.pinLabel}
                  </label>
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={4}
                    value={pinInput}
                    onChange={(e) => setPinInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    placeholder="••••"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-lg tracking-[0.45em] focus:outline-none focus:ring-2 focus:ring-sky-500"
                    required
                  />
                </div>

                <button
                  type="submit"
                  disabled={authLoading}
                  className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg nexus-glow-btn disabled:opacity-50 text-white text-sm font-semibold transition-colors"
                >
                  <Lock className="w-4 h-4" />
                  <span>{authLoading ? t.verifyingBtn : t.authenticateBtn}</span>
                </button>

                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {t.securityNote}
                </p>
              </form>

              {/* Tactile On-Screen EPP Keypad */}
              <div className="md:col-span-5 flex flex-col justify-between rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3.5">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
                  Encrypted PIN Pad
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
                    <button
                      key={digit}
                      type="button"
                      onClick={() => appendPinDigit(digit)}
                      className="h-10 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-sky-50 dark:hover:bg-slate-800 font-mono font-semibold text-sm transition-colors"
                    >
                      {digit}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setPinInput('')}
                    className="h-10 rounded-md bg-amber-500/15 border border-amber-500/40 text-amber-700 dark:text-amber-300 text-xs font-semibold hover:bg-amber-500/25 transition-colors"
                  >
                    Clear
                  </button>
                  <button
                    type="button"
                    onClick={() => appendPinDigit('0')}
                    className="h-10 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-sky-50 dark:hover:bg-slate-800 font-mono font-semibold text-sm transition-colors"
                  >
                    0
                  </button>
                  <button
                    type="button"
                    onClick={() => setPinInput((p) => p.slice(0, -1))}
                    className="h-10 rounded-md bg-red-500/15 border border-red-500/40 text-red-700 dark:text-red-300 text-xs font-semibold hover:bg-red-500/25 transition-colors"
                  >
                    Del
                  </button>
                </div>
              </div>
            </div>

            {/* Demo Mode Sample Accounts */}
            {atmStatus && atmStatus.demoAccounts.length > 0 && (
              <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60">
                <div className="flex items-center justify-between gap-2 mb-3">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                    <Sparkles className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                    <span>Demo Mode Sample Cards (Click to Auto-Fill)</span>
                  </div>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    Fictional Sandbox Accounts
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {atmStatus.demoAccounts.map((demo) => (
                    <button
                      key={demo.accountNumber}
                      type="button"
                      onClick={() => {
                        setCardInput(demo.cardNumber);
                        if (demo.demoPin !== '••••') setPinInput(demo.demoPin);
                        setErrorMsg(null);
                      }}
                      className="flex items-center justify-between gap-3 text-left px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-sky-500 transition-colors"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold truncate">{demo.holderName}</p>
                        <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                          {demo.maskedCard} · {demo.cardTier}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <span className="text-[11px] font-mono font-semibold text-sky-700 dark:text-sky-400">
                          PIN {demo.demoPin}
                        </span>
                        {demo.isLocked && (
                          <p className="text-[10px] font-medium text-red-600 dark:text-red-400">Locked</p>
                        )}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-5">
            {/* Authenticated Account Hero Summary */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-gradient-to-br from-slate-900 via-blue-950 to-slate-900 text-white p-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 text-xs text-sky-300">
                    <UserCheck className="w-3.5 h-3.5" />
                    <span>{account.cardTier} Member</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">{account.maskedAccount}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">{account.maskedCard}</span>
                  </div>
                  <h2 className="text-xl font-bold mt-1">{account.holderName}</h2>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleExtendSession}
                    title="Extend automatic session timeout"
                    className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-800 border border-slate-700 text-xs font-mono text-sky-200 whitespace-nowrap"
                  >
                    <Timer className="w-3.5 h-3.5" />
                    <span>{formatCountdown(secondsLeft)}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-600/90 hover:bg-red-600 text-xs font-semibold text-white whitespace-nowrap transition-colors"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>{t.exitAtm}</span>
                  </button>
                </div>
              </div>

              <div className="mt-5 pt-5 border-t border-white/10 grid grid-cols-1 sm:grid-cols-2 gap-5 items-end">
                <div>
                  <p className="text-xs text-slate-300">{t.availableBalance}</p>
                  <p className="text-3xl font-bold font-mono tabular-nums tracking-tight mt-0.5">
                    ₹{account.balance.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </p>
                </div>
                <div>
                  <div className="flex items-center justify-between text-xs text-slate-300 mb-1.5">
                    <span>{t.dailyLimit}</span>
                    <span className="font-mono tabular-nums">
                      ₹{account.dailyWithdrawn.toFixed(0)} / ₹{account.dailyLimit.toFixed(0)}
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-sky-400 transition-all duration-300"
                      style={{ width: `${dailyPct}%` }}
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* ATM Function Navigation Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
              {[
                { id: 'HOME' as DashboardPanel, label: t.overview, icon: Wallet, pipe: 'IDLE' },
                { id: 'WITHDRAW' as DashboardPanel, label: t.withdraw, icon: ArrowUpFromLine, pipe: 'CASH_WITHDRAW' },
                { id: 'DEPOSIT' as DashboardPanel, label: t.deposit, icon: ArrowDownToLine, pipe: 'CASH_DEPOSIT' },
                { id: 'BALANCE' as DashboardPanel, label: t.balance, icon: Eye, pipe: 'BALANCE_ENQUIRY' },
                { id: 'TRANSFER' as DashboardPanel, label: t.transfer, icon: ArrowLeftRight, pipe: 'TRANSFER' },
                { id: 'STATEMENT' as DashboardPanel, label: t.statement, icon: FileText, pipe: 'RECEIPT_PRINT' },
                { id: 'PIN' as DashboardPanel, label: t.changePin, icon: KeyRound, pipe: 'PIN_CHANGE' },
              ].map((item) => {
                const Icon = item.icon;
                const active = panel === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setErrorMsg(null);
                      setSuccessMsg(null);
                      if (item.id === 'BALANCE') {
                        handleBalanceEnquiry();
                      } else {
                        setPanel(item.id);
                        setPipelineKey(item.pipe);
                      }
                    }}
                    className={`flex flex-col items-center justify-center gap-1.5 py-2.5 px-2 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-sky-700 text-white border-sky-700'
                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-sky-500'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Active Panel Content */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
              {panel === 'HOME' && (
                <div className="space-y-5">
                  <div className="flex items-center justify-between">
                    <h3 className="text-base font-semibold">Recent Mini Statement</h3>
                    <button
                      type="button"
                      onClick={() => setPanel('STATEMENT')}
                      className="text-xs font-medium text-sky-700 dark:text-sky-400 hover:underline"
                    >
                      View Full Statement & Filters
                    </button>
                  </div>
                  <TransactionTable
                    transactions={transactions.slice(0, 5)}
                    loading={txLoading}
                    onViewReceipt={handleOpenReceipt}
                    onReplayTx={startTransactionReplay}
                    replayingTxRef={replayTx?.txRef}
                  />
                </div>
              )}

              {panel === 'WITHDRAW' && (
                <form onSubmit={handleWithdraw} className="space-y-5">
                  <div>
                    <h3 className="text-base font-semibold">Cash Withdrawal</h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Select a quick amount or enter a custom multiple of ₹10. Remaining daily limit: ₹
                      {account.remainingDailyLimit.toFixed(2)}.
                    </p>
                  </div>

                  {/* Live Cash Availability by Denomination */}
                  {atmStatus?.cassettes && atmStatus.cassettes.length > 0 && (
                    <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3">
                      <div className="flex items-center justify-between text-xs mb-2">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-300">
                          <Banknote className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                          <span>Simulated Vault Denomination Inventory</span>
                        </span>
                        <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                          Total ₹{atmStatus.cashCassetteBalance.toLocaleString('en-US')}
                        </span>
                      </div>
                      <div className="grid grid-cols-4 gap-2 text-xs">
                        {atmStatus.cassettes.map((c) => (
                          <div
                            key={c.denomination}
                            className="rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-2.5 py-1.5"
                          >
                            <div className="flex items-center justify-between font-mono font-semibold">
                              <span>₹{c.denomination}</span>
                              <span className={c.noteCount === 0 ? 'text-red-500' : 'text-emerald-600 dark:text-emerald-400'}>
                                {c.noteCount} notes
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {lastDispensedNotes && lastDispensedNotes.length > 0 && (
                    <div className="rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/30 px-3.5 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-emerald-800 dark:text-emerald-300">Last Dispensed Note Mix:</span>
                      <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                        {lastDispensedNotes.map((n) => `${n.count} × ₹${n.denomination}`).join(' · ')}
                      </span>
                    </div>
                  )}

                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                    {[20, 40, 60, 100, 200, 500].map((amt) => (
                      <button
                        key={amt}
                        type="button"
                        onClick={() => setWithdrawAmount(String(amt))}
                        className={`py-2.5 rounded-lg border font-mono text-sm font-semibold transition-colors ${
                          withdrawAmount === String(amt)
                            ? 'bg-sky-700 text-white border-sky-700'
                            : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 hover:border-sky-500'
                        }`}
                      >
                        ₹{amt}
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                        Custom Withdrawal Amount (INR)
                      </label>
                      <input
                        type="number"
                        min={10}
                        step={10}
                        max={10000}
                        value={withdrawAmount}
                        onChange={(e) => setWithdrawAmount(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-sm"
                        required
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={opBusy}
                      className="py-2.5 px-4 rounded-lg bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white text-sm font-semibold transition-colors whitespace-nowrap"
                    >
                      {opBusy ? 'Dispensing...' : 'Withdraw Cash'}
                    </button>
                  </div>
                </form>
              )}

              {panel === 'DEPOSIT' && (
                <form onSubmit={handleDeposit} className="space-y-5">
                  <div>
                    <h3 className="text-base font-semibold">Cash Deposit (Bunch Note Acceptor)</h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Simulated automated note acceptance validates cash and credits your account immediately.
                    </p>
                  </div>

                  <div className="grid grid-cols-4 gap-2">
                    {[50, 100, 250, 500].map((amt) => (
                      <button
                        key={amt}
                        type="button"
                        onClick={() => setDepositAmount(String(amt))}
                        className={`py-2.5 rounded-lg border font-mono text-sm font-semibold transition-colors ${
                          depositAmount === String(amt)
                            ? 'bg-emerald-700 text-white border-emerald-700'
                            : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 hover:border-emerald-500'
                        }`}
                      >
                        +₹{amt}
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                        Deposit Amount (INR)
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={25000}
                        step="0.01"
                        value={depositAmount}
                        onChange={(e) => setDepositAmount(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-sm"
                        required
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={opBusy}
                      className="py-2.5 px-4 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-sm font-semibold transition-colors whitespace-nowrap"
                    >
                      {opBusy ? 'Accepting...' : 'Confirm Deposit'}
                    </button>
                  </div>
                </form>
              )}

              {panel === 'BALANCE' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-base font-semibold">Secure Balance Enquiry</h3>
                    <button
                      type="button"
                      onClick={handleBalanceEnquiry}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Refresh Ledger</span>
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 text-sm">
                    <div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">Account Holder</p>
                      <p className="font-semibold mt-0.5">{account.holderName}</p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">Masked Account</p>
                      <p className="font-mono mt-0.5">{account.maskedAccount}</p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">Available Balance</p>
                      <p className="font-mono text-lg font-bold text-sky-700 dark:text-sky-400 mt-0.5 tabular-nums">
                        ₹{account.balance.toFixed(2)}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">Remaining Daily Withdrawal</p>
                      <p className="font-mono text-lg font-semibold mt-0.5 tabular-nums">
                        ₹{account.remainingDailyLimit.toFixed(2)}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {panel === 'TRANSFER' && (
                <form onSubmit={handleTransfer} className="space-y-4">
                  <div>
                    <h3 className="text-base font-semibold">Money Transfer</h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Atomic database transfer updates both source and beneficiary accounts simultaneously.
                    </p>
                  </div>

                  {beneficiaries.length > 0 && (
                    <div>
                      <p className="text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                        Saved Beneficiaries
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {beneficiaries.map((b) => (
                          <button
                            key={b.id}
                            type="button"
                            onClick={() => setTransferTarget(b.beneficiaryAccountNumber)}
                            className={`px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
                              transferTarget === b.beneficiaryAccountNumber
                                ? 'bg-sky-700 text-white border-sky-700'
                                : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 hover:border-sky-500'
                            }`}
                          >
                            {b.beneficiaryName} · {b.beneficiaryAccountNumber.slice(-4)}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                        Beneficiary Account Number
                      </label>
                      <input
                        type="text"
                        value={transferTarget}
                        onChange={(e) => setTransferTarget(e.target.value)}
                        placeholder="100045003308"
                        className="w-full px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-sm"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                        Transfer Amount (INR)
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={50000}
                        step="0.01"
                        value={transferAmount}
                        onChange={(e) => setTransferAmount(e.target.value)}
                        className="w-full px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-sm"
                        required
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Reference Memo (Optional)
                    </label>
                    <input
                      type="text"
                      value={transferNote}
                      onChange={(e) => setTransferNote(e.target.value)}
                      placeholder="Invoice or rent settlement"
                      className="w-full px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={saveBeneficiary}
                        onChange={(e) => setSaveBeneficiary(e.target.checked)}
                        className="rounded border-slate-300"
                      />
                      <span>Save beneficiary for quick transfers</span>
                    </label>
                    <button
                      type="submit"
                      disabled={opBusy}
                      className="py-2.5 px-5 rounded-lg bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white text-sm font-semibold transition-colors"
                    >
                      {opBusy ? 'Processing...' : 'Send Money'}
                    </button>
                  </div>
                </form>
              )}

              {panel === 'STATEMENT' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h3 className="text-base font-semibold">Mini Statement & Transaction Filters</h3>
                    <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-950">
                      {[10, 50].map((lim) => (
                        <button
                          key={lim}
                          type="button"
                          onClick={() => setTxLimit(lim)}
                          className={`px-2.5 py-1 rounded text-xs font-medium ${
                            txLimit === lim
                              ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                              : 'text-slate-500'
                          }`}
                        >
                          Latest {lim}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={txSearch}
                        onChange={(e) => setTxSearch(e.target.value)}
                        placeholder="Search TXN ID or note..."
                        className="w-full pl-8 pr-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
                      />
                    </div>
                    <select
                      value={txTypeFilter}
                      onChange={(e) => setTxTypeFilter(e.target.value)}
                      className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
                    >
                      <option value="ALL">All Types</option>
                      <option value="WITHDRAWAL">Withdrawal</option>
                      <option value="DEPOSIT">Deposit</option>
                      <option value="TRANSFER_OUT">Transfer Out</option>
                      <option value="TRANSFER_IN">Transfer In</option>
                      <option value="BALANCE_ENQUIRY">Balance Enquiry</option>
                      <option value="PIN_CHANGE">PIN Change</option>
                    </select>
                    <select
                      value={txStatusFilter}
                      onChange={(e) => setTxStatusFilter(e.target.value)}
                      className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
                    >
                      <option value="ALL">All Statuses</option>
                      <option value="SUCCESS">Success</option>
                      <option value="FAILED">Failed</option>
                    </select>
                  </div>

                  <TransactionTable
                    transactions={transactions}
                    loading={txLoading}
                    onViewReceipt={handleOpenReceipt}
                    onReplayTx={startTransactionReplay}
                    replayingTxRef={replayTx?.txRef}
                  />
                </div>
              )}

              {panel === 'PIN' && (
                <form onSubmit={handleChangePin} className="space-y-4 max-w-md">
                  <div>
                    <h3 className="text-base font-semibold">Change ATM PIN</h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Verifies your current PIN and stores your new PIN exclusively as a BCrypt hash.
                    </p>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Current 4-Digit PIN
                    </label>
                    <input
                      type="password"
                      maxLength={4}
                      inputMode="numeric"
                      value={currentPin}
                      onChange={(e) => setCurrentPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                      className="w-full px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-sm tracking-widest"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      New 4-Digit PIN
                    </label>
                    <input
                      type="password"
                      maxLength={4}
                      inputMode="numeric"
                      value={newPin}
                      onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                      className="w-full px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-sm tracking-widest"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Confirm New PIN
                    </label>
                    <input
                      type="password"
                      maxLength={4}
                      inputMode="numeric"
                      value={confirmPin}
                      onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                      className="w-full px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-sm tracking-widest"
                      required
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={opBusy}
                    className="py-2.5 px-5 rounded-lg bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white text-sm font-semibold transition-colors"
                  >
                    {opBusy ? 'Updating PIN...' : 'Update Encrypted PIN'}
                  </button>
                </form>
              )}
            </div>
          </div>
        )}
      </div>

      {/* RIGHT: Synchronized 3D ATM Digital Twin + Transaction Replay Controller */}
      <div className="lg:col-span-5 space-y-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-slate-200 dark:border-slate-800">
            <div className="min-w-0">
              <p className="text-xs font-semibold truncate">
                {replayTx ? `Replaying ${replayTx.txRef}` : 'Live 3D Hardware Twin'}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{activePipeline.title}</p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setTwinXray((v) => !v)}
                className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
                  twinXray
                    ? 'border-cyan-500 bg-cyan-950 text-cyan-200'
                    : 'border-slate-300 dark:border-slate-700 hover:border-sky-500'
                }`}
              >
                <Scan className="w-3.5 h-3.5" />
                <span>X-Ray</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenExplorerWithComponent(twinSelectedId || activePipeline.activeComponents[0])}
                className="px-2.5 py-1.5 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-xs font-medium transition-colors whitespace-nowrap"
              >
                Full 3D
              </button>
            </div>
          </div>

          {replayTx && (
            <div className="px-4 py-2.5 bg-sky-950/90 text-sky-100 border-b border-sky-800 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-mono">
                Step {replayStepIdx + 1}/{activePipeline.steps.length} · ₹{replayTx.amount.toFixed(2)}
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setReplayPlaying(false);
                    setReplayStepIdx((i) => Math.max(0, i - 1));
                  }}
                  className="p-1 rounded hover:bg-sky-900"
                  aria-label="Previous replay step"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setReplayPlaying((p) => !p)}
                  className="px-2 py-0.5 rounded bg-sky-600 hover:bg-sky-500 text-white font-medium inline-flex items-center gap-1"
                >
                  {replayPlaying ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                  <span>{replayPlaying ? 'Pause' : 'Play'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setReplayPlaying(false);
                    setReplayStepIdx((i) => Math.min(activePipeline.steps.length - 1, i + 1));
                  }}
                  className="p-1 rounded hover:bg-sky-900"
                  aria-label="Next replay step"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setReplayTx(null);
                    setReplayPlaying(false);
                    setTwinXray(false);
                  }}
                  className="ml-1 px-1.5 py-0.5 rounded border border-sky-700 hover:bg-sky-900 text-[11px]"
                >
                  Close
                </button>
              </div>
            </div>
          )}

          <div className="h-[340px] w-full bg-[#060b18]">
            <Suspense
              fallback={
                <div className="h-full w-full flex items-center justify-center text-xs font-mono text-cyan-400">
                  Initializing 3D Digital Twin...
                </div>
              }
            >
              <AtmSceneCanvas
                selectedId={twinSelectedId}
                highlightedIds={activePipeline.activeComponents}
                animationMode={activePipeline.animationMode}
                explodedAmount={0}
                xrayMode={twinXray}
                componentHealthMap={componentHealthMap}
                cameraPreset="ANGLE"
                cameraRequestNonce={0}
                showLabels={false}
                compact
                onSelectComponent={(id) => setTwinSelectedId(id)}
              />
            </Suspense>
          </div>

          <div className="p-4 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-700 dark:text-slate-300">
                {replayTx ? 'Transaction Replay Sequence' : 'Active Hardware Execution Trace'}
              </span>
              <span className="text-slate-500 dark:text-slate-400">Click any step to focus in 3D</span>
            </div>
            <div className="space-y-2">
              {activePipeline.steps.map((step, index) => {
                const comp = ATM_COMPONENT_MAP[step.componentId];
                const selected = replayTx ? replayStepIdx === index : twinSelectedId === step.componentId;
                return (
                  <button
                    key={`${step.componentId}-${index}`}
                    type="button"
                    onClick={() => {
                      setTwinSelectedId(step.componentId);
                      if (replayTx) {
                        setReplayPlaying(false);
                        setReplayStepIdx(index);
                      }
                    }}
                    className={`w-full text-left flex items-start gap-2.5 p-2.5 rounded-lg border text-xs transition-colors ${
                      selected
                        ? 'border-sky-500 bg-sky-50 dark:bg-sky-950/40'
                        : 'border-slate-200 dark:border-slate-800 hover:border-sky-400'
                    }`}
                  >
                    <span className="w-5 h-5 rounded bg-sky-700 text-white font-mono text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                      {index + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 dark:text-slate-100">{comp?.name}</p>
                      <p className="text-slate-600 dark:text-slate-400 mt-0.5 leading-snug">{step.action}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      <ReceiptModal receipt={activeReceipt} onClose={() => setActiveReceipt(null)} />
    </div>
  );
};

const TransactionTable: React.FC<{
  transactions: TransactionRecord[];
  loading: boolean;
  onViewReceipt: (txRef: string) => void;
  onReplayTx: (tx: TransactionRecord) => void;
  replayingTxRef?: string | null;
}> = ({ transactions, loading, onViewReceipt, onReplayTx, replayingTxRef }) => {
  if (loading) {
    return (
      <div className="space-y-2">
        {[1, 2, 3].map((i) => (
          <div key={i} className="h-10 rounded-lg bg-slate-100 dark:bg-slate-800/60 animate-pulse" />
        ))}
      </div>
    );
  }
  if (transactions.length === 0) {
    return (
      <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-lg">
        No transactions match the selected filters.
      </div>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-xs">
        <thead>
          <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
            <th className="py-2 pr-3 font-medium">Transaction ID</th>
            <th className="py-2 px-3 font-medium">Type</th>
            <th className="py-2 px-3 font-medium">Date & Time</th>
            <th className="py-2 px-3 font-medium text-right">Amount</th>
            <th className="py-2 px-3 font-medium">Status</th>
            <th className="py-2 pl-3 font-medium text-right">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
          {transactions.map((tx) => {
            const isCredit = tx.type === 'DEPOSIT' || tx.type === 'TRANSFER_IN';
            const isReplaying = replayingTxRef === tx.txRef;
            return (
              <tr key={tx.txRef} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                <td className="py-2.5 pr-3 font-mono font-medium whitespace-nowrap">{tx.txRef}</td>
                <td className="py-2.5 px-3 whitespace-nowrap">{tx.type.replace('_', ' ')}</td>
                <td className="py-2.5 px-3 font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap">
                  {tx.createdAt}
                </td>
                <td
                  className={`py-2.5 px-3 text-right font-mono font-semibold tabular-nums whitespace-nowrap ${
                    tx.amount === 0
                      ? 'text-slate-500'
                      : isCredit
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-slate-900 dark:text-slate-100'
                  }`}
                >
                  {tx.amount === 0 ? '—' : `${isCredit ? '+' : '-'}₹${tx.amount.toFixed(2)}`}
                </td>
                <td className="py-2.5 px-3 whitespace-nowrap">
                  <span
                    className={
                      tx.status === 'SUCCESS'
                        ? 'text-emerald-600 dark:text-emerald-400 font-medium'
                        : 'text-red-600 dark:text-red-400 font-medium'
                    }
                  >
                    {tx.status}
                  </span>
                </td>
                <td className="py-2.5 pl-3 text-right whitespace-nowrap">
                  <div className="inline-flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onReplayTx(tx)}
                      className={`inline-flex items-center gap-1 px-2 py-1 rounded border text-[11px] font-medium transition-colors ${
                        isReplaying
                          ? 'bg-sky-700 text-white border-sky-700'
                          : 'border-slate-300 dark:border-slate-700 hover:border-sky-500'
                      }`}
                    >
                      <Play className="w-3 h-3" />
                      <span>Replay 3D</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onViewReceipt(tx.txRef)}
                      className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 hover:border-sky-500 text-[11px] font-medium transition-colors"
                    >
                      QR Receipt
                    </button>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};
