import React, { useEffect, useState } from 'react';
import { ArrowUpFromLine, BookOpenCheck, Info } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { adminConfigAndAuditService, demoRequestsService, paymentSettingsService } from '../../services/demoServices';
import type { DemoConfig, PaymentMethodSetting } from '../../types';
import { formatBr } from '../../utils/format';
import { validateWithdrawalForm } from '../../utils/validation';

interface WithdrawPageProps {
  onNavigate: (path: string) => void;
}

export function WithdrawPage({ onNavigate }: WithdrawPageProps) {
  const { user, wallet, refreshUserState } = useAuth();
  const { showToast } = useToast();
  const [config, setConfig] = useState<DemoConfig | null>(null);
  const [withdrawalMethods, setWithdrawalMethods] = useState<PaymentMethodSetting[]>([]);
  const [amountInput, setAmountInput] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      adminConfigAndAuditService.getConfig(),
      paymentSettingsService.listActiveSettings(),
    ]).then(([cfg, settings]) => {
      setConfig(cfg);
      setWithdrawalMethods(settings.filter((item) => item.direction === 'withdrawal' && item.isEnabled));
    }).catch((error) => {
      setErrorMsg(error instanceof Error ? error.message : 'Unable to load demo withdrawal settings.');
    });
  }, []);

  const minimum = config?.minWithdrawalAmount ?? 140;
  const amount = Number(amountInput) || 0;

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!user) return;
    setErrorMsg(null);
    if (withdrawalMethods.length === 0) {
      setErrorMsg('The DEMO request option is not available.');
      return;
    }
    const validation = validateWithdrawalForm(amount, minimum, wallet.availableBalance);
    if (!validation.valid) {
      setErrorMsg(validation.error || 'Enter a valid DEMO credit amount.');
      return;
    }

    setSubmitting(true);
    try {
      const created = await demoRequestsService.submitWithdrawalRequest(
        user.id,
        amount,
        '',
        'DEMO ONLY — no bank account or payout'
      );
      setAmountInput('');
      await refreshUserState();
      showToast(
        'Demo Request Submitted',
        'success',
        created.id + ' · ' + formatBr(created.grossAmount) + ' DEMO_CREDIT sent for admin review. No payment or payout occurs.'
      );
    } catch (error) {
      setErrorMsg(error instanceof Error ? error.message : 'Unable to submit the demo request.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 animate-royal-in">
      <section className="lg:col-span-7 royal-shiny-card rounded-xl border border-slate-200 p-4 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h1 className="text-lg font-extrabold text-slate-950 tracking-tight">Demo Credit Withdrawal Request</h1>
            <p className="text-[11px] text-slate-500">Simulation only — no bank, Telebirr, CBE or external payout is connected.</p>
          </div>
          <div className="text-right">
            <p className="text-[11px] text-slate-500">Available DEMO_CREDIT</p>
            <p className="text-base font-extrabold text-royal-900 tabular-nums">{formatBr(wallet.availableBalance)}</p>
          </div>
        </div>

        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 flex items-start gap-2 text-xs text-amber-950">
          <Info className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
          <p>This creates a non-cash DEMO request for testing the Admin review workflow. Approval only changes synthetic DEMO_CREDIT records; no money is sent or received.</p>
        </div>

        {errorMsg && (
          <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800">
            {errorMsg}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5" noValidate>
          <div>
            <label htmlFor="demo-withdraw-amount" className="block text-xs font-semibold text-slate-700 mb-1">
              Amount (DEMO_CREDIT)
            </label>
            <input
              id="demo-withdraw-amount"
              type="number"
              min={minimum}
              step="1"
              value={amountInput}
              onChange={(event) => setAmountInput(event.target.value)}
              placeholder={'Minimum ' + formatBr(minimum) + ' DEMO_CREDIT'}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm tabular-nums text-slate-950 focus:outline-none focus:border-royal-700 focus:ring-2 focus:ring-royal-700/15"
            />
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs space-y-1.5">
            <div className="flex justify-between gap-3"><span className="text-slate-600">Requested demo credits</span><strong className="tabular-nums text-slate-950">{formatBr(amount)}</strong></div>
            <div className="flex justify-between gap-3"><span className="text-slate-600">Cash value</span><strong className="text-slate-950">None</strong></div>
            <div className="flex justify-between gap-3"><span className="text-slate-600">External payout</span><strong className="text-slate-950">Not available</strong></div>
          </div>
          <button
            type="submit"
            disabled={submitting || withdrawalMethods.length === 0}
            className="w-full h-9 rounded-lg royal-shiny-gold disabled:text-slate-500 text-slate-950 font-bold text-xs inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer"
          >
            <ArrowUpFromLine className="w-3.5 h-3.5" />
            <span>{submitting ? 'Submitting...' : 'Submit Demo Request'}</span>
          </button>
        </form>
      </section>

      <aside className="lg:col-span-5 space-y-3">
        <div className="royal-shiny-card rounded-xl border border-slate-200 p-4 space-y-3">
          <h2 className="text-sm font-extrabold text-slate-950">DEMO Request Rules</h2>
          <div className="rounded-lg bg-slate-50 p-3 border border-slate-200 text-xs space-y-2">
            <div className="flex justify-between gap-2"><span className="text-slate-600">Minimum request</span><strong>{formatBr(minimum)} DEMO_CREDIT</strong></div>
            <div className="flex justify-between gap-2"><span className="text-slate-600">Review</span><strong>Admin approval / rejection</strong></div>
            <div className="flex justify-between gap-2"><span className="text-slate-600">Settlement</span><strong>No cash settlement</strong></div>
          </div>
          <button type="button" onClick={() => onNavigate('/transactions')} className="w-full h-8 px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-900 inline-flex items-center justify-center gap-1.5 cursor-pointer">
            <BookOpenCheck className="w-3.5 h-3.5 text-royal-800" />
            <span>View Transaction History</span>
          </button>
        </div>
      </aside>
    </div>
  );
}
