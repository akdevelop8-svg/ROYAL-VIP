import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { adminRouter } from './server/adminRoutes.ts';
import {
  ADMIN_USER_ID,
  claimInitialAdminPassword,
  getAdminProfile,
  getConfiguredAdminUsername,
  isAdminSetupRequired,
  requireAuth,
  signSessionToken,
  verifyAdminCredentials,
  type AuthenticatedRequest,
} from './server/auth.ts';
import {
  appendLedgerEntryServer,
  calculateAvailableBalanceServer,
  db,
  generateServerId,
  getConfigFromDb,
  maskPhoneNumberServer,
  pushNotificationServer,
  rowToAnnouncement,
  rowToGiftRedemption,
  rowToLedgerEntry,
  rowToNotification,
  rowToPaymentSetting,
  rowToPlan,
  rowToPurchasedPlan,
  rowToRecharge,
  rowToSupportMessage,
  rowToUserProfile,
  rowToWithdrawal,
} from './server/db.ts';
import { resolveSafeUploadPath, saveValidatedImageUpload } from './server/uploads.ts';
import type { MaskedBankMethod, TeamMemberSummary } from './src/types/index.ts';

const PORT = 3000;
const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '6mb' }));

function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function normalizeDigits(raw: string): string {
  return raw.replace(/\D/g, '');
}

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

app.get('/api/uploads/:filename', (req, res) => {
  const safe = resolveSafeUploadPath(req.params.filename);
  if (!safe) {
    res.status(404).json({ error: 'File not found.' });
    return;
  }
  res.setHeader('Content-Type', safe.contentType);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.sendFile(safe.filePath);
});

app.get('/api/auth/status', async (_req, res) => {
  const adminSetupRequired = await isAdminSetupRequired();
  res.json({
    adminSetupRequired,
    adminUsername: getConfiguredAdminUsername(),
  });
});

app.post('/api/auth/admin-claim', async (req, res) => {
  try {
    const { password, confirmPassword } = req.body as { password?: string; confirmPassword?: string };
    if (!password || password.length < 6) {
      res.status(400).json({ error: 'Admin password must be at least 6 characters.' });
      return;
    }
    if (password !== confirmPassword) {
      res.status(400).json({ error: 'Passwords do not match.' });
      return;
    }
    await claimInitialAdminPassword(password);
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to claim admin password.' });
  }
});

app.post('/api/auth/register', async (req, res) => {
  const { countryCode, phoneNumber, password, confirmPassword, invitationCode } = req.body as {
    countryCode?: string;
    phoneNumber?: string;
    password?: string;
    confirmPassword?: string;
    invitationCode?: string;
  };

  const digits = normalizeDigits(phoneNumber || '').replace(/^0+/, '');
  if (!digits || digits.length < 9 || digits.length > 10) {
    res.status(400).json({ error: 'Enter 9 or 10 local digits after +251.' });
    return;
  }
  if (!password || password.length < 6) {
    res.status(400).json({ error: 'Password must be at least 6 characters.' });
    return;
  }
  if (password !== confirmPassword) {
    res.status(400).json({ error: 'Passwords do not match.' });
    return;
  }
  const cleanInvite = (invitationCode || '').trim();
  if (!/^\d{4,10}$/.test(cleanInvite)) {
    res.status(400).json({ error: 'Invitation code must be 4 to 10 numeric digits.' });
    return;
  }

  const codePrefix = (countryCode || '+251').trim() || '+251';
  const fullPhone = `${codePrefix}${digits}`;

  // Block registering with admin username or duplicate phone
  const existing = db
    .prepare('SELECT id FROM users WHERE full_phone = ? OR phone_number = ? OR phone_number = ?')
    .get(fullPhone, digits, `0${digits}`);
  if (existing) {
    res.status(409).json({ error: 'This phone number is already registered.' });
    return;
  }

  const existingCodes = new Set(
    (db.prepare('SELECT invitation_code FROM users').all() as { invitation_code: string }[]).map(
      (r) => r.invitation_code
    )
  );
  let nextCode = 100001;
  while (existingCodes.has(String(nextCode))) nextCode += 1;

  const passwordHash = await bcrypt.hash(password, 10);
  const newId = generateServerId('USR');
  const now = new Date().toISOString();

  db.prepare(
    `INSERT INTO users (id, role, display_name, username, country_code, phone_number, full_phone, password_hash, transaction_pin_hash, invitation_code, referred_by_code, status, masked_bank_methods_json, created_at)
     VALUES (?, 'customer', ?, NULL, ?, ?, ?, ?, NULL, ?, ?, 'active', '[]', ?)`
  ).run(
    newId,
    `Royal Member ${digits.slice(-4)}`,
    codePrefix,
    digits,
    fullPhone,
    passwordHash,
    String(nextCode),
    cleanInvite,
    now
  );

  pushNotificationServer(
    newId,
    'announcement',
    'Welcome to ROYAL Demo',
    `Account ready. Invitation code: ${nextCode}. Configure Bank Account and Transaction Password before withdrawals.`
  );

  const createdRow = db.prepare('SELECT * FROM users WHERE id = ?').get(newId) as Record<string, unknown>;
  res.json(rowToUserProfile(createdRow));
});

app.post('/api/auth/login', async (req, res) => {
  const { identifier, password } = req.body as { identifier?: string; password?: string };
  const raw = (identifier || '').trim();
  if (!raw || !password) {
    res.status(400).json({ error: 'Enter phone number or username and password.' });
    return;
  }

  // 1. Check Admin Login through the SAME login route
  const adminUsername = getConfiguredAdminUsername();
  if (raw.toLowerCase() === adminUsername.toLowerCase()) {
    try {
      const adminProfile = await verifyAdminCredentials(raw, password);
      if (!adminProfile) {
        res.status(401).json({ error: 'Invalid admin credentials.' });
        return;
      }
      const token = signSessionToken(ADMIN_USER_ID, 'admin');
      res.json({
        token,
        session: { userId: ADMIN_USER_ID, role: 'admin', issuedAt: new Date().toISOString() },
        user: adminProfile,
      });
      return;
    } catch (err) {
      res.status(401).json({ error: err instanceof Error ? err.message : 'Admin login unavailable.' });
      return;
    }
  }

  // 2. Customer Phone Login
  const digits = normalizeDigits(raw).replace(/^251/, '').replace(/^0+/, '');
  const row = db
    .prepare(
      `SELECT * FROM users
       WHERE role = 'customer' AND (full_phone = ? OR (LENGTH(?) >= 6 AND LTRIM(phone_number, '0') = ?))`
    )
    .get(raw, digits, digits) as Record<string, unknown> | undefined;

  if (!row) {
    res.status(401).json({ error: 'Invalid phone number or password.' });
    return;
  }
  if (row.status === 'restricted') {
    res.status(403).json({ error: 'This account is currently restricted.' });
    return;
  }

  const ok = await bcrypt.compare(password, String(row.password_hash));
  if (!ok) {
    res.status(401).json({ error: 'Incorrect password.' });
    return;
  }

  const user = rowToUserProfile(row);
  const token = signSessionToken(user.id, 'customer');
  res.json({
    token,
    session: { userId: user.id, role: 'customer', issuedAt: new Date().toISOString() },
    user,
  });
});

// Customer-only demo preview login (never grants admin privileges)
app.post('/api/auth/demo-customer', (_req, res) => {
  const row =
    (db.prepare("SELECT * FROM users WHERE id = 'usr_cust_01' AND role = 'customer'").get() as
      | Record<string, unknown>
      | undefined) ||
    (db.prepare("SELECT * FROM users WHERE role = 'customer' LIMIT 1").get() as Record<string, unknown> | undefined);

  if (!row) {
    res.status(404).json({ error: 'Seeded demo customer unavailable.' });
    return;
  }
  const user = rowToUserProfile(row);
  const token = signSessionToken(user.id, 'customer');
  res.json({
    token,
    session: { userId: user.id, role: 'customer', issuedAt: new Date().toISOString() },
    user,
  });
});

app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
  if (req.auth!.role === 'admin' && req.auth!.userId === ADMIN_USER_ID) {
    res.json(getAdminProfile());
    return;
  }
  const row = db.prepare('SELECT * FROM users WHERE id = ?').get(req.auth!.userId) as
    | Record<string, unknown>
    | undefined;
  if (!row) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }
  res.json(rowToUserProfile(row));
});

app.post('/api/auth/change-password', requireAuth, async (req: AuthenticatedRequest, res) => {
  if (req.auth!.role !== 'customer') {
    res.status(403).json({ error: 'Use environment secrets to rotate Admin credentials.' });
    return;
  }
  const { currentPassword, newPassword } = req.body as { currentPassword?: string; newPassword?: string };
  if (!newPassword || newPassword.length < 6) {
    res.status(400).json({ error: 'New password must be at least 6 characters.' });
    return;
  }
  const row = db.prepare('SELECT * FROM users WHERE id = ?').get(req.auth!.userId) as
    | Record<string, unknown>
    | undefined;
  if (!row) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }
  const ok = await bcrypt.compare(currentPassword || '', String(row.password_hash));
  if (!ok) {
    res.status(400).json({ error: 'Current login password is incorrect.' });
    return;
  }
  const hash = await bcrypt.hash(newPassword, 10);
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hash, req.auth!.userId);
  res.json({ ok: true });
});

app.post('/api/auth/transaction-pin', requireAuth, async (req: AuthenticatedRequest, res) => {
  if (req.auth!.role !== 'customer') {
    res.status(403).json({ error: 'Customers only.' });
    return;
  }
  const { newPin, confirmPin, loginPassword } = req.body as {
    newPin?: string;
    confirmPin?: string;
    loginPassword?: string;
  };
  const pinTrim = (newPin || '').trim();
  if (pinTrim.length < 4 || pinTrim.length > 16) {
    res.status(400).json({ error: 'Transaction password must be 4 to 16 characters.' });
    return;
  }
  if (pinTrim !== (confirmPin || '').trim()) {
    res.status(400).json({ error: 'Transaction passwords do not match.' });
    return;
  }
  const row = db.prepare('SELECT * FROM users WHERE id = ?').get(req.auth!.userId) as
    | Record<string, unknown>
    | undefined;
  if (!row) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }

  const ok = await bcrypt.compare(loginPassword || '', String(row.password_hash));
  if (!ok) {
    res.status(400).json({ error: 'Login password verification failed.' });
    return;
  }
  if (loginPassword && pinTrim === loginPassword.trim()) {
    res.status(400).json({ error: 'Transaction password must differ from your login password.' });
    return;
  }

  const pinHash = await bcrypt.hash(pinTrim, 10);
  db.prepare('UPDATE users SET transaction_pin_hash = ? WHERE id = ?').run(pinHash, req.auth!.userId);
  res.json({ ok: true });
});

// Active Payment Settings (fetched dynamically from DB for Deposit & Withdrawal pages)
app.get('/api/payment-settings', requireAuth, (_req, res) => {
  const rows = db
    .prepare('SELECT * FROM payment_settings WHERE is_enabled = 1 ORDER BY direction ASC, updated_at DESC')
    .all() as Record<string, unknown>[];
  res.json(rows.map(rowToPaymentSetting));
});

app.get('/api/config', requireAuth, (_req, res) => {
  res.json(getConfigFromDb());
});

app.get('/api/plans', requireAuth, (_req, res) => {
  const rows = db.prepare('SELECT * FROM vip_plans ORDER BY tier_number ASC').all() as Record<string, unknown>[];
  res.json(rows.map(rowToPlan));
});

app.get('/api/purchases', requireAuth, (req: AuthenticatedRequest, res) => {
  const rows = db
    .prepare('SELECT * FROM purchased_plans WHERE user_id = ? ORDER BY purchased_at DESC')
    .all(req.auth!.userId) as Record<string, unknown>[];
  res.json(rows.map(rowToPurchasedPlan));
});

app.post('/api/purchases', requireAuth, (req: AuthenticatedRequest, res) => {
  if (req.auth!.role !== 'customer') {
    res.status(403).json({ error: 'Customers only.' });
    return;
  }
  const { planId, confirmPurchase } = req.body as { planId?: string; confirmPurchase?: boolean };
  if (confirmPurchase !== true) {
    res.status(400).json({ error: 'Review the plan details and explicitly confirm the demo purchase.' });
    return;
  }
  if (!planId) {
    res.status(400).json({ error: 'Plan ID required.' });
    return;
  }

  try {
    db.exec('BEGIN IMMEDIATE');
    const planRow = db.prepare('SELECT * FROM vip_plans WHERE id = ?').get(planId) as
      | Record<string, unknown>
      | undefined;
    if (!planRow) {
      db.exec('ROLLBACK');
      res.status(404).json({ error: 'Plan not found.' });
      return;
    }
    const plan = rowToPlan(planRow);
    if (!plan.isActive) {
      db.exec('ROLLBACK');
      res.status(400).json({ error: 'This plan is currently paused.' });
      return;
    }

    const ownedCount = (
      db
        .prepare('SELECT COUNT(*) as cnt FROM purchased_plans WHERE user_id = ? AND plan_id = ?')
        .get(req.auth!.userId, plan.id) as { cnt: number }
    ).cnt;
    if (ownedCount >= plan.purchaseRestriction) {
      db.exec('ROLLBACK');
      res.status(400).json({ error: `Limit reached: max ${plan.purchaseRestriction} units for ${plan.name}.` });
      return;
    }

    const available = calculateAvailableBalanceServer(req.auth!.userId);
    if (available < plan.price) {
      db.exec('ROLLBACK');
      res.status(400).json({
        error: `Insufficient demo balance (${available.toLocaleString()} Br available, needs ${plan.price.toLocaleString()} Br).`,
      });
      return;
    }

    const cfg = getConfigFromDb();
    const purId = generateServerId('PUR');
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO purchased_plans (id, user_id, plan_id, plan_name, price_paid, daily_income, total_days, days_credited, total_demo_credited, status, purchased_at, last_credited_demo_day, last_claim_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 0, 0, 'active', ?, ?, ?)`
    ).run(purId, req.auth!.userId, plan.id, plan.name, plan.price, plan.dailyIncome, plan.daysOfIncome, now, cfg.currentDemoDay, now);

    appendLedgerEntryServer({
      userId: req.auth!.userId,
      type: 'plan_purchase_debit',
      amount: -plan.price,
      description: `Demo purchase: ${plan.name}`,
      referenceId: purId,
      actor: `user:${req.auth!.userId}`,
    });

    pushNotificationServer(
      req.auth!.userId,
      'purchase',
      `Plan Activated: ${plan.name}`,
      `Simulated purchase for Br ${plan.price.toLocaleString()} · Daily preview Br ${plan.dailyIncome.toLocaleString()}.`
    );

    db.exec('COMMIT');
    const created = db.prepare('SELECT * FROM purchased_plans WHERE id = ?').get(purId) as Record<string, unknown>;
    res.json(rowToPurchasedPlan(created));
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    res.status(400).json({ error: err instanceof Error ? err.message : 'Purchase failed.' });
  }
});

app.post('/api/income/claim/:purchaseId', requireAuth, (req: AuthenticatedRequest, res) => {
  if (req.auth!.role !== 'customer') {
    res.status(403).json({ error: 'Customers only.' });
    return;
  }

  const purchaseId = String(req.params.purchaseId || '');
  db.exec('BEGIN IMMEDIATE');
  try {
    const row = db.prepare('SELECT * FROM purchased_plans WHERE id = ? AND user_id = ?')
      .get(purchaseId, req.auth!.userId) as Record<string, unknown> | undefined;

    if (!row) {
      db.exec('ROLLBACK');
      res.status(404).json({ error: 'Demo plan not found.' });
      return;
    }

    const purchase = rowToPurchasedPlan(row);
    if (purchase.status !== 'active' || purchase.daysCredited >= purchase.totalDays) {
      db.exec('ROLLBACK');
      res.status(409).json({ error: 'This demo plan has completed its claim period.' });
      return;
    }

    const now = new Date();
    const previousClaimAt = purchase.lastClaimAt || purchase.purchasedAt;
    const nextClaimTime = new Date(new Date(previousClaimAt).getTime() + 24 * 60 * 60 * 1000);
    if (!Number.isFinite(nextClaimTime.getTime()) || now.getTime() < nextClaimTime.getTime()) {
      db.exec('ROLLBACK');
      res.status(429).json({
        error: 'A demo claim is available once every 24 hours for each plan.',
        nextClaimAt: Number.isFinite(nextClaimTime.getTime()) ? nextClaimTime.toISOString() : null,
      });
      return;
    }

    const creditedAmount = roundCurrency(purchase.dailyIncome);
    const nextDays = purchase.daysCredited + 1;
    const nextTotalCredited = roundCurrency(purchase.totalDemoCredited + creditedAmount);
    const completed = nextDays >= purchase.totalDays;
    const nextStatus = completed ? 'completed' : 'active';
    const nowIso = now.toISOString();

    db.prepare(
      "UPDATE purchased_plans SET days_credited = ?, total_demo_credited = ?, status = ?, last_credited_demo_day = last_credited_demo_day + 1, last_claim_at = ? WHERE id = ? AND user_id = ? AND status = 'active' AND days_credited = ?"
    ).run(nextDays, nextTotalCredited, nextStatus, nowIso, purchaseId, req.auth!.userId, purchase.daysCredited);

    appendLedgerEntryServer({
      userId: req.auth!.userId,
      type: 'daily_income_credit',
      amount: creditedAmount,
      description: 'Demo claim ' + nextDays + '/' + purchase.totalDays + ' — ' + purchase.planName,
      referenceId: purchaseId,
      actor: 'user:' + req.auth!.userId,
      auditReason: 'Customer-initiated simulated claim; no real funds.',
    });

    pushNotificationServer(
      req.auth!.userId,
      'reward',
      completed ? 'Demo Plan Completed' : 'Demo Claim Recorded',
      'Br ' + creditedAmount.toLocaleString() + ' virtual demo credit recorded for ' +
        purchase.planName + ' (' + nextDays + '/' + purchase.totalDays + ').'
    );

    db.exec('COMMIT');
    const updated = db.prepare('SELECT * FROM purchased_plans WHERE id = ?').get(purchaseId) as Record<string, unknown>;
    res.json({
      purchase: rowToPurchasedPlan(updated),
      creditedAmount,
      nextClaimAt: completed ? null : new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString(),
      completed,
    });
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore rollback error
    }
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to record demo claim.' });
  }
});

// Retired test-clock endpoint: claims are now explicit and per-plan.
app.post('/api/income/next-day', requireAuth, (_req, res) => {
  res.status(410).json({ error: 'The global demo clock is retired. Claim each plan individually.' });
});

app.get('/api/wallet', requireAuth, (req: AuthenticatedRequest, res) => {
  if (req.auth!.role !== 'customer') {
    res.status(403).json({ error: 'Customer wallets are restricted to the customer.' });
    return;
  }
  const ledgerRows = db
    .prepare("SELECT * FROM ledger_entries WHERE user_id = ? AND status = 'posted'")
    .all(req.auth!.userId) as Record<string, unknown>[];
  const entries = ledgerRows.map(rowToLedgerEntry);
  const wdrRows = db
    .prepare('SELECT * FROM withdrawal_requests WHERE user_id = ?')
    .all(req.auth!.userId) as Record<string, unknown>[];
  const withdrawals = wdrRows.map((r) => rowToWithdrawal(r));

  let walletBalance = 0;
  let totalRecharged = 0;
  let totalDailyIncome = 0;
  let totalDemoRewards = 0;
  let totalPlanPurchases = 0;

  for (const e of entries) {
    walletBalance = roundCurrency(walletBalance + e.amount);
    if (e.type === 'recharge_credit') totalRecharged = roundCurrency(totalRecharged + e.amount);
    else if (e.type === 'daily_income_credit') totalDailyIncome = roundCurrency(totalDailyIncome + e.amount);
    else if (e.type === 'gift_code_credit' || e.type === 'demo_reward_preview_credit')
      totalDemoRewards = roundCurrency(totalDemoRewards + e.amount);
    else if (e.type === 'plan_purchase_debit') totalPlanPurchases = roundCurrency(totalPlanPurchases + Math.abs(e.amount));
  }

  const pendingWithdrawalHold = roundCurrency(
    withdrawals.filter((w) => w.status === 'pending' || w.status === 'approved').reduce((s, w) => s + w.grossAmount, 0)
  );
  const totalWithdrawnNet = roundCurrency(
    withdrawals.filter((w) => w.status === 'completed').reduce((s, w) => s + w.netAmount, 0)
  );

  res.json({
    walletBalance,
    availableBalance: Math.max(0, walletBalance),
    pendingWithdrawalHold,
    totalRecharged,
    totalWithdrawnNet,
    totalDailyIncome,
    totalDemoRewards,
    totalPlanPurchases,
  });
});

app.get('/api/ledger', requireAuth, (req: AuthenticatedRequest, res) => {
  const rows = db
    .prepare('SELECT * FROM ledger_entries WHERE user_id = ? ORDER BY timestamp DESC')
    .all(req.auth!.userId) as Record<string, unknown>[];
  res.json(rows.map(rowToLedgerEntry));
});

app.post('/api/user/bank-methods', requireAuth, (req: AuthenticatedRequest, res) => {
  if (req.auth!.role !== 'customer') {
    res.status(403).json({ error: 'Customers only.' });
    return;
  }
  const { accountHolderName, bankName, accountNumber, label } = req.body as {
    accountHolderName?: string;
    bankName?: string;
    accountNumber?: string;
    label?: string;
  };
  if (!accountHolderName?.trim() || !bankName?.trim()) {
    res.status(400).json({ error: 'Account holder name and bank name are required.' });
    return;
  }
  const digits = normalizeDigits(accountNumber || '');
  if (digits.length < 6 || digits.length > 18) {
    res.status(400).json({ error: 'Enter a valid account number (6 to 18 digits).' });
    return;
  }

  // Enforce active withdrawal methods from DB
  const enabledWithdrawalMethods = db
    .prepare("SELECT method_name FROM payment_settings WHERE direction = 'withdrawal' AND is_enabled = 1")
    .all() as { method_name: string }[];
  if (
    enabledWithdrawalMethods.length > 0 &&
    !enabledWithdrawalMethods.some((m) => m.method_name.toLowerCase() === bankName.trim().toLowerCase())
  ) {
    res.status(400).json({
      error: `Selected withdrawal bank is not enabled. Active method(s): ${enabledWithdrawalMethods.map((m) => m.method_name).join(', ')}.`,
    });
    return;
  }

  const row = db.prepare('SELECT masked_bank_methods_json FROM users WHERE id = ?').get(req.auth!.userId) as
    | { masked_bank_methods_json: string }
    | undefined;
  if (!row) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }
  const existing = JSON.parse(row.masked_bank_methods_json || '[]') as MaskedBankMethod[];
  const last4 = digits.slice(-4).padStart(4, '0');
  const nextMethod: MaskedBankMethod = {
    id: generateServerId('BNK'),
    label: label?.trim() || `${bankName.trim()} Payout`,
    bankName: bankName.trim(),
    accountHolderName: accountHolderName.trim(),
    maskedAccount: `****-****-${last4}`,
    last4,
    isDefault: existing.length === 0,
    createdAt: new Date().toISOString(),
  };
  const updated = [...existing, nextMethod];
  db.prepare('UPDATE users SET masked_bank_methods_json = ? WHERE id = ?').run(
    JSON.stringify(updated),
    req.auth!.userId
  );
  res.json(updated);
});

app.delete('/api/user/bank-methods/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  const row = db.prepare('SELECT masked_bank_methods_json FROM users WHERE id = ?').get(req.auth!.userId) as
    | { masked_bank_methods_json: string }
    | undefined;
  if (!row) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }
  const existing = JSON.parse(row.masked_bank_methods_json || '[]') as MaskedBankMethod[];
  const filtered = existing.filter((m) => m.id !== req.params.id);
  if (filtered.length > 0 && !filtered.some((m) => m.isDefault)) {
    filtered[0].isDefault = true;
  }
  db.prepare('UPDATE users SET masked_bank_methods_json = ? WHERE id = ?').run(
    JSON.stringify(filtered),
    req.auth!.userId
  );
  res.json(filtered);
});

app.post('/api/uploads/receipt', requireAuth, (req, res) => {
  try {
    const { filename, mimeType, dataBase64 } = req.body as {
      filename?: string;
      mimeType?: string;
      dataBase64?: string;
    };
    if (!dataBase64) {
      res.status(400).json({ error: 'Receipt image data required.' });
      return;
    }
    const saved = saveValidatedImageUpload({ filename, mimeType, dataBase64 });
    res.json(saved);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid receipt image.' });
  }
});

app.get('/api/recharges', requireAuth, (req: AuthenticatedRequest, res) => {
  const rows = db
    .prepare('SELECT * FROM recharge_requests WHERE user_id = ? ORDER BY submitted_at DESC')
    .all(req.auth!.userId) as Record<string, unknown>[];
  res.json(rows.map(rowToRecharge));
});

app.post('/api/recharges', requireAuth, (req: AuthenticatedRequest, res) => {
  if (req.auth!.role !== 'customer') {
    res.status(403).json({ error: 'Customers only.' });
    return;
  }
  const { amount, referenceNumber, paymentMethodId, attachmentName, attachmentUrl } = req.body as {
    amount?: number;
    referenceNumber?: string;
    paymentMethodId?: string;
    attachmentName?: string;
    attachmentUrl?: string;
  };
  const cfg = getConfigFromDb();
  const minimumRecharge = Math.max(800, cfg.minRechargeAmount);
  if (!amount || !Number.isFinite(amount) || amount < minimumRecharge) {
    res.status(400).json({ error: `Minimum demo recharge is Br ${minimumRecharge}.` });
    return;
  }
  const cleanRef = (referenceNumber || '').trim();
  if (cleanRef.length < 4) {
    res.status(400).json({ error: 'Transaction reference / short code (min 4 characters) is required.' });
    return;
  }

  const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(req.auth!.userId) as
    | Record<string, unknown>
    | undefined;
  if (!userRow) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }

  const payRow = paymentMethodId
    ? (db
        .prepare("SELECT * FROM payment_settings WHERE id = ? AND direction = 'deposit' AND is_enabled = 1")
        .get(paymentMethodId) as Record<string, unknown> | undefined)
    : (db
        .prepare("SELECT * FROM payment_settings WHERE direction = 'deposit' AND is_enabled = 1 LIMIT 1")
        .get() as Record<string, unknown> | undefined);

  if (!payRow) {
    res.status(400).json({ error: 'Selected deposit payment method is not currently enabled.' });
    return;
  }

  const safeAttachUrl =
    attachmentUrl && attachmentUrl.startsWith('/api/uploads/') ? attachmentUrl : null;
  const reqId = generateServerId('RCH');
  const now = new Date().toISOString();

  db.prepare(
    `INSERT INTO recharge_requests (id, user_id, user_display_name, user_phone, amount, reference_number, payment_method_id, payment_method_name, payment_account_name, payment_account_number, attachment_name, attachment_url, status, submitted_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)`
  ).run(
    reqId,
    req.auth!.userId,
    String(userRow.display_name),
    String(userRow.full_phone),
    roundCurrency(amount),
    cleanRef,
    String(payRow.id),
    String(payRow.method_name),
    String(payRow.account_name),
    String(payRow.account_number),
    attachmentName?.trim() || null,
    safeAttachUrl,
    now
  );

  pushNotificationServer(
    req.auth!.userId,
    'recharge',
    'Deposit Request Submitted',
    `Deposit ${reqId} for Br ${roundCurrency(amount).toLocaleString()} (${String(payRow.method_name)}) is pending approval.`
  );

  const created = db.prepare('SELECT * FROM recharge_requests WHERE id = ?').get(reqId) as Record<string, unknown>;
  res.json(rowToRecharge(created));
});

app.get('/api/withdrawals', requireAuth, (req: AuthenticatedRequest, res) => {
  const rows = db
    .prepare('SELECT * FROM withdrawal_requests WHERE user_id = ? ORDER BY submitted_at DESC')
    .all(req.auth!.userId) as Record<string, unknown>[];
  res.json(rows.map((r) => rowToWithdrawal(r)));
});

app.post('/api/withdrawals', requireAuth, async (req: AuthenticatedRequest, res) => {
  if (req.auth!.role !== 'customer') {
    res.status(403).json({ error: 'Customers only.' });
    return;
  }
  const { amount, transactionPin, maskedBankLabel } = req.body as {
    amount?: number;
    transactionPin?: string;
    maskedBankLabel?: string;
  };

  const userRowPre = db.prepare('SELECT * FROM users WHERE id = ?').get(req.auth!.userId) as
    | Record<string, unknown>
    | undefined;
  if (!userRowPre) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }
  if (!userRowPre.transaction_pin_hash) {
    res.status(400).json({ error: 'Transaction password setup is required before withdrawing.' });
    return;
  }
  const bankMethods = JSON.parse(String(userRowPre.masked_bank_methods_json || '[]')) as MaskedBankMethod[];
  if (bankMethods.length === 0) {
    res.status(400).json({ error: 'Bank account setup is required before withdrawing.' });
    return;
  }

  const pinOk = await bcrypt.compare((transactionPin || '').trim(), String(userRowPre.transaction_pin_hash));
  if (!pinOk) {
    res.status(400).json({ error: 'Invalid transaction password.' });
    return;
  }

  try {
    db.exec('BEGIN IMMEDIATE');
    const cfg = getConfigFromDb();
    const grossAmount = roundCurrency(Number(amount || 0));
    if (!Number.isFinite(grossAmount) || grossAmount < cfg.minWithdrawalAmount) {
      db.exec('ROLLBACK');
      res.status(400).json({ error: `Minimum withdrawal is Br ${cfg.minWithdrawalAmount}.` });
      return;
    }

    const available = calculateAvailableBalanceServer(req.auth!.userId);
    if (grossAmount > available) {
      db.exec('ROLLBACK');
      res.status(400).json({ error: 'Requested amount exceeds available balance.' });
      return;
    }

    const matchedMethod =
      bankMethods.find((m) => `${m.bankName} (${m.maskedAccount})` === maskedBankLabel) || bankMethods[0];

    const enabledWdr = db
      .prepare("SELECT * FROM payment_settings WHERE direction = 'withdrawal' AND is_enabled = 1")
      .all() as Record<string, unknown>[];
    if (enabledWdr.length === 0) {
      db.exec('ROLLBACK');
      res.status(400).json({ error: 'Withdrawals are currently paused by Payment Settings.' });
      return;
    }
    if (
      !enabledWdr.some(
        (m) => String(m.method_name).toLowerCase() === matchedMethod.bankName.toLowerCase()
      )
    ) {
      db.exec('ROLLBACK');
      res.status(400).json({
        error: `Selected account bank (${matchedMethod.bankName}) is disabled. Active method(s): ${enabledWdr.map((m) => String(m.method_name)).join(', ')}.`,
      });
      return;
    }

    const feeRate = cfg.withdrawalFeeRate;
    const feeAmount = roundCurrency(grossAmount * feeRate);
    const netAmount = roundCurrency(grossAmount - feeAmount);
    const safeBankLabel = `${matchedMethod.bankName} (${matchedMethod.maskedAccount})`;

    const userProfile = rowToUserProfile(userRowPre);
    const startH = userProfile.customWithdrawStartHour ?? cfg.withdrawalWindowStartHour;
    const endH = userProfile.customWithdrawEndHour ?? cfg.withdrawalWindowEndHour;
    const nowDate = new Date();
    const minutes = nowDate.getHours() * 60 + nowDate.getMinutes();
    const withinWindow = minutes >= startH * 60 && minutes <= endH * 60;

    const wdrId = generateServerId('WDR');
    const now = nowDate.toISOString();

    db.prepare(
      `INSERT INTO withdrawal_requests (id, user_id, user_display_name, user_phone, gross_amount, fee_rate, fee_amount, net_amount, payment_method_name, masked_bank_label, registered_account_holder, registered_account_masked, status, scheduled_process_at, submitted_at, review_reason)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', NULL, ?, ?)`
    ).run(
      wdrId,
      req.auth!.userId,
      String(userRowPre.display_name),
      String(userRowPre.full_phone),
      grossAmount,
      feeRate,
      feeAmount,
      netAmount,
      matchedMethod.bankName,
      safeBankLabel,
      matchedMethod.accountHolderName,
      matchedMethod.maskedAccount,
      now,
      withinWindow
        ? null
        : `Submitted outside ${String(startH).padStart(2, '0')}:00–${String(endH).padStart(2, '0')}:00 window (queued)`
    );

    appendLedgerEntryServer({
      userId: req.auth!.userId,
      type: 'withdrawal_debit',
      amount: -grossAmount,
      description: `Demo withdrawal ${wdrId} (Est. net: Br ${netAmount.toLocaleString()})`,
      referenceId: wdrId,
      actor: `user:${req.auth!.userId}`,
    });

    pushNotificationServer(
      req.auth!.userId,
      'withdrawal',
      'Withdrawal Request Submitted',
      `${wdrId} for Br ${grossAmount.toLocaleString()} is pending approval.`
    );

    db.exec('COMMIT');
    const created = db.prepare('SELECT * FROM withdrawal_requests WHERE id = ?').get(wdrId) as Record<
      string,
      unknown
    >;
    res.json(rowToWithdrawal(created));
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to submit withdrawal.' });
  }
});

app.get('/api/gift-redemptions', requireAuth, (req: AuthenticatedRequest, res) => {
  const rows = db
    .prepare('SELECT * FROM gift_code_redemptions WHERE user_id = ? ORDER BY redeemed_at DESC')
    .all(req.auth!.userId) as Record<string, unknown>[];
  res.json(rows.map(rowToGiftRedemption));
});

app.post('/api/gift-codes/redeem', requireAuth, (req: AuthenticatedRequest, res) => {
  if (req.auth!.role !== 'customer') {
    res.status(403).json({ error: 'Customers only.' });
    return;
  }
  const normalized = ((req.body as { code?: string }).code || '').trim().toUpperCase();
  if (!normalized) {
    res.status(400).json({ error: 'Enter a gift code.' });
    return;
  }

  try {
    db.exec('BEGIN IMMEDIATE');
    const gift = db.prepare('SELECT * FROM gift_codes WHERE UPPER(code) = ?').get(normalized) as
      | Record<string, unknown>
      | undefined;
    if (!gift) {
      db.exec('ROLLBACK');
      res.status(404).json({ error: 'Gift code not recognized.' });
      return;
    }
    if (!gift.is_active) {
      db.exec('ROLLBACK');
      res.status(400).json({ error: 'This gift code is inactive.' });
      return;
    }
    if (Number(gift.redeemed_count) >= Number(gift.max_redemptions)) {
      db.exec('ROLLBACK');
      res.status(400).json({ error: 'Redemption limit reached.' });
      return;
    }

    const already = db
      .prepare('SELECT id FROM gift_code_redemptions WHERE gift_code_id = ? AND user_id = ?')
      .get(String(gift.id), req.auth!.userId);
    if (already) {
      db.exec('ROLLBACK');
      res.status(409).json({ error: 'You have already redeemed this gift code.' });
      return;
    }

    const redId = generateServerId('GCR');
    const now = new Date().toISOString();
    const amt = Number(gift.demo_amount);

    db.prepare('UPDATE gift_codes SET redeemed_count = redeemed_count + 1 WHERE id = ?').run(String(gift.id));
    db.prepare(
      `INSERT INTO gift_code_redemptions (id, gift_code_id, code, user_id, demo_amount, redeemed_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(redId, String(gift.id), String(gift.code), req.auth!.userId, amt, now);

    appendLedgerEntryServer({
      userId: req.auth!.userId,
      type: 'gift_code_credit',
      amount: amt,
      description: `Demo gift code redeemed: ${String(gift.code)}`,
      referenceId: redId,
      actor: `user:${req.auth!.userId}`,
    });

    pushNotificationServer(
      req.auth!.userId,
      'reward',
      `Gift Code ${String(gift.code)} Redeemed`,
      `Added Br ${amt.toLocaleString()} demo credits.`
    );

    db.exec('COMMIT');
    res.json({
      demoAmount: amt,
      redemption: {
        id: redId,
        giftCodeId: String(gift.id),
        code: String(gift.code),
        userId: req.auth!.userId,
        demoAmount: amt,
        redeemedAt: now,
      },
    });
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    res.status(400).json({ error: err instanceof Error ? err.message : 'Redemption failed.' });
  }
});

app.get('/api/support', requireAuth, (req: AuthenticatedRequest, res) => {
  const rows = db
    .prepare('SELECT * FROM support_messages WHERE user_id = ? ORDER BY submitted_at DESC')
    .all(req.auth!.userId) as Record<string, unknown>[];
  res.json(rows.map(rowToSupportMessage));
});

app.post('/api/support', requireAuth, (req: AuthenticatedRequest, res) => {
  if (req.auth!.role !== 'customer') {
    res.status(403).json({ error: 'Customers only.' });
    return;
  }
  const { subject, message, attachmentName, attachmentUrl } = req.body as {
    subject?: string;
    message?: string;
    attachmentName?: string;
    attachmentUrl?: string;
  };
  if (!subject?.trim() || subject.trim().length < 3) {
    res.status(400).json({ error: 'Enter a subject (min 3 characters).' });
    return;
  }
  if (!message?.trim() || message.trim().length < 6) {
    res.status(400).json({ error: 'Enter a message (min 6 characters).' });
    return;
  }

  const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(req.auth!.userId) as
    | Record<string, unknown>
    | undefined;
  if (!userRow) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }

  const id = generateServerId('SUP');
  const now = new Date().toISOString();
  const safeAttachUrl =
    attachmentUrl && attachmentUrl.startsWith('/api/uploads/') ? attachmentUrl : null;

  db.prepare(
    `INSERT INTO support_messages (id, user_id, user_display_name, user_phone, subject, message, attachment_name, attachment_url, status, is_read_by_admin, submitted_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'open', 0, ?)`
  ).run(
    id,
    req.auth!.userId,
    String(userRow.display_name),
    String(userRow.full_phone),
    subject.trim(),
    message.trim(),
    attachmentName?.trim() || null,
    safeAttachUrl,
    now
  );

  const created = db.prepare('SELECT * FROM support_messages WHERE id = ?').get(id) as Record<string, unknown>;
  res.json(rowToSupportMessage(created));
});

app.get('/api/notifications', requireAuth, (req: AuthenticatedRequest, res) => {
  const rows = db
    .prepare("SELECT * FROM notifications WHERE user_id = ? OR user_id = 'all' ORDER BY created_at DESC")
    .all(req.auth!.userId) as Record<string, unknown>[];
  res.json(rows.map(rowToNotification));
});

app.post('/api/notifications/:id/read', requireAuth, (req: AuthenticatedRequest, res) => {
  db.prepare("UPDATE notifications SET is_read = 1 WHERE id = ? AND (user_id = ? OR user_id = 'all')").run(
    req.params.id,
    req.auth!.userId
  );
  res.json({ ok: true });
});

app.post('/api/notifications/read-all', requireAuth, (req: AuthenticatedRequest, res) => {
  db.prepare("UPDATE notifications SET is_read = 1 WHERE user_id = ? OR user_id = 'all'").run(req.auth!.userId);
  res.json({ ok: true });
});

app.get('/api/announcements', requireAuth, (req: AuthenticatedRequest, res) => {
  const rows = db
    .prepare(
      "SELECT * FROM announcements WHERE is_active = 1 AND (target_user_id = 'all' OR target_user_id = ?) ORDER BY created_at DESC"
    )
    .all(req.auth!.userId) as Record<string, unknown>[];
  res.json(rows.map(rowToAnnouncement));
});

function computeTeamMembersForUser(userId: string): TeamMemberSummary[] {
  const root = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as Record<string, unknown> | undefined;
  if (!root) return [];
  const cfg = getConfigFromDb();
  const customers = db.prepare("SELECT * FROM users WHERE role = 'customer'").all() as Record<string, unknown>[];
  const byRef = new Map<string, Record<string, unknown>[]>();
  for (const c of customers) {
    const ref = c.referred_by_code ? String(c.referred_by_code) : '';
    if (ref) {
      const list = byRef.get(ref) || [];
      list.push(c);
      byRef.set(ref, list);
    }
  }

  const rootCode = String(root.invitation_code);
  const l1 = byRef.get(rootCode) || [];
  const l2: Record<string, unknown>[] = [];
  for (const u1 of l1) l2.push(...(byRef.get(String(u1.invitation_code)) || []));
  const l3: Record<string, unknown>[] = [];
  for (const u2 of l2) l3.push(...(byRef.get(String(u2.invitation_code)) || []));

  const toSummary = (u: Record<string, unknown>, level: 1 | 2 | 3): TeamMemberSummary => {
    const uid = String(u.id);
    const ledgerRows = db
      .prepare("SELECT type, amount FROM ledger_entries WHERE user_id = ? AND status = 'posted'")
      .all(uid) as { type: string; amount: number }[];
    const demoTopUpTotal = roundCurrency(
      ledgerRows.filter((e) => e.type === 'recharge_credit').reduce((s, e) => s + e.amount, 0)
    );
    const demoPlanPurchaseTotal = roundCurrency(
      ledgerRows.filter((e) => e.type === 'plan_purchase_debit').reduce((s, e) => s + Math.abs(e.amount), 0)
    );
    const rate =
      level === 1 ? cfg.level1Percent / 100 : level === 2 ? cfg.level2Percent / 100 : cfg.level3Percent / 100;

    return {
      userId: uid,
      displayName: String(u.display_name),
      safeIdentifier: `ID-${String(u.invitation_code)} (${maskPhoneNumberServer(String(u.full_phone))})`,
      level,
      registeredAt: String(u.created_at),
      status: u.status === 'restricted' ? 'restricted' : 'active',
      hasEligibleDemoActivity: demoTopUpTotal > 0 || demoPlanPurchaseTotal > 0,
      demoTopUpTotal,
      demoPlanPurchaseTotal,
      demoRewardPreview: roundCurrency(demoPlanPurchaseTotal * rate),
    };
  };

  return [
    ...l1.map((u) => toSummary(u, 1)),
    ...l2.map((u) => toSummary(u, 2)),
    ...l3.map((u) => toSummary(u, 3)),
  ];
}

app.get('/api/team/stats', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = db.prepare('SELECT invitation_code FROM users WHERE id = ?').get(req.auth!.userId) as
    | { invitation_code: string }
    | undefined;
  if (!user) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }
  const members = computeTeamMembersForUser(req.auth!.userId);
  res.json({
    invitationCode: user.invitation_code,
    totalMembers: members.length,
    level1Count: members.filter((m) => m.level === 1).length,
    level2Count: members.filter((m) => m.level === 2).length,
    level3Count: members.filter((m) => m.level === 3).length,
    cumulativeTopUp: roundCurrency(members.reduce((s, m) => s + m.demoTopUpTotal, 0)),
  });
});

app.get('/api/team/hierarchy', requireAuth, (req: AuthenticatedRequest, res) => {
  const cfg = getConfigFromDb();
  const members = computeTeamMembersForUser(req.auth!.userId);
  const cumulativeTopUp = roundCurrency(members.reduce((s, m) => s + m.demoTopUpTotal, 0));
  const progressPercent = Math.min(100, Math.round((cumulativeTopUp / Math.max(1, cfg.teamRewardThreshold)) * 100));
  res.json({
    members,
    rewardProgress: {
      cumulativeTopUp,
      thresholdAmount: cfg.teamRewardThreshold,
      referenceRewardAmount: cfg.teamRewardReferenceAmount,
      progressPercent,
      isEligibleDemo: cumulativeTopUp >= cfg.teamRewardThreshold,
      remainingToThreshold: Math.max(0, roundCurrency(cfg.teamRewardThreshold - cumulativeTopUp)),
    },
  });
});

// Mount RBAC-protected Admin Routes
app.use('/api/admin', adminRouter);

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ROYAL Server listening on http://localhost:${PORT}`);
  });
}

startServer();
