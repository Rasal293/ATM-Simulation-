import React from 'react';
import { Download, Printer, ShieldCheck, X } from 'lucide-react';
import { ReceiptData } from '../types/atm';

interface ReceiptModalProps {
  receipt: ReceiptData | null;
  onClose: () => void;
}

export const ReceiptModal: React.FC<ReceiptModalProps> = ({ receipt, onClose }) => {
  if (!receipt) return null;

  const { transaction, terminalId, branchName, maskedAccount, holderName, qrDataUrl, verificationCode, dispensedNotes, printerOfflineWarning } = receipt;

  const handleDownloadText = () => {
    const lines = [
      '========================================',
      '        MERIDIAN TRUST BANK ATM         ',
      '========================================',
      `Terminal ID   : ${terminalId}`,
      `Branch        : ${branchName}`,
      `Date / Time   : ${transaction.createdAt}`,
      `----------------------------------------`,
      `Account Holder: ${holderName}`,
      `Account No.   : ${maskedAccount}`,
      `Transaction ID: ${transaction.txRef}`,
      `Operation     : ${transaction.type}`,
      `Amount        : ₹${transaction.amount.toFixed(2)}`,
      ...(dispensedNotes && dispensedNotes.length > 0
        ? [`Note Mix      : ${dispensedNotes.map((n) => `${n.count}x₹${n.denomination}`).join(' ')}`]
        : []),
      `Balance After : ₹${transaction.balanceAfter.toFixed(2)}`,
      `Status        : ${transaction.status}`,
      `Details       : ${transaction.description}`,
      `----------------------------------------`,
      `Verification  : ${verificationCode}`,
      '========================================',
      'Thank you for banking with Meridian Trust.',
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${transaction.txRef}-receipt.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadJson = () => {
    const payload = {
      bank: 'Meridian Trust Bank',
      terminalId,
      branchName,
      holderName,
      maskedAccount,
      verificationCode,
      dispensedNotes,
      transaction,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${transaction.txRef}-receipt.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="receipt-modal-title"
    >
      <div className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
            <h3 id="receipt-modal-title" className="text-base font-semibold">
              Transaction Receipt
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors"
            aria-label="Close receipt"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {printerOfflineWarning && (
            <div className="rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 px-3 py-2 text-xs text-amber-800 dark:text-amber-200">
              Thermal Receipt Printer is simulated Offline—digital QR receipt generated instead of paper slip.
            </div>
          )}

          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>{terminalId}</span>
            <span>{transaction.createdAt}</span>
          </div>

          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 space-y-2.5 text-sm">
            <div className="flex justify-between gap-4">
              <span className="text-slate-500 dark:text-slate-400">Account Holder</span>
              <span className="font-medium text-right">{holderName}</span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-slate-500 dark:text-slate-400">Account Number</span>
              <span className="font-mono">{maskedAccount}</span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-slate-500 dark:text-slate-400">Reference ID</span>
              <span className="font-mono text-xs">{transaction.txRef}</span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-slate-500 dark:text-slate-400">Type</span>
              <span className="font-medium">{transaction.type.replace('_', ' ')}</span>
            </div>
            <div className="flex justify-between gap-4 pt-2 border-t border-slate-200 dark:border-slate-800">
              <span className="text-slate-500 dark:text-slate-400">Amount</span>
              <span className="font-mono font-bold text-base tabular-nums text-sky-700 dark:text-sky-400">
                ₹{transaction.amount.toFixed(2)}
              </span>
            </div>
            {dispensedNotes && dispensedNotes.length > 0 && (
              <div className="flex justify-between gap-4 text-xs">
                <span className="text-slate-500 dark:text-slate-400">Dispensed Notes</span>
                <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                  {dispensedNotes.map((n) => `${n.count} × ₹${n.denomination}`).join(' · ')}
                </span>
              </div>
            )}
            <div className="flex justify-between gap-4">
              <span className="text-slate-500 dark:text-slate-400">Available Balance</span>
              <span className="font-mono font-semibold tabular-nums">₹{transaction.balanceAfter.toFixed(2)}</span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-slate-500 dark:text-slate-400">Status</span>
              <span className="font-medium text-emerald-600 dark:text-emerald-400">{transaction.status}</span>
            </div>
          </div>

          {/* Scannable QR Code Verification */}
          <div className="flex items-center gap-4 rounded-lg border border-slate-200 dark:border-slate-800 p-3 bg-white dark:bg-slate-950">
            <img
              src={qrDataUrl}
              alt={`QR verification code for ${transaction.txRef}`}
              className="w-24 h-24 rounded border border-slate-200 shrink-0 bg-white p-1"
            />
            <div className="space-y-1 min-w-0">
              <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                QR Digital Receipt Verified
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Scan to inspect signed terminal metadata and transaction audit digest.
              </p>
              <p className="text-[11px] font-mono text-sky-700 dark:text-sky-400 truncate">
                SHA-256: {verificationCode}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 pt-1 no-print">
            <button
              type="button"
              onClick={handleDownloadText}
              className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-sky-700 hover:bg-sky-800 text-white transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Save TXT</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadJson}
              className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Save JSON</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
