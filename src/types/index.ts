export type UserRole = 'customer' | 'admin';

export type AccountStatus = 'pending' | 'active' | 'restricted';

export interface MaskedBankMethod {
  id: string;
  label: string;
  bankName: string;
  accountHolderName: string;
  maskedAccount: string;
  last4: string;
  isDefault: boolean;
  createdAt: string;
}

/**
 * Sanitized user profile safe for client & admin UI state.
 * Password hashes, transaction PIN hashes, and wallet balances are never exposed to Admin views.
 */
export interface UserProfile {
  id: string;
  role: UserRole;
  displayName: string;
  username?: string;
  countryCode: string; // default +251
  phoneNumber: string; // local digits
  fullPhone: string; // +251...
  hasTransactionPassword: boolean;
  invitationCode: string; // unique numeric code
  referredByCode?: string;
  status: AccountStatus;
  createdAt: string;
  phoneVerifiedAt?: string | null;
  maskedBankMethods: MaskedBankMethod[];
  customWithdrawStartHour?: number | null;
  customWithdrawEndHour?: number | null;
  customWithdrawNote?: string;
}

/**
 * Internal persistence record containing bcrypt hashes. Never returned to UI/Admin.
 */
export interface StoredUserRecord extends Omit<UserProfile, 'hasTransactionPassword'> {
  passwordHash: string;
  transactionPinHash?: string;
}

export interface AuthSession {
  userId: string;
  role: UserRole;
  issuedAt: string;
}

export interface VipPlan {
  id: string;
  name: string;
  tierNumber: number;
  price: number;
  dailyIncome: number;
  daysOfIncome: number;
  totalRevenue: number;
  commission: number;
  purchaseRestriction: number;
  purchaseReward: number;
  isActive: boolean;
  accentTone: 'blue' | 'gold' | 'obsidian';
}

export interface PurchasedPlan {
  id: string;
  userId: string;
  planId: string;
  planName: string;
  pricePaid: number;
  dailyIncome: number;
  totalDays: number;
  daysCredited: number;
  totalDemoCredited: number;
  status: 'active' | 'completed';
  purchasedAt: string;
  lastClaimAt?: string | null;
  lastCreditedDemoDay: number;
}

export type LedgerTransactionType =
  | 'recharge_credit'
  | 'withdrawal_debit'
  | 'withdrawal_reversal'
  | 'plan_purchase_debit'
  | 'daily_income_credit'
  | 'gift_code_credit'
  | 'demo_reward_preview_credit'
  | 'admin_adjustment';

export type LedgerStatus = 'posted';

export interface LedgerEntry {
  id: string;
  userId: string;
  type: LedgerTransactionType;
  amount: number;
  description: string;
  referenceId: string;
  timestamp: string;
  status: LedgerStatus;
  actor: string;
  auditReason?: string;
}

export type RequestStatus = 'pending' | 'approved' | 'rejected' | 'completed';

export interface PaymentMethodSetting {
  id: string;
  direction: 'deposit' | 'withdrawal';
  methodName: string;
  accountName: string;
  accountNumber: string;
  instructions?: string;
  isEnabled: boolean;
  updatedAt: string;
}

export interface RechargeRequest {
  id: string;
  userId: string;
  userDisplayName: string;
  userPhone: string;
  amount: number;
  referenceNumber: string;
  paymentMethodId?: string;
  paymentMethodName?: string;
  paymentAccountName?: string;
  paymentAccountNumber?: string;
  attachmentName?: string;
  attachmentUrl?: string;
  status: 'pending' | 'approved' | 'rejected';
  submittedAt: string;
  reviewedAt?: string;
  reviewedBy?: string;
  reviewReason?: string;
}

export interface WithdrawalRequest {
  id: string;
  userId: string;
  userDisplayName: string;
  userPhone: string;
  grossAmount: number;
  feeRate: number;
  feeAmount: number;
  netAmount: number;
  paymentMethodName?: string;
  maskedBankLabel: string;
  registeredAccountHolder?: string;
  registeredAccountMasked?: string;
  status: RequestStatus;
  scheduledProcessAt?: string;
  submittedAt: string;
  reviewedAt?: string;
  reviewedBy?: string;
  reviewReason?: string;
  /** Server boolean indicator only; numeric customer wallet balance is never exposed to Admin. */
  serverBalanceSufficient?: boolean;
}

export interface GiftCode {
  id: string;
  code: string;
  demoAmount: number;
  maxRedemptions: number;
  redeemedCount: number;
  isActive: boolean;
  description: string;
  createdAt: string;
}

export interface GiftCodeRedemption {
  id: string;
  giftCodeId: string;
  code: string;
  userId: string;
  demoAmount: number;
  redeemedAt: string;
}

export interface SupportMessage {
  id: string;
  userId: string;
  userDisplayName: string;
  userPhone: string;
  subject: string;
  message: string;
  attachmentName?: string;
  attachmentUrl?: string;
  status: 'open' | 'read' | 'replied' | 'resolved';
  isReadByAdmin?: boolean;
  submittedAt: string;
  adminReply?: string;
  repliedAt?: string;
  repliedBy?: string;
}

export type NotificationCategory =
  | 'recharge'
  | 'withdrawal'
  | 'purchase'
  | 'reward'
  | 'announcement'
  | 'support';

export interface AppNotification {
  id: string;
  userId: string | 'all';
  category: NotificationCategory;
  title: string;
  body: string;
  imageUrl?: string;
  isRead: boolean;
  createdAt: string;
}

export interface Announcement {
  id: string;
  title: string;
  highlights: string[];
  ctaLabel: string;
  imageUrl?: string;
  targetUserId?: string; // 'all' or specific customer ID
  isActive: boolean;
  createdAt: string;
  createdBy: string;
}

export interface AuditLogEntry {
  id: string;
  actorId: string;
  actorName: string;
  action: string;
  decision: string;
  targetType:
    | 'recharge'
    | 'withdrawal'
    | 'plan'
    | 'gift_code'
    | 'announcement'
    | 'support'
    | 'config'
    | 'payment_settings'
    | 'customer'
    | 'ledger';
  targetId: string;
  reason: string;
  timestamp: string;
  details?: string;
}

export interface DemoConfig {
  minRechargeAmount: number;
  minWithdrawalAmount: number; // 140
  withdrawalFeeRate: number; // 0.15
  withdrawalWindowStartHour: number; // 5 (05:00)
  withdrawalWindowEndHour: number; // 17 (17:00)
  withdrawalDaysLabel: string; // Monday to Sunday
  teamRewardThreshold: number; // 20000
  teamRewardReferenceAmount: number; // 800
  level1Percent: number; // 25
  level2Percent: number; // 3
  level3Percent: number; // 2
  currentDemoDay: number;
  lastTestClockRunAt: string;
}

export interface TeamMemberSummary {
  userId: string;
  displayName: string;
  safeIdentifier: string;
  level: 1 | 2 | 3;
  registeredAt: string;
  status: AccountStatus;
  hasEligibleDemoActivity: boolean;
  demoTopUpTotal: number;
  demoPlanPurchaseTotal: number;
  demoRewardPreview: number;
}

export interface CustomerAdminDetail {
  profile: UserProfile;
  invitedBy: {
    id: string;
    displayName: string;
    username: string;
    invitationCode: string;
  } | null;
  teamMembers: Array<{
    userId: string;
    displayName: string;
    username: string;
    invitationCode: string;
    level: 1 | 2 | 3;
    status: AccountStatus;
    registeredAt: string;
  }>;
  deposits: RechargeRequest[];
  withdrawals: WithdrawalRequest[];
  purchasedPlans: PurchasedPlan[];
  incomeClaimHistory: LedgerEntry[];
  feedbackMessages: SupportMessage[];
  activityTimeline: Array<{
    id: string;
    label: string;
    category: string;
    timestamp: string;
    status: string;
    amount?: number;
  }>;
}

export interface AdminOverviewSummary {
  totalCustomers: number;
  activeCustomers: number;
  pendingDepositsCount: number;
  pendingWithdrawalsCount: number;
  openFeedbackCount: number;
  activePlansCount: number;
  flaggedPlansCount: number;
  currentDemoDay: number;
  recentAuditLogs: AuditLogEntry[];
}
