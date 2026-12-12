import React, { useEffect, useState } from 'react';
import { Cpu, Lock, Play, ShieldAlert, ShieldCheck } from 'lucide-react';
import { PqcBenchmarkResponse } from '../types/atm';

export const PostQuantumLabView: React.FC = () => {
  const [data, setData] = useState<PqcBenchmarkResponse | null>(null);
  const [iterations, setIterations] = useState<number>(25);
  const [busy, setBusy] = useState<boolean>(false);

  const runBenchmark = async (iter = iterations) => {
    setBusy(true);
    try {
      const res = await fetch('/api/pqc/benchmark', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ iterations: iter }),
      });
      if (res.ok) {
        const json = (await res.json()) as PqcBenchmarkResponse;
        setData(json);
      }
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    runBenchmark(25);
  }, []);

  const maxPayload = Math.max(1, ...(data?.results.map((r) => r.ciphertextOrSigBytes) || [3309]));

  return (
    <div className="space-y-6 nexus-page-enter">
      <section className="nexus-glass rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1 max-w-2xl">
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-cyan-600 dark:text-cyan-400">
            <Lock className="w-4 h-4" />
            <span>Post-Quantum Security Research Mode</span>
          </div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            Classical vs NIST ML-KEM-768 & ML-DSA-65 ATM Benchmark Lab
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Run live server-side cryptographic benchmarks comparing classical RSA-2048, ECDH, and ECDSA against NIST FIPS 203 (ML-KEM-768) and FIPS 204 (ML-DSA-65) quantum-safe primitives for ATM PIN-session key wrapping.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <select
            value={iterations}
            onChange={(e) => setIterations(Number(e.target.value))}
            aria-label="Benchmark iterations"
            className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono"
          >
            <option value={10}>10 Iterations</option>
            <option value={25}>25 Iterations</option>
            <option value={50}>50 Iterations</option>
          </select>
          <button
            type="button"
            disabled={busy}
            onClick={() => runBenchmark(iterations)}
            className="nexus-glow-btn inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-600 text-white text-xs font-semibold cursor-pointer"
          >
            <Play className="w-3.5 h-3.5" />
            <span>{busy ? 'Benchmarking...' : 'Run Live Crypto Benchmark'}</span>
          </button>
        </div>
      </section>

      {/* Harvest Now, Decrypt Later ATM Migration Simulation */}
      {data && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 nexus-glass rounded-2xl p-5 space-y-3 text-xs">
            <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-white text-sm">
              <Cpu className="w-4 h-4 text-cyan-500" />
              <span>ATM PIN-Session Handshake Migration</span>
            </div>
            <div className="grid grid-cols-2 gap-3 pt-1">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3">
                <p className="text-[11px] text-slate-500">Classical Wire Overhead</p>
                <p className="text-lg font-bold font-mono tabular-nums text-amber-500 mt-0.5">
                  {data.handshakeSimulation.classicalPayloadBytes} B
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3">
                <p className="text-[11px] text-slate-500">Hybrid PQC Overhead</p>
                <p className="text-lg font-bold font-mono tabular-nums text-emerald-500 mt-0.5">
                  {data.handshakeSimulation.hybridPqcPayloadBytes} B
                </p>
              </div>
            </div>
            <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
              <strong className="text-rose-500">Harvest Now, Decrypt Later:</strong>{' '}
              {data.handshakeSimulation.harvestNowDecryptLaterRisk}
            </p>
            <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
              <strong className="text-emerald-600 dark:text-emerald-400">Mitigation:</strong>{' '}
              {data.handshakeSimulation.pinBlockProtectionNote}
            </p>
          </div>

          <div className="lg:col-span-7 nexus-glass rounded-2xl p-5 space-y-3 text-xs">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Ciphertext / Signature Wire Size Comparison (Bytes)
            </h2>
            <div className="space-y-3 pt-1">
              {data.results.map((r) => {
                const pct = Math.max(4, (r.ciphertextOrSigBytes / maxPayload) * 100);
                return (
                  <div key={r.algorithm} className="space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-800 dark:text-slate-200">{r.algorithm}</span>
                      <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                        {r.ciphertextOrSigBytes.toLocaleString('en-US')} B · {r.op1Ms.toFixed(3)} ms
                      </span>
                    </div>
                    <div className="h-2 rounded-sm bg-slate-200 dark:bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full ${
                          r.quantumResistant ? 'bg-emerald-500' : 'bg-amber-500'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Full Benchmark Table */}
      <section className="nexus-glass rounded-2xl p-5 space-y-3">
        <h2 className="text-sm font-bold text-slate-900 dark:text-white">
          Measured Cryptographic Latency, Footprint & ATM Hardware Suitability
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                <th className="py-2 pr-2 font-medium">Algorithm</th>
                <th className="py-2 px-2 font-medium">Standard</th>
                <th className="py-2 px-2 font-medium">PubKey</th>
                <th className="py-2 px-2 font-medium">CT / Sig</th>
                <th className="py-2 px-2 font-medium">KeyGen</th>
                <th className="py-2 px-2 font-medium">Primary Op</th>
                <th className="py-2 px-2 font-medium">Quantum Safe</th>
                <th className="py-2 pl-2 font-medium">Legacy Hardware Consideration</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/80">
              {(data?.results || []).map((r) => (
                <tr key={r.algorithm}>
                  <td className="py-2.5 pr-2 font-semibold text-slate-900 dark:text-white">{r.algorithm}</td>
                  <td className="py-2.5 px-2 font-mono text-[11px] text-slate-500">{r.nistStandard}</td>
                  <td className="py-2.5 px-2 font-mono tabular-nums">{r.publicKeyBytes} B</td>
                  <td className="py-2.5 px-2 font-mono tabular-nums">{r.ciphertextOrSigBytes} B</td>
                  <td className="py-2.5 px-2 font-mono tabular-nums">{r.keygenMs.toFixed(3)} ms</td>
                  <td className="py-2.5 px-2 font-mono tabular-nums">
                    {r.op1Label}: {r.op1Ms.toFixed(3)} ms
                  </td>
                  <td className="py-2.5 px-2 font-mono font-semibold">
                    {r.quantumResistant ? (
                      <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                        <ShieldCheck className="w-3.5 h-3.5" /> YES
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-rose-600 dark:text-rose-400">
                        <ShieldAlert className="w-3.5 h-3.5" /> NO
                      </span>
                    )}
                  </td>
                  <td className="py-2.5 pl-2 text-[11px] text-slate-600 dark:text-slate-300 max-w-xs">
                    {r.atmHardwareNote}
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
