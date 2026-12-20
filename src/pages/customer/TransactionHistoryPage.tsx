import React, { useEffect, useMemo, useState } from 'react';
import { ArrowDownToLine, ArrowUpFromLine, BookOpenCheck, ShieldCheck, Wallet } from 'lucide-react';
import { StatusText } from '../../components/StatusText';
import { useAuth } from '../../hooks/useAuth';
import { demoRequestsService, ledgerService } from '../../services/demoServices';
import type { LedgerEntry, RechargeRequest, WithdrawalRequest } from '../../types';
import { formatBr, formatDateTime } from '../../utils/format';
import {
  buildUnifiedTransactionHistory,
  type TransactionCategoryFilter,
} from '../../utils/ledgerMath';

interface TransactionHistoryPageProps {
  onNavigate: (path: string) => void;
}

const FILTER_TABS: { id: TransactionCategoryFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'recharge', label: 'Recharge' },
  { id: 'withdrawal', label: 'Withdrawal' },
  { id: 'other', label: 'Other' },
];

export function TransactionHistoryPage({ onNavigate }: TransactionHistoryPageProps) {
  const { user, wallet } = useAuth();
  const [ledger, setLedger] = useState<LedgerEntry[]>([]);
  const [recharges, setRecharges] = useState<RechargeRequest[]>([]);
  const [withdrawals, setWithdrawals] = useState<WithdrawalRequest[]>([]);
  const [filter, setFilter] = useState<TransactionCategoryFilter>('all');

  useEffect(() => {
    if (!user) return;
    Promise.all([
      ledgerService.listEntriesForUser(user.id),
      demoRequestsService.listRechargesForUser(user.id),
      demoRequestsService.listWithdrawalsForUser(user.id),
    ]).then(([l, r, w]) => {
      setLedger(l);
      setRecharges(r);
      setWithdrawals(w);
    });
  }, [user]);

  const allRecords = useMemo(
    () => buildUnifiedTransactionHistory(ledger, recharges, withdrawals, user?.id),
    [ledger, recharges, withdrawals, user?.id]
  );

  const filtered = useMemo(() => {
    if (filter === 'all') return allRecords;
    return allRecords.filter((item) => item.category === filter);
  }, [allRecords, filter]);

  return (
    <div className="space-y-4 animate-royal-in">
      {/* Wallet Summary */}
      <section className="rounded-xl royal-shiny-navy text-white p-4 border border-amber-400/35 royal-sheen-overlay relative overflow-hidden">
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold text-amber-300 uppercase tracking-wider flex items-center gap-1.5">
              <Wallet className="w-3.5 h-3.5" />
              <span>Demo Wallet Balance</span>
            </p>
            <p className="text-2xl sm:text-3xl font-extrabold tabular-nums mt-0.5">
              {formatBr(wallet.availableBalance, true)}
            </p>
            <p className="text-[11px] text-slate-300 mt-0.5 tabular-nums">
              Pending Hold: {formatBr(wallet.pendingWithdrawalHold)} · Total Recharged: {formatBr(wallet.totalRecharged)}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('/recharge')}
              className="h-8 px-3 rounded-lg royal-shiny-gold text-slate-950 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowDownToLine className="w-3.5 h-3.5" />
              <span>Recharge</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/withdraw')}
              className="h-8 px-3 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowUpFromLine className="w-3.5 h-3.5" />
              <span>Withdraw</span>
            </button>
          </div>
        </div>
      </section>

      {/* Unified Transaction History */}
      <section className="royal-shiny-card rounded-xl border border-slate-200 p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2">
            <BookOpenCheck className="w-4 h-4 text-royal-800 shrink-0" />
            <h1 className="text-base font-extrabold text-slate-950 tracking-tight">
              Transaction History
            </h1>
          </div>

          <div className="inline-flex items-center gap-0.5 p-0.5 bg-slate-100 rounded-lg border border-slate-200 self-start">
            {FILTER_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`h-7 px-2.5 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                  filter === tab.id
                    ? 'bg-white text-slate-950 shadow-xs'
                    : 'text-slate-600 hover:text-slate-950'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 py-10 text-center text-xs text-slate-500">
            No transactions found for this filter.
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2.5 pr-3 font-semibold">Transaction ID</th>
                    <th className="py-2.5 px-3 font-semibold">Type</th>
                    <th className="py-2.5 px-3 font-semibold">Reference</th>
                    <th className="py-2.5 px-3 font-semibold">Date &amp; Time</th>
                    <th className="py-2.5 px-3 font-semibold">Status</th>
                    <th className="py-2.5 pl-3 font-semibold text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filtered.map((item) => (
                    <tr key={`${item.id}-${item.typeLabel}`} className="hover:bg-slate-50/70">
                      <td className="py-3 pr-3 font-semibold text-slate-900 whitespace-nowrap tabular-nums">
                        {item.id}
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-bold text-slate-950">{item.typeLabel}</div>
                        <div className="text-slate-500 truncate max-w-xs">{item.description}</div>
                      </td>
                      <td className="py-3 px-3 text-slate-600 whitespace-nowrap tabular-nums">
                        {item.reference}
                      </td>
                      <td className="py-3 px-3 text-slate-500 whitespace-nowrap tabular-nums">
                        {formatDateTime(item.timestamp)}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <StatusText status={item.status} />
                      </td>
                      <td
                        className={`py-3 pl-3 text-right font-bold tabular-nums whitespace-nowrap ${
                          item.amount >= 0 ? 'text-emerald-700' : 'text-slate-900'
                        }`}
                      >
                        {item.amount >= 0
                          ? `+${formatBr(item.amount)}`
                          : `-${formatBr(Math.abs(item.amount))}`}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards */}
            <div className="md:hidden divide-y divide-slate-100">
              {filtered.map((item) => (
                <div key={`${item.id}-${item.typeLabel}`} className="py-3.5 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-sm text-slate-950">{item.typeLabel}</span>
                    <span
                      className={`font-bold text-sm tabular-nums ${
                        item.amount >= 0 ? 'text-emerald-700' : 'text-slate-900'
                      }`}
                    >
                      {item.amount >= 0
                        ? `+${formatBr(item.amount)}`
                        : `-${formatBr(Math.abs(item.amount))}`}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs text-slate-500 tabular-nums">
                    <span>{item.id} · {item.reference}</span>
                    <StatusText status={item.status} />
                  </div>
                  <p className="text-[11px] text-slate-500 tabular-nums">
                    {formatDateTime(item.timestamp)}
                  </p>
                </div>
              ))}
            </div>
          </>
        )}

        <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 flex items-center gap-2 text-xs text-slate-600">
          <ShieldCheck className="w-4 h-4 text-royal-700 shrink-0" />
          <span>Append-only demo records. Historical transactions cannot be deleted or edited.</span>
        </div>
      </section>
    </div>
  );
}
