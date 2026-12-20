import React, { useEffect, useState } from 'react';
import { ArrowDownToLine, BookOpenCheck, Check, Copy, FileText, Info, Landmark, Upload } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import {
  adminConfigAndAuditService,
  demoRequestsService,
  paymentSettingsService,
} from '../../services/demoServices';
import type { DemoConfig, PaymentMethodSetting } from '../../types';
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
  const [depositMethods, setDepositMethods] = useState<PaymentMethodSetting[]>([]);
  const [selectedMethodId, setSelectedMethodId] = useState('');
  const [amountInput, setAmountInput] = useState('800');
  const [referenceNumber, setReferenceNumber] = useState('');
  const [attachmentName, setAttachmentName] = useState('');
  const [attachmentUrl, setAttachmentUrl] = useState('');
  const [uploading, setUploading] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      adminConfigAndAuditService.getConfig(),
      paymentSettingsService.listActiveSettings(),
    ]).then(([cfg, settings]) => {
      setConfig(cfg);
      const dep = settings.filter((s) => s.direction === 'deposit' && s.isEnabled);
      setDepositMethods(dep);
      if (dep.length > 0) setSelectedMethodId(dep[0].id);
    });
  }, []);

  const minAmount = Math.max(800, config?.minRechargeAmount ?? 800);
  const activeMethod = depositMethods.find((m) => m.id === selectedMethodId) || depositMethods[0] || null;

  const handleCopyAccount = async (id: string, accNum: string) => {
    try {
      await navigator.clipboard.writeText(accNum);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleUploadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setUploading(true);
    try {
      const uploaded = await demoRequestsService.uploadReceiptImage(file);
      setAttachmentName(uploaded.filename);
      setAttachmentUrl(uploaded.url);
      showToast('Receipt Uploaded', 'success', uploaded.filename);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to upload receipt image.');
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setErrorMsg(null);

    if (!activeMethod) {
      setErrorMsg('No active deposit payment method is currently available.');
      return;
    }

    const amount = Number(amountInput);
    const check = validateRechargeForm(amount, minAmount, referenceNumber);
    if (!check.valid) {
      setErrorMsg(check.error || 'Invalid deposit input.');
      return;
    }

    setSubmitting(true);
    try {
      const created = await demoRequestsService.submitRechargeRequest(
        user.id,
        amount,
        referenceNumber,
        activeMethod.id,
        attachmentName,
        attachmentUrl
      );
      setReferenceNumber('');
      setAttachmentName('');
      setAttachmentUrl('');
      showToast(
        'Deposit Submitted',
        'success',
        `${created.id} (${formatBr(created.amount)}) pending admin approval.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to submit deposit request.');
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
              Deposit Funds
            </h1>
            <p className="text-[11px] text-slate-500">Submit deposit reference &amp; receipt</p>
          </div>
          <div className="text-right">
            <p className="text-[11px] text-slate-500">Available Balance</p>
            <p className="text-base font-extrabold text-royal-900 tabular-nums">
              {formatBr(wallet.availableBalance)}
            </p>
          </div>
        </div>

        {/* Active Deposit Payment Methods from Database */}
        <div className="space-y-2">
          <p className="text-[11px] font-semibold text-slate-700">Payment Method</p>
          {depositMethods.length === 0 ? (
            <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800">
              Deposits are temporarily paused in Payment Settings.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-2">
              {depositMethods.map((m) => {
                const selected = m.id === activeMethod?.id;
                return (
                  <div
                    key={m.id}
                    className={`rounded-lg border p-3 transition-colors ${
                      selected
                        ? 'border-royal-800 bg-royal-50/45'
                        : 'border-slate-200 bg-slate-50/60'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <label className="flex items-start gap-2 cursor-pointer min-w-0 flex-1">
                        <input
                          type="radio"
                          name="deposit-method"
                          checked={selected}
                          onChange={() => setSelectedMethodId(m.id)}
                          className="mt-0.5 text-royal-800"
                        />
                        <div className="min-w-0 text-xs space-y-0.5">
                          <p className="font-bold text-slate-950 flex items-center gap-1.5">
                            <Landmark className="w-3.5 h-3.5 text-royal-800 shrink-0" />
                            <span>{m.methodName}</span>
                          </p>
                          <p className="text-slate-700">
                            Account Name: <span className="font-semibold">{m.accountName}</span>
                          </p>
                          <p className="text-slate-800 tabular-nums">
                            Account No: <span className="font-extrabold">{m.accountNumber}</span>
                          </p>
                          {m.instructions && (
                            <p className="text-[11px] text-slate-500">{m.instructions}</p>
                          )}
                        </div>
                      </label>
                      <button
                        type="button"
                        onClick={() => handleCopyAccount(m.id, m.accountNumber)}
                        className="h-7 px-2.5 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-[11px] font-semibold text-slate-800 inline-flex items-center gap-1 shrink-0 cursor-pointer"
                      >
                        {copiedId === m.id ? (
                          <Check className="w-3 h-3 text-emerald-600" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                        <span>{copiedId === m.id ? 'Copied' : 'Copy'}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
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

        <form onSubmit={handleSubmit} className="space-y-3.5" noValidate>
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
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm tabular-nums text-slate-950 focus:outline-none focus:border-royal-700 focus:ring-2 focus:ring-royal-700/15"
            />
          </div>

          <div>
            <label htmlFor="recharge-ref" className="block text-xs font-semibold text-slate-700 mb-1">
              Transaction Reference / Short Code
            </label>
            <div className="relative">
              <FileText className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="recharge-ref"
                type="text"
                value={referenceNumber}
                onChange={(e) => setReferenceNumber(e.target.value)}
                placeholder="FT26354..."
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 text-sm text-slate-950 placeholder:text-slate-400 focus:outline-none focus:border-royal-700 focus:ring-2 focus:ring-royal-700/15"
              />
            </div>
          </div>

          <div>
            <label htmlFor="recharge-attach" className="block text-xs font-semibold text-slate-700 mb-1">
              Payment Receipt Image (PNG/JPEG/WEBP)
            </label>
            <div className="flex items-center gap-2">
              <input
                id="recharge-attach"
                type="text"
                value={attachmentName}
                onChange={(e) => setAttachmentName(e.target.value)}
                placeholder="Upload receipt image..."
                className="flex-1 px-3.5 py-2 rounded-xl border border-slate-300 text-sm text-slate-950 placeholder:text-slate-400 focus:outline-none focus:border-royal-700"
              />
              <label className="h-9 px-3.5 rounded-xl border border-slate-300 hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer shrink-0">
                <Upload className="w-3.5 h-3.5" />
                <span>{uploading ? 'Uploading...' : 'Upload'}</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="sr-only"
                  onChange={handleUploadFile}
                />
              </label>
            </div>
            {attachmentUrl && (
              <div className="mt-2 rounded-lg border border-slate-200 p-2 bg-slate-50 flex items-center gap-3">
                <img
                  src={attachmentUrl}
                  alt="Uploaded receipt preview"
                  referrerPolicy="no-referrer"
                  className="w-16 h-16 rounded-md object-cover border border-slate-200"
                />
                <span className="text-[11px] text-emerald-700 font-semibold">
                  Receipt verified &amp; attached
                </span>
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={submitting || uploading || !activeMethod}
            className="w-full h-9 rounded-lg royal-shiny-gold disabled:text-slate-500 text-slate-950 font-bold text-xs inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer"
          >
            <ArrowDownToLine className="w-3.5 h-3.5" />
            <span>{submitting ? 'Submitting...' : 'Submit Deposit Request'}</span>
          </button>
        </form>
      </section>

      <aside className="lg:col-span-5 space-y-3">
        <div className="royal-shiny-card rounded-xl border border-slate-200 p-4 space-y-3">
          <h2 className="text-sm font-bold text-slate-950">Deposit Guidelines</h2>
          <div className="rounded-lg bg-amber-50 border border-amber-200 p-3 flex items-start gap-2 text-xs text-amber-900">
            <Info className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <span>
              Minimum deposit: <strong className="tabular-nums">{formatBr(minAmount)}</strong>. Send to the active account above and include your transaction reference.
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
