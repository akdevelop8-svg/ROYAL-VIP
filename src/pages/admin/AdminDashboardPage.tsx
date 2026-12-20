import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCheck,
  CheckCircle2,
  ClipboardList,
  Clock,
  Crown,
  Eye,
  Gift,
  Search,
  ShieldCheck,
  X,
  XCircle,
} from 'lucide-react';
import { AdminBroadcastSection } from '../../components/admin/AdminBroadcastSection';
import { AdminCustomerDetailPanel } from '../../components/admin/AdminCustomerDetailPanel';
import { AdminPaymentSettingsSection } from '../../components/admin/AdminPaymentSettingsSection';
import { StatusText } from '../../components/StatusText';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { AdminLayout, type AdminSectionId } from '../../layouts/AdminLayout';
import {
  adminConfigAndAuditService,
  authService,
  demoRequestsService,
  notificationService,
  paymentSettingsService,
  plansService,
  userProfileService,
} from '../../services/demoServices';
import type {
  AccountStatus,
  AdminOverviewSummary,
  Announcement,
  AuditLogEntry,
  CustomerAdminDetail,
  DemoConfig,
  GiftCode,
  PaymentMethodSetting,
  RechargeRequest,
  SupportMessage,
  UserProfile,
  VipPlan,
  WithdrawalRequest,
} from '../../types';
import { formatBr, formatDateTime, formatShortDate } from '../../utils/format';
import { validatePlanMath } from '../../utils/ledgerMath';

interface AdminDashboardPageProps {
  onNavigate: (path: string) => void;
}

export function AdminDashboardPage({ onNavigate }: AdminDashboardPageProps) {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [section, setSection] = useState<AdminSectionId>('overview');
  const [authError, setAuthError] = useState<string | null>(null);
  const [overview, setOverview] = useState<AdminOverviewSummary | null>(null);
  const [customers, setCustomers] = useState<UserProfile[]>([]);
  const [customerSearch, setCustomerSearch] = useState('');
  const [selectedCustomerDetail, setSelectedCustomerDetail] = useState<CustomerAdminDetail | null>(null);

  const [plans, setPlans] = useState<VipPlan[]>([]);
  const [recharges, setRecharges] = useState<RechargeRequest[]>([]);
  const [depositFilter, setDepositFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');

  const [withdrawals, setWithdrawals] = useState<WithdrawalRequest[]>([]);
  const [withdrawFilter, setWithdrawFilter] = useState<'all' | 'pending' | 'approved' | 'completed' | 'rejected'>('all');
  const [withdrawSchedules, setWithdrawSchedules] = useState<Record<string, string>>({});

  const [giftCodes, setGiftCodes] = useState<GiftCode[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [supportTickets, setSupportTickets] = useState<SupportMessage[]>([]);
  const [feedbackFilter, setFeedbackFilter] = useState<'all' | 'open' | 'read' | 'replied' | 'resolved'>('all');

  const [paymentMethods, setPaymentMethods] = useState<PaymentMethodSetting[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [auditFilter, setAuditFilter] = useState('');
  const [config, setConfig] = useState<DemoConfig | null>(null);

  const [reviewReasons, setReviewReasons] = useState<Record<string, string>>({});
  const [replyTexts, setReplyTexts] = useState<Record<string, string>>({});
  const [inspectedImage, setInspectedImage] = useState<{ url: string; title: string } | null>(null);

  const [newGiftCode, setNewGiftCode] = useState('');
  const [newGiftAmount, setNewGiftAmount] = useState('100');
  const [newGiftMax, setNewGiftMax] = useState('50');
  const [newGiftDesc, setNewGiftDesc] = useState('');

  const loadAllAdminData = async (phoneQuery?: string) => {
    try {
      await authService.verifyAdminAuthorization();
      setAuthError(null);
      const q = phoneQuery !== undefined ? phoneQuery : customerSearch;
      const [
        ov,
        custs,
        plns,
        rchs,
        wdrs,
        gcs,
        anns,
        sups,
        pms,
        auds,
        cfg,
      ] = await Promise.all([
        adminConfigAndAuditService.getOverviewAdmin(),
        userProfileService.listCustomersForAdmin(q),
        plansService.listPlans(),
        demoRequestsService.listAllRechargesAdmin(),
        demoRequestsService.listAllWithdrawalsAdmin(),
        demoRequestsService.listGiftCodesAdmin(),
        notificationService.listAllAnnouncementsAdmin(),
        demoRequestsService.listAllSupportMessagesAdmin(),
        paymentSettingsService.listAllSettingsAdmin(),
        adminConfigAndAuditService.listAuditLogs(),
        adminConfigAndAuditService.getConfig(),
      ]);

      setOverview(ov);
      setCustomers(custs);
      setPlans(plns);
      setRecharges(rchs);
      setWithdrawals(wdrs);
      setGiftCodes(gcs);
      setAnnouncements(anns);
      setSupportTickets(sups);
      setPaymentMethods(pms);
      setAuditLogs(auds);
      setConfig(cfg);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Admin authorization failed.');
    }
  };

  useEffect(() => {
    loadAllAdminData('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filteredDeposits = useMemo(() => {
    if (depositFilter === 'all') return recharges;
    return recharges.filter((r) => r.status === depositFilter);
  }, [recharges, depositFilter]);

  const filteredWithdrawals = useMemo(() => {
    if (withdrawFilter === 'all') return withdrawals;
    return withdrawals.filter((w) => w.status === withdrawFilter);
  }, [withdrawals, withdrawFilter]);

  const filteredFeedback = useMemo(() => {
    if (feedbackFilter === 'all') return supportTickets;
    return supportTickets.filter((s) => s.status === feedbackFilter);
  }, [supportTickets, feedbackFilter]);

  const filteredAuditLogs = useMemo(() => {
    const q = auditFilter.trim().toLowerCase();
    if (!q) return auditLogs;
    return auditLogs.filter(
      (l) =>
        l.action.toLowerCase().includes(q) ||
        l.targetType.toLowerCase().includes(q) ||
        l.reason.toLowerCase().includes(q) ||
        (l.details || '').toLowerCase().includes(q)
    );
  }, [auditLogs, auditFilter]);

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

  const flaggedPlans = plans.filter((p) => !validatePlanMath(p).isConsistent);

  const handleSearchCustomers = async (e: React.FormEvent) => {
    e.preventDefault();
    await loadAllAdminData(customerSearch);
  };

  const handleInspectCustomer = async (customerId: string) => {
    try {
      const detail = await userProfileService.getCustomerDetailAdmin(customerId);
      setSelectedCustomerDetail(detail);
    } catch (err) {
      showToast('Load Failed', 'error', err instanceof Error ? err.message : 'Unable to load customer detail.');
    }
  };

  const handleUpdateCustomerStatus = async (customerId: string, status: AccountStatus, reason: string) => {
    await userProfileService.updateCustomerStatusAdmin(customerId, status, reason);
    await loadAllAdminData();
    const detail = await userProfileService.getCustomerDetailAdmin(customerId);
    setSelectedCustomerDetail(detail);
    showToast('Status Updated', 'success', `Account marked ${status}.`);
  };

  const handleUpdateCustomerWithdrawWindow = async (
    customerId: string,
    startHour: number | null,
    endHour: number | null,
    note: string
  ) => {
    await userProfileService.updateCustomerWithdrawalWindowAdmin(customerId, startHour, endHour, note);
    await loadAllAdminData();
    const detail = await userProfileService.getCustomerDetailAdmin(customerId);
    setSelectedCustomerDetail(detail);
    showToast('Withdrawal Schedule Saved', 'success');
  };

  const handleReviewDeposit = async (id: string, decision: 'approved' | 'rejected') => {
    const reason = (reviewReasons[id] || '').trim();
    if (decision === 'rejected' && reason.length < 3) {
      showToast('Reason Required', 'error', 'Enter a rejection reason (min 3 characters).');
      return;
    }
    try {
      await demoRequestsService.reviewRechargeAdmin(
        user.id,
        id,
        decision,
        reason || 'Deposit verified and approved'
      );
      await loadAllAdminData();
      showToast(
        `Deposit ${decision === 'approved' ? 'Approved' : 'Rejected'}`,
        decision === 'approved' ? 'success' : 'info',
        id
      );
    } catch (err) {
      showToast('Action Failed', 'error', err instanceof Error ? err.message : 'Unable to review deposit.');
    }
  };

  const handleReviewWithdrawal = async (
    id: string,
    decision: 'approved' | 'rejected' | 'completed'
  ) => {
    const reason = (reviewReasons[id] || '').trim();
    if (decision === 'rejected' && reason.length < 3) {
      showToast('Reason Required', 'error', 'Enter a rejection reason (min 3 characters).');
      return;
    }
    try {
      await demoRequestsService.reviewWithdrawalAdmin(
        user.id,
        id,
        decision,
        reason || `Withdrawal ${decision}`,
        withdrawSchedules[id]?.trim() || undefined
      );
      await loadAllAdminData();
      showToast(
        `Withdrawal ${decision.charAt(0).toUpperCase() + decision.slice(1)}`,
        decision === 'rejected' ? 'info' : 'success',
        id
      );
    } catch (err) {
      showToast('Action Failed', 'error', err instanceof Error ? err.message : 'Unable to review withdrawal.');
    }
  };

  const handleMarkFeedbackStatus = async (id: string, status: 'read' | 'resolved') => {
    try {
      await demoRequestsService.markSupportStatusAdmin(id, status);
      await loadAllAdminData();
      showToast(status === 'resolved' ? 'Ticket Resolved' : 'Marked as Read', 'success');
    } catch (err) {
      showToast('Error', 'error', err instanceof Error ? err.message : 'Unable to update ticket.');
    }
  };

  const handleReplySupport = async (ticketId: string) => {
    const reply = replyTexts[ticketId];
    if (!reply || !reply.trim()) {
      showToast('Reply Required', 'error');
      return;
    }
    try {
      await demoRequestsService.replySupportMessageAdmin(user.id, ticketId, reply);
      setReplyTexts((prev) => ({ ...prev, [ticketId]: '' }));
      await loadAllAdminData();
      showToast('Reply Sent', 'success');
    } catch (err) {
      showToast('Error', 'error', err instanceof Error ? err.message : 'Unable to send reply.');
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

  return (
    <AdminLayout activeSection={section} onSelectSection={setSection} onNavigate={onNavigate}>
      <div className="space-y-6 animate-royal-in">
        {/* Top Admin Context Banner */}
        <div className="rounded-xl royal-shiny-navy text-white px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs border border-amber-400/30">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-amber-300 shrink-0" />
            <span>ROYAL Operations Console · Strict RBAC Active · Customer balances &amp; credentials isolated</span>
          </div>
          <span className="font-semibold text-amber-300 shrink-0 tabular-nums">
            Day #{overview?.currentDemoDay ?? config?.currentDemoDay ?? 1}
          </span>
        </div>

        {/* 1. DASHBOARD OVERVIEW */}
        {section === 'overview' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white rounded-2xl border border-slate-200 p-4">
                <p className="text-xs text-slate-500">Registered Customers</p>
                <p className="text-2xl font-extrabold text-slate-950 tabular-nums mt-1">
                  {overview?.totalCustomers ?? customers.length}
                </p>
                <button
                  type="button"
                  onClick={() => setSection('customers')}
                  className="text-xs font-semibold text-royal-800 hover:underline mt-1 cursor-pointer"
                >
                  Open Customer Management
                </button>
              </div>
              <div className="bg-white rounded-2xl border border-slate-200 p-4">
                <p className="text-xs text-slate-500">Pending Deposit Requests</p>
                <p className="text-2xl font-extrabold text-amber-700 tabular-nums mt-1">
                  {overview?.pendingDepositsCount ?? 0}
                </p>
                <button
                  type="button"
                  onClick={() => setSection('deposits')}
                  className="text-xs font-semibold text-royal-800 hover:underline mt-1 cursor-pointer"
                >
                  Review Deposits
                </button>
              </div>
              <div className="bg-white rounded-2xl border border-slate-200 p-4">
                <p className="text-xs text-slate-500">Pending Withdrawals</p>
                <p className="text-2xl font-extrabold text-royal-800 tabular-nums mt-1">
                  {overview?.pendingWithdrawalsCount ?? 0}
                </p>
                <button
                  type="button"
                  onClick={() => setSection('withdrawals')}
                  className="text-xs font-semibold text-royal-800 hover:underline mt-1 cursor-pointer"
                >
                  Process Withdrawals
                </button>
              </div>
              <div className="bg-white rounded-2xl border border-slate-200 p-4">
                <p className="text-xs text-slate-500">Open Feedback / Plan Flags</p>
                <p className="text-2xl font-extrabold text-slate-950 tabular-nums mt-1">
                  {overview?.openFeedbackCount ?? 0} / {flaggedPlans.length}
                </p>
                <button
                  type="button"
                  onClick={() => setSection('feedback')}
                  className="text-xs font-semibold text-royal-800 hover:underline mt-1 cursor-pointer"
                >
                  Read Feedback
                </button>
              </div>
            </div>

            {flaggedPlans.length > 0 && (
              <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 flex items-start gap-2.5 text-xs text-amber-950">
                <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold">VIP Plan Math Flag: {flaggedPlans[0].name}</p>
                  <p className="mt-0.5">{validatePlanMath(flaggedPlans[0]).discrepancyNote}</p>
                </div>
              </div>
            )}

            {/* VIP Plans Validation & Control */}
            <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
              <div className="flex items-center gap-2">
                <Crown className="w-5 h-5 text-amber-600" />
                <h2 className="text-base font-extrabold text-slate-950">VIP Plan Validation &amp; Controls</h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-2 pr-3 font-semibold">Plan</th>
                      <th className="py-2 px-2 font-semibold text-right">Price</th>
                      <th className="py-2 px-2 font-semibold text-right">Daily</th>
                      <th className="py-2 px-2 font-semibold text-right">Days</th>
                      <th className="py-2 px-2 font-semibold text-right">Supplied Total</th>
                      <th className="py-2 px-3 font-semibold">Validation</th>
                      <th className="py-2 pl-3 font-semibold text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {plans.map((p) => {
                      const check = validatePlanMath(p);
                      return (
                        <tr key={p.id} className={!check.isConsistent ? 'bg-amber-50/70' : ''}>
                          <td className="py-2.5 pr-3 font-bold text-slate-950">{p.name}</td>
                          <td className="py-2.5 px-2 text-right tabular-nums">{formatBr(p.price)}</td>
                          <td className="py-2.5 px-2 text-right tabular-nums">{formatBr(p.dailyIncome)}</td>
                          <td className="py-2.5 px-2 text-right tabular-nums">{p.daysOfIncome}</td>
                          <td className="py-2.5 px-2 text-right tabular-nums font-bold">{formatBr(p.totalRevenue)}</td>
                          <td className="py-2.5 px-3">
                            {check.isConsistent ? (
                              <StatusText status="active" label="Consistent" />
                            ) : (
                              <StatusText
                                status="discrepancy"
                                label={`${formatBr(check.expectedTotalRevenue)} vs ${formatBr(check.suppliedTotalRevenue)}`}
                              />
                            )}
                          </td>
                          <td className="py-2.5 pl-3 text-right">
                            <button
                              type="button"
                              onClick={() => handleTogglePlan(p)}
                              className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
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

            {/* Quick Gift Codes Management + Recent Audit Activity */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3.5">
                <div className="flex items-center gap-2">
                  <Gift className="w-4 h-4 text-royal-800" />
                  <h2 className="text-base font-extrabold text-slate-950">Gift Codes</h2>
                </div>
                <form onSubmit={handleCreateGiftCode} className="grid grid-cols-1 sm:grid-cols-4 gap-2 items-end">
                  <input
                    type="text"
                    aria-label="New gift code"
                    value={newGiftCode}
                    onChange={(e) => setNewGiftCode(e.target.value.toUpperCase())}
                    placeholder="ROYAL200"
                    className="px-3 py-2 rounded-lg border border-slate-300 text-xs uppercase"
                  />
                  <input
                    type="number"
                    aria-label="Gift amount"
                    value={newGiftAmount}
                    onChange={(e) => setNewGiftAmount(e.target.value)}
                    placeholder="Amount"
                    className="px-3 py-2 rounded-lg border border-slate-300 text-xs tabular-nums"
                  />
                  <input
                    type="number"
                    aria-label="Max uses"
                    value={newGiftMax}
                    onChange={(e) => setNewGiftMax(e.target.value)}
                    placeholder="Max Uses"
                    className="px-3 py-2 rounded-lg border border-slate-300 text-xs tabular-nums"
                  />
                  <button
                    type="submit"
                    className="h-8 px-3 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold cursor-pointer"
                  >
                    Create
                  </button>
                </form>
                <div className="divide-y divide-slate-100 text-xs max-h-56 overflow-y-auto">
                  {giftCodes.map((g) => (
                    <div key={g.id} className="py-2 flex items-center justify-between gap-2">
                      <div>
                        <span className="font-bold text-slate-950 mr-2">{g.code}</span>
                        <span className="text-slate-600 tabular-nums">
                          {formatBr(g.demoAmount)} · {g.redeemedCount}/{g.maxRedemptions}
                        </span>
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
                        className="px-2.5 py-1 rounded-lg border border-slate-300 hover:bg-slate-50 font-semibold cursor-pointer"
                      >
                        {g.isActive ? 'Disable' : 'Enable'}
                      </button>
                    </div>
                  ))}
                </div>
              </section>

              <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-extrabold text-slate-950">Recent Audit Logs</h2>
                  <button
                    type="button"
                    onClick={() => setSection('audit-logs')}
                    className="text-xs font-semibold text-royal-800 hover:underline cursor-pointer"
                  >
                    View Full Log
                  </button>
                </div>
                <div className="divide-y divide-slate-100 text-xs">
                  {auditLogs.slice(0, 6).map((log) => (
                    <div key={log.id} className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                      <div>
                        <span className="font-bold text-royal-900">{log.action}</span>
                        <span className="text-slate-600 ml-2">{log.reason}</span>
                      </div>
                      <span className="text-slate-500 tabular-nums shrink-0">
                        {log.actorName} · {formatDateTime(log.timestamp)}
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          </div>
        )}

        {/* 2. CUSTOMER MANAGEMENT (NO BALANCES OR PASSWORDS) */}
        {section === 'customers' && (
          <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <h1 className="text-xl font-extrabold text-slate-950">Customer Management</h1>
                <p className="text-xs text-slate-500">
                  Search by phone number, inspect full customer profile &amp; referrals, and configure per-customer withdrawal hours. Wallet balances and passwords are strictly hidden.
                </p>
              </div>

              <form onSubmit={handleSearchCustomers} className="flex items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    aria-label="Search customers by phone number"
                    value={customerSearch}
                    onChange={(e) => {
                      const val = e.target.value;
                      setCustomerSearch(val);
                      loadAllAdminData(val);
                    }}
                    placeholder="Search phone number..."
                    className="pl-8 pr-3 py-2 rounded-xl border border-slate-300 text-xs w-56 focus:outline-none focus:border-royal-700"
                  />
                </div>
                <button
                  type="submit"
                  className="h-8 px-3.5 rounded-xl royal-shiny-navy text-white text-xs font-bold cursor-pointer"
                >
                  Search
                </button>
              </form>
            </div>

            {customers.length === 0 ? (
              <p className="text-xs text-slate-500 py-8 text-center">No matching customers found.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-2.5 pr-3 font-semibold">Member</th>
                      <th className="py-2.5 px-3 font-semibold">Phone Number</th>
                      <th className="py-2.5 px-3 font-semibold">Invite Code</th>
                      <th className="py-2.5 px-3 font-semibold">Bank Setup</th>
                      <th className="py-2.5 px-3 font-semibold">Withdraw Schedule</th>
                      <th className="py-2.5 px-3 font-semibold">Joined</th>
                      <th className="py-2.5 px-3 font-semibold">Status</th>
                      <th className="py-2.5 pl-3 font-semibold text-right">Profile</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {customers.map((c) => {
                      const hasCustom =
                        c.customWithdrawStartHour !== null &&
                        c.customWithdrawStartHour !== undefined &&
                        c.customWithdrawEndHour !== null &&
                        c.customWithdrawEndHour !== undefined;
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
                          <td className="py-3 px-3 tabular-nums text-slate-700">
                            {hasCustom ? (
                              <span className="font-semibold text-royal-800">
                                {String(c.customWithdrawStartHour).padStart(2, '0')}:00–
                                {String(c.customWithdrawEndHour).padStart(2, '0')}:00
                              </span>
                            ) : (
                              <span className="text-slate-500">Global Default</span>
                            )}
                          </td>
                          <td className="py-3 px-3 text-slate-600 tabular-nums">
                            {formatShortDate(c.createdAt)}
                          </td>
                          <td className="py-3 px-3">
                            <StatusText status={c.status} />
                          </td>
                          <td className="py-3 pl-3 text-right">
                            <button
                              type="button"
                              onClick={() => handleInspectCustomer(c.id)}
                              className="h-7 px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-800 inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5 text-royal-800" />
                              <span>Inspect</span>
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {/* 3. DEPOSIT REQUESTS */}
        {section === 'deposits' && (
          <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h1 className="text-xl font-extrabold text-slate-950">Deposit Requests</h1>
                <p className="text-xs text-slate-500">
                  Inspect payment receipt images, approve once (atomic wallet credit), or reject with a required reason.
                </p>
              </div>
              <div className="inline-flex flex-wrap max-w-full items-center gap-1 p-1 bg-slate-100 rounded-xl border border-slate-200 self-start">
                {(['all', 'pending', 'approved', 'rejected'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setDepositFilter(tab)}
                    className={`min-h-[30px] px-3 py-1 rounded-lg text-xs font-semibold capitalize cursor-pointer ${
                      depositFilter === tab ? 'bg-white text-slate-950 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    {tab}
                  </button>
                ))}
              </div>
            </div>

            {filteredDeposits.length === 0 ? (
              <p className="text-xs text-slate-500 py-8 text-center">No deposit requests match this filter.</p>
            ) : (
              <div className="space-y-3">
                {filteredDeposits.map((r) => (
                  <div
                    key={r.id}
                    className="rounded-xl border border-slate-200 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                  >
                    <div className="flex items-start gap-3.5 min-w-0">
                      {r.attachmentUrl && (
                        <button
                          type="button"
                          onClick={() => setInspectedImage({ url: r.attachmentUrl!, title: `Deposit Receipt · ${r.id}` })}
                          className="shrink-0 rounded-xl overflow-hidden border border-slate-200 hover:border-amber-400 cursor-pointer"
                          title="Inspect receipt image"
                        >
                          <img
                            src={r.attachmentUrl}
                            alt={`Receipt ${r.id}`}
                            className="w-16 h-16 object-cover"
                          />
                        </button>
                      )}
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2.5 flex-wrap">
                          <span className="font-extrabold text-base text-slate-950 tabular-nums">
                            {formatBr(r.amount)}
                          </span>
                          <StatusText status={r.status} />
                          <span className="text-xs text-slate-500 tabular-nums">{r.id}</span>
                        </div>
                        <p className="text-xs text-slate-700">
                          <strong>{r.userDisplayName}</strong> ({r.userPhone}) · Ref:{' '}
                          <span className="font-semibold tabular-nums">{r.referenceNumber}</span>
                        </p>
                        <p className="text-xs text-slate-600">
                          Method: <strong>{r.paymentMethodName || 'CBE'}</strong>
                          {r.paymentAccountNumber ? ` · Account: ${r.paymentAccountName || ''} (${r.paymentAccountNumber})` : ''}
                        </p>
                        <p className="text-[11px] text-slate-500 tabular-nums">
                          Submitted: {formatDateTime(r.submittedAt)}
                          {r.reviewReason ? ` · Note: ${r.reviewReason}` : ''}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
                      {r.attachmentUrl && (
                        <button
                          type="button"
                          onClick={() => setInspectedImage({ url: r.attachmentUrl!, title: `Deposit Receipt · ${r.id}` })}
                          className="min-h-[38px] px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5 text-royal-800" />
                          <span>Inspect Receipt</span>
                        </button>
                      )}
                      {r.status === 'pending' && (
                        <>
                          <input
                            type="text"
                            aria-label={`Review or rejection reason for deposit ${r.id}`}
                            value={reviewReasons[r.id] || ''}
                            onChange={(e) =>
                              setReviewReasons((prev) => ({ ...prev, [r.id]: e.target.value }))
                            }
                            placeholder="Reason (required to reject)"
                            className="px-3 py-2 rounded-xl border border-slate-300 text-xs"
                          />
                          <button
                            type="button"
                            onClick={() => handleReviewDeposit(r.id, 'approved')}
                            className="min-h-[38px] px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Approve</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleReviewDeposit(r.id, 'rejected')}
                            className="min-h-[38px] px-3.5 py-2 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-red-800 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            <span>Reject</span>
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* 4. WITHDRAWAL REQUESTS */}
        {section === 'withdrawals' && (
          <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h1 className="text-xl font-extrabold text-slate-950">Withdrawal Requests</h1>
                <p className="text-xs text-slate-500">
                  Server verifies held balance sufficiency automatically without exposing numeric balances. Set scheduled processing times, complete payouts, or reject with reversal.
                </p>
              </div>
              <div className="inline-flex flex-wrap max-w-full items-center gap-1 p-1 bg-slate-100 rounded-xl border border-slate-200 self-start">
                {(['all', 'pending', 'approved', 'completed', 'rejected'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setWithdrawFilter(tab)}
                    className={`min-h-[30px] px-3 py-1 rounded-lg text-xs font-semibold capitalize cursor-pointer ${
                      withdrawFilter === tab ? 'bg-white text-slate-950 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    {tab}
                  </button>
                ))}
              </div>
            </div>

            {filteredWithdrawals.length === 0 ? (
              <p className="text-xs text-slate-500 py-8 text-center">No withdrawal requests match this filter.</p>
            ) : (
              <div className="space-y-3">
                {filteredWithdrawals.map((w) => (
                  <div
                    key={w.id}
                    className="rounded-xl border border-slate-200 p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-4"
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
                        <span
                          className={`text-[11px] font-semibold px-2 py-0.5 rounded ${
                            w.serverBalanceSufficient !== false
                              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                              : 'bg-red-50 text-red-800 border border-red-200'
                          }`}
                        >
                          {w.serverBalanceSufficient !== false
                            ? 'Server Balance Check: Verified'
                            : 'Server Balance Check: Insufficient'}
                        </span>
                      </div>
                      <p className="text-xs text-slate-700">
                        <strong>{w.userDisplayName}</strong> ({w.userPhone}) · Method:{' '}
                        <strong>{w.paymentMethodName || 'CBE'}</strong> · Account: {w.maskedBankLabel}
                        {w.registeredAccountHolder ? ` (${w.registeredAccountHolder})` : ''}
                      </p>
                      <p className="text-[11px] text-slate-500 tabular-nums">
                        {w.id} · Submitted: {formatDateTime(w.submittedAt)}
                        {w.scheduledProcessAt ? ` · Scheduled: ${w.scheduledProcessAt}` : ''}
                        {w.reviewReason ? ` · Note: ${w.reviewReason}` : ''}
                      </p>
                    </div>

                    {(w.status === 'pending' || w.status === 'approved') && (
                      <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2 shrink-0">
                        <div className="relative w-full sm:w-44">
                          <Clock className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            type="text"
                            aria-label={`Scheduled payout time for ${w.id}`}
                            value={withdrawSchedules[w.id] ?? w.scheduledProcessAt ?? ''}
                            onChange={(e) =>
                              setWithdrawSchedules((prev) => ({ ...prev, [w.id]: e.target.value }))
                            }
                            placeholder="Process time (e.g. 14:30 EAT)"
                            className="w-full pl-7 pr-3 py-2 rounded-xl border border-slate-300 text-xs"
                          />
                        </div>
                        <input
                          type="text"
                          aria-label={`Audit reason for withdrawal ${w.id}`}
                          value={reviewReasons[w.id] || ''}
                          onChange={(e) =>
                            setReviewReasons((prev) => ({ ...prev, [w.id]: e.target.value }))
                          }
                          placeholder="Reason (required to reject)"
                          className="px-3 py-2 rounded-xl border border-slate-300 text-xs"
                        />
                        {w.status === 'pending' && (
                          <button
                            type="button"
                            onClick={() => handleReviewWithdrawal(w.id, 'approved')}
                            className="min-h-[38px] px-3 py-2 rounded-xl bg-royal-800 hover:bg-royal-900 text-white text-xs font-bold cursor-pointer"
                          >
                            Approve / Schedule
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleReviewWithdrawal(w.id, 'completed')}
                          className="min-h-[38px] px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                        >
                          Mark Completed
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

        {/* 5. FEEDBACK AND COMPLAINTS */}
        {section === 'feedback' && (
          <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h1 className="text-xl font-extrabold text-slate-950">Feedback and Complaints</h1>
                <p className="text-xs text-slate-500">
                  Read customer inquiries, mark messages read or resolved, and send direct replies.
                </p>
              </div>
              <div className="inline-flex flex-wrap max-w-full items-center gap-1 p-1 bg-slate-100 rounded-xl border border-slate-200 self-start">
                {(['all', 'open', 'read', 'replied', 'resolved'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setFeedbackFilter(tab)}
                    className={`min-h-[30px] px-3 py-1 rounded-lg text-xs font-semibold capitalize cursor-pointer ${
                      feedbackFilter === tab ? 'bg-white text-slate-950 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    {tab}
                  </button>
                ))}
              </div>
            </div>

            {filteredFeedback.length === 0 ? (
              <p className="text-xs text-slate-500 py-8 text-center">No customer feedback or complaints found.</p>
            ) : (
              <div className="space-y-4">
                {filteredFeedback.map((t) => (
                  <article key={t.id} className="rounded-xl border border-slate-200 p-4 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <h2 className="font-bold text-sm text-slate-950">{t.subject}</h2>
                          <StatusText status={t.status} />
                        </div>
                        <p className="text-xs text-slate-500 tabular-nums mt-0.5">
                          From: <strong>{t.userDisplayName}</strong> ({t.userPhone}) · {formatDateTime(t.submittedAt)} · {t.id}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {t.status === 'open' && (
                          <button
                            type="button"
                            onClick={() => handleMarkFeedbackStatus(t.id, 'read')}
                            className="h-8 px-3 rounded-lg border border-slate-300 hover:bg-slate-50 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <CheckCheck className="w-3.5 h-3.5 text-royal-800" />
                            <span>Mark Read</span>
                          </button>
                        )}
                        {t.status !== 'resolved' && (
                          <button
                            type="button"
                            onClick={() => handleMarkFeedbackStatus(t.id, 'resolved')}
                            className="h-8 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Mark Resolved</span>
                          </button>
                        )}
                      </div>
                    </div>

                    <p className="text-xs text-slate-800 leading-relaxed">{t.message}</p>

                    {t.attachmentUrl && (
                      <button
                        type="button"
                        onClick={() => setInspectedImage({ url: t.attachmentUrl!, title: `Feedback Attachment · ${t.id}` })}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-royal-800 hover:underline cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>View Customer Screenshot ({t.attachmentName || 'image'})</span>
                      </button>
                    )}

                    {t.adminReply && (
                      <div className="rounded-xl bg-royal-50 border border-royal-200 p-3 text-xs text-royal-950">
                        <strong>Admin Reply ({t.repliedBy || 'Admin'}):</strong> {t.adminReply}
                      </div>
                    )}

                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        aria-label={`Reply to ticket ${t.id}`}
                        value={replyTexts[t.id] || ''}
                        onChange={(e) => setReplyTexts((prev) => ({ ...prev, [t.id]: e.target.value }))}
                        placeholder="Write reply to customer..."
                        className="flex-1 px-3 py-2 rounded-xl border border-slate-300 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => handleReplySupport(t.id)}
                        className="min-h-[38px] px-4 py-2 rounded-xl royal-shiny-navy text-white text-xs font-bold cursor-pointer shrink-0"
                      >
                        Send Reply
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        )}

        {/* 6. BROADCAST MESSAGES */}
        {section === 'broadcasts' && (
          <AdminBroadcastSection
            announcements={announcements}
            customers={customers}
            onUploadImage={(file) => notificationService.uploadBroadcastImageAdmin(file)}
            onCreateBroadcast={async (input) => {
              await notificationService.createAnnouncementAdmin(
                user.id,
                input.title,
                input.highlights,
                input.ctaLabel,
                input.imageUrl,
                input.targetUserId
              );
              await loadAllAdminData();
              showToast('Broadcast Sent', 'success', input.title);
            }}
            onToggleBroadcast={async (id, isActive) => {
              await notificationService.toggleAnnouncementAdmin(user.id, id, isActive);
              await loadAllAdminData();
              showToast(isActive ? 'Broadcast Enabled' : 'Broadcast Disabled', 'info');
            }}
          />
        )}

        {/* 7. PAYMENT SETTINGS */}
        {section === 'payment-settings' && (
          <AdminPaymentSettingsSection
            methods={paymentMethods}
            config={config}
            onCreateMethod={async (input) => {
              await paymentSettingsService.createMethodAdmin({ ...input, isEnabled: true });
              await loadAllAdminData();
              showToast('Payment Method Added', 'success', input.methodName);
            }}
            onUpdateMethod={async (id, updates) => {
              await paymentSettingsService.updateMethodAdmin(id, updates);
              await loadAllAdminData();
              showToast('Payment Method Updated', 'success');
            }}
            onSaveConfig={async (updates) => {
              await adminConfigAndAuditService.updateConfigAdmin(
                user.id,
                updates,
                'Updated global payment limits & schedule'
              );
              await loadAllAdminData();
              showToast('Global Payment Settings Saved', 'success');
            }}
          />
        )}

        {/* 8. ADMIN ACTIVITY/AUDIT LOG */}
        {section === 'audit-logs' && (
          <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <ClipboardList className="w-5 h-5 text-royal-800" />
                <div>
                  <h1 className="text-xl font-extrabold text-slate-950">Admin Activity / Audit Log</h1>
                  <p className="text-xs text-slate-500">
                    Immutable timestamped record of all administrative approvals, rejections, payment edits, and customer updates.
                  </p>
                </div>
              </div>
              <input
                type="search"
                aria-label="Filter audit logs"
                value={auditFilter}
                onChange={(e) => setAuditFilter(e.target.value)}
                placeholder="Filter actions or reasons..."
                className="px-3 py-2 rounded-xl border border-slate-300 text-xs w-full sm:w-64"
              />
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2.5 pr-3 font-semibold">Timestamp</th>
                    <th className="py-2.5 px-3 font-semibold">Actor</th>
                    <th className="py-2.5 px-3 font-semibold">Action</th>
                    <th className="py-2.5 px-3 font-semibold">Target</th>
                    <th className="py-2.5 px-3 font-semibold">Decision</th>
                    <th className="py-2.5 pl-3 font-semibold">Reason / Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredAuditLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50">
                      <td className="py-2.5 pr-3 text-slate-500 tabular-nums whitespace-nowrap">
                        {formatDateTime(log.timestamp)}
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-slate-900 whitespace-nowrap">
                        {log.actorName}
                      </td>
                      <td className="py-2.5 px-3 font-bold text-royal-900 whitespace-nowrap">
                        {log.action}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600 tabular-nums whitespace-nowrap">
                        {log.targetType}: {log.targetId}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <StatusText status={log.decision.toLowerCase()} label={log.decision} />
                      </td>
                      <td className="py-2.5 pl-3 text-slate-700">
                        <span>{log.reason}</span>
                        {log.details && <span className="text-slate-500 ml-1.5">({log.details})</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </div>

      {/* Customer Detail Modal */}
      {selectedCustomerDetail && (
        <AdminCustomerDetailPanel
          detail={selectedCustomerDetail}
          globalStartHour={config?.withdrawalWindowStartHour ?? 5}
          globalEndHour={config?.withdrawalWindowEndHour ?? 17}
          onClose={() => setSelectedCustomerDetail(null)}
          onUpdateStatus={handleUpdateCustomerStatus}
          onUpdateWithdrawalWindow={handleUpdateCustomerWithdrawWindow}
          onInspectImage={(url, title) => setInspectedImage({ url, title })}
        />
      )}

      {/* Uploaded Receipt / Attachment Image Inspector Modal */}
      {inspectedImage && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={inspectedImage.title}
          className="fixed inset-0 z-[60] bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setInspectedImage(null)}
        >
          <div
            className="max-w-2xl w-full bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden animate-royal-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2">
              <h3 className="text-sm font-extrabold text-slate-950 truncate">{inspectedImage.title}</h3>
              <button
                type="button"
                onClick={() => setInspectedImage(null)}
                aria-label="Close image preview"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 bg-slate-50 flex items-center justify-center">
              <img
                src={inspectedImage.url}
                alt={inspectedImage.title}
                className="max-h-[75vh] w-auto rounded-xl border border-slate-200 object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}
