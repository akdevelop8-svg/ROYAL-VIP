import React, { useEffect, useState } from 'react';
import { ArrowDownToLine, BookOpenCheck, Info } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { adminConfigAndAuditService, demoRequestsService, paymentSettingsService } from '../../services/demoServices';
import type { DemoConfig, PaymentMethodSetting } from '../../types';
import { formatBr } from '../../utils/format';
import { validateRechargeForm } from '../../utils/validation';

interface RechargePageProps {
  onNavigate: (path: string) => void;
}

const PRESET_AMOUNTS = [800, 1600, 5000, 15000, 25000, 50000];

export function RechargePage({ onNavigate }: RechargePageProps) {
  const { user, wallet, refreshUserState } = useAuth();
  const { showToast } = useToast();
  const [config, setConfig] = useState<DemoConfig | null>(null);
  const [depositMethods, setDepositMethods] = useState<PaymentMethodSetting[]>([]);
  const [selectedMethodId, setSelectedMethodId] = useState('');
  const [amountInput, setAmountInput] = useState('800');
  const [referenceNote, setReferenceNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      adminConfigAndAuditService.getConfig(),
      paymentSettingsService.listActiveSettings(),
    ]).then(([cfg, settings]) => {
      setConfig(cfg);
      const methods = settings.filter((item) => item.direction === 'deposit' && item.isEnabled);
      setDepositMethods(methods);
      if (methods.length > 0) setSelectedMethodId(methods[0].id);
    }).catch((error) => {
      setErrorMsg(error instanceof Error ? error.message : 'Unable to load demo credit settings.');
    });
  }, []);

  const minimum = Math.max(800, config?.minRechargeAmount ?? 800);
  const activeMethod = depositMethods.find((item) => item.id === selectedMethodId) || depositMethods[0] || null;

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!user) return;
    setErrorMsg(null);
    if (!activeMethod) {
      setErrorMsg('The DEMO credit option is not available.');
      return;
    }
    const validation = validateRechargeForm(Number(amountInput), minimum, referenceNote || 'DEMO');
    if (!validation.valid) {
      setErrorMsg(validation.error || 'Enter a valid DEMO credit amount.');
      return;
    }

    setSubmitting(true);
    try {
      const created = await demoRequestsService.submitRechargeRequest(
        user.id,
        Number(amountInput),
        referenceNote.trim() || 'DEMO-REQUEST',
        activeMethod.id
      );
      setReferenceNote('');
      showToast('Demo Request Submitted', 'success', created.id + ' · ' + formatBr(created.amount) + ' DEMO_CREDIT awaiting admin review. No funds were transferred.');
      await refreshUserState();
    } catch (error) {
      setErrorMsg(error instanceof Error ? error.message : 'Unable to submit the demo credit request.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 animate-royal-in">
      <section className="lg:col-span-7 royal-shiny-card rounded-xl border border-slate-200 p-4 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h1 className="text-lg font-extrabold text-slate-950 tracking-tight">Demo Credit Top-up Request</h1>
            <p className="text-[11px] text-slate-500">Synthetic credits only — no payment provider or bank transfer is connected.</p>
          </div>
          <div className="text-right">
            <p className="text-[11px] text-slate-500">Available DEMO_CREDIT</p>
            <p className="text-base font-extrabold text-royal-900 tabular-nums">{formatBr(wallet.availableBalance)}</p>
          </div>
        </div>

        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 flex items-start gap-2 text-xs text-amber-950">
          <Info className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
          <p>This is a request for synthetic DEMO_CREDIT to test admin review. No money is collected, and this is not a deposit confirmation.</p>
        </div>

        {depositMethods.length > 0 ? (
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs space-y-1">
            <p className="font-bold text-slate-950">{activeMethod?.methodName || 'DEMO CREDITS ONLY'}</p>
            <p className="text-slate-600">{activeMethod?.instructions || 'No external payment service is connected.'}</p>
            <p className="text-[10px] font-semibold text-amber-800">No account number, receipt or transaction proof is requested.</p>
          </div>
        ) : (
          <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800">The DEMO credit request option is currently unavailable.</div>
        )}

        {errorMsg && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800">{errorMsg}</div>}

        <form onSubmit={handleSubmit} className="space-y-3.5" noValidate>
          <div>
            <p className="text-[11px] font-semibold text-slate-700 mb-1.5">Demo credit presets</p>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
              {PRESET_AMOUNTS.map((value) => (
                <button key={value} type="button" onClick={() => setAmountInput(String(value))} className={'h-8 px-2 rounded-lg border text-xs font-bold tabular-nums ' + (Number(amountInput) === value ? 'royal-shiny-navy text-white border-royal-900' : 'bg-slate-50 text-slate-800 border-slate-200 hover:bg-slate-100')}>
                  {formatBr(value)}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label htmlFor="demo-topup-amount" className="block text-xs font-semibold text-slate-700 mb-1">Amount (DEMO_CREDIT)</label>
            <input id="demo-topup-amount" type="number" min={minimum} step="1" value={amountInput} onChange={(event) => setAmountInput(event.target.value)} placeholder={'Minimum ' + formatBr(minimum) + ' DEMO_CREDIT'} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm tabular-nums text-slate-950 focus:outline-none focus:border-royal-700 focus:ring-2 focus:ring-royal-700/15" />
          </div>
          <div>
            <label htmlFor="demo-topup-note" className="block text-xs font-semibold text-slate-700 mb-1">Demo reference note (optional)</label>
            <input id="demo-topup-note" type="text" maxLength={160} value={referenceNote} onChange={(event) => setReferenceNote(event.target.value)} placeholder="Example: TEST-RUN-01" className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-950 placeholder:text-slate-400" />
          </div>
          <button type="submit" disabled={submitting || !activeMethod} className="w-full h-9 rounded-lg royal-shiny-gold disabled:text-slate-500 text-slate-950 font-bold text-xs inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer">
            <ArrowDownToLine className="w-3.5 h-3.5" />
            <span>{submitting ? 'Submitting...' : 'Submit Demo Credit Request'}</span>
          </button>
        </form>
      </section>

      <aside className="lg:col-span-5 space-y-3">
        <div className="royal-shiny-card rounded-xl border border-slate-200 p-4 space-y-3">
          <h2 className="text-sm font-extrabold text-slate-950">DEMO Top-up Rules</h2>
          <div className="rounded-lg bg-slate-50 p-3 border border-slate-200 text-xs space-y-2">
            <div className="flex justify-between gap-2"><span className="text-slate-600">Minimum request</span><strong>{formatBr(minimum)} DEMO_CREDIT</strong></div>
            <div className="flex justify-between gap-2"><span className="text-slate-600">Review</span><strong>Admin approval / rejection</strong></div>
            <div className="flex justify-between gap-2"><span className="text-slate-600">Cash value</span><strong>None</strong></div>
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
