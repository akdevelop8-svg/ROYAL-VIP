import React, { useState } from 'react';
import {
  Clock,
  Crown,
  Eye,
  History,
  Network,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  X,
} from 'lucide-react';
import { StatusText } from '../StatusText';
import type { AccountStatus, CustomerAdminDetail } from '../../types';
import { formatBr, formatDateTime, formatShortDate } from '../../utils/format';

interface AdminCustomerDetailPanelProps {
  detail: CustomerAdminDetail;
  globalStartHour: number;
  globalEndHour: number;
  onClose: () => void;
  onUpdateStatus: (customerId: string, status: AccountStatus, reason: string) => Promise<void>;
  onUpdateWithdrawalWindow: (
    customerId: string,
    startHour: number | null,
    endHour: number | null,
    note: string
  ) => Promise<void>;
  onInspectImage: (url: string, title: string) => void;
}

type DetailTab = 'overview' | 'team' | 'transactions' | 'plans' | 'feedback';

export function AdminCustomerDetailPanel({
  detail,
  globalStartHour,
  globalEndHour,
  onClose,
  onUpdateStatus,
  onUpdateWithdrawalWindow,
  onInspectImage,
}: AdminCustomerDetailPanelProps) {
  const { profile, invitedBy, teamMembers, deposits, withdrawals, purchasedPlans, incomeClaimHistory, feedbackMessages, activityTimeline } = detail;

  const [tab, setTab] = useState<DetailTab>('overview');
  const [startHour, setStartHour] = useState<string>(
    profile.customWithdrawStartHour !== null && profile.customWithdrawStartHour !== undefined
      ? String(profile.customWithdrawStartHour)
      : ''
  );
  const [endHour, setEndHour] = useState<string>(
    profile.customWithdrawEndHour !== null && profile.customWithdrawEndHour !== undefined
      ? String(profile.customWithdrawEndHour)
      : ''
  );
  const [windowNote, setWindowNote] = useState<string>(profile.customWithdrawNote || '');
  const [statusReason, setStatusReason] = useState('');
  const [savingWindow, setSavingWindow] = useState(false);
  const [savingStatus, setSavingStatus] = useState(false);

  const handleSaveWindow = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingWindow(true);
    try {
      const s = startHour.trim() === '' ? null : Number(startHour);
      const en = endHour.trim() === '' ? null : Number(endHour);
      await onUpdateWithdrawalWindow(profile.id, s, en, windowNote);
    } finally {
      setSavingWindow(false);
    }
  };

  const handleResetWindow = async () => {
    setSavingWindow(true);
    try {
      setStartHour('');
      setEndHour('');
      setWindowNote('');
      await onUpdateWithdrawalWindow(profile.id, null, null, '');
    } finally {
      setSavingWindow(false);
    }
  };

  const handleToggleStatus = async () => {
    setSavingStatus(true);
    try {
      const next: AccountStatus = profile.status === 'active' ? 'restricted' : 'active';
      await onUpdateStatus(profile.id, next, statusReason || `Account set to ${next}`);
      setStatusReason('');
    } finally {
      setSavingStatus(false);
    }
  };

  const hasCustomWindow =
    profile.customWithdrawStartHour !== null &&
    profile.customWithdrawStartHour !== undefined &&
    profile.customWithdrawEndHour !== null &&
    profile.customWithdrawEndHour !== undefined;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Customer profile ${profile.username || profile.displayName}`}
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[92vh] bg-white rounded-2xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden animate-royal-in"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="royal-shiny-navy text-white px-5 py-4 flex items-center justify-between gap-3 border-b border-amber-400/30 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h2 className="text-base sm:text-lg font-extrabold truncate">{profile.displayName}</h2>
              <span className="text-xs font-bold text-amber-300 tabular-nums">@{profile.username || '—'}</span>
              <span
                className={`text-[10px] font-bold px-2 py-0.5 rounded uppercase ${
                  profile.status === 'active'
                    ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/40'
                    : profile.status === 'pending'
                      ? 'bg-amber-500/20 text-amber-200 border border-amber-400/40'
                      : 'bg-red-500/20 text-red-200 border border-red-400/40'
                }`}
              >
                {profile.status}
              </span>
            </div>
            <p className="text-[11px] text-slate-300 mt-0.5 tabular-nums">
              ID: {profile.id} · Invite Code: {profile.invitationCode} · Joined: {formatDateTime(profile.createdAt)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close customer profile"
            className="w-9 h-9 rounded-lg flex items-center justify-center text-white/80 hover:text-white hover:bg-white/10 cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Privacy Notice + Quick Meta Strip */}
        <div className="bg-slate-50 border-b border-slate-200 px-5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] shrink-0">
          <div className="flex items-center gap-3 flex-wrap text-slate-700">
            <span>
              <strong>Invited By:</strong>{' '}
              {invitedBy ? `${invitedBy.displayName} (@${invitedBy.username} · ${invitedBy.invitationCode})` : profile.referredByCode ? `Code ${profile.referredByCode}` : 'Direct / Root'}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              <strong>Team:</strong> {teamMembers.length} members
            </span>
            <span aria-hidden="true">·</span>
            <span>
              <strong>Withdraw Window:</strong>{' '}
              {hasCustomWindow
                ? `${String(profile.customWithdrawStartHour).padStart(2, '0')}:00–${String(profile.customWithdrawEndHour).padStart(2, '0')}:00 (Custom)`
                : `${String(globalStartHour).padStart(2, '0')}:00–${String(globalEndHour).padStart(2, '0')}:00 (Global)`}
            </span>
          </div>
          <span className="inline-flex items-center gap-1 text-royal-800 font-semibold">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Balances &amp; credentials hidden</span>
          </span>
        </div>

        {/* Tabs */}
        <div className="px-5 pt-3 border-b border-slate-200 flex items-center gap-1.5 overflow-x-auto shrink-0">
          {(
            [
              { id: 'overview', label: 'Profile & Schedule' },
              { id: 'team', label: `Referral Team (${teamMembers.length})` },
              { id: 'transactions', label: `Deposits & Withdrawals (${deposits.length + withdrawals.length})` },
              { id: 'plans', label: `Plans & Claims (${purchasedPlans.length})` },
              { id: 'feedback', label: `Feedback (${feedbackMessages.length})` },
            ] as { id: DetailTab; label: string }[]
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3 py-2 text-xs font-semibold border-b-2 whitespace-nowrap transition-colors cursor-pointer ${
                tab === t.id
                  ? 'border-royal-800 text-royal-900'
                  : 'border-transparent text-slate-500 hover:text-slate-900'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Tab Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {tab === 'overview' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Custom Withdrawal Schedule Control */}
              <div className="rounded-xl border border-slate-200 p-4 space-y-3 bg-white">
                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-royal-800" />
                  <h3 className="text-sm font-extrabold text-slate-950">
                    Customer Withdrawal Processing Hours
                  </h3>
                </div>
                <p className="text-xs text-slate-600">
                  Set custom hours (0–23) when this customer can submit or have withdrawals processed, overriding global schedule ({String(globalStartHour).padStart(2, '0')}:00–{String(globalEndHour).padStart(2, '0')}:00).
                </p>

                <form onSubmit={handleSaveWindow} className="space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="cust-w-start" className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Start Hour (0–23)
                      </label>
                      <input
                        id="cust-w-start"
                        type="number"
                        min={0}
                        max={23}
                        value={startHour}
                        onChange={(e) => setStartHour(e.target.value)}
                        placeholder={String(globalStartHour)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs tabular-nums"
                      />
                    </div>
                    <div>
                      <label htmlFor="cust-w-end" className="block text-[11px] font-semibold text-slate-700 mb-1">
                        End Hour (0–23)
                      </label>
                      <input
                        id="cust-w-end"
                        type="number"
                        min={0}
                        max={23}
                        value={endHour}
                        onChange={(e) => setEndHour(e.target.value)}
                        placeholder={String(globalEndHour)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs tabular-nums"
                      />
                    </div>
                  </div>
                  <div>
                    <label htmlFor="cust-w-note" className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Processing Schedule Note (Optional)
                    </label>
                    <input
                      id="cust-w-note"
                      type="text"
                      value={windowNote}
                      onChange={(e) => setWindowNote(e.target.value)}
                      placeholder="e.g. Processed daily at 14:00 EAT"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="submit"
                      disabled={savingWindow}
                      className="flex-1 h-9 px-3 rounded-lg royal-shiny-gold text-slate-950 text-xs font-bold cursor-pointer disabled:opacity-60"
                    >
                      {savingWindow ? 'Saving...' : 'Save Withdrawal Hours'}
                    </button>
                    {hasCustomWindow && (
                      <button
                        type="button"
                        disabled={savingWindow}
                        onClick={handleResetWindow}
                        className="h-9 px-3 rounded-lg border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
                      >
                        Reset Global
                      </button>
                    )}
                  </div>
                </form>
              </div>

              {/* Account Status & Registered Bank Info */}
              <div className="space-y-4">
                <div className="rounded-xl border border-slate-200 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {profile.status === 'active' ? (
                        <UserCheck className="w-4 h-4 text-emerald-700" />
                      ) : profile.status === 'pending' ? (
                        <Clock className="w-4 h-4 text-amber-700" />
                      ) : (
                        <ShieldAlert className="w-4 h-4 text-red-700" />
                      )}
                      <h3 className="text-sm font-extrabold text-slate-950">Account Status</h3>
                    </div>
                    <StatusText status={profile.status} />
                  </div>
                  {profile.status === 'pending' && (
                    <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                      This registration is waiting for approval. Approving enables sign-in; it does not verify phone ownership.
                    </p>
                  )}
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={statusReason}
                      onChange={(e) => setStatusReason(e.target.value)}
                      placeholder="Audit reason for status change"
                      className="flex-1 px-3 py-2 rounded-lg border border-slate-300 text-xs"
                    />
                    <button
                      type="button"
                      disabled={savingStatus}
                      onClick={handleToggleStatus}
                      className={`h-9 px-3.5 rounded-lg text-xs font-bold cursor-pointer ${
                        profile.status === 'active'
                          ? 'border border-red-200 bg-red-50 hover:bg-red-100 text-red-800'
                          : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                      }`}
                    >
                      {profile.status === 'pending' ? 'Approve Registration' : profile.status === 'active' ? 'Restrict Account' : 'Activate Account'}
                    </button>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 p-4 space-y-2">
                  <h3 className="text-sm font-extrabold text-slate-950">Security &amp; Payout Accounts</h3>
                  <p className="text-xs text-slate-600">
                    Transaction PIN: <strong>{profile.hasTransactionPassword ? 'Configured' : 'Not set'}</strong>
                  </p>
                  {profile.maskedBankMethods.length === 0 ? (
                    <p className="text-xs text-slate-500">No withdrawal bank account linked yet.</p>
                  ) : (
                    <div className="space-y-1.5">
                      {profile.maskedBankMethods.map((b) => (
                        <div key={b.id} className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 text-xs">
                          <p className="font-bold text-slate-950">
                            {b.bankName} · {b.maskedAccount}
                          </p>
                          <p className="text-slate-600">{b.accountHolderName}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Activity Timeline */}
              <div className="lg:col-span-2 rounded-xl border border-slate-200 p-4 space-y-3">
                <div className="flex items-center gap-2">
                  <History className="w-4 h-4 text-royal-800" />
                  <h3 className="text-sm font-extrabold text-slate-950">Account Activity Timeline</h3>
                </div>
                {activityTimeline.length === 0 ? (
                  <p className="text-xs text-slate-500">No recorded account activity yet.</p>
                ) : (
                  <div className="divide-y divide-slate-100 text-xs max-h-60 overflow-y-auto">
                    {activityTimeline.map((item) => (
                      <div key={`${item.category}-${item.id}`} className="py-2 flex items-center justify-between gap-3">
                        <div>
                          <span className="font-bold text-slate-900">{item.label}</span>
                          <span className="text-slate-500 ml-2 tabular-nums">{formatDateTime(item.timestamp)}</span>
                        </div>
                        <div className="flex items-center gap-3 shrink-0">
                          {typeof item.amount === 'number' && (
                            <span className="font-bold text-slate-900 tabular-nums">{formatBr(item.amount)}</span>
                          )}
                          <StatusText status={item.status} />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'team' && (
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <Network className="w-4 h-4 text-royal-800" />
                <h3 className="text-sm font-extrabold text-slate-950">3-Level Referral Team</h3>
              </div>
              {teamMembers.length === 0 ? (
                <p className="text-xs text-slate-500 py-6 text-center border border-dashed border-slate-200 rounded-xl">
                  This customer has not referred any team members yet.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500">
                        <th className="py-2 pr-3 font-semibold">Level</th>
                        <th className="py-2 px-3 font-semibold">Member</th>
                        <th className="py-2 px-3 font-semibold">Username</th>
                        <th className="py-2 px-3 font-semibold">Invite Code</th>
                        <th className="py-2 px-3 font-semibold">Joined</th>
                        <th className="py-2 pl-3 font-semibold">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {teamMembers.map((m) => (
                        <tr key={m.userId}>
                          <td className="py-2.5 pr-3 font-bold text-royal-800">Level {m.level}</td>
                          <td className="py-2.5 px-3 font-semibold text-slate-950">{m.displayName}</td>
                          <td className="py-2.5 px-3 tabular-nums text-slate-700">@{m.username || '—'}</td>
                          <td className="py-2.5 px-3 tabular-nums font-semibold text-slate-700">{m.invitationCode}</td>
                          <td className="py-2.5 px-3 tabular-nums text-slate-500">{formatShortDate(m.registeredAt)}</td>
                          <td className="py-2.5 pl-3">
                            <StatusText status={m.status} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {tab === 'transactions' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="rounded-xl border border-slate-200 p-4 space-y-3">
                <h3 className="text-sm font-extrabold text-slate-950">Deposit History ({deposits.length})</h3>
                {deposits.length === 0 ? (
                  <p className="text-xs text-slate-500">No deposits submitted.</p>
                ) : (
                  <div className="space-y-2.5">
                    {deposits.map((d) => (
                      <div key={d.id} className="rounded-lg border border-slate-200 p-3 text-xs space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-extrabold text-slate-950 tabular-nums">{formatBr(d.amount)}</span>
                          <StatusText status={d.status} />
                        </div>
                        <p className="text-slate-700">
                          {d.paymentMethodName || 'CBE'} · Ref: {d.referenceNumber}
                        </p>
                        <p className="text-[11px] text-slate-500 tabular-nums">{formatDateTime(d.submittedAt)}</p>
                        {d.attachmentUrl && (
                          <button
                            type="button"
                            onClick={() => onInspectImage(d.attachmentUrl!, `Receipt · ${d.id}`)}
                            className="inline-flex items-center gap-1 text-royal-800 font-semibold hover:underline cursor-pointer pt-1"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>View Receipt</span>
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-slate-200 p-4 space-y-3">
                <h3 className="text-sm font-extrabold text-slate-950">Withdrawal History ({withdrawals.length})</h3>
                {withdrawals.length === 0 ? (
                  <p className="text-xs text-slate-500">No withdrawals submitted.</p>
                ) : (
                  <div className="space-y-2.5">
                    {withdrawals.map((w) => (
                      <div key={w.id} className="rounded-lg border border-slate-200 p-3 text-xs space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-extrabold text-slate-950 tabular-nums">
                            {formatBr(w.grossAmount)} (Net {formatBr(w.netAmount)})
                          </span>
                          <StatusText status={w.status} />
                        </div>
                        <p className="text-slate-700">
                          {w.paymentMethodName || 'CBE'} · {w.maskedBankLabel}
                        </p>
                        {w.scheduledProcessAt && (
                          <p className="text-royal-800 font-semibold">Scheduled: {w.scheduledProcessAt}</p>
                        )}
                        <p className="text-[11px] text-slate-500 tabular-nums">{formatDateTime(w.submittedAt)}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'plans' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="rounded-xl border border-slate-200 p-4 space-y-3">
                <div className="flex items-center gap-2">
                  <Crown className="w-4 h-4 text-amber-600" />
                  <h3 className="text-sm font-extrabold text-slate-950">Purchased Investment Plans</h3>
                </div>
                {purchasedPlans.length === 0 ? (
                  <p className="text-xs text-slate-500">No purchased plans yet.</p>
                ) : (
                  <div className="space-y-2.5">
                    {purchasedPlans.map((p) => (
                      <div key={p.id} className="rounded-lg border border-slate-200 p-3 text-xs space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-slate-950">{p.planName}</span>
                          <StatusText status={p.status} />
                        </div>
                        <p className="text-slate-700 tabular-nums">
                          Price: {formatBr(p.pricePaid)} · Daily: {formatBr(p.dailyIncome)} · Credited: {p.daysCredited}/{p.totalDays} days
                        </p>
                        <p className="text-[11px] text-slate-500 tabular-nums">{formatDateTime(p.purchasedAt)}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-slate-200 p-4 space-y-3">
                <h3 className="text-sm font-extrabold text-slate-950">
                  Daily Check-In &amp; Income Claim History ({incomeClaimHistory.length})
                </h3>
                {incomeClaimHistory.length === 0 ? (
                  <p className="text-xs text-slate-500">No income or reward claims recorded yet.</p>
                ) : (
                  <div className="divide-y divide-slate-100 text-xs max-h-72 overflow-y-auto">
                    {incomeClaimHistory.map((e) => (
                      <div key={e.id} className="py-2 flex items-center justify-between gap-2">
                        <div>
                          <p className="font-semibold text-slate-900">{e.description}</p>
                          <p className="text-[11px] text-slate-500 tabular-nums">{formatDateTime(e.timestamp)}</p>
                        </div>
                        <span className="font-bold text-emerald-700 tabular-nums">+{formatBr(e.amount)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'feedback' && (
            <div className="space-y-3">
              <h3 className="text-sm font-extrabold text-slate-950">
                Customer Feedback &amp; Complaints ({feedbackMessages.length})
              </h3>
              {feedbackMessages.length === 0 ? (
                <p className="text-xs text-slate-500 py-6 text-center border border-dashed border-slate-200 rounded-xl">
                  No messages or complaints from this customer.
                </p>
              ) : (
                <div className="space-y-3">
                  {feedbackMessages.map((m) => (
                    <div key={m.id} className="rounded-xl border border-slate-200 p-3.5 text-xs space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-slate-950">{m.subject}</span>
                        <StatusText status={m.status} />
                      </div>
                      <p className="text-slate-700">{m.message}</p>
                      <p className="text-[11px] text-slate-500 tabular-nums">{formatDateTime(m.submittedAt)}</p>
                      {m.adminReply && (
                        <div className="rounded-lg bg-royal-50 border border-royal-200 p-2.5 text-royal-950">
                          <strong>Reply ({m.repliedBy || 'Admin'}):</strong> {m.adminReply}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
