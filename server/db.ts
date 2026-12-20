import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import bcrypt from 'bcryptjs';
import type {
  AccountStatus,
  Announcement,
  AppNotification,
  AuditLogEntry,
  DemoConfig,
  GiftCode,
  GiftCodeRedemption,
  LedgerEntry,
  MaskedBankMethod,
  PaymentMethodSetting,
  PurchasedPlan,
  RechargeRequest,
  SupportMessage,
  UserProfile,
  VipPlan,
  WithdrawalRequest,
} from '../src/types/index.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });

const DB_PATH = path.join(DATA_DIR, 'royal.db');
export const db = new DatabaseSync(DB_PATH);

db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');


function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function generateServerId(prefix: string): string {
  const rnd = Math.random().toString(36).slice(2, 7).toUpperCase();
  const stamp = Date.now().toString(36).slice(-4).toUpperCase();
  return `${prefix}-${stamp}${rnd}`;
}

export function maskPhoneNumberServer(fullPhone: string): string {
  const digits = fullPhone.replace(/\D/g, '');
  if (digits.length < 6) return '***';
  return `${fullPhone.slice(0, 6)}****${digits.slice(-2)}`;
}

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    role TEXT NOT NULL CHECK(role IN ('customer', 'admin')),
    display_name TEXT NOT NULL,
    username TEXT UNIQUE,
    country_code TEXT NOT NULL,
    phone_number TEXT NOT NULL,
    full_phone TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    transaction_pin_hash TEXT,
    invitation_code TEXT NOT NULL UNIQUE,
    referred_by_code TEXT,
    status TEXT NOT NULL DEFAULT 'active',
    masked_bank_methods_json TEXT NOT NULL DEFAULT '[]',
    custom_withdraw_start_hour INTEGER,
    custom_withdraw_end_hour INTEGER,
    custom_withdraw_note TEXT,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS admin_meta (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS vip_plans (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    tier_number INTEGER NOT NULL,
    price REAL NOT NULL,
    daily_income REAL NOT NULL,
    days_of_income INTEGER NOT NULL,
    total_revenue REAL NOT NULL,
    commission REAL NOT NULL,
    purchase_restriction INTEGER NOT NULL,
    purchase_reward REAL NOT NULL,
    is_active INTEGER NOT NULL DEFAULT 1,
    accent_tone TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS purchased_plans (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    plan_id TEXT NOT NULL,
    plan_name TEXT NOT NULL,
    price_paid REAL NOT NULL,
    daily_income REAL NOT NULL,
    total_days INTEGER NOT NULL,
    days_credited INTEGER NOT NULL DEFAULT 0,
    total_demo_credited REAL NOT NULL DEFAULT 0,
    status TEXT NOT NULL,
    purchased_at TEXT NOT NULL,
    last_credited_demo_day INTEGER NOT NULL DEFAULT 0,
    last_claim_at TEXT
  );

  CREATE TABLE IF NOT EXISTS ledger_entries (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    type TEXT NOT NULL,
    amount REAL NOT NULL,
    description TEXT NOT NULL,
    reference_id TEXT NOT NULL,
    timestamp TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'posted',
    actor TEXT NOT NULL,
    audit_reason TEXT
  );

  CREATE UNIQUE INDEX IF NOT EXISTS idx_ledger_unique_recharge_credit
    ON ledger_entries(type, reference_id)
    WHERE type IN ('recharge_credit', 'withdrawal_reversal');

  CREATE TABLE IF NOT EXISTS recharge_requests (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    user_display_name TEXT NOT NULL,
    user_phone TEXT NOT NULL,
    amount REAL NOT NULL,
    reference_number TEXT NOT NULL,
    payment_method_id TEXT,
    payment_method_name TEXT,
    payment_account_name TEXT,
    payment_account_number TEXT,
    attachment_name TEXT,
    attachment_url TEXT,
    status TEXT NOT NULL,
    submitted_at TEXT NOT NULL,
    reviewed_at TEXT,
    reviewed_by TEXT,
    review_reason TEXT
  );

  CREATE TABLE IF NOT EXISTS withdrawal_requests (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    user_display_name TEXT NOT NULL,
    user_phone TEXT NOT NULL,
    gross_amount REAL NOT NULL,
    fee_rate REAL NOT NULL,
    fee_amount REAL NOT NULL,
    net_amount REAL NOT NULL,
    payment_method_name TEXT,
    masked_bank_label TEXT NOT NULL,
    registered_account_holder TEXT,
    registered_account_masked TEXT,
    status TEXT NOT NULL,
    scheduled_process_at TEXT,
    submitted_at TEXT NOT NULL,
    reviewed_at TEXT,
    reviewed_by TEXT,
    review_reason TEXT
  );

  CREATE TABLE IF NOT EXISTS gift_codes (
    id TEXT PRIMARY KEY,
    code TEXT NOT NULL UNIQUE,
    demo_amount REAL NOT NULL,
    max_redemptions INTEGER NOT NULL,
    redeemed_count INTEGER NOT NULL DEFAULT 0,
    is_active INTEGER NOT NULL DEFAULT 1,
    description TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS gift_code_redemptions (
    id TEXT PRIMARY KEY,
    gift_code_id TEXT NOT NULL,
    code TEXT NOT NULL,
    user_id TEXT NOT NULL,
    demo_amount REAL NOT NULL,
    redeemed_at TEXT NOT NULL,
    UNIQUE(gift_code_id, user_id)
  );

  CREATE TABLE IF NOT EXISTS support_messages (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    user_display_name TEXT NOT NULL,
    user_phone TEXT NOT NULL,
    subject TEXT NOT NULL,
    message TEXT NOT NULL,
    attachment_name TEXT,
    attachment_url TEXT,
    status TEXT NOT NULL DEFAULT 'open',
    is_read_by_admin INTEGER NOT NULL DEFAULT 0,
    submitted_at TEXT NOT NULL,
    admin_reply TEXT,
    replied_at TEXT,
    replied_by TEXT
  );

  CREATE TABLE IF NOT EXISTS notifications (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    category TEXT NOT NULL,
    title TEXT NOT NULL,
    body TEXT NOT NULL,
    image_url TEXT,
    is_read INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS announcements (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    highlights_json TEXT NOT NULL,
    cta_label TEXT NOT NULL,
    image_url TEXT,
    target_user_id TEXT NOT NULL DEFAULT 'all',
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    created_by TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS payment_settings (
    id TEXT PRIMARY KEY,
    direction TEXT NOT NULL CHECK(direction IN ('deposit', 'withdrawal')),
    method_name TEXT NOT NULL,
    account_name TEXT NOT NULL,
    account_number TEXT NOT NULL,
    instructions TEXT,
    is_enabled INTEGER NOT NULL DEFAULT 1,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS audit_logs (
    id TEXT PRIMARY KEY,
    actor_id TEXT NOT NULL,
    actor_name TEXT NOT NULL,
    action TEXT NOT NULL,
    decision TEXT NOT NULL,
    target_type TEXT NOT NULL,
    target_id TEXT NOT NULL,
    reason TEXT NOT NULL,
    timestamp TEXT NOT NULL,
    details TEXT
  );

  CREATE TABLE IF NOT EXISTS app_config (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
`);
// Backward-compatible local DEMO database migration.
const purchasedPlanColumns = db.prepare('PRAGMA table_info(purchased_plans)').all() as Array<{ name: string }>;
if (!purchasedPlanColumns.some((column) => column.name === 'last_claim_at')) {
  db.exec('ALTER TABLE purchased_plans ADD COLUMN last_claim_at TEXT');
}

const DEFAULT_CONFIG: DemoConfig = {
  minRechargeAmount: 800,
  minWithdrawalAmount: 140,
  withdrawalFeeRate: 0.15,
  withdrawalWindowStartHour: 5,
  withdrawalWindowEndHour: 17,
  withdrawalDaysLabel: 'Monday to Sunday',
  teamRewardThreshold: 20000,
  teamRewardReferenceAmount: 800,
  level1Percent: 25,
  level2Percent: 3,
  level3Percent: 2,
  currentDemoDay: 2,
  lastTestClockRunAt: '2026-12-19T00:00:00.000Z',
};

const SEED_VIP_PLANS: VipPlan[] = [
  { id: 'vip-1', name: 'Royal VIP 1', tierNumber: 1, price: 800, dailyIncome: 80, daysOfIncome: 30, totalRevenue: 2400, commission: 195, purchaseRestriction: 3, purchaseReward: 60, isActive: true, accentTone: 'blue' },
  { id: 'vip-2', name: 'Royal VIP 2', tierNumber: 2, price: 1600, dailyIncome: 160, daysOfIncome: 40, totalRevenue: 6400, commission: 495, purchaseRestriction: 3, purchaseReward: 110, isActive: true, accentTone: 'blue' },
  { id: 'vip-3', name: 'Royal VIP 3', tierNumber: 3, price: 5000, dailyIncome: 500, daysOfIncome: 50, totalRevenue: 25000, commission: 1245, purchaseRestriction: 3, purchaseReward: 180, isActive: true, accentTone: 'blue' },
  { id: 'vip-4', name: 'Royal VIP 4', tierNumber: 4, price: 1000, dailyIncome: 1000, daysOfIncome: 60, totalRevenue: 60000, commission: 2245, purchaseRestriction: 3, purchaseReward: 380, isActive: true, accentTone: 'gold' },
  { id: 'vip-5', name: 'Royal VIP 5', tierNumber: 5, price: 15000, dailyIncome: 1500, daysOfIncome: 70, totalRevenue: 105000, commission: 4720, purchaseRestriction: 3, purchaseReward: 880, isActive: true, accentTone: 'gold' },
  { id: 'vip-6', name: 'Royal VIP 6', tierNumber: 6, price: 25000, dailyIncome: 2500, daysOfIncome: 80, totalRevenue: 200000, commission: 7220, purchaseRestriction: 3, purchaseReward: 1680, isActive: true, accentTone: 'gold' },
  { id: 'vip-7', name: 'Royal VIP 7', tierNumber: 7, price: 30000, dailyIncome: 3000, daysOfIncome: 90, totalRevenue: 270000, commission: 12220, purchaseRestriction: 3, purchaseReward: 2680, isActive: true, accentTone: 'obsidian' },
  { id: 'vip-8', name: 'Royal VIP 8', tierNumber: 8, price: 50000, dailyIncome: 5000, daysOfIncome: 100, totalRevenue: 500000, commission: 17220, purchaseRestriction: 3, purchaseReward: 4880, isActive: true, accentTone: 'obsidian' },
  { id: 'vip-9', name: 'Royal VIP 9', tierNumber: 9, price: 100000, dailyIncome: 10000, daysOfIncome: 110, totalRevenue: 1100000, commission: 22220, purchaseRestriction: 3, purchaseReward: 6880, isActive: true, accentTone: 'obsidian' },
  { id: 'vip-10', name: 'Royal VIP 10', tierNumber: 10, price: 100000, dailyIncome: 10000, daysOfIncome: 120, totalRevenue: 1200000, commission: 24700, purchaseRestriction: 3, purchaseReward: 8800, isActive: true, accentTone: 'obsidian' },
];

export function seedInitialDataIfEmpty(): void {
  const planCountRow = db.prepare('SELECT COUNT(*) as cnt FROM vip_plans').get() as { cnt: number };
  if (planCountRow.cnt === 0) {
    const insertPlan = db.prepare(
      `INSERT INTO vip_plans (id, name, tier_number, price, daily_income, days_of_income, total_revenue, commission, purchase_restriction, purchase_reward, is_active, accent_tone)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    for (const p of SEED_VIP_PLANS) {
      insertPlan.run(
        p.id,
        p.name,
        p.tierNumber,
        p.price,
        p.dailyIncome,
        p.daysOfIncome,
        p.totalRevenue,
        p.commission,
        p.purchaseRestriction,
        p.purchaseReward,
        p.isActive ? 1 : 0,
        p.accentTone
      );
    }
  } else {
    db.prepare(
      "UPDATE vip_plans SET daily_income = 1000, total_revenue = 60000 WHERE id = 'vip-4' AND daily_income = 100"
    ).run();
  }

  const cfgRow = db.prepare('SELECT COUNT(*) as cnt FROM app_config').get() as { cnt: number };
  if (cfgRow.cnt === 0) {
    db.prepare('INSERT INTO app_config (key, value) VALUES (?, ?)').run(
      'main',
      JSON.stringify(DEFAULT_CONFIG)
    );
  }

  const paymentRow = db.prepare('SELECT COUNT(*) as cnt FROM payment_settings').get() as { cnt: number };
  if (paymentRow.cnt === 0) {
    const insertPay = db.prepare(
      `INSERT INTO payment_settings (id, direction, method_name, account_name, account_number, instructions, is_enabled, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const now = '2026-12-06T08:00:00.000Z';
    insertPay.run(
      'PAY-DEP-CBE',
      'deposit',
      'Commercial Bank of Ethiopia (CBE)',
      'ROYAL Holdings Demo',
      '1000482910456',
      'Transfer to the registered CBE deposit account and attach your transaction reference / receipt.',
      1,
      now
    );
    insertPay.run(
      'PAY-WDR-CBE',
      'withdrawal',
      'Commercial Bank of Ethiopia (CBE)',
      'CBE Bank Payout',
      'CBE-ONLY',
      'CBE withdrawal method only. Processed daily 05:00 – 17:00.',
      1,
      now
    );
  }

  const userCountRow = db.prepare('SELECT COUNT(*) as cnt FROM users').get() as { cnt: number };
  if (userCountRow.cnt === 0) {
    // Seed non-admin demo customer accounts with bcrypt hashes (no hardcoded admin password!)
    const demoHash = bcrypt.hashSync('RoyalDemoCustomer2026', 10);
    const demoPinHash = bcrypt.hashSync('1234', 10);

    const insertUser = db.prepare(
      `INSERT INTO users (id, role, display_name, username, country_code, phone_number, full_phone, password_hash, transaction_pin_hash, invitation_code, referred_by_code, status, masked_bank_methods_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    const custBankMethods: MaskedBankMethod[] = [
      {
        id: 'bank_demo_1',
        label: 'Primary CBE Payout',
        bankName: 'Commercial Bank of Ethiopia (CBE)',
        accountHolderName: 'Abebe Tadesse (Demo)',
        maskedAccount: '****-****-4821',
        last4: '4821',
        isDefault: true,
        createdAt: '2026-12-06T10:00:00.000Z',
      },
    ];

    insertUser.run('usr_cust_01', 'customer', 'Abebe Tadesse (Demo)', null, '+251', '911223344', '+251911223344', demoHash, demoPinHash, '100001', '100000', 'active', JSON.stringify(custBankMethods), '2026-12-06T09:15:00.000Z');
    insertUser.run('usr_team_l1_a', 'customer', 'Selamawit Bekele (Demo)', null, '+251', '911550101', '+251911550101', demoHash, demoPinHash, '100002', '100001', 'active', JSON.stringify([{ id: 'bank_l1a', label: 'CBE Payout', bankName: 'Commercial Bank of Ethiopia (CBE)', accountHolderName: 'Selamawit Bekele (Demo)', maskedAccount: '****-****-9012', last4: '9012', isDefault: true, createdAt: '2026-12-08T12:00:00.000Z' }]), '2026-12-08T11:20:00.000Z');
    insertUser.run('usr_team_l1_b', 'customer', 'Dawit Mekonnen (Demo)', null, '+251', '911550102', '+251911550102', demoHash, null, '100003', '100001', 'active', '[]', '2026-12-09T14:45:00.000Z');
    insertUser.run('usr_team_l2_a', 'customer', 'Tigist Alemu (Demo)', null, '+251', '911550201', '+251911550201', demoHash, null, '100004', '100002', 'active', '[]', '2026-12-11T09:30:00.000Z');
    insertUser.run('usr_team_l2_b', 'customer', 'Yonas Girma (Demo)', null, '+251', '911550202', '+251911550202', demoHash, null, '100005', '100003', 'active', '[]', '2026-12-12T16:10:00.000Z');
    insertUser.run('usr_team_l3_a', 'customer', 'Hanna Tesfaye (Demo)', null, '+251', '911550301', '+251911550301', demoHash, null, '100006', '100004', 'active', '[]', '2026-12-14T13:05:00.000Z');

    const insertPur = db.prepare(
      `INSERT INTO purchased_plans (id, user_id, plan_id, plan_name, price_paid, daily_income, total_days, days_credited, total_demo_credited, status, purchased_at, last_credited_demo_day)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    insertPur.run('PUR-DEMO-101', 'usr_cust_01', 'vip-1', 'Royal VIP 1', 800, 80, 30, 2, 160, 'active', '2026-12-17T10:00:00.000Z', 2);
    insertPur.run('PUR-DEMO-102', 'usr_team_l1_a', 'vip-3', 'Royal VIP 3', 5000, 500, 50, 1, 500, 'active', '2026-12-17T12:00:00.000Z', 2);

    const insertLedger = db.prepare(
      `INSERT INTO ledger_entries (id, user_id, type, amount, description, reference_id, timestamp, status, actor, audit_reason)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    insertLedger.run('TXN-SEED-001', 'usr_cust_01', 'recharge_credit', 3500, 'Approved simulated deposit (DEMO-REF-8801)', 'RCH-SEED-01', '2026-12-17T09:00:00.000Z', 'posted', 'admin:ROYAL', 'Initial demo account seed funding');
    insertLedger.run('TXN-SEED-002', 'usr_cust_01', 'plan_purchase_debit', -800, 'Simulated purchase: Royal VIP 1', 'PUR-DEMO-101', '2026-12-17T10:00:00.000Z', 'posted', 'user:usr_cust_01', null);
    insertLedger.run('TXN-SEED-003', 'usr_cust_01', 'daily_income_credit', 80, 'Demo Day 1 daily figure — Royal VIP 1', 'PUR-DEMO-101', '2026-12-18T00:00:00.000Z', 'posted', 'system:test-clock', null);
    insertLedger.run('TXN-SEED-004', 'usr_cust_01', 'daily_income_credit', 80, 'Demo Day 2 daily figure — Royal VIP 1', 'PUR-DEMO-101', '2026-12-19T00:00:00.000Z', 'posted', 'system:test-clock', null);
    insertLedger.run('TXN-SEED-005', 'usr_cust_01', 'withdrawal_debit', -200, 'Demo withdrawal request (15% demo fee applied)', 'WDR-SEED-01', '2026-12-19T11:30:00.000Z', 'posted', 'user:usr_cust_01', null);
    insertLedger.run('TXN-SEED-T1', 'usr_team_l1_a', 'recharge_credit', 8500, 'Approved simulated deposit (DEMO-L1A)', 'RCH-T1', '2026-12-10T10:00:00.000Z', 'posted', 'admin:ROYAL', null);
    insertLedger.run('TXN-SEED-T2', 'usr_team_l1_b', 'recharge_credit', 3200, 'Approved simulated deposit (DEMO-L1B)', 'RCH-T2', '2026-12-11T10:00:00.000Z', 'posted', 'admin:ROYAL', null);
    insertLedger.run('TXN-SEED-T3', 'usr_team_l2_a', 'recharge_credit', 2500, 'Approved simulated deposit (DEMO-L2A)', 'RCH-T3', '2026-12-12T10:00:00.000Z', 'posted', 'admin:ROYAL', null);
    insertLedger.run('TXN-SEED-T4', 'usr_team_l3_a', 'recharge_credit', 1600, 'Approved simulated deposit (DEMO-L3A)', 'RCH-T4', '2026-12-15T10:00:00.000Z', 'posted', 'admin:ROYAL', null);

    const insertRch = db.prepare(
      `INSERT INTO recharge_requests (id, user_id, user_display_name, user_phone, amount, reference_number, payment_method_id, payment_method_name, payment_account_name, payment_account_number, attachment_name, attachment_url, status, submitted_at, reviewed_at, reviewed_by, review_reason)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    insertRch.run('RCH-SEED-01', 'usr_cust_01', 'Abebe Tadesse (Demo)', '+251911223344', 3500, 'DEMO-REF-8801', 'PAY-DEP-CBE', 'Commercial Bank of Ethiopia (CBE)', 'ROYAL Holdings Demo', '1000482910456', 'demo_receipt_8801.png', null, 'approved', '2026-12-17T08:45:00.000Z', '2026-12-17T09:00:00.000Z', 'ROYAL', 'Initial demo account seed funding');
    insertRch.run('RCH-SEED-02', 'usr_team_l1_b', 'Dawit Mekonnen (Demo)', '+251911550102', 1600, 'DEMO-REF-9420', 'PAY-DEP-CBE', 'Commercial Bank of Ethiopia (CBE)', 'ROYAL Holdings Demo', '1000482910456', null, null, 'pending', '2026-12-19T14:20:00.000Z', null, null, null);

    const insertWdr = db.prepare(
      `INSERT INTO withdrawal_requests (id, user_id, user_display_name, user_phone, gross_amount, fee_rate, fee_amount, net_amount, payment_method_name, masked_bank_label, registered_account_holder, registered_account_masked, status, scheduled_process_at, submitted_at, reviewed_at, reviewed_by, review_reason)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    insertWdr.run('WDR-SEED-01', 'usr_cust_01', 'Abebe Tadesse (Demo)', '+251911223344', 200, 0.15, 30, 170, 'Commercial Bank of Ethiopia (CBE)', 'Commercial Bank of Ethiopia (CBE) (****-****-4821)', 'Abebe Tadesse (Demo)', '****-****-4821', 'completed', '2026-12-19 11:45', '2026-12-19T11:30:00.000Z', '2026-12-19T11:45:00.000Z', 'ROYAL', 'Simulated payout verification completed');
    insertWdr.run('WDR-SEED-02', 'usr_team_l1_a', 'Selamawit Bekele (Demo)', '+251911550101', 500, 0.15, 75, 425, 'Commercial Bank of Ethiopia (CBE)', 'Commercial Bank of Ethiopia (CBE) (****-****-9012)', 'Selamawit Bekele (Demo)', '****-****-9012', 'pending', null, '2026-12-19T15:10:00.000Z', null, null, null);

    const insertGift = db.prepare(
      `INSERT INTO gift_codes (id, code, demo_amount, max_redemptions, redeemed_count, is_active, description, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    );
    insertGift.run('GC-01', 'ROYALDEMO50', 50, 100, 1, 1, 'Welcome synthetic gift code for ROYAL demo testing', '2026-12-06T08:00:00.000Z');
    insertGift.run('GC-02', 'CROWN120', 120, 50, 0, 1, 'VIP test bonus code (synthetic demo credits only)', '2026-12-10T08:00:00.000Z');

    db.prepare(
      `INSERT INTO support_messages (id, user_id, user_display_name, user_phone, subject, message, status, is_read_by_admin, submitted_at, admin_reply, replied_at, replied_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run('SUP-SEED-01', 'usr_cust_01', 'Abebe Tadesse (Demo)', '+251911223344', 'Question on Demo Settlement Clock', 'How can I preview daily income figures in the demo environment without waiting until midnight?', 'replied', 1, '2026-12-18T10:15:00.000Z', 'Use the "Run Next Demo Day" control on the Income page to advance the synthetic test clock.', '2026-12-18T10:30:00.000Z', 'ROYAL');
    db.prepare(
      `INSERT INTO support_messages (id, user_id, user_display_name, user_phone, subject, message, status, is_read_by_admin, submitted_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run('SUP-SEED-02', 'usr_team_l1_b', 'Dawit Mekonnen (Demo)', '+251911550102', 'Pending CBE Deposit Verification', 'I uploaded my CBE deposit reference DEMO-REF-9420. Please confirm when reviewed.', 'open', 0, '2026-12-19T14:25:00.000Z');

    const insertNotif = db.prepare(
      `INSERT INTO notifications (id, user_id, category, title, body, is_read, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    );
    insertNotif.run('NTF-SEED-01', 'usr_cust_01', 'announcement', 'Welcome to ROYAL Demo Environment', 'All balances, VIP plans, deposits, and withdrawals in this workspace are synthetic demo figures.', 0, '2026-12-19T08:00:00.000Z');
    insertNotif.run('NTF-SEED-02', 'usr_cust_01', 'withdrawal', 'Demo Withdrawal WDR-SEED-01 Completed', 'Your simulated withdrawal of Br 200 (net demo Br 170 after 15% demo fee) has been marked completed.', 0, '2026-12-19T11:45:00.000Z');

    db.prepare(
      `INSERT INTO announcements (id, title, highlights_json, cta_label, target_user_id, is_active, created_at, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      'ANN-01',
      'ROYAL VIP Membership — Official Demo Notice',
      JSON.stringify([
        'Daily Demo Settlement Preview: 00:00 (simulated via Test Clock)',
        'VIP Tiers 1–10 Reference Figures & Purchase Rewards Active',
        'Purchase Reward Reference: Level 1 (25%) · Level 2 (3%) · Level 3 (2%)',
        'Team Cumulative Top-up Reference Threshold: Br 20,000 → Br 800 Demo Reward',
        'Minimum Demo Withdrawal: Br 140 · Demo Fee Reference: 15%',
        'CBE Deposit & CBE-Only Withdrawal Active (Monday to Sunday, 05:00 – 17:00)',
      ]),
      'Explore ROYAL VIP Plans',
      'all',
      1,
      '2026-12-06T00:00:00.000Z',
      'ROYAL'
    );

    const insertAudit = db.prepare(
      `INSERT INTO audit_logs (id, actor_id, actor_name, action, decision, target_type, target_id, reason, timestamp, details)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    insertAudit.run('AUD-SEED-01', 'usr_admin_royal', 'ROYAL', 'APPROVE_DEPOSIT', 'Approved', 'recharge', 'RCH-SEED-01', 'Initial demo account seed funding', '2026-12-17T09:00:00.000Z', 'Approved Br 3,500 CBE deposit');
    insertAudit.run('AUD-SEED-02', 'usr_admin_royal', 'ROYAL', 'COMPLETE_WITHDRAWAL', 'Completed', 'withdrawal', 'WDR-SEED-01', 'Simulated payout verification completed', '2026-12-19T11:45:00.000Z', 'Gross Br 200 · Fee Br 30 (15%) · Net Br 170');
  }

  // Idempotent migration for existing databases: remove any leftover legacy admin naming
  db.prepare("UPDATE ledger_entries SET actor = 'admin:ROYAL' WHERE LOWER(actor) = 'admin:zentro'").run();
  db.prepare("UPDATE recharge_requests SET reviewed_by = 'ROYAL' WHERE LOWER(reviewed_by) = 'zentro'").run();
  db.prepare("UPDATE withdrawal_requests SET reviewed_by = 'ROYAL' WHERE LOWER(reviewed_by) = 'zentro'").run();
  db.prepare("UPDATE support_messages SET replied_by = 'ROYAL' WHERE LOWER(replied_by) = 'zentro'").run();
  db.prepare("UPDATE announcements SET created_by = 'ROYAL' WHERE LOWER(created_by) = 'zentro'").run();
  db.prepare("UPDATE audit_logs SET actor_id = 'usr_admin_royal' WHERE actor_id = 'usr_admin_zentro'").run();
  db.prepare("UPDATE audit_logs SET actor_name = 'ROYAL' WHERE LOWER(actor_name) = 'zentro'").run();
}

seedInitialDataIfEmpty();

export function getConfigFromDb(): DemoConfig {
  const row = db.prepare('SELECT value FROM app_config WHERE key = ?').get('main') as { value: string } | undefined;
  if (!row) return { ...DEFAULT_CONFIG };
  const config = { ...DEFAULT_CONFIG, ...(JSON.parse(row.value) as Partial<DemoConfig>) };
  config.minRechargeAmount = Math.max(800, Number(config.minRechargeAmount) || 800);
  return config;
}

export function saveConfigToDb(cfg: DemoConfig): void {
  db.prepare('INSERT OR REPLACE INTO app_config (key, value) VALUES (?, ?)').run('main', JSON.stringify(cfg));
}

export function rowToUserProfile(row: Record<string, unknown>): UserProfile {
  return {
    id: String(row.id),
    role: row.role === 'admin' ? 'admin' : 'customer',
    displayName: String(row.display_name),
    username: row.username ? String(row.username) : undefined,
    countryCode: String(row.country_code),
    phoneNumber: String(row.phone_number),
    fullPhone: String(row.full_phone),
    hasTransactionPassword: Boolean(row.transaction_pin_hash),
    invitationCode: String(row.invitation_code),
    referredByCode: row.referred_by_code ? String(row.referred_by_code) : undefined,
    status: (row.status === 'restricted' ? 'restricted' : 'active') as AccountStatus,
    createdAt: String(row.created_at),
    maskedBankMethods: JSON.parse(String(row.masked_bank_methods_json || '[]')) as MaskedBankMethod[],
    customWithdrawStartHour:
      row.custom_withdraw_start_hour === null || row.custom_withdraw_start_hour === undefined
        ? null
        : Number(row.custom_withdraw_start_hour),
    customWithdrawEndHour:
      row.custom_withdraw_end_hour === null || row.custom_withdraw_end_hour === undefined
        ? null
        : Number(row.custom_withdraw_end_hour),
    customWithdrawNote: row.custom_withdraw_note ? String(row.custom_withdraw_note) : undefined,
  };
}

export function rowToPlan(row: Record<string, unknown>): VipPlan {
  return {
    id: String(row.id),
    name: String(row.name),
    tierNumber: Number(row.tier_number),
    price: Number(row.price),
    dailyIncome: Number(row.daily_income),
    daysOfIncome: Number(row.days_of_income),
    totalRevenue: Number(row.total_revenue),
    commission: Number(row.commission),
    purchaseRestriction: Number(row.purchase_restriction),
    purchaseReward: Number(row.purchase_reward),
    isActive: Boolean(row.is_active),
    accentTone: (row.accent_tone as VipPlan['accentTone']) || 'blue',
  };
}

export function rowToPurchasedPlan(row: Record<string, unknown>): PurchasedPlan {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    planId: String(row.plan_id),
    planName: String(row.plan_name),
    pricePaid: Number(row.price_paid),
    dailyIncome: Number(row.daily_income),
    totalDays: Number(row.total_days),
    daysCredited: Number(row.days_credited),
    totalDemoCredited: Number(row.total_demo_credited),
    status: row.status === 'completed' ? 'completed' : 'active',
    purchasedAt: String(row.purchased_at),
    lastClaimAt: row.last_claim_at ? String(row.last_claim_at) : null,
    lastCreditedDemoDay: Number(row.last_credited_demo_day),
  };
}

export function rowToLedgerEntry(row: Record<string, unknown>): LedgerEntry {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    type: row.type as LedgerEntry['type'],
    amount: Number(row.amount),
    description: String(row.description),
    referenceId: String(row.reference_id),
    timestamp: String(row.timestamp),
    status: 'posted',
    actor: String(row.actor),
    auditReason: row.audit_reason ? String(row.audit_reason) : undefined,
  };
}

export function rowToRecharge(row: Record<string, unknown>): RechargeRequest {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    userDisplayName: String(row.user_display_name),
    userPhone: String(row.user_phone),
    amount: Number(row.amount),
    referenceNumber: String(row.reference_number),
    paymentMethodId: row.payment_method_id ? String(row.payment_method_id) : undefined,
    paymentMethodName: row.payment_method_name ? String(row.payment_method_name) : undefined,
    paymentAccountName: row.payment_account_name ? String(row.payment_account_name) : undefined,
    paymentAccountNumber: row.payment_account_number ? String(row.payment_account_number) : undefined,
    attachmentName: row.attachment_name ? String(row.attachment_name) : undefined,
    attachmentUrl: row.attachment_url ? String(row.attachment_url) : undefined,
    status: row.status as RechargeRequest['status'],
    submittedAt: String(row.submitted_at),
    reviewedAt: row.reviewed_at ? String(row.reviewed_at) : undefined,
    reviewedBy: row.reviewed_by ? String(row.reviewed_by) : undefined,
    reviewReason: row.review_reason ? String(row.review_reason) : undefined,
  };
}

export function rowToWithdrawal(row: Record<string, unknown>, includeBalanceCheck?: boolean): WithdrawalRequest {
  const w: WithdrawalRequest = {
    id: String(row.id),
    userId: String(row.user_id),
    userDisplayName: String(row.user_display_name),
    userPhone: String(row.user_phone),
    grossAmount: Number(row.gross_amount),
    feeRate: Number(row.fee_rate),
    feeAmount: Number(row.fee_amount),
    netAmount: Number(row.net_amount),
    paymentMethodName: row.payment_method_name ? String(row.payment_method_name) : undefined,
    maskedBankLabel: String(row.masked_bank_label),
    registeredAccountHolder: row.registered_account_holder ? String(row.registered_account_holder) : undefined,
    registeredAccountMasked: row.registered_account_masked ? String(row.registered_account_masked) : undefined,
    status: row.status as WithdrawalRequest['status'],
    scheduledProcessAt: row.scheduled_process_at ? String(row.scheduled_process_at) : undefined,
    submittedAt: String(row.submitted_at),
    reviewedAt: row.reviewed_at ? String(row.reviewed_at) : undefined,
    reviewedBy: row.reviewed_by ? String(row.reviewed_by) : undefined,
    reviewReason: row.review_reason ? String(row.review_reason) : undefined,
  };
  if (typeof includeBalanceCheck === 'boolean') {
    w.serverBalanceSufficient = includeBalanceCheck;
  }
  return w;
}

export function rowToGiftCode(row: Record<string, unknown>): GiftCode {
  return {
    id: String(row.id),
    code: String(row.code),
    demoAmount: Number(row.demo_amount),
    maxRedemptions: Number(row.max_redemptions),
    redeemedCount: Number(row.redeemed_count),
    isActive: Boolean(row.is_active),
    description: String(row.description),
    createdAt: String(row.created_at),
  };
}

export function rowToGiftRedemption(row: Record<string, unknown>): GiftCodeRedemption {
  return {
    id: String(row.id),
    giftCodeId: String(row.gift_code_id),
    code: String(row.code),
    userId: String(row.user_id),
    demoAmount: Number(row.demo_amount),
    redeemedAt: String(row.redeemed_at),
  };
}

export function rowToSupportMessage(row: Record<string, unknown>): SupportMessage {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    userDisplayName: String(row.user_display_name),
    userPhone: String(row.user_phone),
    subject: String(row.subject),
    message: String(row.message),
    attachmentName: row.attachment_name ? String(row.attachment_name) : undefined,
    attachmentUrl: row.attachment_url ? String(row.attachment_url) : undefined,
    status: row.status as SupportMessage['status'],
    isReadByAdmin: Boolean(row.is_read_by_admin),
    submittedAt: String(row.submitted_at),
    adminReply: row.admin_reply ? String(row.admin_reply) : undefined,
    repliedAt: row.replied_at ? String(row.replied_at) : undefined,
    repliedBy: row.replied_by ? String(row.replied_by) : undefined,
  };
}

export function rowToNotification(row: Record<string, unknown>): AppNotification {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    category: row.category as AppNotification['category'],
    title: String(row.title),
    body: String(row.body),
    imageUrl: row.image_url ? String(row.image_url) : undefined,
    isRead: Boolean(row.is_read),
    createdAt: String(row.created_at),
  };
}

export function rowToAnnouncement(row: Record<string, unknown>): Announcement {
  return {
    id: String(row.id),
    title: String(row.title),
    highlights: JSON.parse(String(row.highlights_json || '[]')) as string[],
    ctaLabel: String(row.cta_label),
    imageUrl: row.image_url ? String(row.image_url) : undefined,
    targetUserId: row.target_user_id ? String(row.target_user_id) : 'all',
    isActive: Boolean(row.is_active),
    createdAt: String(row.created_at),
    createdBy: String(row.created_by),
  };
}

export function rowToPaymentSetting(row: Record<string, unknown>): PaymentMethodSetting {
  return {
    id: String(row.id),
    direction: row.direction === 'withdrawal' ? 'withdrawal' : 'deposit',
    methodName: String(row.method_name),
    accountName: String(row.account_name),
    accountNumber: String(row.account_number),
    instructions: row.instructions ? String(row.instructions) : undefined,
    isEnabled: Boolean(row.is_enabled),
    updatedAt: String(row.updated_at),
  };
}

export function rowToAuditLog(row: Record<string, unknown>): AuditLogEntry {
  return {
    id: String(row.id),
    actorId: String(row.actor_id),
    actorName: String(row.actor_name),
    action: String(row.action),
    decision: String(row.decision),
    targetType: row.target_type as AuditLogEntry['targetType'],
    targetId: String(row.target_id),
    reason: String(row.reason),
    timestamp: String(row.timestamp),
    details: row.details ? String(row.details) : undefined,
  };
}

export function calculateAvailableBalanceServer(userId: string): number {
  const row = db
    .prepare("SELECT COALESCE(SUM(amount), 0) as total FROM ledger_entries WHERE user_id = ? AND status = 'posted'")
    .get(userId) as { total: number };
  return Math.max(0, roundCurrency(Number(row.total || 0)));
}

export function appendLedgerEntryServer(entry: Omit<LedgerEntry, 'id' | 'timestamp' | 'status'>): LedgerEntry {
  const id = generateServerId('TXN');
  const timestamp = new Date().toISOString();
  db.prepare(
    `INSERT INTO ledger_entries (id, user_id, type, amount, description, reference_id, timestamp, status, actor, audit_reason)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'posted', ?, ?)`
  ).run(
    id,
    entry.userId,
    entry.type,
    roundCurrency(entry.amount),
    entry.description,
    entry.referenceId,
    timestamp,
    entry.actor,
    entry.auditReason || null
  );
  return { ...entry, id, timestamp, status: 'posted' };
}

export function pushNotificationServer(
  userId: string | 'all',
  category: AppNotification['category'],
  title: string,
  body: string,
  imageUrl?: string
): void {
  db.prepare(
    `INSERT INTO notifications (id, user_id, category, title, body, image_url, is_read, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 0, ?)`
  ).run(generateServerId('NTF'), userId, category, title, body, imageUrl || null, new Date().toISOString());
}

export function pushAuditLogServer(
  actorId: string,
  actorName: string,
  action: string,
  decision: string,
  targetType: AuditLogEntry['targetType'],
  targetId: string,
  reason: string,
  details?: string
): void {
  db.prepare(
    `INSERT INTO audit_logs (id, actor_id, actor_name, action, decision, target_type, target_id, reason, timestamp, details)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    generateServerId('AUD'),
    actorId,
    actorName,
    action,
    decision,
    targetType,
    targetId,
    reason,
    new Date().toISOString(),
    details || null
  );
}
