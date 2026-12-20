import React, { useEffect, useMemo, useState } from 'react';
import { CalendarClock, Crown, FastForward, Filter, TrendingUp } from 'lucide-react';
import { StatusText } from '../../components/StatusText';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { adminConfigAndAuditService, ledgerService, plansService } from '../../services/demoServices';
import type { DemoConfig, LedgerEntry, PurchasedPlan } from '../../types';
import { formatBr, formatDateTime, getTimeUntilMidnight } from '../../utils/format';

interface IncomePageProps {
  onNavigate: (path: string) => void;
}

export function IncomePage({ onNavigate }: IncomePageProps) {
  const { user, wallet, refreshUserState } = useAuth();
  const { showToast } = useToast();

  const [purchases, setPurchases] = useState<PurchasedPlan[]>([]);
  const [ledger, setLedger] = useState<LedgerEntry[]>([]);
  const [config, setConfig] = useState<DemoConfig | null>(null);
  const [countdown, setCountdown] = useState(getTimeUntilMidnight());
  const [dateFilter, setDateFilter] = useState<'all' | 'today' | '7d'>('all');
  const [typeFilter, setTypeFilter] = useState<'all' | 'daily_income_credit' | 'plan_purchase_debit'>('all');
  const [advancingDay, setAdvancingDay] = useState(false);

  const loadIncomeData = async () => {
    if (!user) return;
    const [p, l, c] = await Promise.all([
      plansService.listUserPurchases(user.id),
      ledgerService.listEntriesForUser(user.id),
      adminConfigAndAuditService.getConfig(),
    ]);
    setPurchases(p);
    setLedger(l);
    setConfig(c);
  };

  useEffect(() => {
    loadIncomeData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  useEffect(() => {
    const timer = setInterval(() => setCountdown(getTimeUntilMidnight()), 1000);
    return () => clearInterval(timer);
  }, []);

  const handleRunNextDemoDay = async () => {
    if (!user) return;
    setAdvancingDay(true);
    try {
      const result = await plansService.runNextDemoDay(user.id);
      await Promise.all([loadIncomeData(), refreshUserState()]);
      if (result.entriesCreated === 0) {
        showToast(`Demo Day ${result.newDemoDay}`, 'info', 'No active plans to credit.');
      } else {
        showToast(
          `Demo Day ${result.newDemoDay} Settled`,
          'success',
          `Credited ${formatBr(result.totalCredited)}.`
        );
      }
    } finally {
      setAdvancingDay(false);
    }
  };

  const filteredRecords = useMemo(() => {
    const now = Date.now();
    return ledger.filter((entry) => {
      if (typeFilter !== 'all' && entry.type !== typeFilter) return false;
      if (dateFilter === 'today') {
        if (new Date(entry.timestamp).toDateString() !== new Date().toDateString()) return false;
      } else if (dateFilter === '7d') {
        if (now - new Date(entry.timestamp).getTime() > 7 * 24 * 60 * 60 * 1000) return false;
      }
      return true;
    });
  }, [ledger, dateFilter, typeFilter]);

  const dailyPreviewSum = purchases
    .filter((p) => p.status === 'active')
    .reduce((sum, p) => sum + p.dailyIncome, 0);

  return (
    <div className="space-y-4 animate-royal-in">
      {/* Test Clock Banner */}
      <section className="rounded-xl royal-shiny-navy text-white p-4 border border-amber-400/35 royal-sheen-overlay relative overflow-hidden">
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-[11px] text-amber-300 font-semibold">
              <CalendarClock className="w-3.5 h-3.5" />
              <span>00:00 Daily Settlement · Day #{config?.currentDemoDay ?? 0}</span>
            </div>
            <div className="flex items-center gap-1.5 text-xl sm:text-2xl font-extrabold tabular-nums">
              <span className="px-2 py-0.5 rounded-md bg-white/10">{countdown.hours}</span>
              <span className="text-amber-300">:</span>
              <span className="px-2 py-0.5 rounded-md bg-white/10">{countdown.minutes}</span>
              <span className="text-amber-300">:</span>
              <span className="px-2 py-0.5 rounded-md bg-white/10">{countdown.seconds}</span>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
            <div className="rounded-lg bg-white/10 border border-white/15 px-3 py-1.5">
              <p className="text-[10px] text-slate-300">Total Demo Earnings</p>
              <p className="text-base font-extrabold tabular-nums text-amber-300">
                {formatBr(wallet.totalDailyIncome)}
              </p>
            </div>
            <button
              type="button"
              onClick={handleRunNextDemoDay}
              disabled={advancingDay}
              className="h-9 px-3.5 rounded-lg royal-shiny-gold text-slate-950 font-bold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <FastForward className="w-3.5 h-3.5" />
              <span>{advancingDay ? 'Settling...' : 'Run Next Demo Day'}</span>
            </button>
          </div>
        </div>
      </section>

      {/* KPI Row */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="royal-shiny-card rounded-xl border border-slate-200 p-3">
          <p className="text-[11px] text-slate-500">Projected Daily</p>
          <p className="text-lg font-extrabold tabular-nums text-royal-800 mt-0.5">
            {formatBr(dailyPreviewSum)}
          </p>
        </div>
        <div className="royal-shiny-card rounded-xl border border-slate-200 p-3">
          <p className="text-[11px] text-slate-500">Active Plans</p>
          <p className="text-lg font-extrabold tabular-nums text-slate-950 mt-0.5">
            {purchases.filter((p) => p.status === 'active').length}
          </p>
        </div>
        <div className="royal-shiny-card rounded-xl border border-slate-200 p-3">
          <p className="text-[11px] text-slate-500">Available Balance</p>
          <p className="text-lg font-extrabold tabular-nums text-slate-950 mt-0.5">
            {formatBr(wallet.availableBalance)}
          </p>
        </div>
      </section>

      {/* Active Plans */}
      <section className="royal-shiny-card rounded-xl border border-slate-200 p-4 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-base font-extrabold text-slate-950">My Demo Plans</h1>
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
            <p className="text-sm font-bold text-slate-900">No active demo plans</p>
            <button
              type="button"
              onClick={() => onNavigate('/home')}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold cursor-pointer"
            >
              Explore Plans
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {purchases.map((p) => {
              const progressPct = Math.min(100, Math.round((p.daysCredited / p.totalDays) * 100));
              return (
                <div
                  key={p.id}
                  className="rounded-xl border border-slate-200 p-4 space-y-3 bg-slate-50/50"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <Crown className="w-4 h-4 text-amber-600 shrink-0" />
                      <h2 className="font-bold text-sm text-slate-950 truncate">{p.planName}</h2>
                    </div>
                    <StatusText status={p.status} />
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-xs">
                    <div>
                      <p className="text-slate-500">Price</p>
                      <p className="font-bold text-slate-900 tabular-nums">{formatBr(p.pricePaid)}</p>
                    </div>
                    <div>
                      <p className="text-slate-500">Daily</p>
                      <p className="font-bold text-royal-800 tabular-nums">{formatBr(p.dailyIncome)}</p>
                    </div>
                    <div>
                      <p className="text-slate-500">Credited</p>
                      <p className="font-bold text-emerald-700 tabular-nums">
                        {formatBr(p.totalDemoCredited)}
                      </p>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px] text-slate-600">
                      <span>Cycle</span>
                      <span className="tabular-nums">
                        {p.daysCredited}/{p.totalDays}d ({progressPct}%)
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-200 overflow-hidden">
                      <div
                        className="h-full bg-royal-700 rounded-full transition-all"
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Earnings Log */}
      <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="text-lg font-extrabold text-slate-950">Earnings Activity</h2>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg text-xs">
              {(['all', 'today', '7d'] as const).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDateFilter(d)}
                  className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer transition-colors ${
                    dateFilter === d ? 'bg-white text-slate-950 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  {d === 'all' ? 'All' : d === 'today' ? 'Today' : '7d'}
                </button>
              ))}
            </div>

            <div className="inline-flex items-center gap-1.5">
              <Filter className="w-3.5 h-3.5 text-slate-400" />
              <select
                aria-label="Filter transactions"
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value as typeof typeFilter)}
                className="text-xs font-semibold border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white text-slate-800"
              >
                <option value="all">All Types</option>
                <option value="daily_income_credit">Daily Credits</option>
                <option value="plan_purchase_debit">Purchases</option>
              </select>
            </div>
          </div>
        </div>

        {filteredRecords.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 py-8 text-center text-xs text-slate-500">
            No records match your filters.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredRecords.map((entry) => (
              <div
                key={entry.id}
                className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-bold text-slate-900">{entry.description}</span>
                    <StatusText status={entry.status} label="Posted" />
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                    {entry.id} · {formatDateTime(entry.timestamp)}
                  </p>
                </div>
                <div
                  className={`text-sm font-extrabold tabular-nums shrink-0 ${
                    entry.amount >= 0 ? 'text-emerald-700' : 'text-slate-900'
                  }`}
                >
                  {entry.amount >= 0 ? `+${formatBr(entry.amount)}` : `-${formatBr(Math.abs(entry.amount))}`}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
