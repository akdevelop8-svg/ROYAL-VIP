import type {
  DemoConfig,
  LedgerEntry,
  RechargeRequest,
  TeamMemberSummary,
  VipPlan,
  WithdrawalRequest,
} from '../types';

export interface WalletBalanceSummary {
  walletBalance: number;
  availableBalance: number;
  pendingWithdrawalHold: number;
  totalRecharged: number;
  totalWithdrawnNet: number;
  totalDailyIncome: number;
  totalDemoRewards: number;
  totalPlanPurchases: number;
}

export function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/**
 * Computes all displayed wallet balances purely from the append-only ledger
 * and current withdrawal workflow status.
 * Never allows direct balance overrides.
 */
export function calculateWalletFromLedger(
  entries: LedgerEntry[],
  userId: string,
  withdrawalRequests: WithdrawalRequest[] = []
): WalletBalanceSummary {
  const userEntries = entries.filter((entry) => entry.userId === userId && entry.status === 'posted');

  let walletBalance = 0;
  let totalRecharged = 0;
  let totalDailyIncome = 0;
  let totalDemoRewards = 0;
  let totalPlanPurchases = 0;

  for (const entry of userEntries) {
    walletBalance = roundCurrency(walletBalance + entry.amount);
    if (entry.type === 'recharge_credit') {
      totalRecharged = roundCurrency(totalRecharged + entry.amount);
    } else if (entry.type === 'daily_income_credit') {
      totalDailyIncome = roundCurrency(totalDailyIncome + entry.amount);
    } else if (entry.type === 'gift_code_credit' || entry.type === 'demo_reward_preview_credit') {
      totalDemoRewards = roundCurrency(totalDemoRewards + entry.amount);
    } else if (entry.type === 'plan_purchase_debit') {
      totalPlanPurchases = roundCurrency(totalPlanPurchases + Math.abs(entry.amount));
    }
  }

  const userWithdrawals = withdrawalRequests.filter((w) => w.userId === userId);
  const pendingWithdrawalHold = roundCurrency(
    userWithdrawals
      .filter((w) => w.status === 'pending' || w.status === 'approved')
      .reduce((sum, w) => sum + w.grossAmount, 0)
  );
  const totalWithdrawnNet = roundCurrency(
    userWithdrawals
      .filter((w) => w.status === 'completed')
      .reduce((sum, w) => sum + w.netAmount, 0)
  );

  // Since withdrawal_debit is appended immediately when requested (and reversed if rejected),
  // walletBalance already reflects debited funds. Available balance equals walletBalance floored at 0.
  const availableBalance = Math.max(0, walletBalance);

  return {
    walletBalance,
    availableBalance,
    pendingWithdrawalHold,
    totalRecharged,
    totalWithdrawnNet,
    totalDailyIncome,
    totalDemoRewards,
    totalPlanPurchases,
  };
}

export interface WithdrawalCalculation {
  grossAmount: number;
  feeRate: number;
  feeAmount: number;
  netAmount: number;
}

export function calculateWithdrawalBreakdown(
  grossAmount: number,
  feeRate: number = 0.15
): WithdrawalCalculation {
  if (!Number.isFinite(grossAmount) || grossAmount <= 0) {
    return { grossAmount: 0, feeRate, feeAmount: 0, netAmount: 0 };
  }
  const safeGross = roundCurrency(grossAmount);
  const feeAmount = roundCurrency(safeGross * feeRate);
  const netAmount = roundCurrency(safeGross - feeAmount);
  return {
    grossAmount: safeGross,
    feeRate,
    feeAmount,
    netAmount,
  };
}

export interface PlanMathValidation {
  isConsistent: boolean;
  expectedTotalRevenue: number;
  suppliedTotalRevenue: number;
  discrepancyNote: string | null;
}

/**
 * Validates whether Daily Income * Days of Income equals Total Revenue.
 * Used to flag Royal VIP 4 (100 * 60 = 6,000 vs supplied 60,000) without silently altering it.
 */
export function validatePlanMath(plan: Pick<VipPlan, 'name' | 'dailyIncome' | 'daysOfIncome' | 'totalRevenue'>): PlanMathValidation {
  const expectedTotalRevenue = roundCurrency(plan.dailyIncome * plan.daysOfIncome);
  const suppliedTotalRevenue = roundCurrency(plan.totalRevenue);
  const isConsistent = expectedTotalRevenue === suppliedTotalRevenue;

  return {
    isConsistent,
    expectedTotalRevenue,
    suppliedTotalRevenue,
    discrepancyNote: isConsistent
      ? null
      : `${plan.name} supplied total revenue (${suppliedTotalRevenue.toLocaleString()} Br) differs from Daily Income × Days (${plan.dailyIncome.toLocaleString()} × ${plan.daysOfIncome} = ${expectedTotalRevenue.toLocaleString()} Br). Preserved as supplied reference; daily credits use Daily Income only.`,
  };
}

export function isWithinWithdrawalWindow(
  date: Date,
  config: Pick<DemoConfig, 'withdrawalWindowStartHour' | 'withdrawalWindowEndHour'>
): boolean {
  const hour = date.getHours();
  const minute = date.getMinutes();
  const minutesOfDay = hour * 60 + minute;
  const startMinutes = config.withdrawalWindowStartHour * 60;
  const endMinutes = config.withdrawalWindowEndHour * 60;
  return minutesOfDay >= startMinutes && minutesOfDay <= endMinutes;
}

export interface TeamRewardProgress {
  cumulativeTopUp: number;
  thresholdAmount: number;
  referenceRewardAmount: number;
  progressPercent: number;
  isEligibleDemo: boolean;
  remainingToThreshold: number;
}

export type TransactionCategoryFilter = 'all' | 'recharge' | 'withdrawal' | 'other';

export interface UnifiedTransactionRecord {
  id: string;
  userId: string;
  category: Exclude<TransactionCategoryFilter, 'all'>;
  typeLabel: string;
  amount: number;
  timestamp: string;
  status: string;
  reference: string;
  description: string;
}

export function buildUnifiedTransactionHistory(
  ledger: LedgerEntry[],
  recharges: RechargeRequest[],
  withdrawals: WithdrawalRequest[],
  userId?: string
): UnifiedTransactionRecord[] {
  const records: UnifiedTransactionRecord[] = [];
  const withdrawalById = new Map<string, WithdrawalRequest>();
  for (const w of withdrawals) {
    withdrawalById.set(w.id, w);
  }

  const scopedLedger = userId ? ledger.filter((e) => e.userId === userId) : ledger;
  for (const entry of scopedLedger) {
    let category: Exclude<TransactionCategoryFilter, 'all'> = 'other';
    let typeLabel = 'Demo Adjustment';

    if (entry.type === 'recharge_credit') {
      category = 'recharge';
      typeLabel = 'Recharge';
    } else if (entry.type === 'withdrawal_debit') {
      category = 'withdrawal';
      typeLabel = 'Withdrawal';
    } else if (entry.type === 'withdrawal_reversal') {
      category = 'withdrawal';
      typeLabel = 'Withdrawal Reversal';
    } else if (entry.type === 'plan_purchase_debit') {
      category = 'other';
      typeLabel = 'Demo Purchase';
    } else if (entry.type === 'daily_income_credit') {
      category = 'other';
      typeLabel = 'Daily Income';
    } else if (entry.type === 'gift_code_credit' || entry.type === 'demo_reward_preview_credit') {
      category = 'other';
      typeLabel = 'Demo Reward';
    } else if (entry.type === 'admin_adjustment') {
      category = 'other';
      typeLabel = 'Demo Adjustment';
    }

    const linkedWithdrawal =
      entry.type === 'withdrawal_debit' ? withdrawalById.get(entry.referenceId) : undefined;

    records.push({
      id: entry.id,
      userId: entry.userId,
      category,
      typeLabel,
      amount: entry.amount,
      timestamp: entry.timestamp,
      status: linkedWithdrawal ? linkedWithdrawal.status : entry.status,
      reference: entry.referenceId,
      description: entry.description,
    });
  }

  // Include pending and rejected recharge requests that do not yet/never appear in posted ledger
  const scopedRecharges = userId ? recharges.filter((r) => r.userId === userId) : recharges;
  for (const req of scopedRecharges) {
    if (req.status === 'pending' || req.status === 'rejected') {
      records.push({
        id: req.id,
        userId: req.userId,
        category: 'recharge',
        typeLabel: 'Recharge',
        amount: req.amount,
        timestamp: req.submittedAt,
        status: req.status,
        reference: req.referenceNumber,
        description: req.reviewReason || 'Simulated recharge request',
      });
    }
  }

  return records.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
}

export function calculateTeamRewardProgress(
  members: TeamMemberSummary[],
  thresholdAmount: number = 20000,
  referenceRewardAmount: number = 800
): TeamRewardProgress {
  const cumulativeTopUp = roundCurrency(
    members.reduce((sum, member) => sum + member.demoTopUpTotal, 0)
  );
  const progressPercent = Math.min(
    100,
    Math.round((cumulativeTopUp / Math.max(1, thresholdAmount)) * 100)
  );
  const isEligibleDemo = cumulativeTopUp >= thresholdAmount;
  const remainingToThreshold = Math.max(0, roundCurrency(thresholdAmount - cumulativeTopUp));

  return {
    cumulativeTopUp,
    thresholdAmount,
    referenceRewardAmount,
    progressPercent,
    isEligibleDemo,
    remainingToThreshold,
  };
}
