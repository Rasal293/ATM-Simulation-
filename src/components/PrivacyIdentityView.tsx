import React, { useEffect, useState } from 'react';
import { CheckCircle2, EyeOff, Fingerprint, ShieldAlert, ShieldCheck, XCircle } from 'lucide-react';
import { AtmPublicStatus, IdentityConsentRecord, RealtimeWsEvent } from '../types/atm';
import { DemoSessionGate, SharedAtmSession } from './DemoSessionGate';

interface PrivacyIdentityViewProps {
  session: SharedAtmSession | null;
  atmStatus: AtmPublicStatus | null;
  onSessionChange: (next: SharedAtmSession | null) => void;
  lastEvent: RealtimeWsEvent | null;
}

export const PrivacyIdentityView: React.FC<PrivacyIdentityViewProps> = ({
  session,
  atmStatus,
  onSessionChange,
  lastEvent,
}) => {
  const [consents, setConsents] = useState<IdentityConsentRecord[]>([]);
  const [verifierName, setVerifierName] = useState('Meridian Partner Lending Desk');
  const [purpose, setPurpose] = useState('Prove eligibility without sharing bank balance or card digits');
  const [balanceThreshold, setBalanceThreshold] = useState('5000');
  const [selectedPredicates, setSelectedPredicates] = useState<Record<string, boolean>>({
    AGE_OVER_18: true,
    BALANCE_SUFFICIENT: true,
    KYC_VERIFIED: true,
    LOW_AML_RISK: false,
  });
  const [selectedConsent, setSelectedConsent] = useState<IdentityConsentRecord | null>(null);
  const [verifyFeedback, setVerifyFeedback] = useState<{ valid: boolean; message: string } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const loadOverview = async () => {
    try {
      const res = await fetch('/api/identity/overview');
      if (res.ok) {
        const data = await res.json();
        const list = (data.consents || []) as IdentityConsentRecord[];
        setConsents(list);
        if (list.length > 0 && !selectedConsent) {
          setSelectedConsent(list[0]);
        }
      }
    } catch {
      // ignore transient error
    }
  };

  useEffect(() => {
    loadOverview();
  }, []);

  useEffect(() => {
    if (lastEvent?.type === 'IDENTITY_CONSENT_UPDATED') {
      loadOverview();
    }
  }, [lastEvent]);

  const togglePredicate = (key: string) => {
    setSelectedPredicates((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handlePresentProof = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session) {
      setErrorMsg('Authenticate with a sandbox card above to issue a selective-disclosure proof.');
      return;
    }
    const predicates = Object.entries(selectedPredicates)
      .filter(([, enabled]) => enabled)
      .map(([k]) => k);

    setBusy(true);
    setErrorMsg(null);
    setVerifyFeedback(null);
    try {
      const res = await fetch('/api/identity/present', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.token}`,
        },
        body: JSON.stringify({
          verifierName,
          purpose,
          predicates,
          balanceThreshold: Number(balanceThreshold) || 1000,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Unable to generate verifiable proof.');
        return;
      }
      const list = (data.consents || []) as IdentityConsentRecord[];
      setConsents(list);
      const created = list.find((c) => c.consentRef === data.consentRef) || list[0] || null;
      setSelectedConsent(created);
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyProof = async (consentRef: string) => {
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/identity/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ consentRef }),
      });
      const data = await res.json();
      if (res.ok) {
        setVerifyFeedback({ valid: Boolean(data.verified), message: data.reason });
      }
    } finally {
      setBusy(false);
    }
  };

  const handleRevoke = async (consentRef: string) => {
    if (!session) {
      setErrorMsg('Authenticate with the matching sandbox card above to revoke consent.');
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/identity/consents/${encodeURIComponent(consentRef)}/revoke`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${session.token}` },
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Unable to revoke consent.');
        return;
      }
      const list = (data.consents || []) as IdentityConsentRecord[];
      setConsents(list);
      setSelectedConsent(list.find((c) => c.consentRef === consentRef) || null);
      setVerifyFeedback({ valid: false, message: `Consent ${consentRef} revoked cleanly.` });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6 nexus-page-enter">
      <section className="nexus-glass rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1 max-w-2xl">
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-cyan-600 dark:text-cyan-400">
            <Fingerprint className="w-4 h-4" />
            <span>Privacy-Preserving Digital Identity</span>
          </div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            Selective-Disclosure Verifiable Credentials & Consent Control
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Prove eligibility claims (such as Balance &gt;= Threshold or Tier-1 KYC) using cryptographic commitment digests without disclosing your card number, exact balance, phone, or email.
          </p>
        </div>
      </section>

      <DemoSessionGate
        session={session}
        atmStatus={atmStatus}
        onSessionChange={onSessionChange}
        title="Identity Holder Session"
      />

      {errorMsg && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-50/80 dark:bg-rose-950/35 px-4 py-3 text-xs text-rose-700 dark:text-rose-200 flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {verifyFeedback && (
        <div
          className={`rounded-xl border px-4 py-3 text-xs flex items-center gap-2 ${
            verifyFeedback.valid
              ? 'border-emerald-500/40 bg-emerald-50/80 dark:bg-emerald-950/35 text-emerald-700 dark:text-emerald-200'
              : 'border-amber-500/40 bg-amber-50/80 dark:bg-amber-950/35 text-amber-800 dark:text-amber-200'
          }`}
        >
          {verifyFeedback.valid ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <XCircle className="w-4 h-4 shrink-0" />}
          <span>{verifyFeedback.message}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Selective Disclosure Builder */}
        <form onSubmit={handlePresentProof} className="lg:col-span-5 nexus-glass rounded-2xl p-5 space-y-4">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">
            1. Configure Selective Disclosure Claims
          </h2>

          <div className="space-y-1.5 text-xs">
            <label className="block font-medium text-slate-600 dark:text-slate-300">Verifier / Partner Name</label>
            <input
              type="text"
              value={verifierName}
              onChange={(e) => setVerifierName(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>

          <div className="space-y-1.5 text-xs">
            <label className="block font-medium text-slate-600 dark:text-slate-300">Verification Purpose</label>
            <input
              type="text"
              value={purpose}
              onChange={(e) => setPurpose(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>

          <div className="space-y-2 text-xs">
            <p className="font-medium text-slate-600 dark:text-slate-300">Permitted Claims to Share</p>
            {[
              { id: 'AGE_OVER_18', label: 'Prove Holder Age >= 18 (Zero DOB exposure)' },
              { id: 'KYC_VERIFIED', label: 'Prove Tier-1 Bank KYC Verified' },
              { id: 'BALANCE_SUFFICIENT', label: 'Prove Balance >= Threshold (Hide exact balance)' },
              { id: 'LOW_AML_RISK', label: 'Prove Zero Critical Lockouts / Low Risk' },
            ].map((item) => (
              <label key={item.id} className="flex items-center gap-2.5 cursor-pointer py-1">
                <input
                  type="checkbox"
                  checked={Boolean(selectedPredicates[item.id])}
                  onChange={() => togglePredicate(item.id)}
                  className="accent-cyan-600"
                />
                <span className="text-slate-700 dark:text-slate-200">{item.label}</span>
              </label>
            ))}
          </div>

          {selectedPredicates.BALANCE_SUFFICIENT && (
            <div className="space-y-1.5 text-xs">
              <label className="block font-medium text-slate-600 dark:text-slate-300">
                Balance Proof Threshold (₹ INR)
              </label>
              <input
                type="number"
                min={100}
                step={500}
                value={balanceThreshold}
                onChange={(e) => setBalanceThreshold(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={busy || !session}
            className="nexus-glow-btn w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-600 text-white text-xs font-semibold disabled:opacity-45 cursor-pointer"
          >
            Issue Selective-Disclosure Proof
          </button>
        </form>

        {/* Right: Verifier Payload Preview + Hidden Attributes */}
        <div className="lg:col-span-7 nexus-glass rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              2. Verifier Payload & Withheld Sensitive Attributes
            </h2>
            {selectedConsent && (
              <span className="font-mono text-xs font-semibold text-cyan-700 dark:text-cyan-400">
                {selectedConsent.consentRef} · {selectedConsent.status}
              </span>
            )}
          </div>

          {!selectedConsent ? (
            <p className="py-12 text-center text-xs text-slate-500">Select or generate a selective-disclosure consent below.</p>
          ) : (
            <div className="space-y-4 text-xs">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <p className="font-semibold text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>Disclosed Proof Predicates</span>
                  </p>
                  <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl">
                    {selectedConsent.disclosedPredicates.map((p) => (
                      <div key={p.predicateId} className="p-2.5 space-y-0.5">
                        <div className="flex items-center justify-between font-semibold">
                          <span>{p.claim}</span>
                          <span className={p.satisfied ? 'text-emerald-500' : 'text-rose-500'}>
                            {p.satisfied ? 'TRUE' : 'FALSE'}
                          </span>
                        </div>
                        <p className="font-mono text-[10px] text-slate-500 truncate">
                          Commitment: {p.proofDigest}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <p className="font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                    <EyeOff className="w-3.5 h-3.5 text-cyan-500" />
                    <span>Withheld Private Data</span>
                  </p>
                  <ul className="border border-slate-200 dark:border-slate-800 rounded-xl p-3 space-y-1.5 text-slate-500 dark:text-slate-400">
                    {selectedConsent.hiddenAttributes.map((attr) => (
                      <li key={attr} className="flex items-center justify-between font-mono text-[11px]">
                        <span>{attr}</span>
                        <span className="text-cyan-600 dark:text-cyan-400">REDACTED</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="space-y-1">
                <p className="font-semibold text-slate-600 dark:text-slate-300">JSON Verifiable Presentation Payload</p>
                <pre className="p-3 rounded-xl bg-slate-950 text-cyan-300 font-mono text-[11px] overflow-x-auto max-h-40">
                  {JSON.stringify(JSON.parse(selectedConsent.payloadPreview), null, 2)}
                </pre>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleVerifyProof(selectedConsent.consentRef)}
                  className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold cursor-pointer"
                >
                  Verify Cryptographic Proof
                </button>
                {selectedConsent.status === 'VERIFIED' && (
                  <button
                    type="button"
                    disabled={busy || !session}
                    onClick={() => handleRevoke(selectedConsent.consentRef)}
                    className="px-3.5 py-2 rounded-xl border border-rose-500/40 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 font-semibold disabled:opacity-45 cursor-pointer"
                  >
                    Revoke Customer Consent
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Consent History Table */}
      <section className="nexus-glass rounded-2xl p-5 space-y-3">
        <h2 className="text-sm font-bold text-slate-900 dark:text-white">
          Customer Consent & Disclosure History
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                <th className="py-2 pr-2 font-medium">Consent Ref</th>
                <th className="py-2 px-2 font-medium">Holder</th>
                <th className="py-2 px-2 font-medium">Verifier</th>
                <th className="py-2 px-2 font-medium">Claims Shared</th>
                <th className="py-2 pl-2 font-medium text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/80">
              {consents.map((c) => (
                <tr
                  key={c.consentRef}
                  onClick={() => {
                    setSelectedConsent(c);
                    setVerifyFeedback(null);
                  }}
                  className="hover:bg-slate-100/70 dark:hover:bg-slate-900/50 cursor-pointer"
                >
                  <td className="py-2.5 pr-2 font-mono font-semibold text-cyan-700 dark:text-cyan-400">{c.consentRef}</td>
                  <td className="py-2.5 px-2">{c.holderName}</td>
                  <td className="py-2.5 px-2 font-medium">{c.verifierName}</td>
                  <td className="py-2.5 px-2 font-mono">{c.disclosedPredicates.length} predicate(s)</td>
                  <td className="py-2.5 pl-2 text-right font-mono font-semibold">
                    <span className={c.status === 'VERIFIED' ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}>
                      {c.status}
                    </span>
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
