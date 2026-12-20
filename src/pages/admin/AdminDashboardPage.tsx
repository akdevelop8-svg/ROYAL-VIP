import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpenCheck,
  CheckCircle2,
  ClipboardList,
  Database,
  RefreshCw,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { StatusText } from '../../components/StatusText';
import { AdminLayout, type AdminSectionId } from '../../layouts/AdminLayout';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import {
  adminConfigAndAuditService,
  authService,
  demoRequestsService,
  ledgerService,
  notificationService,
  plansService,
  teamAndReferralService,
  userProfileService,
} from '../../services/demoServices';
import type {
  Announcement,
  AuditLogEntry,
  DemoConfig,
  GiftCode,
  LedgerEntry,
  RechargeRequest,
  SupportMessage,
  UserProfile,
  VipPlan,
  WithdrawalRequest,
} from '../../types';
import { formatBr, formatDateTime, formatShortDate } from '../../utils/format';
import {
  buildUnifiedTransactionHistory,
  calculateWalletFromLedger,
  validatePlanMath,
  type TransactionCategoryFilter,
} from '../../utils/ledgerMath';

interface AdminDashboardPageProps {
  onNavigate: (path: string) => void;
}

export function AdminDashboardPage({ onNavigate }: AdminDashboardPageProps) {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [section, setSection] = useState<AdminSectionId>('overview');
  const [authError, setAuthError] = useState<string | null>(null);
  const [customers, setCustomers] = useState<UserProfile[]>([]);
  const [plans, setPlans] = useState<VipPlan[]>([]);
  const [ledger, setLedger] = useState<LedgerEntry[]>([]);
  const [recharges, setRecharges] = useState<RechargeRequest[]>([]);
  const [withdrawals, setWithdrawals] = useState<WithdrawalRequest[]>([]);
  const [giftCodes, setGiftCodes] = useState<GiftCode[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [supportTickets, setSupportTickets] = useState<SupportMessage[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [config, setConfig] = useState<DemoConfig | null>(null);
  const [teamStats, setTeamStats] = useState({
    totalCustomers: 0,
    totalTeamConnections: 0,
    totalSimulatedTopUps: 0,
    eligibleForThresholdCount: 0,
  });

  const [txFilter, setTxFilter] = useState<TransactionCategoryFilter>('all');
  const [reviewReasons, setReviewReasons] = useState<Record<string, string>>({});
  const [newGiftCode, setNewGiftCode] = useState('');
  const [newGiftAmount, setNewGiftAmount] = useState('100');
  const [newGiftMax, setNewGiftMax] = useState('50');
  const [newGiftDesc, setNewGiftDesc] = useState('');
  const [newAnnTitle, setNewAnnTitle] = useState('');
  const [newAnnHighlights, setNewAnnHighlights] = useState('');
  const [replyTexts, setReplyTexts] = useState<Record<string, string>>({});
  const [adjUserId, setAdjUserId] = useState('');
  const [adjAmount, setAdjAmount] = useState('');
  const [adjReason, setAdjReason] = useState('');

  const loadAllAdminData = async () => {
    try {
      await authService.verifyAdminAuthorization();
      setAuthError(null);
      const [
        custs,
        plns,
        ldgr,
        rchs,
        wdrs,
        gcs,
        anns,
        sups,
        auds,
        cfg,
        tStats,
      ] = await Promise.all([
        userProfileService.listCustomersForAdmin(),
        plansService.listPlans(),
        ledgerService.listAllEntriesForAdmin(),
        demoRequestsService.listAllRechargesAdmin(),
        demoRequestsService.listAllWithdrawalsAdmin(),
        demoRequestsService.listGiftCodesAdmin(),
        notificationService.listAnnouncements(),
        demoRequestsService.listAllSupportMessagesAdmin(),
        adminConfigAndAuditService.listAuditLogs(),
        adminConfigAndAuditService.getConfig(),
        teamAndReferralService.getGlobalTeamStatsAdmin(),
      ]);

      setCustomers(custs);
      setPlans(plns);
      setLedger(ldgr);
      setRecharges(rchs);
      setWithdrawals(wdrs);
      setGiftCodes(gcs);
      setAnnouncements(anns);
      setSupportTickets(sups);
      setAuditLogs(auds);
      setConfig(cfg);
      setTeamStats(tStats);
      if (!adjUserId && custs.length > 0) setAdjUserId(custs[0].id);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Admin authorization failed.');
    }
  };

  useEffect(() => {
    loadAllAdminData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const customerMap = useMemo(() => {
    const map = new Map<string, UserProfile>();
    for (const c of customers) map.set(c.id, c);
    return map;
  }, [customers]);

  const combinedTransactions = useMemo(() => {
    const all = buildUnifiedTransactionHistory(ledger, recharges, withdrawals);
    if (txFilter === 'all') return all;
    return all.filter((item) => item.category === txFilter);
  }, [ledger, recharges, withdrawals, txFilter]);

  if (!user || user.role !== 'admin' || authError) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-slate-50">
        <div className="max-w-md w-full bg-white rounded-2xl border border-slate-200 p-6 text-center space-y-3">
          <h1 className="text-xl font-extrabold text-slate-950">Admin Access Required</h1>
          <p className="text-xs text-slate-600">
            {authError || 'Sign in with an administrator account to access this console.'}
          </p>
          <button
            type="button"
            onClick={() => onNavigate('/login')}
            className="min-h-[42px] px-5 py-2 rounded-xl bg-amber-400 text-slate-950 text-xs font-bold cursor-pointer"
          >
            Return to Login
          </button>
        </div>
      </div>
    );
  }

  const pendingRecharges = recharges.filter((r) => r.status === 'pending');
  const pendingWithdrawals = withdrawals.filter((w) => w.status === 'pending' || w.status === 'approved');
  const openSupport = supportTickets.filter((s) => s.status === 'open');
  const flaggedPlans = plans.filter((p) => !validatePlanMath(p).isConsistent);

  const handleReviewRecharge = async (id: string, decision: 'approved' | 'rejected') => {
    const reason = reviewReasons[id] || `Demo ${decision}`;
    try {
      await demoRequestsService.reviewRechargeAdmin(user.id, id, decision, reason);
      await loadAllAdminData();
      showToast(
        `Recharge ${decision === 'approved' ? 'Approved' : 'Rejected'}`,
        decision === 'approved' ? 'success' : 'info',
        id
      );
    } catch (err) {
      showToast('Action Failed', 'error', err instanceof Error ? err.message : 'Unable to review.');
    }
  };

  const handleReviewWithdrawal = async (
    id: string,
    decision: 'approved' | 'rejected' | 'completed'
  ) => {
    const reason = reviewReasons[id] || `Demo ${decision}`;
    try {
      await demoRequestsService.reviewWithdrawalAdmin(user.id, id, decision, reason);
      await loadAllAdminData();
      showToast(
        `Withdrawal ${decision.charAt(0).toUpperCase() + decision.slice(1)}`,
        decision === 'rejected' ? 'info' : 'success',
        id
      );
    } catch (err) {
      showToast('Action Failed', 'error', err instanceof Error ? err.message : 'Unable to review.');
    }
  };

  const handleTogglePlan = async (plan: VipPlan) => {
    await plansService.updatePlanConfigAdmin(
      user.id,
      plan.id,
      { isActive: !plan.isActive },
      `Toggled ${plan.name}`
    );
    await loadAllAdminData();
    showToast('Plan Updated', 'success', `${plan.name} is now ${!plan.isActive ? 'active' : 'paused'}.`);
  };

  const handleAppendAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(adjAmount);
    if (!adjUserId || !Number.isFinite(amt) || amt === 0 || !adjReason.trim()) {
      showToast('Missing Fields', 'error', 'Customer, non-zero amount, and reason required.');
      return;
    }
    try {
      await ledgerService.appendAdjustmentEntryAdmin(user.id, adjUserId, amt, adjReason);
      setAdjAmount('');
      setAdjReason('');
      await loadAllAdminData();
      showToast('Adjustment Recorded', 'success');
    } catch (err) {
      showToast('Error', 'error', err instanceof Error ? err.message : 'Failed.');
    }
  };

  const handleCreateGiftCode = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await demoRequestsService.createGiftCodeAdmin(
        user.id,
        newGiftCode,
        Number(newGiftAmount),
        Number(newGiftMax),
        newGiftDesc
      );
      setNewGiftCode('');
      setNewGiftDesc('');
      await loadAllAdminData();
      showToast('Gift Code Created', 'success');
    } catch (err) {
      showToast('Error', 'error', err instanceof Error ? err.message : 'Failed.');
    }
  };

  const handleCreateAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAnnTitle.trim()) {
      showToast('Title Required', 'error');
      return;
    }
    const lines = newAnnHighlights.split('\n').map((l) => l.trim()).filter(Boolean);
    await notificationService.createAnnouncementAdmin(
      user.id,
      newAnnTitle,
      lines.length > 0 ? lines : ['Notice posted.'],
      'Acknowledge'
    );
    setNewAnnTitle('');
    setNewAnnHighlights('');
    await loadAllAdminData();
    showToast('Notice Published', 'success');
  };

  const handleReplySupport = async (ticketId: string) => {
    const reply = replyTexts[ticketId];
    if (!reply || !reply.trim()) {
      showToast('Reply Required', 'error');
      return;
    }
    await demoRequestsService.replySupportMessageAdmin(user.id, ticketId, reply);
    setReplyTexts((prev) => ({ ...prev, [ticketId]: '' }));
    await loadAllAdminData();
    showToast('Reply Sent', 'success');
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!config) return;
    await adminConfigAndAuditService.updateConfigAdmin(
      user.id,
      config,
      'Updated demo configuration'
    );
    await loadAllAdminData();
    showToast('Config Saved', 'success');
  };

  const handleResetDemo = async () => {
    await adminConfigAndAuditService.resetDemoEnvironment();
    await loadAllAdminData();
    showToast('Demo Reset Complete', 'info');
  };

  return (
    <AdminLayout
      activeSection={section}
      onSelectSection={setSection}
      onNavigate={onNavigate}
    >
      <div className="space-y-6 animate-royal-in">
        <div className="rounded-xl bg-royal-950 text-white px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-amber-300 shrink-0" />
            <span>Demo Operations Console · Synthetic records only</span>
          </div>
          <span className="font-semibold text-amber-300 shrink-0 tabular-nums">
            Day #{config?.currentDemoDay ?? 0}
          </span>
        </div>

        {/* 1. OVERVIEW */}
        {section === 'overview' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white rounded-2xl border border-slate-200 p-4">
                <p className="text-xs text-slate-500">Customers</p>
                <p className="text-2xl font-extrabold text-slate-950 tabular-nums mt-1">
                  {customers.length}
                </p>
              </div>
              <div className="bg-white rounded-2xl border border-slate-200 p-4">
                <p className="text-xs text-slate-500">Pending Recharges</p>
                <p className="text-2xl font-extrabold text-amber-700 tabular-nums mt-1">
                  {pendingRecharges.length}
                </p>
                <button
                  type="button"
                  onClick={() => setSection('recharges')}
                  className="text-xs font-semibold text-royal-800 hover:underline mt-1 cursor-pointer"
                >
                  Review Queue
                </button>
              </div>
              <div className="bg-white rounded-2xl border border-slate-200 p-4">
                <p className="text-xs text-slate-500">Pending Withdrawals</p>
                <p className="text-2xl font-extrabold text-royal-800 tabular-nums mt-1">
                  {pendingWithdrawals.length}
                </p>
                <button
                  type="button"
                  onClick={() => setSection('withdrawals')}
                  className="text-xs font-semibold text-royal-800 hover:underline mt-1 cursor-pointer"
                >
                  Review Queue
                </button>
              </div>
              <div className="bg-white rounded-2xl border border-slate-200 p-4">
                <p className="text-xs text-slate-500">Support / Plan Flags</p>
                <p className="text-2xl font-extrabold text-slate-950 tabular-nums mt-1">
                  {openSupport.length} / {flaggedPlans.length}
                </p>
              </div>
            </div>

            {flaggedPlans.length > 0 && (
              <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-2.5 text-xs text-amber-950">
                  <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold">Validation Alert: {flaggedPlans[0].name}</p>
                    <p className="mt-0.5">{validatePlanMath(flaggedPlans[0]).discrepancyNote}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSection('plans')}
                  className="px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold whitespace-nowrap cursor-pointer"
                >
                  Inspect Plans
                </button>
              </div>
            )}

            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-extrabold text-slate-950">Recent Audit Logs</h2>
                <button
                  type="button"
                  onClick={() => setSection('audit-logs')}
                  className="text-xs font-semibold text-royal-800 hover:underline cursor-pointer"
                >
                  View All
                </button>
              </div>
              <div className="divide-y divide-slate-100 text-xs">
                {auditLogs.slice(0, 5).map((log) => (
                  <div key={log.id} className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                    <div>
                      <span className="font-bold text-royal-900">{log.action}</span>
                      <span className="text-slate-600 ml-2">{log.reason}</span>
                    </div>
                    <span className="text-slate-500 tabular-nums">
                      {log.actorId} · {log.decision} · {formatDateTime(log.timestamp)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* 2. CUSTOMERS */}
        {section === 'customers' && (
          <div className="space-y-6">
            <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
              <div>
                <h1 className="text-xl font-extrabold text-slate-950">Customers</h1>
                <p className="text-xs text-slate-500">
                  Ledger-derived balances and security setup status. Passwords and unmasked bank accounts are never exposed.
                </p>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-2.5 pr-3 font-semibold">Member</th>
                      <th className="py-2.5 px-3 font-semibold">Phone</th>
                      <th className="py-2.5 px-3 font-semibold">Invite ID</th>
                      <th className="py-2.5 px-3 font-semibold">Bank Setup</th>
                      <th className="py-2.5 px-3 font-semibold">Tx Password</th>
                      <th className="py-2.5 px-3 font-semibold">Joined</th>
                      <th className="py-2.5 px-3 font-semibold">Status</th>
                      <th className="py-2.5 pl-3 font-semibold text-right">Balance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {customers.map((c) => {
                      const bal = calculateWalletFromLedger(ledger, c.id, withdrawals);
                      return (
                        <tr key={c.id} className="hover:bg-slate-50">
                          <td className="py-3 pr-3 font-bold text-slate-950">{c.displayName}</td>
                          <td className="py-3 px-3 text-slate-700 tabular-nums">{c.fullPhone}</td>
                          <td className="py-3 px-3 font-semibold text-royal-800 tabular-nums">
                            {c.invitationCode}
                          </td>
                          <td className="py-3 px-3">
                            <StatusText
                              status={c.maskedBankMethods.length > 0 ? 'active' : 'pending'}
                              label={c.maskedBankMethods.length > 0 ? 'Configured' : 'Missing'}
                            />
                          </td>
                          <td className="py-3 px-3">
                            <StatusText
                              status={c.hasTransactionPassword ? 'active' : 'pending'}
                              label={c.hasTransactionPassword ? 'Set' : 'Missing'}
                            />
                          </td>
                          <td className="py-3 px-3 text-slate-600 tabular-nums">
                            {formatShortDate(c.createdAt)}
                          </td>
                          <td className="py-3 px-3">
                            <StatusText status={c.status} />
                          </td>
                          <td className="py-3 pl-3 text-right font-bold text-slate-950 tabular-nums">
                            {formatBr(bal.availableBalance)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
              <div>
                <h2 className="text-base font-extrabold text-slate-950">Append Adjustment Entry</h2>
                <p className="text-xs text-slate-500">Audit-tracked ledger adjustment entry.</p>
              </div>
              <form onSubmit={handleAppendAdjustment} className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
                <div>
                  <label htmlFor="adj-user" className="block text-xs font-semibold text-slate-700 mb-1">
                    Customer
                  </label>
                  <select
                    id="adj-user"
                    value={adjUserId}
                    onChange={(e) => setAdjUserId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white"
                  >
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.displayName} ({c.invitationCode})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="adj-amt" className="block text-xs font-semibold text-slate-700 mb-1">
                    Amount (+/- Br)
                  </label>
                  <input
                    id="adj-amt"
                    type="number"
                    value={adjAmount}
                    onChange={(e) => setAdjAmount(e.target.value)}
                    placeholder="500"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="adj-reason" className="block text-xs font-semibold text-slate-700 mb-1">
                    Audit Reason
                  </label>
                  <input
                    id="adj-reason"
                    type="text"
                    value={adjReason}
                    onChange={(e) => setAdjReason(e.target.value)}
                    placeholder="Reason"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
                  />
                </div>
                <button
                  type="submit"
                  className="min-h-[38px] px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold cursor-pointer"
                >
                  Append Entry
                </button>
              </form>
            </section>
          </div>
        )}

        {/* 3. PLANS */}
        {section === 'plans' && (
          <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
            <h1 className="text-xl font-extrabold text-slate-950">VIP Plan Validation</h1>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2.5 pr-3 font-semibold">Plan</th>
                    <th className="py-2.5 px-2 font-semibold text-right">Price</th>
                    <th className="py-2.5 px-2 font-semibold text-right">Daily</th>
                    <th className="py-2.5 px-2 font-semibold text-right">Days</th>
                    <th className="py-2.5 px-2 font-semibold text-right">Supplied Total</th>
                    <th className="py-2.5 px-3 font-semibold">Validation</th>
                    <th className="py-2.5 pl-3 font-semibold text-right">Toggle</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {plans.map((p) => {
                    const check = validatePlanMath(p);
                    return (
                      <tr key={p.id} className={!check.isConsistent ? 'bg-amber-50/70' : ''}>
                        <td className="py-3 pr-3 font-bold text-slate-950">{p.name}</td>
                        <td className="py-3 px-2 text-right tabular-nums">{formatBr(p.price)}</td>
                        <td className="py-3 px-2 text-right tabular-nums">{formatBr(p.dailyIncome)}</td>
                        <td className="py-3 px-2 text-right tabular-nums">{p.daysOfIncome}</td>
                        <td className="py-3 px-2 text-right tabular-nums font-bold">
                          {formatBr(p.totalRevenue)}
                        </td>
                        <td className="py-3 px-3">
                          {check.isConsistent ? (
                            <StatusText status="active" label="Consistent" />
                          ) : (
                            <StatusText
                              status="discrepancy"
                              label={`${formatBr(check.expectedTotalRevenue)} vs ${formatBr(check.suppliedTotalRevenue)}`}
                            />
                          )}
                        </td>
                        <td className="py-3 pl-3 text-right">
                          <button
                            type="button"
                            onClick={() => handleTogglePlan(p)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                              p.isActive
                                ? 'bg-slate-100 hover:bg-slate-200 text-slate-900'
                                : 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                            }`}
                          >
                            {p.isActive ? 'Pause' : 'Activate'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* 4. RECHARGES */}
        {section === 'recharges' && (
          <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
            <h1 className="text-xl font-extrabold text-slate-950">Recharge Review</h1>
            {recharges.length === 0 ? (
              <p className="text-xs text-slate-500 py-8 text-center">No recharge requests.</p>
            ) : (
              <div className="space-y-3">
                {recharges.map((r) => (
                  <div
                    key={r.id}
                    className="rounded-xl border border-slate-200 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2.5 flex-wrap">
                        <span className="font-extrabold text-base text-slate-950 tabular-nums">
                          {formatBr(r.amount)}
                        </span>
                        <StatusText status={r.status} />
                        <span className="text-xs text-slate-500 tabular-nums">{r.id}</span>
                      </div>
                      <p className="text-xs text-slate-700">
                        {r.userDisplayName} ({r.userPhone}) · Ref: {r.referenceNumber}
                      </p>
                      <p className="text-[11px] text-slate-500 tabular-nums">
                        {formatDateTime(r.submittedAt)}
                      </p>
                    </div>

                    {r.status === 'pending' && (
                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                        <input
                          type="text"
                          aria-label={`Audit reason for recharge ${r.id}`}
                          value={reviewReasons[r.id] || ''}
                          onChange={(e) =>
                            setReviewReasons((prev) => ({ ...prev, [r.id]: e.target.value }))
                          }
                          placeholder="Reason (optional)"
                          className="px-3 py-2 rounded-xl border border-slate-300 text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => handleReviewRecharge(r.id, 'approved')}
                          className="min-h-[38px] px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Approve</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleReviewRecharge(r.id, 'rejected')}
                          className="min-h-[38px] px-3.5 py-2 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-red-800 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>Reject</span>
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* 5. WITHDRAWALS */}
        {section === 'withdrawals' && (
          <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
            <h1 className="text-xl font-extrabold text-slate-950">Withdrawal Review</h1>
            {withdrawals.length === 0 ? (
              <p className="text-xs text-slate-500 py-8 text-center">No withdrawal requests.</p>
            ) : (
              <div className="space-y-3">
                {withdrawals.map((w) => (
                  <div
                    key={w.id}
                    className="rounded-xl border border-slate-200 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2.5 flex-wrap">
                        <span className="font-extrabold text-base text-slate-950 tabular-nums">
                          {formatBr(w.grossAmount)}
                        </span>
                        <span className="text-xs text-slate-600 tabular-nums">
                          (Net: {formatBr(w.netAmount)} · Fee: {formatBr(w.feeAmount)})
                        </span>
                        <StatusText status={w.status} />
                      </div>
                      <p className="text-xs text-slate-700">
                        {w.userDisplayName} ({w.userPhone}) · {w.maskedBankLabel}
                      </p>
                      <p className="text-[11px] text-slate-500 tabular-nums">
                        {w.id} · {formatDateTime(w.submittedAt)}
                      </p>
                    </div>

                    {(w.status === 'pending' || w.status === 'approved') && (
                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                        <input
                          type="text"
                          aria-label={`Audit reason for withdrawal ${w.id}`}
                          value={reviewReasons[w.id] || ''}
                          onChange={(e) =>
                            setReviewReasons((prev) => ({ ...prev, [w.id]: e.target.value }))
                          }
                          placeholder="Reason"
                          className="px-3 py-2 rounded-xl border border-slate-300 text-xs"
                        />
                        {w.status === 'pending' && (
                          <button
                            type="button"
                            onClick={() => handleReviewWithdrawal(w.id, 'approved')}
                            className="min-h-[38px] px-3 py-2 rounded-xl bg-royal-800 hover:bg-royal-900 text-white text-xs font-bold cursor-pointer"
                          >
                            Approve
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleReviewWithdrawal(w.id, 'completed')}
                          className="min-h-[38px] px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                        >
                          Complete
                        </button>
                        <button
                          type="button"
                          onClick={() => handleReviewWithdrawal(w.id, 'rejected')}
                          className="min-h-[38px] px-3 py-2 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-red-800 text-xs font-bold cursor-pointer"
                        >
                          Reject
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* 6. COMBINED TRANSACTION RECORDS */}
        {section === 'transactions' && (
          <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <BookOpenCheck className="w-5 h-5 text-royal-800" />
                <h1 className="text-xl font-extrabold text-slate-950">Transaction Records</h1>
              </div>

              <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-xl border border-slate-200 self-start">
                {(['all', 'recharge', 'withdrawal', 'other'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setTxFilter(tab)}
                    className={`min-h-[32px] px-3 py-1 rounded-lg text-xs font-semibold capitalize cursor-pointer ${
                      txFilter === tab ? 'bg-white text-slate-950 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    {tab}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2.5 pr-3 font-semibold">Transaction ID</th>
                    <th className="py-2.5 px-3 font-semibold">Customer</th>
                    <th className="py-2.5 px-3 font-semibold">Type</th>
                    <th className="py-2.5 px-3 font-semibold">Reference</th>
                    <th className="py-2.5 px-3 font-semibold">Date &amp; Time</th>
                    <th className="py-2.5 px-3 font-semibold">Status</th>
                    <th className="py-2.5 pl-3 font-semibold text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {combinedTransactions.map((t) => {
                    const cust = customerMap.get(t.userId);
                    return (
                      <tr key={`${t.id}-${t.typeLabel}`} className="hover:bg-slate-50">
                        <td className="py-3 pr-3 font-semibold text-slate-900 whitespace-nowrap tabular-nums">
                          {t.id}
                        </td>
                        <td className="py-3 px-3 text-slate-700 whitespace-nowrap">
                          {cust?.displayName || t.userId}
                        </td>
                        <td className="py-3 px-3 font-bold text-slate-950 whitespace-nowrap">
                          {t.typeLabel}
                        </td>
                        <td className="py-3 px-3 text-slate-600 whitespace-nowrap tabular-nums">
                          {t.reference}
                        </td>
                        <td className="py-3 px-3 text-slate-500 whitespace-nowrap tabular-nums">
                          {formatDateTime(t.timestamp)}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <StatusText status={t.status} />
                        </td>
                        <td
                          className={`py-3 pl-3 text-right font-bold tabular-nums whitespace-nowrap ${
                            t.amount >= 0 ? 'text-emerald-700' : 'text-slate-900'
                          }`}
                        >
                          {t.amount >= 0
                            ? `+${formatBr(t.amount)}`
                            : `-${formatBr(Math.abs(t.amount))}`}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* 7. TEAMS */}
        {section === 'teams' && (
          <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
            <h1 className="text-xl font-extrabold text-slate-950">Team Statistics</h1>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="rounded-xl border border-slate-200 p-4 bg-slate-50">
                <p className="text-xs text-slate-500">Customers</p>
                <p className="text-2xl font-extrabold text-slate-950 tabular-nums mt-1">
                  {teamStats.totalCustomers}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 p-4 bg-slate-50">
                <p className="text-xs text-slate-500">Referred Accounts</p>
                <p className="text-2xl font-extrabold text-royal-800 tabular-nums mt-1">
                  {teamStats.totalTeamConnections}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 p-4 bg-slate-50">
                <p className="text-xs text-slate-500">Simulated Top-Ups</p>
                <p className="text-2xl font-extrabold text-amber-700 tabular-nums mt-1">
                  {formatBr(teamStats.totalSimulatedTopUps)}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 p-4 bg-slate-50">
                <p className="text-xs text-slate-500">Reached Br 20,000</p>
                <p className="text-2xl font-extrabold text-emerald-700 tabular-nums mt-1">
                  {teamStats.eligibleForThresholdCount}
                </p>
              </div>
            </div>
          </section>
        )}

        {/* 8. GIFT CODES */}
        {section === 'gift-codes' && (
          <div className="space-y-6">
            <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
              <h1 className="text-xl font-extrabold text-slate-950">Create Gift Code</h1>
              <form onSubmit={handleCreateGiftCode} className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
                <div>
                  <label htmlFor="gc-code" className="block text-xs font-semibold text-slate-700 mb-1">
                    Code
                  </label>
                  <input
                    id="gc-code"
                    type="text"
                    value={newGiftCode}
                    onChange={(e) => setNewGiftCode(e.target.value.toUpperCase())}
                    placeholder="ROYAL200"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs uppercase"
                  />
                </div>
                <div>
                  <label htmlFor="gc-amt" className="block text-xs font-semibold text-slate-700 mb-1">
                    Amount (Br)
                  </label>
                  <input
                    id="gc-amt"
                    type="number"
                    value={newGiftAmount}
                    onChange={(e) => setNewGiftAmount(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="gc-max" className="block text-xs font-semibold text-slate-700 mb-1">
                    Max Uses
                  </label>
                  <input
                    id="gc-max"
                    type="number"
                    value={newGiftMax}
                    onChange={(e) => setNewGiftMax(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs tabular-nums"
                  />
                </div>
                <button
                  type="submit"
                  className="min-h-[38px] px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold cursor-pointer"
                >
                  Create Code
                </button>
              </form>
            </section>

            <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
              <h2 className="text-base font-extrabold text-slate-950">Gift Code Registry</h2>
              <div className="divide-y divide-slate-100">
                {giftCodes.map((g) => (
                  <div key={g.id} className="py-3 flex items-center justify-between gap-3 text-xs">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-sm text-slate-950">{g.code}</span>
                        <StatusText status={g.isActive ? 'active' : 'inactive'} />
                      </div>
                      <p className="text-slate-600 mt-0.5 tabular-nums">
                        {formatBr(g.demoAmount)} · {g.redeemedCount}/{g.maxRedemptions} used
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await demoRequestsService.toggleGiftCodeAdmin(
                          user.id,
                          g.id,
                          !g.isActive,
                          'Toggled gift code status'
                        );
                        await loadAllAdminData();
                      }}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-50 font-semibold cursor-pointer"
                    >
                      {g.isActive ? 'Deactivate' : 'Activate'}
                    </button>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}

        {/* 9. ANNOUNCEMENTS */}
        {section === 'announcements' && (
          <div className="space-y-6">
            <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
              <h1 className="text-xl font-extrabold text-slate-950">Publish Notice</h1>
              <form onSubmit={handleCreateAnnouncement} className="space-y-3">
                <div>
                  <label htmlFor="ann-title" className="block text-xs font-semibold text-slate-700 mb-1">
                    Title
                  </label>
                  <input
                    id="ann-title"
                    type="text"
                    value={newAnnTitle}
                    onChange={(e) => setNewAnnTitle(e.target.value)}
                    placeholder="Notice title"
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-xs"
                  />
                </div>
                <div>
                  <label htmlFor="ann-lines" className="block text-xs font-semibold text-slate-700 mb-1">
                    Lines
                  </label>
                  <textarea
                    id="ann-lines"
                    rows={3}
                    value={newAnnHighlights}
                    onChange={(e) => setNewAnnHighlights(e.target.value)}
                    placeholder="Line 1&#10;Line 2"
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-xs"
                  />
                </div>
                <button
                  type="submit"
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold cursor-pointer"
                >
                  Publish
                </button>
              </form>
            </section>

            <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
              <h2 className="text-base font-extrabold text-slate-950">Active &amp; Past Notices</h2>
              {announcements.map((a) => (
                <div key={a.id} className="rounded-xl border border-slate-200 p-4 flex items-start justify-between gap-3">
                  <div className="space-y-1 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-sm text-slate-950">{a.title}</span>
                      <StatusText status={a.isActive ? 'active' : 'inactive'} />
                    </div>
                    <ul className="list-disc list-inside text-slate-600 space-y-0.5">
                      {a.highlights.map((h, i) => (
                        <li key={i}>{h}</li>
                      ))}
                    </ul>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await notificationService.toggleAnnouncementAdmin(user.id, a.id, !a.isActive);
                      await loadAllAdminData();
                    }}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-50 text-xs font-semibold shrink-0 cursor-pointer"
                  >
                    {a.isActive ? 'Disable' : 'Enable'}
                  </button>
                </div>
              ))}
            </section>
          </div>
        )}

        {/* 10. SUPPORT */}
        {section === 'support' && (
          <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
            <h1 className="text-xl font-extrabold text-slate-950">Support Tickets</h1>
            <div className="space-y-4">
              {supportTickets.map((t) => (
                <div key={t.id} className="rounded-xl border border-slate-200 p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h2 className="font-bold text-sm text-slate-950">{t.subject}</h2>
                      <p className="text-xs text-slate-500 tabular-nums">
                        {t.userDisplayName} ({t.userPhone}) · {formatDateTime(t.submittedAt)}
                      </p>
                    </div>
                    <StatusText status={t.status} />
                  </div>
                  <p className="text-xs text-slate-700 bg-slate-50 p-3 rounded-lg border border-slate-200">
                    {t.message}
                  </p>
                  {t.adminReply ? (
                    <div className="text-xs bg-royal-50 border border-royal-200 p-3 rounded-lg text-royal-950">
                      <span className="font-bold">Reply: </span>
                      {t.adminReply}
                    </div>
                  ) : (
                    <div className="flex gap-2">
                      <input
                        type="text"
                        aria-label={`Reply to ${t.id}`}
                        value={replyTexts[t.id] || ''}
                        onChange={(e) =>
                          setReplyTexts((prev) => ({ ...prev, [t.id]: e.target.value }))
                        }
                        placeholder="Write reply..."
                        className="flex-1 px-3 py-2 rounded-xl border border-slate-300 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => handleReplySupport(t.id)}
                        className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold cursor-pointer"
                      >
                        Send
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        {/* 11. AUDIT LOGS */}
        {section === 'audit-logs' && (
          <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
            <div className="flex items-center gap-2">
              <ClipboardList className="w-5 h-5 text-royal-700" />
              <h1 className="text-xl font-extrabold text-slate-950">Audit Logs</h1>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2.5 pr-3 font-semibold">Timestamp</th>
                    <th className="py-2.5 px-3 font-semibold">Admin ID</th>
                    <th className="py-2.5 px-3 font-semibold">Action</th>
                    <th className="py-2.5 px-3 font-semibold">Decision</th>
                    <th className="py-2.5 px-3 font-semibold">Request ID</th>
                    <th className="py-2.5 pl-3 font-semibold">Reason &amp; Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {auditLogs.map((a) => (
                    <tr key={a.id}>
                      <td className="py-3 pr-3 text-slate-500 whitespace-nowrap tabular-nums">
                        {formatDateTime(a.timestamp)}
                      </td>
                      <td className="py-3 px-3 font-semibold text-slate-900 whitespace-nowrap">
                        <div>{a.actorId}</div>
                        <div className="text-[11px] text-slate-500">{a.actorName}</div>
                      </td>
                      <td className="py-3 px-3 font-bold text-royal-800 whitespace-nowrap">
                        {a.action}
                      </td>
                      <td className="py-3 px-3 font-semibold text-slate-800 whitespace-nowrap">
                        {a.decision}
                      </td>
                      <td className="py-3 px-3 text-slate-600 whitespace-nowrap tabular-nums">
                        {a.targetId}
                      </td>
                      <td className="py-3 pl-3 text-slate-700">
                        <div>{a.reason}</div>
                        {a.details && <div className="text-[11px] text-slate-500">{a.details}</div>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* 12. CONFIG */}
        {section === 'config' && config && (
          <div className="space-y-6">
            <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <h1 className="text-xl font-extrabold text-slate-950">Demo Configuration</h1>
                <button
                  type="button"
                  onClick={handleResetDemo}
                  className="min-h-[38px] px-3.5 py-2 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-red-800 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer self-start"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Reset Demo Seed</span>
                </button>
              </div>

              <form onSubmit={handleSaveConfig} className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                <div>
                  <label htmlFor="cfg-min-rch" className="block font-semibold text-slate-700 mb-1">
                    Min Recharge (Br)
                  </label>
                  <input
                    id="cfg-min-rch"
                    type="number"
                    value={config.minRechargeAmount}
                    onChange={(e) =>
                      setConfig({ ...config, minRechargeAmount: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="cfg-min-wdr" className="block font-semibold text-slate-700 mb-1">
                    Min Withdrawal (Br)
                  </label>
                  <input
                    id="cfg-min-wdr"
                    type="number"
                    value={config.minWithdrawalAmount}
                    onChange={(e) =>
                      setConfig({ ...config, minWithdrawalAmount: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="cfg-fee" className="block font-semibold text-slate-700 mb-1">
                    Fee Rate (0.15 = 15%)
                  </label>
                  <input
                    id="cfg-fee"
                    type="number"
                    step="0.01"
                    value={config.withdrawalFeeRate}
                    onChange={(e) =>
                      setConfig({ ...config, withdrawalFeeRate: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 tabular-nums"
                  />
                </div>
                <div className="sm:col-span-3">
                  <button
                    type="submit"
                    className="min-h-[40px] px-5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold cursor-pointer"
                  >
                    Save Config
                  </button>
                </div>
              </form>
            </section>

            <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-2.5">
              <div className="flex items-center gap-2">
                <Database className="w-4 h-4 text-royal-700" />
                <h2 className="text-base font-extrabold text-slate-950">Service Interfaces Ready</h2>
              </div>
              <p className="text-xs text-slate-600">
                Service contracts in src/services/interfaces.ts decouple UI from local demo storage for clean Supabase replacement.
              </p>
            </section>
          </div>
        )}
      </div>
    </AdminLayout>
  );
}
