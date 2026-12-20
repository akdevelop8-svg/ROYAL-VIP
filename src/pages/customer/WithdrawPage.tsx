import React, { useEffect, useState } from 'react';
import { ArrowUpFromLine, BookOpenCheck, Clock, Eye, EyeOff, Landmark, Lock } from 'lucide-react';
import { StatusText } from '../../components/StatusText';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import {
  adminConfigAndAuditService,
  demoRequestsService,
  paymentSettingsService,
} from '../../services/demoServices';
import type { DemoConfig, PaymentMethodSetting } from '../../types';
import { formatBr } from '../../utils/format';
import { calculateWithdrawalBreakdown, isWithinWithdrawalWindow } from '../../utils/ledgerMath';
import { validateTransactionPin, validateWithdrawalForm } from '../../utils/validation';

interface WithdrawPageProps {
  onNavigate: (path: string) => void;
}

export function WithdrawPage({ onNavigate }: WithdrawPageProps) {
  const { user, wallet, securityStatus, isLoading, refreshUserState } = useAuth();
  const { showToast } = useToast();

  const [config, setConfig] = useState<DemoConfig | null>(null);
  const [withdrawalMethods, setWithdrawalMethods] = useState<PaymentMethodSetting[]>([]);
  const [amountInput, setAmountInput] = useState('');
  const [transactionPin, setTransactionPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [selectedBankLabel, setSelectedBankLabel] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (isLoading || !user) return;
    if (!securityStatus.hasBankAccount) {
      onNavigate('/security/bank-account?next=withdraw');
      return;
    }
    if (!securityStatus.hasTransactionPassword) {
      onNavigate('/security/transaction-password?next=withdraw');
    }
  }, [isLoading, user, securityStatus.hasBankAccount, securityStatus.hasTransactionPassword, onNavigate]);

  useEffect(() => {
    Promise.all([
      adminConfigAndAuditService.getConfig(),
      paymentSettingsService.listActiveSettings(),
    ]).then(([cfg, settings]) => {
      setConfig(cfg);
      setWithdrawalMethods(settings.filter((s) => s.direction === 'withdrawal' && s.isEnabled));
    });
  }, []);

  useEffect(() => {
    if (user && user.maskedBankMethods.length > 0 && !selectedBankLabel) {
      const m = user.maskedBankMethods[0];
      setSelectedBankLabel(`${m.bankName} (${m.maskedAccount})`);
    }
  }, [user, selectedBankLabel]);

  if (!user || !securityStatus.hasBankAccount || !securityStatus.hasTransactionPassword) {
    return null;
  }

  const minWithdrawal = config?.minWithdrawalAmount ?? 140;
  const feeRate = config?.withdrawalFeeRate ?? 0.15;
  const parsedAmount = Number(amountInput) || 0;
  const breakdown = calculateWithdrawalBreakdown(parsedAmount, feeRate);

  const effectiveStartHour = user.customWithdrawStartHour ?? config?.withdrawalWindowStartHour ?? 5;
  const effectiveEndHour = user.customWithdrawEndHour ?? config?.withdrawalWindowEndHour ?? 17;
  const hoursLabel = `${String(effectiveStartHour).padStart(2, '0')}:00–${String(effectiveEndHour).padStart(2, '0')}:00`;
  const windowOpenNow = isWithinWithdrawalWindow(new Date(), {
    withdrawalWindowStartHour: effectiveStartHour,
    withdrawalWindowEndHour: effectiveEndHour,
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setErrorMsg(null);

    if (withdrawalMethods.length === 0) {
      setErrorMsg('Withdrawals are currently paused by Payment Settings.');
      return;
    }

    const amountCheck = validateWithdrawalForm(parsedAmount, minWithdrawal, wallet.availableBalance);
    if (!amountCheck.valid) return setErrorMsg(amountCheck.error!);

    const pinCheck = validateTransactionPin(transactionPin);
    if (!pinCheck.valid) return setErrorMsg(pinCheck.error!);

    setSubmitting(true);
    try {
      const created = await demoRequestsService.submitWithdrawalRequest(
        user.id,
        parsedAmount,
        transactionPin,
        selectedBankLabel
      );
      setAmountInput('');
      setTransactionPin('');
      await refreshUserState();
      showToast(
        'Withdrawal Requested',
        'success',
        `${created.id} · Net ${formatBr(created.netAmount)} pending review.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to submit withdrawal.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 animate-royal-in">
      <section className="lg:col-span-7 royal-shiny-card rounded-xl border border-slate-200 p-4 space-y-3.5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-lg font-extrabold text-slate-950 tracking-tight">Withdraw Funds</h1>
            <p className="text-[11px] text-slate-500">
              Active Channel: {withdrawalMethods.map((m) => m.methodName).join(', ') || 'Unavailable'}
            </p>
          </div>
          <div className="text-right">
            <p className="text-[11px] text-slate-500">Available Balance</p>
            <p className="text-base font-extrabold text-royal-900 tabular-nums">
              {formatBr(wallet.availableBalance)}
            </p>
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
            <label htmlFor="withdraw-amount" className="block text-xs font-semibold text-slate-700 mb-1">
              Amount (Br)
            </label>
            <input
              id="withdraw-amount"
              type="number"
              min={minWithdrawal}
              step="1"
              value={amountInput}
              onChange={(e) => setAmountInput(e.target.value)}
              placeholder={`Min ${formatBr(minWithdrawal)}`}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm tabular-nums text-slate-950 focus:outline-none focus:border-royal-700 focus:ring-2 focus:ring-royal-700/15"
            />
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-slate-600">Gross Amount</span>
              <span className="font-semibold text-slate-950 tabular-nums">
                {formatBr(breakdown.grossAmount, true)}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-600">Fee ({Math.round(feeRate * 100)}%)</span>
              <span className="font-semibold text-amber-700 tabular-nums">
                -{formatBr(breakdown.feeAmount, true)}
              </span>
            </div>
            <div className="pt-2 border-t border-slate-200 flex items-center justify-between text-sm">
              <span className="font-bold text-slate-950">Estimated Net Payout</span>
              <span className="font-extrabold text-royal-900 tabular-nums">
                {formatBr(breakdown.netAmount, true)}
              </span>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label htmlFor="withdraw-bank" className="text-xs font-semibold text-slate-700">
                Registered Payout Account
              </label>
              <button
                type="button"
                onClick={() => onNavigate('/security/bank-account')}
                className="text-xs font-semibold text-royal-800 hover:underline cursor-pointer"
              >
                Manage
              </button>
            </div>
            <select
              id="withdraw-bank"
              value={selectedBankLabel}
              onChange={(e) => setSelectedBankLabel(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-950 focus:outline-none focus:border-royal-700"
            >
              {user.maskedBankMethods.map((m) => (
                <option key={m.id} value={`${m.bankName} (${m.maskedAccount})`}>
                  {m.bankName} ({m.maskedAccount}) — {m.accountHolderName}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="withdraw-pin" className="block text-xs font-semibold text-slate-700 mb-1">
              Transaction Password
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="withdraw-pin"
                type={showPin ? 'text' : 'password'}
                value={transactionPin}
                onChange={(e) => setTransactionPin(e.target.value)}
                placeholder="Enter transaction password"
                className="w-full pl-9 pr-11 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-950 placeholder:text-slate-400 focus:outline-none focus:border-royal-700 focus:ring-2 focus:ring-royal-700/15"
              />
              <button
                type="button"
                onClick={() => setShowPin((v) => !v)}
                aria-label={showPin ? 'Hide transaction password' : 'Show transaction password'}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 min-h-[36px] min-w-[36px] flex items-center justify-center text-slate-500"
              >
                {showPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting || withdrawalMethods.length === 0}
            className="w-full h-9 rounded-lg royal-shiny-gold disabled:text-slate-500 text-slate-950 font-bold text-xs inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer"
          >
            <ArrowUpFromLine className="w-3.5 h-3.5" />
            <span>{submitting ? 'Submitting...' : 'Submit Withdrawal Request'}</span>
          </button>
        </form>
      </section>

      <aside className="lg:col-span-5 space-y-3">
        <div className="royal-shiny-card rounded-xl border border-slate-200 p-4 space-y-3">
          <h2 className="text-sm font-extrabold text-slate-950">Withdrawal Rules</h2>
          <div className="grid grid-cols-2 gap-2.5 text-xs bg-slate-50 rounded-lg p-3 border border-slate-200">
            <div>
              <p className="text-[11px] text-slate-500">Minimum</p>
              <p className="font-bold text-slate-950 mt-0.5 tabular-nums">{formatBr(minWithdrawal)}</p>
            </div>
            <div>
              <p className="text-[11px] text-slate-500">Tax / Fee</p>
              <p className="font-bold text-amber-700 mt-0.5 tabular-nums">{Math.round(feeRate * 100)}%</p>
            </div>
            <div>
              <p className="text-[11px] text-slate-500">Schedule</p>
              <p className="font-bold text-slate-900 mt-0.5">
                {config?.withdrawalDaysLabel ?? 'Monday to Sunday'}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-slate-500">Processing Window</p>
              <p className="font-bold text-slate-900 mt-0.5 tabular-nums">{hoursLabel}</p>
            </div>
          </div>

          <div className="rounded-lg border border-royal-200 bg-royal-50/60 p-2.5 flex items-start gap-2 text-xs text-royal-950">
            <Clock className="w-3.5 h-3.5 text-royal-700 shrink-0 mt-0.5" />
            <div>
              <span>
                {windowOpenNow
                  ? `Processing window open now (${hoursLabel}).`
                  : `Outside ${hoursLabel}; queued for next review.`}
              </span>
              {user.customWithdrawNote && (
                <p className="text-[11px] text-royal-800 font-semibold mt-0.5">
                  Note: {user.customWithdrawNote}
                </p>
              )}
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100 space-y-1.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-slate-600 inline-flex items-center gap-1.5">
                <Landmark className="w-3.5 h-3.5 text-slate-500" />
                Bank Account
              </span>
              <StatusText status="active" label="Configured" />
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-600 inline-flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-slate-500" />
                Transaction Password
              </span>
              <StatusText status="active" label="Set" />
            </div>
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
