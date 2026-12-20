import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Clock3, Crown, Filter, TrendingUp } from 'lucide-react';
import { StatusText } from '../../components/StatusText';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { ledgerService, plansService, welfareService } from '../../services/demoServices';
import type { LedgerEntry, PurchasedPlan } from '../../types';
import { formatBr, formatDateTime } from '../../utils/format';

interface IncomePageProps {
  onNavigate: (path: string) => void;
}

const CLAIM_INTERVAL_MS = 24 * 60 * 60 * 1000;

function getNextClaimAt(plan: PurchasedPlan): number {
  const anchor = plan.lastClaimAt || plan.purchasedAt;
  return new Date(anchor).getTime() + CLAIM_INTERVAL_MS;
}

function formatTimeRemaining(milliseconds: number): string {
  const totalSeconds = Math.max(0, Math.ceil(milliseconds / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return hours + 'h ' + String(minutes).padStart(2, '0') + 'm ' + String(seconds).padStart(2, '0') + 's';
}

export function IncomePage({ onNavigate }: IncomePageProps) {
  const { user, wallet, refreshUserState } = useAuth();
  const { showToast } = useToast();

  const [purchases, setPurchases] = useState<PurchasedPlan[]>([]);
  const [ledger, setLedger] = useState<LedgerEntry[]>([]);
  const [now, setNow] = useState(Date.now());
  const [dateFilter, setDateFilter] = useState<'all' | 'today' | '7d'>('all');
  const [typeFilter, setTypeFilter] = useState<'all' | 'daily_income_credit' | 'plan_purchase_debit'>('all');
  const [claimingPlanId, setClaimingPlanId] = useState<string | null>(null);\n  const [welfareRules, setWelfareRules] = useState<Awaited<ReturnType<typeof welfareService.listStatus>>>([]);\n  const [claimingWelfareCode, setClaimingWelfareCode] = useState<string | null>(null);

  const loadIncomeData = async () => {
    if (!user) return;
    const [p, l, welfare] = await Promise.all([
      plansService.listUserPurchases(user.id),
      ledgerService.listEntriesForUser(user.id),
      welfareService.listStatus(user.id),
    ]);
    setPurchases(p);
    setLedger(l);
    setWelfareRules(welfare);
  };

  useEffect(() => {
    loadIncomeData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const handleClaim = async (purchase: PurchasedPlan) => {
    if (!user || claimingPlanId) return;
    setClaimingPlanId(purchase.id);
    try {
      const result = await plansService.claimDailyIncomeDemo(user.id, purchase.id);
      await Promise.all([loadIncomeData(), refreshUserState()]);
      showToast(
        result.completed ? 'Demo Plan Completed' : 'Demo Claim Recorded',
        'success',
        formatBr(result.creditedAmount) + ' virtual demo credit recorded.'
      );
    } catch (err) {
      showToast(
        'Claim Not Available',
        'error',
        err instanceof Error ? err.message : 'Unable to record this demo claim.'
      );
      await loadIncomeData();
    } finally {
      setClaimingPlanId(null);
    }
  };

  const handleWelfareClaim = async (ruleCode: 'welfare_5d' | 'welfare_7d') => {
    if (!user || claimingWelfareCode) return;
    setClaimingWelfareCode(ruleCode);
    try {
      await welfareService.claim(ruleCode);
      const [welfare] = await Promise.all([
        welfareService.listStatus(user.id),
        loadIncomeData(),
      ]);
      setWelfareRules(welfare);
      showToast('Welfare Check-in Saved', 'success', 'Your DEMO-only check-in was recorded. It has no cash value.');
    } catch (err) {
      showToast('Check-in Not Available', 'error', err instanceof Error ? err.message : 'Unable to record this check-in.');
    } finally {
      setClaimingWelfareCode(null);
    }
  };

  const filteredRecords = useMemo(() => {
    return ledger.filter((entry) => {
      if (typeFilter !== 'all' && entry.type !== typeFilter) return false;
      if (dateFilter === 'today') {
        if (new Date(entry.timestamp).toDateString() !== new Date(now).toDateString()) return false;
      } else if (dateFilter === '7d') {
        if (now - new Date(entry.timestamp).getTime() > 7 * 24 * 60 * 60 * 1000) return false;
      }
      return true;
    });
  }, [ledger, dateFilter, typeFilter, now]);

  const activePlans = purchases.filter((p) => p.status === 'active' && p.daysCredited < p.totalDays);
  const completedPlans = purchases.filter((p) => p.status === 'completed' || p.daysCredited >= p.totalDays);
  const dailyPreviewSum = activePlans.reduce((sum, p) => sum + p.dailyIncome, 0);

  return (
    <div className="space-y-4 animate-royal-in">
      <section className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-extrabold text-slate-950">Welfare Check-ins</h2>
            <p className="text-[11px] text-slate-600 mt-0.5">Day 5 and Day 7 account-age markers. These are demo activity records, not payments or income.</p>
          </div>
          <span className="text-[10px] font-bold rounded-full border border-amber-300 bg-amber-50 text-amber-900 px-2 py-1">DEMO ONLY · NO CASH VALUE</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {welfareRules.map((rule) => (
            <article key={rule.code} className="rounded-xl border border-slate-200 p-3 flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-slate-950">{rule.title}</h3>
                {rule.claimedAt ? (
                  <span className="text-[10px] font-bold text-emerald-700 inline-flex items-center gap-1"><CheckCircle2 className="w-3.5 h-3.5" /> Claimed</span>
                ) : rule.isEligible ? (
                  <span className="text-[10px] font-bold text-amber-800">Ready</span>
                ) : (
                  <span className="text-[10px] font-semibold text-slate-500">Locked</span>
                )}
              </div>
              <p className="text-[11px] text-slate-600">Available after {rule.eligibilityDays} full days from registration.</p>
              {rule.claimedAt ? (
                <p className="text-[11px] text-slate-500">Recorded {formatDateTime(rule.claimedAt)} · no credit or payout issued.</p>
              ) : (
                <p className="text-[11px] text-slate-500">Eligible from {formatDateTime(rule.eligibleAt)}.</p>
              )}
              <button
                type="button"
                disabled={!rule.isEligible || claimingWelfareCode !== null}
                onClick={() => handleWelfareClaim(rule.code)}
                className="h-9 rounded-lg bg-slate-900 hover:bg-slate-700 disabled:bg-slate-200 disabled:text-slate-500 text-white text-xs font-bold cursor-pointer disabled:cursor-not-allowed"
              >
                {claimingWelfareCode === rule.code ? 'Recording...' : rule.claimedAt ? 'Already Recorded' : rule.isEligible ? 'Record Demo Check-in' : 'Not Yet Available'}
              </button>
            </article>
          ))}
        </div>
      </section>

      <section className="rounded-xl royal-shiny-navy text-white p-4 border border-amber-400/35">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-amber-300">MANUAL DEMO CLAIMS</p>
            <h1 className="text-xl font-extrabold mt-1">Income</h1>
            <p className="text-xs text-slate-300 mt-1">Each active plan has one manual DEMO claim every 24 hours. Credits cannot be exchanged or withdrawn.</p>
          </div>
          <div className="rounded-lg bg-white/10 border border-white/15 px-4 py-2">
            <p className="text-[10px] text-slate-300">Total virtual demo credits</p>
            <p className="text-lg font-extrabold tabular-nums text-amber-300">{formatBr(wallet.totalDailyIncome)}</p>
          </div>
        </div>
        <p className="mt-3 border-t border-white/15 pt-2 text-[11px] text-amber-100">
          DEMO ONLY · No real income or payable funds are generated.
        </p>
      </section>

      <section className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="royal-shiny-card rounded-xl border border-slate-200 p-3">
          <p className="text-[11px] text-slate-500">Active Plans</p>
          <p className="text-lg font-extrabold tabular-nums text-slate-950 mt-0.5">{activePlans.length}</p>
        </div>
        <div className="royal-shiny-card rounded-xl border border-slate-200 p-3">
          <p className="text-[11px] text-slate-500">Completed Plans</p>
          <p className="text-lg font-extrabold tabular-nums text-slate-950 mt-0.5">{completedPlans.length}</p>
        </div>
        <div className="royal-shiny-card rounded-xl border border-slate-200 p-3">
          <p className="text-[11px] text-slate-500">Available Demo Balance</p>
          <p className="text-lg font-extrabold tabular-nums text-royal-800 mt-0.5">{formatBr(wallet.availableBalance)}</p>
        </div>
      </section>

      <section className="royal-shiny-card rounded-xl border border-slate-200 p-4 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-base font-extrabold text-slate-950">My VIP Plans</h2>
          <button
            type="button"
            onClick={() => onNavigate('/home')}
            className="text-xs font-semibold text-royal-800 hover:underline cursor-pointer"
          >
            Browse Plans
          </button>
        </div>

        {purchases.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center space-y-3">
            <TrendingUp className="w-8 h-8 text-slate-400 mx-auto" />
            <p className="text-sm font-bold text-slate-900">No purchased demo plans</p>
            <button
              type="button"
              onClick={() => onNavigate('/home')}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold cursor-pointer"
            >
              Explore Plans
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {purchases.map((p) => {
              const nextClaimAt = getNextClaimAt(p);
              const isCompleted = p.status === 'completed' || p.daysCredited >= p.totalDays;
              const canClaim = !isCompleted && Number.isFinite(nextClaimAt) && now >= nextClaimAt;
              const remaining = Math.max(0, nextClaimAt - now);
              const progressPct = Math.min(100, Math.round((p.daysCredited / p.totalDays) * 100));

              return (
                <article key={p.id} className="rounded-xl border border-slate-200 p-4 space-y-3 bg-white">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <Crown className="w-4 h-4 text-amber-600 shrink-0" />
                      <h3 className="font-bold text-sm text-slate-950 truncate">{p.planName}</h3>
                    </div>
                    <StatusText status={p.status} />
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-xs">
                    <div>
                      <p className="text-slate-500">Investment</p>
                      <p className="font-bold text-slate-900 tabular-nums">{formatBr(p.pricePaid)}</p>
                    </div>
                    <div>
                      <p className="text-slate-500">Daily Demo</p>
                      <p className="font-bold text-royal-800 tabular-nums">{formatBr(p.dailyIncome)}</p>
                    </div>
                    <div>
                      <p className="text-slate-500">Claimed</p>
                      <p className="font-bold text-emerald-700 tabular-nums">{formatBr(p.totalDemoCredited)}</p>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px] text-slate-600">
                      <span>Claim cycle</span>
                      <span className="tabular-nums">{p.daysCredited}/{p.totalDays} days · {progressPct}%</span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-200 overflow-hidden">
                      <div className="h-full bg-royal-700 rounded-full transition-all" style={{ width: progressPct + '%' }} />
                    </div>
                  </div>

                  {isCompleted ? (
                    <div className="min-h-9 rounded-lg bg-emerald-50 text-emerald-800 px-3 flex items-center justify-center gap-2 text-xs font-bold">
                      <CheckCircle2 className="w-4 h-4" /> Claim period completed
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <div className="flex items-center gap-1.5 text-[11px] text-slate-600">
                        <Clock3 className="w-3.5 h-3.5" />
                        {canClaim ? 'Your next manual demo claim is available.' : 'Next claim in ' + formatTimeRemaining(remaining)}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleClaim(p)}
                        disabled={!canClaim || claimingPlanId !== null}
                        className="w-full min-h-9 px-3 rounded-lg royal-shiny-gold disabled:bg-slate-200 disabled:text-slate-500 text-slate-950 text-xs font-bold cursor-pointer disabled:cursor-not-allowed inline-flex items-center justify-center gap-1.5"
                      >
                        {claimingPlanId === p.id ? 'Recording...' : 'Claim Demo Credit'}
                      </button>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      <section className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="text-base font-extrabold text-slate-950">Income Activity</h2>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg text-xs">
              {(['all', 'today', '7d'] as const).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDateFilter(d)}
                  className={'px-2.5 py-1 rounded-md font-semibold cursor-pointer transition-colors ' + (dateFilter === d ? 'bg-white text-slate-950 shadow-xs' : 'text-slate-600')}
                >
                  {d === 'all' ? 'All' : d === 'today' ? 'Today' : '7d'}
                </button>
              ))}
            </div>
            <div className="inline-flex items-center gap-1.5">
              <Filter className="w-3.5 h-3.5 text-slate-400" />
              <select
                aria-label="Filter income activity"
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value as typeof typeFilter)}
                className="text-xs font-semibold border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white text-slate-800"
              >
                <option value="all">All Types</option>
                <option value="daily_income_credit">Demo Claims</option>
                <option value="plan_purchase_debit">Plan Purchases</option>
              </select>
            </div>
          </div>
        </div>

        {filteredRecords.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 py-8 text-center text-xs text-slate-500">
            No income activity yet.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredRecords.map((entry) => (
              <div key={entry.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-900">{entry.description}</p>
                  <p className="text-xs text-slate-500 mt-0.5 tabular-nums">{entry.id} · {formatDateTime(entry.timestamp)}</p>
                </div>
                <div className={'text-sm font-extrabold tabular-nums shrink-0 ' + (entry.amount >= 0 ? 'text-emerald-700' : 'text-slate-900')}>
                  {entry.amount >= 0 ? '+' + formatBr(entry.amount) : '-' + formatBr(Math.abs(entry.amount))}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
