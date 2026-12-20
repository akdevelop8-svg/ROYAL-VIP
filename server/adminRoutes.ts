import express from 'express';
import {
  appendLedgerEntryServer,
  db,
  generateServerId,
  getConfigFromDb,
  pushAuditLogServer,
  pushNotificationServer,
  rowToAnnouncement,
  rowToAuditLog,
  rowToGiftCode,
  rowToLedgerEntry,
  rowToPaymentSetting,
  rowToPlan,
  rowToPurchasedPlan,
  rowToRecharge,
  rowToSupportMessage,
  rowToUserProfile,
  rowToWithdrawal,
  saveConfigToDb,
} from './db.ts';
import { requireAdmin, requireAuth, type AuthenticatedRequest } from './auth.ts';
import { saveValidatedImageUpload } from './uploads.ts';
import type { AccountStatus } from '../src/types/index.ts';

export const adminRouter = express.Router();

adminRouter.use(requireAuth, requireAdmin);

function hasLedgerSufficiency(userId: string): boolean {
  const row = db
    .prepare("SELECT COALESCE(SUM(amount), 0) as total FROM ledger_entries WHERE user_id = ? AND status = 'posted'")
    .get(userId) as { total: number };
  // Withdrawal debit already deducted gross amount on submit; non-negative sum confirms sufficient ledger funds
  return Number(row.total || 0) >= 0;
}

adminRouter.get('/overview', (_req, res) => {
  const totalCustomers = (
    db.prepare("SELECT COUNT(*) as cnt FROM users WHERE role = 'customer'").get() as { cnt: number }
  ).cnt;
  const activeCustomers = (
    db.prepare("SELECT COUNT(*) as cnt FROM users WHERE role = 'customer' AND status = 'active'").get() as {
      cnt: number;
    }
  ).cnt;
  const pendingDepositsCount = (
    db.prepare("SELECT COUNT(*) as cnt FROM recharge_requests WHERE status = 'pending'").get() as { cnt: number }
  ).cnt;
  const pendingWithdrawalsCount = (
    db.prepare("SELECT COUNT(*) as cnt FROM withdrawal_requests WHERE status IN ('pending', 'approved')").get() as {
      cnt: number;
    }
  ).cnt;
  const openFeedbackCount = (
    db.prepare("SELECT COUNT(*) as cnt FROM support_messages WHERE status IN ('open', 'read')").get() as {
      cnt: number;
    }
  ).cnt;
  const planRows = db.prepare('SELECT * FROM vip_plans ORDER BY tier_number ASC').all() as Record<string, unknown>[];
  const plans = planRows.map(rowToPlan);
  const flaggedPlansCount = plans.filter((p) => p.dailyIncome * p.daysOfIncome !== p.totalRevenue).length;
  const activePlansCount = plans.filter((p) => p.isActive).length;
  const cfg = getConfigFromDb();
  const auditRows = db.prepare('SELECT * FROM audit_logs ORDER BY timestamp DESC LIMIT 8').all() as Record<
    string,
    unknown
  >[];

  res.json({
    totalCustomers,
    activeCustomers,
    pendingDepositsCount,
    pendingWithdrawalsCount,
    openFeedbackCount,
    activePlansCount,
    flaggedPlansCount,
    currentDemoDay: cfg.currentDemoDay,
    recentAuditLogs: auditRows.map(rowToAuditLog),
  });
});

adminRouter.get('/customers', (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  let rows: Record<string, unknown>[];
  if (q) {
    const like = `%${q}%`;
    rows = db
      .prepare(
        `SELECT id, role, display_name, username, country_code, phone_number, full_phone,
                CASE WHEN transaction_pin_hash IS NOT NULL THEN 1 ELSE 0 END as transaction_pin_hash,
                invitation_code, referred_by_code, status, masked_bank_methods_json,
                custom_withdraw_start_hour, custom_withdraw_end_hour, custom_withdraw_note, created_at
         FROM users
         WHERE role = 'customer'
           AND (full_phone LIKE ? OR phone_number LIKE ? OR display_name LIKE ? OR invitation_code LIKE ?)
         ORDER BY created_at DESC`
      )
      .all(like, like, like, like) as Record<string, unknown>[];
  } else {
    rows = db
      .prepare(
        `SELECT id, role, display_name, username, country_code, phone_number, full_phone,
                CASE WHEN transaction_pin_hash IS NOT NULL THEN 1 ELSE 0 END as transaction_pin_hash,
                invitation_code, referred_by_code, status, masked_bank_methods_json,
                custom_withdraw_start_hour, custom_withdraw_end_hour, custom_withdraw_note, created_at
         FROM users
         WHERE role = 'customer'
         ORDER BY created_at DESC`
      )
      .all() as Record<string, unknown>[];
  }
  res.json(rows.map(rowToUserProfile));
});

adminRouter.get('/customers/:id', (req, res) => {
  const customerId = req.params.id;
  const userRow = db
    .prepare(
      `SELECT id, role, display_name, username, country_code, phone_number, full_phone,
              CASE WHEN transaction_pin_hash IS NOT NULL THEN 1 ELSE 0 END as transaction_pin_hash,
              invitation_code, referred_by_code, status, masked_bank_methods_json,
              custom_withdraw_start_hour, custom_withdraw_end_hour, custom_withdraw_note, created_at
       FROM users WHERE id = ? AND role = 'customer'`
    )
    .get(customerId) as Record<string, unknown> | undefined;

  if (!userRow) {
    res.status(404).json({ error: 'Customer not found.' });
    return;
  }

  const profile = rowToUserProfile(userRow);

  let invitedBy: {
    id: string;
    displayName: string;
    fullPhone: string;
    invitationCode: string;
  } | null = null;
  if (profile.referredByCode) {
    const invRow = db
      .prepare('SELECT id, display_name, full_phone, invitation_code FROM users WHERE invitation_code = ?')
      .get(profile.referredByCode) as Record<string, unknown> | undefined;
    if (invRow) {
      invitedBy = {
        id: String(invRow.id),
        displayName: String(invRow.display_name),
        fullPhone: String(invRow.full_phone),
        invitationCode: String(invRow.invitation_code),
      };
    }
  }

  // Build 3-level referral tree (strictly without wallet balances)
  const allCustomers = db
    .prepare(
      `SELECT id, display_name, full_phone, invitation_code, referred_by_code, status, created_at
       FROM users WHERE role = 'customer'`
    )
    .all() as Record<string, unknown>[];

  const byRef = new Map<string, Record<string, unknown>[]>();
  for (const c of allCustomers) {
    const code = c.referred_by_code ? String(c.referred_by_code) : '';
    if (code) {
      const list = byRef.get(code) || [];
      list.push(c);
      byRef.set(code, list);
    }
  }

  const teamMembers: Array<{
    userId: string;
    displayName: string;
    fullPhone: string;
    invitationCode: string;
    level: 1 | 2 | 3;
    status: AccountStatus;
    registeredAt: string;
  }> = [];

  const l1 = byRef.get(profile.invitationCode) || [];
  for (const u1 of l1) {
    teamMembers.push({
      userId: String(u1.id),
      displayName: String(u1.display_name),
      fullPhone: String(u1.full_phone),
      invitationCode: String(u1.invitation_code),
      level: 1,
      status: u1.status === 'restricted' ? 'restricted' : 'active',
      registeredAt: String(u1.created_at),
    });
    const l2 = byRef.get(String(u1.invitation_code)) || [];
    for (const u2 of l2) {
      teamMembers.push({
        userId: String(u2.id),
        displayName: String(u2.display_name),
        fullPhone: String(u2.full_phone),
        invitationCode: String(u2.invitation_code),
        level: 2,
        status: u2.status === 'restricted' ? 'restricted' : 'active',
        registeredAt: String(u2.created_at),
      });
      const l3 = byRef.get(String(u2.invitation_code)) || [];
      for (const u3 of l3) {
        teamMembers.push({
          userId: String(u3.id),
          displayName: String(u3.display_name),
          fullPhone: String(u3.full_phone),
          invitationCode: String(u3.invitation_code),
          level: 3,
          status: u3.status === 'restricted' ? 'restricted' : 'active',
          registeredAt: String(u3.created_at),
        });
      }
    }
  }

  const deposits = (
    db
      .prepare('SELECT * FROM recharge_requests WHERE user_id = ? ORDER BY submitted_at DESC')
      .all(customerId) as Record<string, unknown>[]
  ).map(rowToRecharge);

  const withdrawals = (
    db
      .prepare('SELECT * FROM withdrawal_requests WHERE user_id = ? ORDER BY submitted_at DESC')
      .all(customerId) as Record<string, unknown>[]
  ).map((r) => rowToWithdrawal(r, hasLedgerSufficiency(customerId)));

  const purchasedPlans = (
    db
      .prepare('SELECT * FROM purchased_plans WHERE user_id = ? ORDER BY purchased_at DESC')
      .all(customerId) as Record<string, unknown>[]
  ).map(rowToPurchasedPlan);

  const incomeClaimHistory = (
    db
      .prepare(
        `SELECT * FROM ledger_entries
         WHERE user_id = ? AND type IN ('daily_income_credit', 'gift_code_credit', 'demo_reward_preview_credit')
         ORDER BY timestamp DESC`
      )
      .all(customerId) as Record<string, unknown>[]
  ).map(rowToLedgerEntry);

  const feedbackMessages = (
    db
      .prepare('SELECT * FROM support_messages WHERE user_id = ? ORDER BY submitted_at DESC')
      .all(customerId) as Record<string, unknown>[]
  ).map(rowToSupportMessage);

  const activityTimeline = [
    ...deposits.map((d) => ({
      id: d.id,
      label: `Deposit (${d.paymentMethodName || 'CBE'} · Ref ${d.referenceNumber})`,
      category: 'deposit',
      timestamp: d.submittedAt,
      status: d.status,
      amount: d.amount,
    })),
    ...withdrawals.map((w) => ({
      id: w.id,
      label: `Withdrawal (${w.maskedBankLabel})`,
      category: 'withdrawal',
      timestamp: w.submittedAt,
      status: w.status,
      amount: w.grossAmount,
    })),
    ...purchasedPlans.map((p) => ({
      id: p.id,
      label: `Purchased ${p.planName}`,
      category: 'plan',
      timestamp: p.purchasedAt,
      status: p.status,
      amount: p.pricePaid,
    })),
    ...incomeClaimHistory.map((e) => ({
      id: e.id,
      label: e.description,
      category: 'income',
      timestamp: e.timestamp,
      status: e.status,
      amount: e.amount,
    })),
  ].sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

  res.json({
    profile,
    invitedBy,
    teamMembers,
    deposits,
    withdrawals,
    purchasedPlans,
    incomeClaimHistory,
    feedbackMessages,
    activityTimeline,
  });
});

adminRouter.patch('/customers/:id/withdrawal-window', (req: AuthenticatedRequest, res) => {
  const customerId = req.params.id;
  const { startHour, endHour, note } = req.body as {
    startHour?: number | null;
    endHour?: number | null;
    note?: string;
  };

  const row = db
    .prepare("SELECT * FROM users WHERE id = ? AND role = 'customer'")
    .get(customerId) as Record<string, unknown> | undefined;
  if (!row) {
    res.status(404).json({ error: 'Customer not found.' });
    return;
  }

  const normalizedStart =
    startHour === null || startHour === undefined || startHour === ('' as unknown)
      ? null
      : Math.max(0, Math.min(23, Math.floor(Number(startHour))));
  const normalizedEnd =
    endHour === null || endHour === undefined || endHour === ('' as unknown)
      ? null
      : Math.max(0, Math.min(23, Math.floor(Number(endHour))));

  if (
    (normalizedStart !== null && Number.isNaN(normalizedStart)) ||
    (normalizedEnd !== null && Number.isNaN(normalizedEnd))
  ) {
    res.status(400).json({ error: 'Hours must be valid numbers between 0 and 23.' });
    return;
  }

  const cleanNote = note ? String(note).trim().slice(0, 180) : null;

  db.prepare(
    `UPDATE users SET custom_withdraw_start_hour = ?, custom_withdraw_end_hour = ?, custom_withdraw_note = ? WHERE id = ?`
  ).run(normalizedStart, normalizedEnd, cleanNote, customerId);

  const scheduleDesc =
    normalizedStart !== null && normalizedEnd !== null
      ? `${String(normalizedStart).padStart(2, '0')}:00–${String(normalizedEnd).padStart(2, '0')}:00`
      : 'Global default schedule';

  pushNotificationServer(
    customerId,
    'withdrawal',
    'Withdrawal Schedule Updated',
    `Your withdrawal processing window is now ${scheduleDesc}${cleanNote ? ` (${cleanNote})` : ''}.`
  );

  pushAuditLogServer(
    req.auth!.userId,
    req.auth!.usernameOrPhone,
    'SET_CUSTOMER_WITHDRAW_TIME',
    'Updated',
    'customer',
    customerId,
    cleanNote || `Set withdrawal hours to ${scheduleDesc}`,
    `${String(row.full_phone)} · ${scheduleDesc}`
  );

  const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(customerId) as Record<string, unknown>;
  res.json(rowToUserProfile(updated));
});

adminRouter.patch('/customers/:id/status', (req: AuthenticatedRequest, res) => {
  const customerId = req.params.id;
  const { status, reason } = req.body as { status?: AccountStatus; reason?: string };
  if (status !== 'active' && status !== 'restricted') {
    res.status(400).json({ error: 'Invalid customer status.' });
    return;
  }

  const row = db
    .prepare("SELECT * FROM users WHERE id = ? AND role = 'customer'")
    .get(customerId) as Record<string, unknown> | undefined;
  if (!row) {
    res.status(404).json({ error: 'Customer not found.' });
    return;
  }

  db.prepare('UPDATE users SET status = ? WHERE id = ?').run(status, customerId);
  pushAuditLogServer(
    req.auth!.userId,
    req.auth!.usernameOrPhone,
    'UPDATE_CUSTOMER_STATUS',
    status === 'active' ? 'Activated' : 'Restricted',
    'customer',
    customerId,
    (reason || '').trim() || `Account marked ${status}`,
    String(row.full_phone)
  );

  const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(customerId) as Record<string, unknown>;
  res.json(rowToUserProfile(updated));
});

adminRouter.get('/deposits', (_req, res) => {
  const rows = db.prepare('SELECT * FROM recharge_requests ORDER BY submitted_at DESC').all() as Record<
    string,
    unknown
  >[];
  res.json(rows.map(rowToRecharge));
});

adminRouter.post('/deposits/:id/review', (req: AuthenticatedRequest, res) => {
  const requestId = req.params.id;
  const { decision, reason } = req.body as { decision?: 'approved' | 'rejected'; reason?: string };

  if (decision !== 'approved' && decision !== 'rejected') {
    res.status(400).json({ error: 'Decision must be approved or rejected.' });
    return;
  }
  const cleanReason = (reason || '').trim();
  if (decision === 'rejected' && cleanReason.length < 3) {
    res.status(400).json({ error: 'Rejection reason is required (min 3 characters).' });
    return;
  }

  try {
    db.exec('BEGIN IMMEDIATE');
    const row = db.prepare('SELECT * FROM recharge_requests WHERE id = ?').get(requestId) as
      | Record<string, unknown>
      | undefined;
    if (!row) {
      db.exec('ROLLBACK');
      res.status(404).json({ error: 'Deposit request not found.' });
      return;
    }
    if (row.status !== 'pending') {
      db.exec('ROLLBACK');
      res.status(409).json({ error: 'This deposit request was already processed.' });
      return;
    }

    const now = new Date().toISOString();
    const finalReason = cleanReason || `Deposit ${decision}`;
    db.prepare(
      'UPDATE recharge_requests SET status = ?, reviewed_at = ?, reviewed_by = ?, review_reason = ? WHERE id = ?'
    ).run(decision, now, req.auth!.usernameOrPhone, finalReason, requestId);

    if (decision === 'approved') {
      appendLedgerEntryServer({
        userId: String(row.user_id),
        type: 'recharge_credit',
        amount: Number(row.amount),
        description: `Approved deposit (${String(row.reference_number)})`,
        referenceId: requestId,
        actor: `admin:${req.auth!.usernameOrPhone}`,
        auditReason: finalReason,
      });
    }

    pushNotificationServer(
      String(row.user_id),
      'recharge',
      `Deposit ${decision === 'approved' ? 'Approved' : 'Rejected'}`,
      decision === 'approved'
        ? `Your deposit ${requestId} for Br ${Number(row.amount).toLocaleString()} has been approved and credited.`
        : `Your deposit ${requestId} for Br ${Number(row.amount).toLocaleString()} was rejected: ${finalReason}`
    );

    pushAuditLogServer(
      req.auth!.userId,
      req.auth!.usernameOrPhone,
      decision === 'approved' ? 'APPROVE_DEPOSIT' : 'REJECT_DEPOSIT',
      decision === 'approved' ? 'Approved' : 'Rejected',
      'recharge',
      requestId,
      finalReason,
      `Br ${Number(row.amount).toLocaleString()} · ${String(row.user_phone)}`
    );

    db.exec('COMMIT');
    const updated = db.prepare('SELECT * FROM recharge_requests WHERE id = ?').get(requestId) as Record<
      string,
      unknown
    >;
    res.json(rowToRecharge(updated));
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore rollback error
    }
    res.status(409).json({ error: err instanceof Error ? err.message : 'Unable to process deposit.' });
  }
});

adminRouter.get('/withdrawals', (_req, res) => {
  const rows = db.prepare('SELECT * FROM withdrawal_requests ORDER BY submitted_at DESC').all() as Record<
    string,
    unknown
  >[];
  res.json(rows.map((r) => rowToWithdrawal(r, hasLedgerSufficiency(String(r.user_id)))));
});

adminRouter.post('/withdrawals/:id/review', (req: AuthenticatedRequest, res) => {
  const requestId = req.params.id;
  const { decision, reason, scheduledProcessAt } = req.body as {
    decision?: 'approved' | 'rejected' | 'completed';
    reason?: string;
    scheduledProcessAt?: string;
  };

  if (decision !== 'approved' && decision !== 'rejected' && decision !== 'completed') {
    res.status(400).json({ error: 'Invalid withdrawal decision.' });
    return;
  }
  const cleanReason = (reason || '').trim();
  if (decision === 'rejected' && cleanReason.length < 3) {
    res.status(400).json({ error: 'Rejection reason is required (min 3 characters).' });
    return;
  }

  try {
    db.exec('BEGIN IMMEDIATE');
    const row = db.prepare('SELECT * FROM withdrawal_requests WHERE id = ?').get(requestId) as
      | Record<string, unknown>
      | undefined;
    if (!row) {
      db.exec('ROLLBACK');
      res.status(404).json({ error: 'Withdrawal request not found.' });
      return;
    }
    if (row.status === 'rejected' || row.status === 'completed') {
      db.exec('ROLLBACK');
      res.status(409).json({ error: 'This withdrawal request is already finalized.' });
      return;
    }
    if (decision === 'approved' && row.status === 'approved' && !scheduledProcessAt) {
      db.exec('ROLLBACK');
      res.status(409).json({ error: 'This withdrawal request is already approved.' });
      return;
    }

    if ((decision === 'approved' || decision === 'completed') && !hasLedgerSufficiency(String(row.user_id))) {
      db.exec('ROLLBACK');
      res.status(409).json({ error: 'Server ledger check failed: insufficient held balance for this withdrawal.' });
      return;
    }

    const now = new Date().toISOString();
    const finalReason = cleanReason || `Withdrawal ${decision}`;
    const nextSchedule =
      scheduledProcessAt && scheduledProcessAt.trim()
        ? scheduledProcessAt.trim()
        : row.scheduled_process_at
        ? String(row.scheduled_process_at)
        : null;

    db.prepare(
      `UPDATE withdrawal_requests
       SET status = ?, reviewed_at = ?, reviewed_by = ?, review_reason = ?, scheduled_process_at = ?
       WHERE id = ?`
    ).run(decision, now, req.auth!.usernameOrPhone, finalReason, nextSchedule, requestId);

    if (decision === 'rejected') {
      appendLedgerEntryServer({
        userId: String(row.user_id),
        type: 'withdrawal_reversal',
        amount: Number(row.gross_amount),
        description: `Reversal of rejected withdrawal ${requestId}`,
        referenceId: requestId,
        actor: `admin:${req.auth!.usernameOrPhone}`,
        auditReason: finalReason,
      });
    }

    const scheduleNotice = nextSchedule ? ` Processing time: ${nextSchedule}.` : '';
    pushNotificationServer(
      String(row.user_id),
      'withdrawal',
      `Withdrawal ${decision.charAt(0).toUpperCase() + decision.slice(1)}`,
      decision === 'rejected'
        ? `Withdrawal ${requestId} (Br ${Number(row.gross_amount).toLocaleString()}) was rejected: ${finalReason}. Funds restored.`
        : `Withdrawal ${requestId} (Net Br ${Number(row.net_amount).toLocaleString()}) is now ${decision}.${scheduleNotice}`
    );

    pushAuditLogServer(
      req.auth!.userId,
      req.auth!.usernameOrPhone,
      `${decision.toUpperCase()}_WITHDRAWAL`,
      decision.charAt(0).toUpperCase() + decision.slice(1),
      'withdrawal',
      requestId,
      finalReason,
      `Gross Br ${Number(row.gross_amount).toLocaleString()} · Net Br ${Number(row.net_amount).toLocaleString()}${scheduleNotice}`
    );

    db.exec('COMMIT');
    const updated = db.prepare('SELECT * FROM withdrawal_requests WHERE id = ?').get(requestId) as Record<
      string,
      unknown
    >;
    res.json(rowToWithdrawal(updated, hasLedgerSufficiency(String(row.user_id))));
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore rollback error
    }
    res.status(409).json({ error: err instanceof Error ? err.message : 'Unable to process withdrawal.' });
  }
});

adminRouter.get('/feedback', (_req, res) => {
  const rows = db.prepare('SELECT * FROM support_messages ORDER BY submitted_at DESC').all() as Record<
    string,
    unknown
  >[];
  res.json(rows.map(rowToSupportMessage));
});

adminRouter.patch('/feedback/:id/status', (req: AuthenticatedRequest, res) => {
  const id = req.params.id;
  const { status } = req.body as { status?: 'read' | 'resolved' };
  if (status !== 'read' && status !== 'resolved') {
    res.status(400).json({ error: 'Status must be read or resolved.' });
    return;
  }

  const row = db.prepare('SELECT * FROM support_messages WHERE id = ?').get(id) as
    | Record<string, unknown>
    | undefined;
  if (!row) {
    res.status(404).json({ error: 'Feedback message not found.' });
    return;
  }

  const nextStatus = status === 'read' && row.status !== 'open' ? String(row.status) : status;
  db.prepare('UPDATE support_messages SET is_read_by_admin = 1, status = ? WHERE id = ?').run(nextStatus, id);

  pushAuditLogServer(
    req.auth!.userId,
    req.auth!.usernameOrPhone,
    status === 'resolved' ? 'RESOLVE_FEEDBACK' : 'MARK_FEEDBACK_READ',
    status === 'resolved' ? 'Resolved' : 'Read',
    'support',
    id,
    `Marked feedback ${id} as ${status}`,
    String(row.user_phone)
  );

  const updated = db.prepare('SELECT * FROM support_messages WHERE id = ?').get(id) as Record<string, unknown>;
  res.json(rowToSupportMessage(updated));
});

adminRouter.post('/feedback/:id/reply', (req: AuthenticatedRequest, res) => {
  const id = req.params.id;
  const { reply } = req.body as { reply?: string };
  const cleanReply = (reply || '').trim();
  if (cleanReply.length < 2) {
    res.status(400).json({ error: 'Reply message is required.' });
    return;
  }

  const row = db.prepare('SELECT * FROM support_messages WHERE id = ?').get(id) as
    | Record<string, unknown>
    | undefined;
  if (!row) {
    res.status(404).json({ error: 'Feedback message not found.' });
    return;
  }

  const now = new Date().toISOString();
  db.prepare(
    'UPDATE support_messages SET admin_reply = ?, replied_at = ?, replied_by = ?, status = ?, is_read_by_admin = 1 WHERE id = ?'
  ).run(cleanReply, now, req.auth!.usernameOrPhone, 'replied', id);

  pushNotificationServer(
    String(row.user_id),
    'support',
    `Support Reply: ${String(row.subject)}`,
    cleanReply
  );

  pushAuditLogServer(
    req.auth!.userId,
    req.auth!.usernameOrPhone,
    'REPLY_FEEDBACK',
    'Replied',
    'support',
    id,
    'Replied to customer feedback',
    `Subject: ${String(row.subject)}`
  );

  const updated = db.prepare('SELECT * FROM support_messages WHERE id = ?').get(id) as Record<string, unknown>;
  res.json(rowToSupportMessage(updated));
});

adminRouter.post('/uploads/broadcast', (req, res) => {
  try {
    const { filename, mimeType, dataBase64 } = req.body as {
      filename?: string;
      mimeType?: string;
      dataBase64?: string;
    };
    if (!dataBase64) {
      res.status(400).json({ error: 'Image payload required.' });
      return;
    }
    const saved = saveValidatedImageUpload({ filename, mimeType, dataBase64 });
    res.json(saved);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid image upload.' });
  }
});

adminRouter.get('/broadcasts', (_req, res) => {
  const rows = db.prepare('SELECT * FROM announcements ORDER BY created_at DESC').all() as Record<
    string,
    unknown
  >[];
  res.json(rows.map(rowToAnnouncement));
});

adminRouter.post('/broadcasts', (req: AuthenticatedRequest, res) => {
  const { title, highlights, ctaLabel, imageUrl, targetUserId } = req.body as {
    title?: string;
    highlights?: string[];
    ctaLabel?: string;
    imageUrl?: string;
    targetUserId?: string;
  };
  const cleanTitle = (title || '').trim();
  if (cleanTitle.length < 2) {
    res.status(400).json({ error: 'Announcement title is required.' });
    return;
  }
  const cleanHighlights = Array.isArray(highlights)
    ? highlights.map((h) => String(h).trim()).filter(Boolean)
    : [];
  const safeImageUrl =
    imageUrl && imageUrl.startsWith('/api/uploads/') ? imageUrl : null;
  const target = targetUserId && targetUserId !== 'all' ? targetUserId : 'all';

  if (target !== 'all') {
    const targetUser = db
      .prepare("SELECT id FROM users WHERE id = ? AND role = 'customer'")
      .get(target) as { id: string } | undefined;
    if (!targetUser) {
      res.status(404).json({ error: 'Selected target customer not found.' });
      return;
    }
  }

  const id = generateServerId('ANN');
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO announcements (id, title, highlights_json, cta_label, image_url, target_user_id, is_active, created_at, created_by)
     VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)`
  ).run(
    id,
    cleanTitle,
    JSON.stringify(cleanHighlights.length > 0 ? cleanHighlights : ['Notice posted by ROYAL Admin.']),
    (ctaLabel || '').trim() || 'Acknowledge',
    safeImageUrl,
    target,
    now,
    req.auth!.usernameOrPhone
  );

  pushNotificationServer(
    target,
    'announcement',
    cleanTitle,
    cleanHighlights.join(' · ') || 'New notice from ROYAL Admin.',
    safeImageUrl || undefined
  );

  pushAuditLogServer(
    req.auth!.userId,
    req.auth!.usernameOrPhone,
    'CREATE_BROADCAST',
    'Published',
    'announcement',
    id,
    `Broadcast sent to ${target === 'all' ? 'All Customers' : target}`,
    cleanTitle
  );

  const created = db.prepare('SELECT * FROM announcements WHERE id = ?').get(id) as Record<string, unknown>;
  res.json(rowToAnnouncement(created));
});

adminRouter.patch('/broadcasts/:id/toggle', (req: AuthenticatedRequest, res) => {
  const id = req.params.id;
  const { isActive } = req.body as { isActive?: boolean };
  const row = db.prepare('SELECT * FROM announcements WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  if (!row) {
    res.status(404).json({ error: 'Broadcast not found.' });
    return;
  }
  const nextActive = typeof isActive === 'boolean' ? isActive : !Boolean(row.is_active);
  db.prepare('UPDATE announcements SET is_active = ? WHERE id = ?').run(nextActive ? 1 : 0, id);

  pushAuditLogServer(
    req.auth!.userId,
    req.auth!.usernameOrPhone,
    nextActive ? 'ENABLE_BROADCAST' : 'DISABLE_BROADCAST',
    nextActive ? 'Enabled' : 'Disabled',
    'announcement',
    id,
    `Broadcast ${nextActive ? 'enabled' : 'disabled'}`,
    String(row.title)
  );

  const updated = db.prepare('SELECT * FROM announcements WHERE id = ?').get(id) as Record<string, unknown>;
  res.json(rowToAnnouncement(updated));
});

adminRouter.get('/payment-settings', (_req, res) => {
  const rows = db
    .prepare('SELECT * FROM payment_settings ORDER BY direction ASC, updated_at DESC')
    .all() as Record<string, unknown>[];
  res.json(rows.map(rowToPaymentSetting));
});

adminRouter.post('/payment-settings', (req: AuthenticatedRequest, res) => {
  const { direction, methodName, accountName, accountNumber, instructions, isEnabled } = req.body as {
    direction?: 'deposit' | 'withdrawal';
    methodName?: string;
    accountName?: string;
    accountNumber?: string;
    instructions?: string;
    isEnabled?: boolean;
  };

  if (direction !== 'deposit' && direction !== 'withdrawal') {
    res.status(400).json({ error: 'Direction must be deposit or withdrawal.' });
    return;
  }
  if (!methodName?.trim() || !accountName?.trim() || !accountNumber?.trim()) {
    res.status(400).json({ error: 'Method name, account name, and account/channel number are required.' });
    return;
  }

  const id = generateServerId(direction === 'deposit' ? 'PAY-DEP' : 'PAY-WDR');
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO payment_settings (id, direction, method_name, account_name, account_number, instructions, is_enabled, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    direction,
    methodName.trim(),
    accountName.trim(),
    accountNumber.trim(),
    instructions?.trim() || null,
    isEnabled !== false ? 1 : 0,
    now
  );

  pushAuditLogServer(
    req.auth!.userId,
    req.auth!.usernameOrPhone,
    'ADD_PAYMENT_METHOD',
    'Created',
    'payment_settings',
    id,
    `Added ${direction} method: ${methodName.trim()}`,
    `${accountName.trim()} (${accountNumber.trim()})`
  );

  const created = db.prepare('SELECT * FROM payment_settings WHERE id = ?').get(id) as Record<string, unknown>;
  res.json(rowToPaymentSetting(created));
});

adminRouter.patch('/payment-settings/:id', (req: AuthenticatedRequest, res) => {
  const id = req.params.id;
  const row = db.prepare('SELECT * FROM payment_settings WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  if (!row) {
    res.status(404).json({ error: 'Payment method setting not found.' });
    return;
  }

  const { methodName, accountName, accountNumber, instructions, isEnabled } = req.body as {
    methodName?: string;
    accountName?: string;
    accountNumber?: string;
    instructions?: string;
    isEnabled?: boolean;
  };

  const nextMethod = methodName !== undefined ? methodName.trim() : String(row.method_name);
  const nextAccName = accountName !== undefined ? accountName.trim() : String(row.account_name);
  const nextAccNum = accountNumber !== undefined ? accountNumber.trim() : String(row.account_number);
  const nextInst = instructions !== undefined ? instructions.trim() : row.instructions ? String(row.instructions) : null;
  const nextEnabled = typeof isEnabled === 'boolean' ? (isEnabled ? 1 : 0) : Number(row.is_enabled);

  if (!nextMethod || !nextAccName || !nextAccNum) {
    res.status(400).json({ error: 'Method name, account name, and account number cannot be empty.' });
    return;
  }

  const now = new Date().toISOString();
  db.prepare(
    `UPDATE payment_settings
     SET method_name = ?, account_name = ?, account_number = ?, instructions = ?, is_enabled = ?, updated_at = ?
     WHERE id = ?`
  ).run(nextMethod, nextAccName, nextAccNum, nextInst, nextEnabled, now, id);

  pushAuditLogServer(
    req.auth!.userId,
    req.auth!.usernameOrPhone,
    'UPDATE_PAYMENT_SETTING',
    nextEnabled ? 'Enabled/Updated' : 'Disabled/Updated',
    'payment_settings',
    id,
    `Updated ${String(row.direction)} method ${nextMethod}`,
    `Account: ${nextAccName} · ${nextAccNum}`
  );

  const updated = db.prepare('SELECT * FROM payment_settings WHERE id = ?').get(id) as Record<string, unknown>;
  res.json(rowToPaymentSetting(updated));
});

adminRouter.put('/payment-config', (req: AuthenticatedRequest, res) => {
  const {
    minRechargeAmount,
    minWithdrawalAmount,
    withdrawalFeeRate,
    withdrawalWindowStartHour,
    withdrawalWindowEndHour,
    withdrawalDaysLabel,
  } = req.body as Partial<{
    minRechargeAmount: number;
    minWithdrawalAmount: number;
    withdrawalFeeRate: number;
    withdrawalWindowStartHour: number;
    withdrawalWindowEndHour: number;
    withdrawalDaysLabel: string;
  }>;

  const cfg = getConfigFromDb();
  if (typeof minRechargeAmount === 'number' && Number.isFinite(minRechargeAmount) && minRechargeAmount >= 1) {
    cfg.minRechargeAmount = minRechargeAmount;
  }
  if (typeof minWithdrawalAmount === 'number' && Number.isFinite(minWithdrawalAmount) && minWithdrawalAmount >= 1) {
    cfg.minWithdrawalAmount = minWithdrawalAmount;
  }
  if (typeof withdrawalFeeRate === 'number' && Number.isFinite(withdrawalFeeRate) && withdrawalFeeRate >= 0 && withdrawalFeeRate <= 0.5) {
    cfg.withdrawalFeeRate = withdrawalFeeRate;
  }
  if (typeof withdrawalWindowStartHour === 'number' && withdrawalWindowStartHour >= 0 && withdrawalWindowStartHour <= 23) {
    cfg.withdrawalWindowStartHour = Math.floor(withdrawalWindowStartHour);
  }
  if (typeof withdrawalWindowEndHour === 'number' && withdrawalWindowEndHour >= 0 && withdrawalWindowEndHour <= 23) {
    cfg.withdrawalWindowEndHour = Math.floor(withdrawalWindowEndHour);
  }
  if (typeof withdrawalDaysLabel === 'string' && withdrawalDaysLabel.trim()) {
    cfg.withdrawalDaysLabel = withdrawalDaysLabel.trim();
  }

  saveConfigToDb(cfg);

  pushAuditLogServer(
    req.auth!.userId,
    req.auth!.usernameOrPhone,
    'UPDATE_PAYMENT_CONFIG',
    'Updated',
    'payment_settings',
    'global-payment-config',
    'Updated deposit/withdrawal limits & schedule',
    `Min Deposit Br ${cfg.minRechargeAmount} · Min Withdraw Br ${cfg.minWithdrawalAmount} · Fee ${Math.round(cfg.withdrawalFeeRate * 100)}%`
  );

  res.json(cfg);
});

adminRouter.get('/plans', (_req, res) => {
  const rows = db.prepare('SELECT * FROM vip_plans ORDER BY tier_number ASC').all() as Record<string, unknown>[];
  res.json(rows.map(rowToPlan));
});

adminRouter.patch('/plans/:id', (req: AuthenticatedRequest, res) => {
  const id = req.params.id;
  const { isActive, purchaseRestriction, reason } = req.body as {
    isActive?: boolean;
    purchaseRestriction?: number;
    reason?: string;
  };
  const row = db.prepare('SELECT * FROM vip_plans WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  if (!row) {
    res.status(404).json({ error: 'VIP plan not found.' });
    return;
  }
  const nextActive = typeof isActive === 'boolean' ? (isActive ? 1 : 0) : Number(row.is_active);
  const nextRestr =
    typeof purchaseRestriction === 'number' && purchaseRestriction >= 1
      ? Math.floor(purchaseRestriction)
      : Number(row.purchase_restriction);

  db.prepare('UPDATE vip_plans SET is_active = ?, purchase_restriction = ? WHERE id = ?').run(nextActive, nextRestr, id);

  pushAuditLogServer(
    req.auth!.userId,
    req.auth!.usernameOrPhone,
    'UPDATE_PLAN_CONFIG',
    nextActive ? 'Activated' : 'Paused',
    'plan',
    id,
    (reason || '').trim() || `Updated ${String(row.name)}`,
    `Active=${Boolean(nextActive)}, Limit=${nextRestr}`
  );

  const updated = db.prepare('SELECT * FROM vip_plans WHERE id = ?').get(id) as Record<string, unknown>;
  res.json(rowToPlan(updated));
});

adminRouter.get('/gift-codes', (_req, res) => {
  const rows = db.prepare('SELECT * FROM gift_codes ORDER BY created_at DESC').all() as Record<string, unknown>[];
  res.json(rows.map(rowToGiftCode));
});

adminRouter.post('/gift-codes', (req: AuthenticatedRequest, res) => {
  const { code, demoAmount, maxRedemptions, description } = req.body as {
    code?: string;
    demoAmount?: number;
    maxRedemptions?: number;
    description?: string;
  };
  const cleanCode = (code || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  if (cleanCode.length < 4) {
    res.status(400).json({ error: 'Code must be at least 4 characters.' });
    return;
  }
  if (!demoAmount || Number(demoAmount) <= 0) {
    res.status(400).json({ error: 'Gift amount must be positive.' });
    return;
  }
  const exists = db.prepare('SELECT id FROM gift_codes WHERE UPPER(code) = ?').get(cleanCode);
  if (exists) {
    res.status(409).json({ error: 'Gift code already exists.' });
    return;
  }

  const id = generateServerId('GC');
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO gift_codes (id, code, demo_amount, max_redemptions, redeemed_count, is_active, description, created_at)
     VALUES (?, ?, ?, ?, 0, 1, ?, ?)`
  ).run(id, cleanCode, Number(demoAmount), Math.max(1, Math.floor(Number(maxRedemptions || 50))), (description || '').trim() || 'Admin created code', now);

  pushAuditLogServer(
    req.auth!.userId,
    req.auth!.usernameOrPhone,
    'CREATE_GIFT_CODE',
    'Created',
    'gift_code',
    id,
    `Created ${cleanCode} for Br ${Number(demoAmount)}`,
    undefined
  );

  const created = db.prepare('SELECT * FROM gift_codes WHERE id = ?').get(id) as Record<string, unknown>;
  res.json(rowToGiftCode(created));
});

adminRouter.patch('/gift-codes/:id', (req: AuthenticatedRequest, res) => {
  const id = req.params.id;
  const { isActive, reason } = req.body as { isActive?: boolean; reason?: string };
  const row = db.prepare('SELECT * FROM gift_codes WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  if (!row) {
    res.status(404).json({ error: 'Gift code not found.' });
    return;
  }
  const nextActive = typeof isActive === 'boolean' ? (isActive ? 1 : 0) : Number(row.is_active) ? 0 : 1;
  db.prepare('UPDATE gift_codes SET is_active = ? WHERE id = ?').run(nextActive, id);

  pushAuditLogServer(
    req.auth!.userId,
    req.auth!.usernameOrPhone,
    nextActive ? 'ACTIVATE_GIFT_CODE' : 'DEACTIVATE_GIFT_CODE',
    nextActive ? 'Activated' : 'Deactivated',
    'gift_code',
    id,
    (reason || '').trim() || `Code ${String(row.code)} status updated`
  );

  const updated = db.prepare('SELECT * FROM gift_codes WHERE id = ?').get(id) as Record<string, unknown>;
  res.json(rowToGiftCode(updated));
});

adminRouter.get('/audit-logs', (_req, res) => {
  const rows = db.prepare('SELECT * FROM audit_logs ORDER BY timestamp DESC').all() as Record<string, unknown>[];
  res.json(rows.map(rowToAuditLog));
});
