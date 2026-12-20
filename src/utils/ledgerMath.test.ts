import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildUnifiedTransactionHistory,
  calculateTeamRewardProgress,
  calculateWalletFromLedger,
  calculateWithdrawalBreakdown,
  isWithinWithdrawalWindow,
  validatePlanMath,
} from './ledgerMath';
import type { LedgerEntry, RechargeRequest, TeamMemberSummary, WithdrawalRequest } from '../types';

test('calculateWalletFromLedger derives balance strictly from posted append-only entries', () => {
  const entries: LedgerEntry[] = [
    {
      id: 'L1',
      userId: 'u1',
      type: 'recharge_credit',
      amount: 2000,
      description: 'Approved demo recharge',
      referenceId: 'R1',
      timestamp: '2026-12-19T10:00:00Z',
      status: 'posted',
      actor: 'admin:usr_admin_01',
    },
    {
      id: 'L2',
      userId: 'u1',
      type: 'plan_purchase_debit',
      amount: -800,
      description: 'Royal VIP 1 purchase',
      referenceId: 'P1',
      timestamp: '2026-12-19T10:05:00Z',
      status: 'posted',
      actor: 'user:u1',
    },
    {
      id: 'L3',
      userId: 'u1',
      type: 'daily_income_credit',
      amount: 80,
      description: 'Daily income day 1',
      referenceId: 'P1',
      timestamp: '2026-12-19T10:10:00Z',
      status: 'posted',
      actor: 'system:test-clock',
    },
    {
      id: 'L4',
      userId: 'u1',
      type: 'withdrawal_debit',
      amount: -200,
      description: 'Withdrawal request',
      referenceId: 'W1',
      timestamp: '2026-12-19T10:15:00Z',
      status: 'posted',
      actor: 'user:u1',
    },
  ];

  const withdrawals: WithdrawalRequest[] = [
    {
      id: 'W1',
      userId: 'u1',
      userDisplayName: 'Demo Member',
      userPhone: '+251911000001',
      grossAmount: 200,
      feeRate: 0.15,
      feeAmount: 30,
      netAmount: 170,
      maskedBankLabel: 'Demo Bank ****1234',
      status: 'pending',
      submittedAt: '2026-12-19T10:15:00Z',
    },
  ];

  const summary = calculateWalletFromLedger(entries, 'u1', withdrawals);
  assert.equal(summary.walletBalance, 1080);
  assert.equal(summary.availableBalance, 1080);
  assert.equal(summary.pendingWithdrawalHold, 200);
  assert.equal(summary.totalRecharged, 2000);
  assert.equal(summary.totalPlanPurchases, 800);
  assert.equal(summary.totalDailyIncome, 80);
});

test('calculateWithdrawalBreakdown computes 15% demo fee and net amount accurately', () => {
  const breakdown = calculateWithdrawalBreakdown(1000, 0.15);
  assert.equal(breakdown.grossAmount, 1000);
  assert.equal(breakdown.feeAmount, 150);
  assert.equal(breakdown.netAmount, 850);

  const minBreakdown = calculateWithdrawalBreakdown(140, 0.15);
  assert.equal(minBreakdown.feeAmount, 21);
  assert.equal(minBreakdown.netAmount, 119);
});

test('validatePlanMath confirms Royal VIP 4 at 60,000 ETB and flags arbitrary discrepancies', () => {
  const vip1 = validatePlanMath({
    name: 'Royal VIP 1',
    dailyIncome: 80,
    daysOfIncome: 30,
    totalRevenue: 2400,
  });
  assert.equal(vip1.isConsistent, true);
  assert.equal(vip1.discrepancyNote, null);

  const vip4 = validatePlanMath({
    name: 'Royal VIP 4',
    dailyIncome: 1000,
    daysOfIncome: 60,
    totalRevenue: 60000,
  });
  assert.equal(vip4.isConsistent, true);
  assert.equal(vip4.expectedTotalRevenue, 60000);
  assert.equal(vip4.suppliedTotalRevenue, 60000);
  assert.equal(vip4.discrepancyNote, null);

  const customMismatch = validatePlanMath({
    name: 'Custom Plan',
    dailyIncome: 50,
    daysOfIncome: 10,
    totalRevenue: 900,
  });
  assert.equal(customMismatch.isConsistent, false);
  assert.ok(customMismatch.discrepancyNote?.includes('Custom Plan'));
});

test('isWithinWithdrawalWindow respects authoritative 05:00-17:00 schedule', () => {
  const config = { withdrawalWindowStartHour: 5, withdrawalWindowEndHour: 17 };
  assert.equal(isWithinWithdrawalWindow(new Date('2026-12-19T05:00:00'), config), true);
  assert.equal(isWithinWithdrawalWindow(new Date('2026-12-19T12:30:00'), config), true);
  assert.equal(isWithinWithdrawalWindow(new Date('2026-12-19T17:00:00'), config), true);
  assert.equal(isWithinWithdrawalWindow(new Date('2026-12-19T17:01:00'), config), false);
  assert.equal(isWithinWithdrawalWindow(new Date('2026-12-19T04:59:00'), config), false);
});

test('calculateTeamRewardProgress tracks cumulative top-up against Br 20,000 threshold', () => {
  const members: TeamMemberSummary[] = [
    {
      userId: 'm1',
      displayName: 'Member 1',
      safeIdentifier: 'ID-1001',
      level: 1,
      registeredAt: '2026-12-01T00:00:00Z',
      status: 'active',
      hasEligibleDemoActivity: true,
      demoTopUpTotal: 12000,
      demoPlanPurchaseTotal: 5000,
      demoRewardPreview: 1250,
    },
    {
      userId: 'm2',
      displayName: 'Member 2',
      safeIdentifier: 'ID-1002',
      level: 2,
      registeredAt: '2026-12-02T00:00:00Z',
      status: 'active',
      hasEligibleDemoActivity: true,
      demoTopUpTotal: 8000,
      demoPlanPurchaseTotal: 1600,
      demoRewardPreview: 48,
    },
  ];
  const progress = calculateTeamRewardProgress(members, 20000, 800);
  assert.equal(progress.cumulativeTopUp, 20000);
  assert.equal(progress.progressPercent, 100);
  assert.equal(progress.isEligibleDemo, true);
  assert.equal(progress.remainingToThreshold, 0);
});

test('buildUnifiedTransactionHistory combines ledger entries and pending/rejected recharges with categories', () => {
  const ledger: LedgerEntry[] = [
    {
      id: 'TXN-1',
      userId: 'u1',
      type: 'recharge_credit',
      amount: 1000,
      description: 'Approved recharge',
      referenceId: 'RCH-1',
      timestamp: '2026-12-19T09:00:00Z',
      status: 'posted',
      actor: 'admin:usr_admin_01',
    },
    {
      id: 'TXN-2',
      userId: 'u1',
      type: 'withdrawal_debit',
      amount: -200,
      description: 'Withdrawal',
      referenceId: 'WDR-1',
      timestamp: '2026-12-19T11:00:00Z',
      status: 'posted',
      actor: 'user:u1',
    },
    {
      id: 'TXN-3',
      userId: 'u1',
      type: 'gift_code_credit',
      amount: 50,
      description: 'Gift reward',
      referenceId: 'GCR-1',
      timestamp: '2026-12-19T10:00:00Z',
      status: 'posted',
      actor: 'user:u1',
    },
  ];
  const recharges: RechargeRequest[] = [
    {
      id: 'RCH-1',
      userId: 'u1',
      userDisplayName: 'Member',
      userPhone: '+251911000001',
      amount: 1000,
      referenceNumber: 'REF-1',
      status: 'approved',
      submittedAt: '2026-12-19T08:50:00Z',
    },
    {
      id: 'RCH-2',
      userId: 'u1',
      userDisplayName: 'Member',
      userPhone: '+251911000001',
      amount: 500,
      referenceNumber: 'REF-2',
      status: 'pending',
      submittedAt: '2026-12-19T12:00:00Z',
    },
  ];
  const withdrawals: WithdrawalRequest[] = [
    {
      id: 'WDR-1',
      userId: 'u1',
      userDisplayName: 'Member',
      userPhone: '+251911000001',
      grossAmount: 200,
      feeRate: 0.15,
      feeAmount: 30,
      netAmount: 170,
      maskedBankLabel: 'Demo Bank ****1234',
      status: 'pending',
      submittedAt: '2026-12-19T11:00:00Z',
    },
  ];

  const unified = buildUnifiedTransactionHistory(ledger, recharges, withdrawals, 'u1');
  assert.equal(unified.length, 4);
  assert.equal(unified[0].id, 'RCH-2');
  assert.equal(unified[0].category, 'recharge');
  assert.equal(unified[0].status, 'pending');
  assert.equal(unified[1].id, 'TXN-2');
  assert.equal(unified[1].category, 'withdrawal');
  assert.equal(unified[1].status, 'pending');
  assert.equal(unified[2].category, 'other');
});

