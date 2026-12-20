import type {
  AccountStatus,
  AdminOverviewSummary,
  Announcement,
  AppNotification,
  AuditLogEntry,
  AuthSession,
  CustomerAdminDetail,
  DemoConfig,
  GiftCode,
  GiftCodeRedemption,
  LedgerEntry,
  MaskedBankMethod,
  PaymentMethodSetting,
  PurchasedPlan,
  RechargeRequest,
  SupportMessage,
  TeamMemberSummary,
  UserProfile,
  VipPlan,
  WithdrawalRequest,
} from '../types';
import type { TeamRewardProgress, WalletBalanceSummary } from '../utils/ledgerMath';
import { apiFetch, getAuthToken, readFileAsBase64, setAuthToken } from './apiClient';
import type {
  AuthBootstrapStatus,
  BankAccountInput,
  IAdminConfigAndAuditService,
  IAuthService,
  IDemoRequestsService,
  ILedgerService,
  INotificationService,
  IPaymentSettingsService,
  IPlansService,
  ITeamAndReferralService,
  IUserProfileService,
  IWalletService,
  LoginInput,
  RegisterInput,
  WithdrawalSecurityStatus,
} from './interfaces';

let currentSessionCache: AuthSession | null = null;

export const authService: IAuthService = {
  async getBootstrapStatus() {
    return apiFetch<AuthBootstrapStatus>('/api/auth/status');
  },

  async claimInitialAdminPassword(password: string, confirmPassword: string) {
    await apiFetch<{ ok: boolean }>('/api/auth/admin-claim', {
      method: 'POST',
      body: JSON.stringify({ password, confirmPassword }),
    });
  },

  async getSession() {
    if (!getAuthToken() || !currentSessionCache) return null;
    return currentSessionCache;
  },

  async registerCustomer(input: RegisterInput) {
    return apiFetch<UserProfile>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  async login(input: LoginInput) {
    const res = await apiFetch<{ token: string; session: AuthSession; user: UserProfile }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    setAuthToken(res.token);
    currentSessionCache = res.session;
    return { session: res.session, user: res.user };
  },

  async loginDemoCustomer() {
    const res = await apiFetch<{ token: string; session: AuthSession; user: UserProfile }>(
      '/api/auth/demo-customer',
      { method: 'POST' }
    );
    setAuthToken(res.token);
    currentSessionCache = res.session;
    return { session: res.session, user: res.user };
  },

  async logout() {
    setAuthToken(null);
    currentSessionCache = null;
  },

  async verifyAdminAuthorization() {
    const me = await apiFetch<UserProfile>('/api/auth/me');
    if (me.role !== 'admin') {
      throw new Error('Unauthorized: Administrator access required.');
    }
    return me;
  },

  async changeLoginPassword(_userId: string, currentPassword: string, newPassword: string) {
    await apiFetch<{ ok: boolean }>('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    });
  },

  async setupOrResetTransactionPin(
    _userId: string,
    newPin: string,
    confirmPin: string,
    loginPassword: string
  ) {
    await apiFetch<{ ok: boolean }>('/api/auth/transaction-pin', {
      method: 'POST',
      body: JSON.stringify({ newPin, confirmPin, loginPassword }),
    });
  },

  async verifyTransactionPin() {
    return true;
  },
};

export const userProfileService: IUserProfileService = {
  async getById(_userId: string) {
    if (!getAuthToken()) return null;
    try {
      return await apiFetch<UserProfile>('/api/auth/me');
    } catch {
      return null;
    }
  },

  async getWithdrawalSecurityStatus(_userId: string): Promise<WithdrawalSecurityStatus> {
    const me = await apiFetch<UserProfile>('/api/auth/me');
    const hasBankAccount = me.maskedBankMethods.length > 0;
    const hasTransactionPassword = me.hasTransactionPassword;
    return {
      hasBankAccount,
      hasTransactionPassword,
      isReadyForWithdrawal: hasBankAccount && hasTransactionPassword,
    };
  },

  async listCustomersForAdmin(searchPhone?: string) {
    const qs = searchPhone && searchPhone.trim() ? `?q=${encodeURIComponent(searchPhone.trim())}` : '';
    return apiFetch<UserProfile[]>(`/api/admin/customers${qs}`);
  },

  async getCustomerDetailAdmin(customerId: string) {
    return apiFetch<CustomerAdminDetail>(`/api/admin/customers/${encodeURIComponent(customerId)}`);
  },

  async updateCustomerWithdrawalWindowAdmin(
    customerId: string,
    startHour: number | null,
    endHour: number | null,
    note: string
  ) {
    return apiFetch<UserProfile>(`/api/admin/customers/${encodeURIComponent(customerId)}/withdrawal-window`, {
      method: 'PATCH',
      body: JSON.stringify({ startHour, endHour, note }),
    });
  },

  async updateCustomerStatusAdmin(customerId: string, status: AccountStatus, reason: string) {
    return apiFetch<UserProfile>(`/api/admin/customers/${encodeURIComponent(customerId)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status, reason }),
    });
  },

  async updateDisplayName(_userId: string, displayName: string) {
    const me = await apiFetch<UserProfile>('/api/auth/me');
    return { ...me, displayName };
  },

  async addMaskedBankMethod(_userId: string, input: BankAccountInput) {
    return apiFetch<MaskedBankMethod[]>('/api/user/bank-methods', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  async removeMaskedBankMethod(_userId: string, methodId: string) {
    return apiFetch<MaskedBankMethod[]>(`/api/user/bank-methods/${encodeURIComponent(methodId)}`, {
      method: 'DELETE',
    });
  },
};

export const plansService: IPlansService = {
  async listPlans() {
    if (currentSessionCache?.role === 'admin') {
      return apiFetch<VipPlan[]>('/api/admin/plans');
    }
    return apiFetch<VipPlan[]>('/api/plans');
  },

  async listUserPurchases(_userId: string) {
    return apiFetch<PurchasedPlan[]>('/api/purchases');
  },

  async purchasePlanDemo(_userId: string, planId: string) {
    return apiFetch<PurchasedPlan>('/api/purchases', {
      method: 'POST',
      body: JSON.stringify({ planId, confirmPurchase: true }),
    });
  },

  async claimDailyIncomeDemo(_userId: string, purchaseId: string) {
    return apiFetch<{ purchase: PurchasedPlan; creditedAmount: number; nextClaimAt: string | null; completed: boolean }>(
      `/api/income/claim/${encodeURIComponent(purchaseId)}`,
      { method: 'POST' }
    );
  },

  async updatePlanConfigAdmin(_adminId: string, planId: string, updates, reason: string) {
    return apiFetch<VipPlan>(`/api/admin/plans/${encodeURIComponent(planId)}`, {
      method: 'PATCH',
      body: JSON.stringify({ ...updates, reason }),
    });
  },
};

export const walletService: IWalletService = {
  async getBalanceSummary(_userId: string) {
    return apiFetch<WalletBalanceSummary>('/api/wallet');
  },
};

export const ledgerService: ILedgerService = {
  async listEntriesForUser(_userId: string) {
    return apiFetch<LedgerEntry[]>('/api/ledger');
  },
};

export const demoRequestsService: IDemoRequestsService = {
  async listRechargesForUser(_userId: string) {
    return apiFetch<RechargeRequest[]>('/api/recharges');
  },

  async listAllRechargesAdmin() {
    return apiFetch<RechargeRequest[]>('/api/admin/deposits');
  },

  async uploadReceiptImage(file: File) {
    const payload = await readFileAsBase64(file);
    return apiFetch<{ url: string; filename: string }>('/api/uploads/receipt', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async submitRechargeRequest(
    _userId: string,
    amount: number,
    referenceNumber: string,
    paymentMethodId: string,
    attachmentName?: string,
    attachmentUrl?: string
  ) {
    return apiFetch<RechargeRequest>('/api/recharges', {
      method: 'POST',
      body: JSON.stringify({
        amount,
        referenceNumber,
        paymentMethodId,
        attachmentName,
        attachmentUrl,
      }),
    });
  },

  async reviewRechargeAdmin(_adminId: string, requestId: string, decision, reason: string) {
    return apiFetch<RechargeRequest>(`/api/admin/deposits/${encodeURIComponent(requestId)}/review`, {
      method: 'POST',
      body: JSON.stringify({ decision, reason }),
    });
  },

  async listWithdrawalsForUser(_userId: string) {
    return apiFetch<WithdrawalRequest[]>('/api/withdrawals');
  },

  async listAllWithdrawalsAdmin() {
    return apiFetch<WithdrawalRequest[]>('/api/admin/withdrawals');
  },

  async submitWithdrawalRequest(
    _userId: string,
    amount: number,
    transactionPin: string,
    maskedBankLabel: string,
    paymentMethodName?: string
  ) {
    return apiFetch<WithdrawalRequest>('/api/withdrawals', {
      method: 'POST',
      body: JSON.stringify({ amount, transactionPin, maskedBankLabel, paymentMethodName }),
    });
  },

  async reviewWithdrawalAdmin(
    _adminId: string,
    requestId: string,
    decision,
    reason: string,
    scheduledProcessAt?: string
  ) {
    return apiFetch<WithdrawalRequest>(`/api/admin/withdrawals/${encodeURIComponent(requestId)}/review`, {
      method: 'POST',
      body: JSON.stringify({ decision, reason, scheduledProcessAt }),
    });
  },

  async listGiftCodesAdmin() {
    return apiFetch<GiftCode[]>('/api/admin/gift-codes');
  },

  async listGiftRedemptionsForUser(_userId: string) {
    return apiFetch<GiftCodeRedemption[]>('/api/gift-redemptions');
  },

  async redeemGiftCode(_userId: string, code: string) {
    return apiFetch<{ demoAmount: number; redemption: GiftCodeRedemption }>('/api/gift-codes/redeem', {
      method: 'POST',
      body: JSON.stringify({ code }),
    });
  },

  async createGiftCodeAdmin(_adminId: string, code: string, demoAmount: number, maxRedemptions: number, description: string) {
    return apiFetch<GiftCode>('/api/admin/gift-codes', {
      method: 'POST',
      body: JSON.stringify({ code, demoAmount, maxRedemptions, description }),
    });
  },

  async toggleGiftCodeAdmin(_adminId: string, giftCodeId: string, isActive: boolean, reason: string) {
    return apiFetch<GiftCode>(`/api/admin/gift-codes/${encodeURIComponent(giftCodeId)}`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive, reason }),
    });
  },

  async listSupportMessagesForUser(_userId: string) {
    return apiFetch<SupportMessage[]>('/api/support');
  },

  async listAllSupportMessagesAdmin() {
    return apiFetch<SupportMessage[]>('/api/admin/feedback');
  },

  async submitSupportMessage(
    _userId: string,
    subject: string,
    message: string,
    attachmentName?: string,
    attachmentUrl?: string
  ) {
    return apiFetch<SupportMessage>('/api/support', {
      method: 'POST',
      body: JSON.stringify({ subject, message, attachmentName, attachmentUrl }),
    });
  },

  async markSupportStatusAdmin(messageId: string, status: 'read' | 'resolved') {
    return apiFetch<SupportMessage>(`/api/admin/feedback/${encodeURIComponent(messageId)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
  },

  async replySupportMessageAdmin(_adminId: string, messageId: string, reply: string) {
    return apiFetch<SupportMessage>(`/api/admin/feedback/${encodeURIComponent(messageId)}/reply`, {
      method: 'POST',
      body: JSON.stringify({ reply }),
    });
  },
};

export const teamAndReferralService: ITeamAndReferralService = {
  async getReferralStats(_userId: string) {
    return apiFetch<{
      invitationCode: string;
      totalMembers: number;
      level1Count: number;
      level2Count: number;
      level3Count: number;
      cumulativeTopUp: number;
    }>('/api/team/stats');
  },

  async getTeamHierarchy(_userId: string) {
    return apiFetch<{
      members: TeamMemberSummary[];
      rewardProgress: TeamRewardProgress;
    }>('/api/team/hierarchy');
  },
};

export const notificationService: INotificationService = {
  async listForUser(_userId: string) {
    return apiFetch<AppNotification[]>('/api/notifications');
  },

  async markAsRead(notificationId: string) {
    await apiFetch<{ ok: boolean }>(`/api/notifications/${encodeURIComponent(notificationId)}/read`, {
      method: 'POST',
    });
  },

  async markAllAsRead(_userId: string) {
    await apiFetch<{ ok: boolean }>('/api/notifications/read-all', { method: 'POST' });
  },

  async listAnnouncements() {
    return apiFetch<Announcement[]>('/api/announcements');
  },

  async listAllAnnouncementsAdmin() {
    return apiFetch<Announcement[]>('/api/admin/broadcasts');
  },

  async uploadBroadcastImageAdmin(file: File) {
    const payload = await readFileAsBase64(file);
    return apiFetch<{ url: string; filename: string }>('/api/admin/uploads/broadcast', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async createAnnouncementAdmin(
    _adminId: string,
    title: string,
    highlights: string[],
    ctaLabel: string,
    imageUrl?: string,
    targetUserId?: string
  ) {
    return apiFetch<Announcement>('/api/admin/broadcasts', {
      method: 'POST',
      body: JSON.stringify({ title, highlights, ctaLabel, imageUrl, targetUserId }),
    });
  },

  async toggleAnnouncementAdmin(_adminId: string, announcementId: string, isActive: boolean) {
    return apiFetch<Announcement>(`/api/admin/broadcasts/${encodeURIComponent(announcementId)}/toggle`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive }),
    });
  },
};

export const paymentSettingsService: IPaymentSettingsService = {
  async listActiveSettings() {
    return apiFetch<PaymentMethodSetting[]>('/api/payment-settings');
  },

  async listAllSettingsAdmin() {
    return apiFetch<PaymentMethodSetting[]>('/api/admin/payment-settings');
  },

  async createMethodAdmin(input) {
    return apiFetch<PaymentMethodSetting>('/api/admin/payment-settings', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  async updateMethodAdmin(id, updates) {
    return apiFetch<PaymentMethodSetting>(`/api/admin/payment-settings/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(updates),
    });
  },
};

export const adminConfigAndAuditService: IAdminConfigAndAuditService = {
  async getOverviewAdmin() {
    return apiFetch<AdminOverviewSummary>('/api/admin/overview');
  },

  async getConfig() {
    return apiFetch<DemoConfig>('/api/config');
  },

  async updateConfigAdmin(_adminId: string, updates: Partial<DemoConfig>, _reason: string) {
    return apiFetch<DemoConfig>('/api/admin/payment-config', {
      method: 'PUT',
      body: JSON.stringify(updates),
    });
  },

  async listAuditLogs() {
    return apiFetch<AuditLogEntry[]>('/api/admin/audit-logs');
  },

  async resetDemoEnvironment() {
    // intentionally disabled on real backend
  },
};
