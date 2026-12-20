import React, { useEffect, useState } from 'react';
import { Gift } from 'lucide-react';
import { StatusText } from '../../components/StatusText';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { demoRequestsService } from '../../services/demoServices';
import type { GiftCodeRedemption } from '../../types';
import { formatBr, formatDateTime } from '../../utils/format';

export function GiftCodePage() {
  const { user, refreshUserState } = useAuth();
  const { showToast } = useToast();

  const [codeInput, setCodeInput] = useState('');
  const [history, setHistory] = useState<GiftCodeRedemption[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [resultMessage, setResultMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const loadHistory = async () => {
    if (!user) return;
    const list = await demoRequestsService.listGiftRedemptionsForUser(user.id);
    setHistory(list);
  };

  useEffect(() => {
    loadHistory();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  const handleRedeem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setResultMessage(null);
    if (!codeInput.trim()) {
      setResultMessage({ type: 'error', text: 'Enter a gift code.' });
      return;
    }

    setSubmitting(true);
    try {
      const res = await demoRequestsService.redeemGiftCode(user.id, codeInput);
      setCodeInput('');
      await Promise.all([loadHistory(), refreshUserState()]);
      const msg = `Redeemed ${res.redemption.code} (+${formatBr(res.demoAmount)} demo).`;
      setResultMessage({ type: 'success', text: msg });
      showToast('Gift Code Redeemed', 'success', msg);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to redeem code.';
      setResultMessage({ type: 'error', text: msg });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 animate-royal-in">
      <section className="lg:col-span-7 royal-shiny-card rounded-xl border border-slate-200 p-4 space-y-3.5">
        <div className="flex items-center gap-2.5">
          <span className="w-8 h-8 rounded-lg bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
            <Gift className="w-4 h-4" />
          </span>
          <div>
            <h1 className="text-lg font-extrabold text-slate-950 tracking-tight">Gift Code</h1>
            <p className="text-[11px] text-slate-500">Redeem synthetic demo bonus codes</p>
          </div>
        </div>

        <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 text-xs text-slate-700 flex items-center justify-between gap-2 flex-wrap">
          <span className="font-semibold">Sample codes:</span>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setCodeInput('ROYALDEMO50')}
              className="font-bold text-royal-800 underline cursor-pointer"
            >
              ROYALDEMO50
            </button>
            <button
              type="button"
              onClick={() => setCodeInput('CROWN120')}
              className="font-bold text-royal-800 underline cursor-pointer"
            >
              CROWN120
            </button>
          </div>
        </div>

        {resultMessage && (
          <div
            role="status"
            className={`rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
              resultMessage.type === 'success'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-red-200 bg-red-50 text-red-800'
            }`}
          >
            {resultMessage.text}
          </div>
        )}

        <form onSubmit={handleRedeem} className="flex flex-col sm:flex-row gap-2.5">
          <label htmlFor="gift-code-input" className="sr-only">
            Gift Code
          </label>
          <input
            id="gift-code-input"
            type="text"
            value={codeInput}
            onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
            placeholder="ROYALDEMO50"
            className="flex-1 px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold uppercase tracking-wider text-slate-950 focus:outline-none focus:border-royal-700"
          />
          <button
            type="submit"
            disabled={submitting}
            className="h-8 px-4 rounded-lg royal-shiny-gold text-slate-950 font-bold text-xs transition-all cursor-pointer shrink-0"
          >
            {submitting ? 'Checking...' : 'Redeem'}
          </button>
        </form>
      </section>

      <section className="lg:col-span-5 royal-shiny-card rounded-xl border border-slate-200 p-4 space-y-3">
        <h2 className="text-sm font-extrabold text-slate-950">Redeemed Codes</h2>
        {history.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 py-8 text-center text-xs text-slate-500">
            No codes redeemed yet.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {history.map((item) => (
              <div key={item.id} className="py-3 flex items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-sm text-slate-950">{item.code}</span>
                    <StatusText status="completed" label="Credited" />
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                    {formatDateTime(item.redeemedAt)}
                  </p>
                </div>
                <span className="font-bold text-sm text-emerald-700 tabular-nums">
                  +{formatBr(item.demoAmount)}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
