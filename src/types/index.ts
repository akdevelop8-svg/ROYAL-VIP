export type UserRole = 'customer' | 'admin';

export type AccountStatus = 'active' | 'restricted';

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
 * Password and transaction password hashes are never exposed to React components or admin views.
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
  maskedBankMethods: MaskedBankMethod[];
}

/**
 * Internal persistence record containing password hashes. Never returned directly to UI/Admin.
 */
export interface StoredUserRecord extends Omit<UserProfile, 'hasTransactionPassword'> {
  passwordHash: string; // SHA-256 salted digest, never plaintext
  transactionPinHash?: string; // separate from login password
}

export interface AuthSession {
  userId: string;
  role: UserRole;
  issuedAt: string;
}

export interface VipPlan {
  id: string;
  name: string; // Royal VIP 1 ... Royal VIP 10
  tierNumber: number;
  price: number;
  dailyIncome: number;
  daysOfIncome: number;
  totalRevenue: number; // exact supplied figure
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
  id: string; // Unique transaction ID
  userId: string;
  type: LedgerTransactionType;
  amount: number; // positive for credit, negative for debit
  description: string;
  referenceId: string;
  timestamp: string;
  status: LedgerStatus;
  actor: string; // e.g., 'system:test-clock', 'admin:royal_admin', 'user:100001'
  auditReason?: string;
}

export type RequestStatus = 'pending' | 'approved' | 'rejected' | 'completed';

export interface RechargeRequest {
  id: string;
  userId: string;
  userDisplayName: string;
  userPhone: string;
  amount: number;
  referenceNumber: string;
  attachmentName?: string;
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
  feeRate: number; // 0.15
  feeAmount: number;
  netAmount: number;
  maskedBankLabel: string;
  status: RequestStatus;
  submittedAt: string;
  reviewedAt?: string;
  reviewedBy?: string;
  reviewReason?: string;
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
  status: 'open' | 'replied' | 'resolved';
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
  isRead: boolean;
  createdAt: string;
}

export interface Announcement {
  id: string;
  title: string;
  highlights: string[];
  ctaLabel: string;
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
  targetType: 'recharge' | 'withdrawal' | 'plan' | 'gift_code' | 'announcement' | 'support' | 'config' | 'ledger';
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
  currentDemoDay: number; // synthetic test clock day index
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

export interface DemoDatabase {
  users: StoredUserRecord[];
  plans: VipPlan[];
  purchasedPlans: PurchasedPlan[];
  ledger: LedgerEntry[];
  rechargeRequests: RechargeRequest[];
  withdrawalRequests: WithdrawalRequest[];
  giftCodes: GiftCode[];
  giftCodeRedemptions: GiftCodeRedemption[];
  supportMessages: SupportMessage[];
  notifications: AppNotification[];
  announcements: Announcement[];
  auditLogs: AuditLogEntry[];
  config: DemoConfig;
}
