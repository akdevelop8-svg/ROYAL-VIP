import type {
  Announcement,
  AppNotification,
  AuditLogEntry,
  AuthSession,
  DemoConfig,
  GiftCode,
  GiftCodeRedemption,
  LedgerEntry,
  MaskedBankMethod,
  PurchasedPlan,
  RechargeRequest,
  SupportMessage,
  TeamMemberSummary,
  UserProfile,
  UserRole,
  VipPlan,
  WithdrawalRequest,
} from '../types';
import type { TeamRewardProgress, WalletBalanceSummary } from '../utils/ledgerMath';

export interface RegisterInput {
  countryCode: string;
  phoneNumber: string;
  password: string;
  confirmPassword: string;
  invitationCode: string;
}

export interface LoginInput {
  identifier: string; // phone digits, +251..., or admin username
  password: string;
}

export interface BankAccountInput {
  accountHolderName: string;
  bankName: string;
  accountNumber: string;
  label?: string;
}

export interface WithdrawalSecurityStatus {
  hasBankAccount: boolean;
  hasTransactionPassword: boolean;
  isReadyForWithdrawal: boolean;
}

export interface IAuthService {
  getSession(): Promise<AuthSession | null>;
  registerCustomer(input: RegisterInput): Promise<UserProfile>;
  login(input: LoginInput): Promise<{ session: AuthSession; user: UserProfile }>;
  loginDemoRole(role: UserRole): Promise<{ session: AuthSession; user: UserProfile }>;
  logout(): Promise<void>;
  verifyAdminAuthorization(): Promise<UserProfile>;
  changeLoginPassword(userId: string, currentPassword: string, newPassword: string): Promise<void>;
  setupOrResetTransactionPin(
    userId: string,
    newPin: string,
    confirmPin: string,
    loginPassword: string
  ): Promise<void>;
  verifyTransactionPin(userId: string, pin: string): Promise<boolean>;
}

export interface IUserProfileService {
  getById(userId: string): Promise<UserProfile | null>;
  getWithdrawalSecurityStatus(userId: string): Promise<WithdrawalSecurityStatus>;
  listCustomersForAdmin(): Promise<UserProfile[]>;
  updateDisplayName(userId: string, displayName: string): Promise<UserProfile>;
  addMaskedBankMethod(userId: string, input: BankAccountInput): Promise<MaskedBankMethod[]>;
  removeMaskedBankMethod(userId: string, methodId: string): Promise<MaskedBankMethod[]>;
}

export interface IPlansService {
  listPlans(): Promise<VipPlan[]>;
  listUserPurchases(userId: string): Promise<PurchasedPlan[]>;
  purchasePlanDemo(userId: string, planId: string): Promise<PurchasedPlan>;
  runNextDemoDay(userId: string): Promise<{ newDemoDay: number; entriesCreated: number; totalCredited: number }>;
  updatePlanConfigAdmin(adminId: string, planId: string, updates: Partial<Pick<VipPlan, 'isActive' | 'purchaseRestriction'>>, reason: string): Promise<VipPlan>;
}

export interface IWalletService {
  getBalanceSummary(userId: string): Promise<WalletBalanceSummary>;
}

export interface ILedgerService {
  listEntriesForUser(userId: string): Promise<LedgerEntry[]>;
  listAllEntriesForAdmin(): Promise<LedgerEntry[]>;
  appendAdjustmentEntryAdmin(adminId: string, targetUserId: string, amount: number, reason: string): Promise<LedgerEntry>;
}

export interface IDemoRequestsService {
  listRechargesForUser(userId: string): Promise<RechargeRequest[]>;
  listAllRechargesAdmin(): Promise<RechargeRequest[]>;
  submitRechargeRequest(userId: string, amount: number, referenceNumber: string, attachmentName?: string): Promise<RechargeRequest>;
  reviewRechargeAdmin(adminId: string, requestId: string, decision: 'approved' | 'rejected', reason: string): Promise<RechargeRequest>;

  listWithdrawalsForUser(userId: string): Promise<WithdrawalRequest[]>;
  listAllWithdrawalsAdmin(): Promise<WithdrawalRequest[]>;
  submitWithdrawalRequest(userId: string, amount: number, transactionPin: string, maskedBankLabel: string): Promise<WithdrawalRequest>;
  reviewWithdrawalAdmin(adminId: string, requestId: string, decision: 'approved' | 'rejected' | 'completed', reason: string): Promise<WithdrawalRequest>;

  listGiftCodesAdmin(): Promise<GiftCode[]>;
  listGiftRedemptionsForUser(userId: string): Promise<GiftCodeRedemption[]>;
  redeemGiftCode(userId: string, code: string): Promise<{ demoAmount: number; redemption: GiftCodeRedemption }>;
  createGiftCodeAdmin(adminId: string, code: string, demoAmount: number, maxRedemptions: number, description: string): Promise<GiftCode>;
  toggleGiftCodeAdmin(adminId: string, giftCodeId: string, isActive: boolean, reason: string): Promise<GiftCode>;

  listSupportMessagesForUser(userId: string): Promise<SupportMessage[]>;
  listAllSupportMessagesAdmin(): Promise<SupportMessage[]>;
  submitSupportMessage(userId: string, subject: string, message: string, attachmentName?: string): Promise<SupportMessage>;
  replySupportMessageAdmin(adminId: string, messageId: string, reply: string): Promise<SupportMessage>;
}

export interface ITeamAndReferralService {
  getReferralStats(userId: string): Promise<{
    invitationCode: string;
    totalMembers: number;
    level1Count: number;
    level2Count: number;
    level3Count: number;
    cumulativeTopUp: number;
  }>;
  getTeamHierarchy(userId: string): Promise<{
    members: TeamMemberSummary[];
    rewardProgress: TeamRewardProgress;
  }>;
  getGlobalTeamStatsAdmin(): Promise<{
    totalCustomers: number;
    totalTeamConnections: number;
    totalSimulatedTopUps: number;
    eligibleForThresholdCount: number;
  }>;
}

export interface INotificationService {
  listForUser(userId: string): Promise<AppNotification[]>;
  markAsRead(notificationId: string): Promise<void>;
  markAllAsRead(userId: string): Promise<void>;
  listAnnouncements(): Promise<Announcement[]>;
  createAnnouncementAdmin(adminId: string, title: string, highlights: string[], ctaLabel: string): Promise<Announcement>;
  toggleAnnouncementAdmin(adminId: string, announcementId: string, isActive: boolean): Promise<Announcement>;
}

export interface IAdminConfigAndAuditService {
  getConfig(): Promise<DemoConfig>;
  updateConfigAdmin(adminId: string, updates: Partial<DemoConfig>, reason: string): Promise<DemoConfig>;
  listAuditLogs(): Promise<AuditLogEntry[]>;
  resetDemoEnvironment(): Promise<void>;
}
