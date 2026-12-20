import React, { useEffect, useState } from 'react';
import { ArrowDownToLine, BookOpenCheck, FileText, Info, Upload } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { adminConfigAndAuditService, demoRequestsService } from '../../services/demoServices';
import type { DemoConfig } from '../../types';
import { formatBr } from '../../utils/format';
import { validateRechargeForm } from '../../utils/validation';

interface RechargePageProps {
  onNavigate: (path: string) => void;
}

const PRESET_AMOUNTS = [800, 1600, 5000, 15000, 25000, 50000];

export function RechargePage({ onNavigate }: RechargePageProps) {
  const { user, wallet } = useAuth();
  const { showToast } = useToast();

  const [config, setConfig] = useState<DemoConfig | null>(null);
  const [amountInput, setAmountInput] = useState('800');
  const [referenceNumber, setReferenceNumber] = useState('');
  const [attachmentName, setAttachmentName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    adminConfigAndAuditService.getConfig().then(setConfig);
  }, []);

  const minAmount = config?.minRechargeAmount ?? 100;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setErrorMsg(null);

    const amount = Number(amountInput);
    const check = validateRechargeForm(amount, minAmount, referenceNumber);
    if (!check.valid) {
      setErrorMsg(check.error || 'Invalid demo recharge input.');
      return;
    }

    setSubmitting(true);
    try {
      const created = await demoRequestsService.submitRechargeRequest(
        user.id,
        amount,
        referenceNumber,
        attachmentName
      );
      setReferenceNumber('');
      setAttachmentName('');
      showToast(
        'Recharge Submitted',
        'success',
        `${created.id} (${formatBr(created.amount)}) pending admin approval.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to submit demo recharge.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 animate-royal-in">
      <section className="lg:col-span-7 royal-shiny-card rounded-xl border border-slate-200 p-4 space-y-3.5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-lg font-extrabold text-slate-950 tracking-tight">
              Demo Recharge
            </h1>
            <p className="text-[11px] text-slate-500">Synthetic balance top-up request</p>
          </div>
          <div className="text-right">
            <p className="text-[11px] text-slate-500">Available Balance</p>
            <p className="text-base font-extrabold text-royal-900 tabular-nums">
              {formatBr(wallet.availableBalance)}
            </p>
          </div>
        </div>

        <div>
          <p className="text-[11px] font-semibold text-slate-700 mb-1.5">Presets</p>
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
            {PRESET_AMOUNTS.map((amt) => (
              <button
                key={amt}
                type="button"
                onClick={() => setAmountInput(String(amt))}
                className={`h-8 px-2 rounded-lg border text-xs font-bold tabular-nums transition-colors cursor-pointer ${
                  Number(amountInput) === amt
                    ? 'royal-shiny-navy text-white border-royal-900'
                    : 'bg-slate-50 text-slate-800 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {formatBr(amt)}
              </button>
            ))}
          </div>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800"
          >
            {errorMsg}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div>
            <label htmlFor="recharge-amount" className="block text-xs font-semibold text-slate-700 mb-1">
              Amount (Br)
            </label>
            <input
              id="recharge-amount"
              type="number"
              min={minAmount}
              step="1"
              value={amountInput}
              onChange={(e) => setAmountInput(e.target.value)}
              placeholder={`Min ${minAmount}`}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm tabular-nums text-slate-950 focus:outline-none focus:border-royal-700 focus:ring-2 focus:ring-royal-700/15"
            />
          </div>

          <div>
            <label htmlFor="recharge-ref" className="block text-xs font-semibold text-slate-700 mb-1">
              Reference Number
            </label>
            <div className="relative">
              <FileText className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="recharge-ref"
                type="text"
                value={referenceNumber}
                onChange={(e) => setReferenceNumber(e.target.value)}
                placeholder="DEMO-TXN-202601"
                className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-950 placeholder:text-slate-400 focus:outline-none focus:border-royal-700 focus:ring-2 focus:ring-royal-700/15"
              />
            </div>
          </div>

          <div>
            <label htmlFor="recharge-attach" className="block text-xs font-semibold text-slate-700 mb-1">
              Test Attachment (Optional)
            </label>
            <div className="flex items-center gap-2">
              <input
                id="recharge-attach"
                type="text"
                value={attachmentName}
                onChange={(e) => setAttachmentName(e.target.value)}
                placeholder="demo_slip.png"
                className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-950 placeholder:text-slate-400 focus:outline-none focus:border-royal-700"
              />
              <label className="min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-300 hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer shrink-0">
                <Upload className="w-3.5 h-3.5" />
                <span>File</span>
                <input
                  type="file"
                  className="sr-only"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) setAttachmentName(file.name);
                  }}
                />
              </label>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full h-9 rounded-lg royal-shiny-gold disabled:text-slate-500 text-slate-950 font-bold text-xs inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer"
          >
            <ArrowDownToLine className="w-3.5 h-3.5" />
            <span>{submitting ? 'Submitting...' : 'Submit Recharge Request'}</span>
          </button>
        </form>
      </section>

      <aside className="lg:col-span-5 space-y-3">
        <div className="royal-shiny-card rounded-xl border border-slate-200 p-4 space-y-3">
          <h2 className="text-sm font-bold text-slate-950">Recharge Rules</h2>
          <div className="rounded-lg bg-amber-50 border border-amber-200 p-3 flex items-start gap-2 text-xs text-amber-900">
            <Info className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <span>
              Simulated top-ups only. Minimum amount: <strong className="tabular-nums">{formatBr(minAmount)}</strong>. Do not send real money.
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('/transactions')}
            className="w-full h-8 px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-900 inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <BookOpenCheck className="w-3.5 h-3.5 text-royal-800" />
            <span>View Transaction History</span>
          </button>
        </div>
      </aside>
    </div>
  );
}
