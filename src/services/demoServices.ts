import type {
  Announcement,
  AppNotification,
  AuditLogEntry,
  AuthSession,
  DemoConfig,
  DemoDatabase,
  GiftCode,
  GiftCodeRedemption,
  LedgerEntry,
  MaskedBankMethod,
  PurchasedPlan,
  RechargeRequest,
  StoredUserRecord,
  SupportMessage,
  TeamMemberSummary,
  UserProfile,
  UserRole,
  VipPlan,
  WithdrawalRequest,
} from '../types';
import { hashSecretDemo, verifySecretDemo } from '../utils/crypto';
import { generateId, maskPhoneNumber } from '../utils/format';
import {
  calculateTeamRewardProgress,
  calculateWalletFromLedger,
  calculateWithdrawalBreakdown,
  isWithinWithdrawalWindow,
  roundCurrency,
} from '../utils/ledgerMath';
import {
  normalizePhoneDigits,
  validateBankAccountSetup,
  validateConfirmPassword,
  validateEthiopiaPhone,
  validateLoginPassword,
  validateNumericInvitationCode,
  validateTransactionPasswordSetup,
} from '../utils/validation';
import {
  loadDemoDatabase,
  loadSession,
  resetDemoDatabase,
  saveDemoDatabase,
  saveSession,
} from '../demo/demoDb';
import type {
  BankAccountInput,
  IAdminConfigAndAuditService,
  IAuthService,
  IDemoRequestsService,
  ILedgerService,
  INotificationService,
  IPlansService,
  ITeamAndReferralService,
  IUserProfileService,
  IWalletService,
  LoginInput,
  RegisterInput,
} from './interfaces';

function withDb<T>(fn: (db: DemoDatabase) => T): T {
  const db = loadDemoDatabase();
  const result = fn(db);
  saveDemoDatabase(db);
  return result;
}

function toSafeUserProfile(record: StoredUserRecord): UserProfile {
  const { passwordHash: _passwordHash, transactionPinHash, ...safe } = record;
  return {
    ...safe,
    hasTransactionPassword: Boolean(transactionPinHash),
  };
}

function requireActiveAdmin(db: DemoDatabase, explicitAdminId?: string): StoredUserRecord {
  const session = loadSession();
  if (!session || session.role !== 'admin') {
    throw new Error('Unauthorized: Active administrator session required.');
  }
  const targetAdminId = explicitAdminId || session.userId;
  if (explicitAdminId && session.userId !== explicitAdminId) {
    throw new Error('Unauthorized: Administrator identity mismatch.');
  }
  const admin = db.users.find(
    (u) => u.id === targetAdminId && u.role === 'admin' && u.status === 'active'
  );
  if (!admin) {
    throw new Error('Unauthorized: Administrator role could not be verified.');
  }
  return admin;
}

function appendLedgerEntry(
  db: DemoDatabase,
  entry: Omit<LedgerEntry, 'id' | 'timestamp' | 'status'>
): LedgerEntry {
  const fullEntry: LedgerEntry = {
    ...entry,
    id: generateId('TXN'),
    timestamp: new Date().toISOString(),
    status: 'posted',
  };
  db.ledger.unshift(fullEntry);
  return fullEntry;
}

function pushNotification(
  db: DemoDatabase,
  userId: string | 'all',
  category: AppNotification['category'],
  title: string,
  body: string
): void {
  db.notifications.unshift({
    id: generateId('NTF'),
    userId,
    category,
    title,
    body,
    isRead: false,
    createdAt: new Date().toISOString(),
  });
}

function pushAuditLog(
  db: DemoDatabase,
  actorId: string,
  actorName: string,
  action: string,
  decision: string,
  targetType: AuditLogEntry['targetType'],
  targetId: string,
  reason: string,
  details?: string
): void {
  db.auditLogs.unshift({
    id: generateId('AUD'),
    actorId,
    actorName,
    action,
    decision,
    targetType,
    targetId,
    reason,
    timestamp: new Date().toISOString(),
    details,
  });
}

function buildTeamMembersForUser(db: DemoDatabase, rootUser: StoredUserRecord): TeamMemberSummary[] {
  const customers = db.users.filter((u) => u.role === 'customer');
  const byCode = new Map<string, StoredUserRecord[]>();
  for (const user of customers) {
    if (user.referredByCode) {
      const list = byCode.get(user.referredByCode) || [];
      list.push(user);
      byCode.set(user.referredByCode, list);
    }
  }

  const level1Users = byCode.get(rootUser.invitationCode) || [];
  const level2Users: StoredUserRecord[] = [];
  for (const u1 of level1Users) {
    level2Users.push(...(byCode.get(u1.invitationCode) || []));
  }
  const level3Users: StoredUserRecord[] = [];
  for (const u2 of level2Users) {
    level3Users.push(...(byCode.get(u2.invitationCode) || []));
  }

  const toSummary = (u: StoredUserRecord, level: 1 | 2 | 3): TeamMemberSummary => {
    const userLedger = db.ledger.filter((e) => e.userId === u.id && e.status === 'posted');
    const demoTopUpTotal = roundCurrency(
      userLedger
        .filter((e) => e.type === 'recharge_credit')
        .reduce((sum, e) => sum + e.amount, 0)
    );
    const demoPlanPurchaseTotal = roundCurrency(
      userLedger
        .filter((e) => e.type === 'plan_purchase_debit')
        .reduce((sum, e) => sum + Math.abs(e.amount), 0)
    );
    const rate =
      level === 1
        ? db.config.level1Percent / 100
        : level === 2
        ? db.config.level2Percent / 100
        : db.config.level3Percent / 100;

    return {
      userId: u.id,
      displayName: u.displayName,
      safeIdentifier: `ID-${u.invitationCode} (${maskPhoneNumber(u.fullPhone)})`,
      level,
      registeredAt: u.createdAt,
      status: u.status,
      hasEligibleDemoActivity: demoPlanPurchaseTotal > 0 || demoTopUpTotal > 0,
      demoTopUpTotal,
      demoPlanPurchaseTotal,
      demoRewardPreview: roundCurrency(demoPlanPurchaseTotal * rate),
    };
  };

  return [
    ...level1Users.map((u) => toSummary(u, 1)),
    ...level2Users.map((u) => toSummary(u, 2)),
    ...level3Users.map((u) => toSummary(u, 3)),
  ];
}

export const authService: IAuthService = {
  async getSession() {
    const session = loadSession();
    if (!session) return null;
    const db = loadDemoDatabase();
    const user = db.users.find((u) => u.id === session.userId && u.role === session.role);
    if (!user) {
      saveSession(null);
      return null;
    }
    return session;
  },

  async verifyAdminAuthorization() {
    const db = loadDemoDatabase();
    const admin = requireActiveAdmin(db);
    return toSafeUserProfile(admin);
  },

  async registerCustomer(input: RegisterInput) {
    const phoneCheck = validateEthiopiaPhone(input.phoneNumber);
    if (!phoneCheck.valid) throw new Error(phoneCheck.error || 'Invalid phone number.');

    const passCheck = validateLoginPassword(input.password);
    if (!passCheck.valid) throw new Error(passCheck.error || 'Invalid password.');

    const confirmCheck = validateConfirmPassword(input.password, input.confirmPassword);
    if (!confirmCheck.valid) throw new Error(confirmCheck.error || 'Passwords do not match.');

    const inviteCheck = validateNumericInvitationCode(input.invitationCode);
    if (!inviteCheck.valid) throw new Error(inviteCheck.error || 'Invalid invitation code.');

    const digits = normalizePhoneDigits(input.phoneNumber).replace(/^0+/, '');
    const fullPhone = `${input.countryCode}${digits}`;
    const passwordHash = await hashSecretDemo(input.password);

    return withDb((db) => {
      const duplicate = db.users.some(
        (u) => u.fullPhone === fullPhone || u.phoneNumber === digits || u.phoneNumber === `0${digits}`
      );
      if (duplicate) {
        throw new Error('This phone number is already registered in the demo system.');
      }

      const existingCodes = new Set(db.users.map((u) => u.invitationCode));
      let nextCodeNum = 100000 + db.users.length + 1;
      while (existingCodes.has(String(nextCodeNum))) {
        nextCodeNum += 1;
      }

      const newUser: StoredUserRecord = {
        id: generateId('USR'),
        role: 'customer',
        displayName: `Royal Member ${digits.slice(-4)}`,
        countryCode: input.countryCode,
        phoneNumber: digits,
        fullPhone,
        passwordHash,
        invitationCode: String(nextCodeNum),
        referredByCode: input.invitationCode.trim(),
        status: 'active',
        createdAt: new Date().toISOString(),
        maskedBankMethods: [],
      };

      db.users.push(newUser);
      pushNotification(
        db,
        newUser.id,
        'announcement',
        'Welcome to ROYAL Demo',
        `Demo account ready. Invitation code: ${newUser.invitationCode}. Configure Bank Account and Transaction Password before demo withdrawals.`
      );
      return toSafeUserProfile(newUser);
    });
  },

  async login(input: LoginInput) {
    const db = loadDemoDatabase();
    const raw = input.identifier.trim();
    const digits = normalizePhoneDigits(raw).replace(/^251/, '').replace(/^0+/, '');

    const user = db.users.find((u) => {
      if (u.username && u.username.toLowerCase() === raw.toLowerCase()) return true;
      const uDigits = u.phoneNumber.replace(/^0+/, '');
      return u.fullPhone === raw || (digits.length >= 6 && uDigits === digits);
    });

    if (!user) {
      throw new Error('Invalid phone number, username, or password.');
    }

    const matches = await verifySecretDemo(input.password, user.passwordHash);
    if (!matches) {
      throw new Error('Incorrect password.');
    }

    const session: AuthSession = {
      userId: user.id,
      role: user.role,
      issuedAt: new Date().toISOString(),
    };
    saveSession(session);
    return { session, user: toSafeUserProfile(user) };
  },

  async loginDemoRole(role: UserRole) {
    const db = loadDemoDatabase();
    const user =
      role === 'admin'
        ? db.users.find((u) => u.role === 'admin')
        : db.users.find((u) => u.id === 'usr_cust_01') || db.users.find((u) => u.role === 'customer');

    if (!user) {
      throw new Error('Seeded demo profile unavailable.');
    }

    const session: AuthSession = {
      userId: user.id,
      role: user.role,
      issuedAt: new Date().toISOString(),
    };
    saveSession(session);
    return { session, user: toSafeUserProfile(user) };
  },

  async logout() {
    saveSession(null);
  },

  async changeLoginPassword(userId: string, currentPassword: string, newPassword: string) {
    const check = validateLoginPassword(newPassword);
    if (!check.valid) throw new Error(check.error || 'Invalid password.');

    const db = loadDemoDatabase();
    const user = db.users.find((u) => u.id === userId);
    if (!user) throw new Error('User not found.');

    const isSeedHash = user.passwordHash.startsWith('sha256_demo_');
    if (!isSeedHash) {
      const ok = await verifySecretDemo(currentPassword, user.passwordHash);
      if (!ok) throw new Error('Current login password is incorrect.');
    }

    user.passwordHash = await hashSecretDemo(newPassword);
    saveDemoDatabase(db);
  },

  async setupOrResetTransactionPin(
    userId: string,
    newPin: string,
    confirmPin: string,
    loginPassword: string
  ) {
    const check = validateTransactionPasswordSetup(newPin, confirmPin, loginPassword);
    if (!check.valid) throw new Error(check.error || 'Invalid transaction password.');

    const db = loadDemoDatabase();
    const user = db.users.find((u) => u.id === userId);
    if (!user) throw new Error('User not found.');

    const isSeedHash = user.passwordHash.startsWith('sha256_demo_');
    if (!isSeedHash) {
      const ok = await verifySecretDemo(loginPassword, user.passwordHash);
      if (!ok) throw new Error('Login password verification failed.');
    }

    user.transactionPinHash = await hashSecretDemo(newPin.trim());
    saveDemoDatabase(db);
  },

  async verifyTransactionPin(userId: string, pin: string) {
    const db = loadDemoDatabase();
    const user = db.users.find((u) => u.id === userId);
    if (!user || !user.transactionPinHash) return false;
    if (user.transactionPinHash === 'sha256_demo_pin_digest_92a110') {
      if (pin === '1234') return true;
    }
    return verifySecretDemo(pin, user.transactionPinHash);
  },
};

export const userProfileService: IUserProfileService = {
  async getById(userId: string) {
    const db = loadDemoDatabase();
    const user = db.users.find((u) => u.id === userId);
    return user ? toSafeUserProfile(user) : null;
  },

  async getWithdrawalSecurityStatus(userId: string) {
    const db = loadDemoDatabase();
    const user = db.users.find((u) => u.id === userId);
    if (!user) {
      return {
        hasBankAccount: false,
        hasTransactionPassword: false,
        isReadyForWithdrawal: false,
      };
    }
    const hasBankAccount = user.maskedBankMethods.length > 0;
    const hasTransactionPassword = Boolean(user.transactionPinHash);
    return {
      hasBankAccount,
      hasTransactionPassword,
      isReadyForWithdrawal: hasBankAccount && hasTransactionPassword,
    };
  },

  async listCustomersForAdmin() {
    const db = loadDemoDatabase();
    requireActiveAdmin(db);
    return db.users.filter((u) => u.role === 'customer').map(toSafeUserProfile);
  },

  async updateDisplayName(userId: string, displayName: string) {
    return withDb((db) => {
      const user = db.users.find((u) => u.id === userId);
      if (!user) throw new Error('Profile not found.');
      user.displayName = displayName.trim();
      return toSafeUserProfile(user);
    });
  },

  async addMaskedBankMethod(userId: string, input: BankAccountInput) {
    const check = validateBankAccountSetup(input);
    if (!check.valid) {
      throw new Error(check.error || 'Invalid bank account details.');
    }

    return withDb((db) => {
      const user = db.users.find((u) => u.id === userId);
      if (!user) throw new Error('User not found.');
      const digits = input.accountNumber.replace(/\D/g, '');
      const last4 = digits.slice(-4).padStart(4, '0');
      const bankName = input.bankName.trim();
      const accountHolderName = input.accountHolderName.trim();
      const label = input.label?.trim() || `${bankName} Demo`;

      const method: MaskedBankMethod = {
        id: generateId('BNK'),
        label,
        bankName,
        accountHolderName,
        maskedAccount: `****-****-${last4}`,
        last4,
        isDefault: user.maskedBankMethods.length === 0,
        createdAt: new Date().toISOString(),
      };
      user.maskedBankMethods.push(method);
      return user.maskedBankMethods;
    });
  },

  async removeMaskedBankMethod(userId: string, methodId: string) {
    return withDb((db) => {
      const user = db.users.find((u) => u.id === userId);
      if (!user) throw new Error('User not found.');
      user.maskedBankMethods = user.maskedBankMethods.filter((m) => m.id !== methodId);
      if (user.maskedBankMethods.length > 0 && !user.maskedBankMethods.some((m) => m.isDefault)) {
        user.maskedBankMethods[0].isDefault = true;
      }
      return user.maskedBankMethods;
    });
  },
};

export const plansService: IPlansService = {
  async listPlans() {
    const db = loadDemoDatabase();
    return db.plans;
  },

  async listUserPurchases(userId: string) {
    const db = loadDemoDatabase();
    return db.purchasedPlans.filter((p) => p.userId === userId);
  },

  async purchasePlanDemo(userId: string, planId: string) {
    return withDb((db) => {
      const plan = db.plans.find((p) => p.id === planId);
      if (!plan) throw new Error('Plan not found.');
      if (!plan.isActive) throw new Error('This demo plan is currently paused.');

      const existingCount = db.purchasedPlans.filter(
        (p) => p.userId === userId && p.planId === plan.id
      ).length;
      if (existingCount >= plan.purchaseRestriction) {
        throw new Error(
          `Limit reached: max ${plan.purchaseRestriction} units for ${plan.name}.`
        );
      }

      const wallet = calculateWalletFromLedger(db.ledger, userId, db.withdrawalRequests);
      if (wallet.availableBalance < plan.price) {
        throw new Error(
          `Insufficient demo balance (${wallet.availableBalance.toLocaleString()} Br available, needs ${plan.price.toLocaleString()} Br).`
        );
      }

      const purchaseId = generateId('PUR');
      const purchase: PurchasedPlan = {
        id: purchaseId,
        userId,
        planId: plan.id,
        planName: plan.name,
        pricePaid: plan.price,
        dailyIncome: plan.dailyIncome,
        totalDays: plan.daysOfIncome,
        daysCredited: 0,
        totalDemoCredited: 0,
        status: 'active',
        purchasedAt: new Date().toISOString(),
        lastCreditedDemoDay: db.config.currentDemoDay,
      };

      db.purchasedPlans.unshift(purchase);

      appendLedgerEntry(db, {
        userId,
        type: 'plan_purchase_debit',
        amount: -plan.price,
        description: `Demo purchase: ${plan.name}`,
        referenceId: purchaseId,
        actor: `user:${userId}`,
      });

      pushNotification(
        db,
        userId,
        'purchase',
        `Plan Activated: ${plan.name}`,
        `Simulated purchase for Br ${plan.price.toLocaleString()} · Daily preview Br ${plan.dailyIncome.toLocaleString()}.`
      );

      return purchase;
    });
  },

  async runNextDemoDay(userId: string) {
    return withDb((db) => {
      db.config.currentDemoDay += 1;
      db.config.lastTestClockRunAt = new Date().toISOString();
      const newDemoDay = db.config.currentDemoDay;

      let entriesCreated = 0;
      let totalCredited = 0;

      const activePurchases = db.purchasedPlans.filter(
        (p) => p.userId === userId && p.status === 'active'
      );

      for (const purchase of activePurchases) {
        if (purchase.daysCredited < purchase.totalDays) {
          const credit = roundCurrency(purchase.dailyIncome);
          purchase.daysCredited += 1;
          purchase.totalDemoCredited = roundCurrency(purchase.totalDemoCredited + credit);
          purchase.lastCreditedDemoDay = newDemoDay;
          if (purchase.daysCredited >= purchase.totalDays) {
            purchase.status = 'completed';
          }

          appendLedgerEntry(db, {
            userId,
            type: 'daily_income_credit',
            amount: credit,
            description: `Demo Day ${newDemoDay} (${purchase.daysCredited}/${purchase.totalDays}) — ${purchase.planName}`,
            referenceId: purchase.id,
            actor: 'system:test-clock',
          });

          entriesCreated += 1;
          totalCredited = roundCurrency(totalCredited + credit);
        }
      }

      if (entriesCreated > 0) {
        pushNotification(
          db,
          userId,
          'reward',
          `Demo Day ${newDemoDay} Settled`,
          `Credited Br ${totalCredited.toLocaleString()} across ${entriesCreated} active plan(s).`
        );
      }

      return { newDemoDay, entriesCreated, totalCredited };
    });
  },

  async updatePlanConfigAdmin(adminId, planId, updates, reason) {
    return withDb((db) => {
      const admin = requireActiveAdmin(db, adminId);
      const plan = db.plans.find((p) => p.id === planId);
      if (!plan) throw new Error('Plan not found.');

      if (typeof updates.isActive === 'boolean') {
        plan.isActive = updates.isActive;
      }
      if (typeof updates.purchaseRestriction === 'number' && updates.purchaseRestriction >= 1) {
        plan.purchaseRestriction = Math.floor(updates.purchaseRestriction);
      }

      pushAuditLog(
        db,
        admin.id,
        admin.username || admin.displayName,
        'UPDATE_PLAN_CONFIG_DEMO',
        plan.isActive ? 'Activated' : 'Paused',
        'plan',
        plan.id,
        reason || 'Demo plan config updated',
        `Active: ${plan.isActive}, Limit: ${plan.purchaseRestriction}`
      );
      return plan;
    });
  },
};

export const walletService: IWalletService = {
  async getBalanceSummary(userId: string) {
    const db = loadDemoDatabase();
    return calculateWalletFromLedger(db.ledger, userId, db.withdrawalRequests);
  },
};

export const ledgerService: ILedgerService = {
  async listEntriesForUser(userId: string) {
    const db = loadDemoDatabase();
    return db.ledger.filter((e) => e.userId === userId);
  },

  async listAllEntriesForAdmin() {
    const db = loadDemoDatabase();
    requireActiveAdmin(db);
    return db.ledger;
  },

  async appendAdjustmentEntryAdmin(adminId: string, targetUserId: string, amount: number, reason: string) {
    return withDb((db) => {
      const admin = requireActiveAdmin(db, adminId);
      const target = db.users.find((u) => u.id === targetUserId);
      if (!target) throw new Error('Target customer not found.');
      if (!reason.trim()) throw new Error('Audit reason is mandatory.');

      const entry = appendLedgerEntry(db, {
        userId: targetUserId,
        type: 'admin_adjustment',
        amount: roundCurrency(amount),
        description: `Demo adjustment: ${reason.trim()}`,
        referenceId: generateId('ADJ'),
        actor: `admin:${admin.username || admin.id}`,
        auditReason: reason.trim(),
      });

      pushAuditLog(
        db,
        admin.id,
        admin.username || admin.displayName,
        'APPEND_LEDGER_ADJUSTMENT_DEMO',
        'Posted',
        'ledger',
        entry.id,
        reason.trim(),
        `${target.displayName}: ${amount >= 0 ? '+' : ''}${amount} Br`
      );
      return entry;
    });
  },
};

export const demoRequestsService: IDemoRequestsService = {
  async listRechargesForUser(userId: string) {
    const db = loadDemoDatabase();
    return db.rechargeRequests.filter((r) => r.userId === userId);
  },

  async listAllRechargesAdmin() {
    const db = loadDemoDatabase();
    requireActiveAdmin(db);
    return db.rechargeRequests;
  },

  async submitRechargeRequest(userId, amount, referenceNumber, attachmentName) {
    return withDb((db) => {
      const user = db.users.find((u) => u.id === userId);
      if (!user) throw new Error('User not found.');
      const req: RechargeRequest = {
        id: generateId('RCH'),
        userId,
        userDisplayName: user.displayName,
        userPhone: user.fullPhone,
        amount: roundCurrency(amount),
        referenceNumber: referenceNumber.trim(),
        attachmentName: attachmentName?.trim() || undefined,
        status: 'pending',
        submittedAt: new Date().toISOString(),
      };
      db.rechargeRequests.unshift(req);
      pushNotification(
        db,
        userId,
        'recharge',
        'Recharge Request Submitted',
        `Request ${req.id} for Br ${req.amount.toLocaleString()} is pending review.`
      );
      return req;
    });
  },

  async reviewRechargeAdmin(adminId, requestId, decision, reason) {
    return withDb((db) => {
      const admin = requireActiveAdmin(db, adminId);
      const req = db.rechargeRequests.find((r) => r.id === requestId);
      if (!req) throw new Error('Recharge request not found.');
      if (req.status !== 'pending') throw new Error('This recharge request was already processed.');

      const alreadyPosted = db.ledger.some(
        (e) => e.referenceId === req.id && e.type === 'recharge_credit'
      );
      if (alreadyPosted) {
        throw new Error('Duplicate recharge posting prevented by idempotency check.');
      }

      req.status = decision;
      req.reviewedAt = new Date().toISOString();
      req.reviewedBy = admin.username || admin.displayName;
      req.reviewReason = reason.trim() || `Demo ${decision}`;

      if (decision === 'approved') {
        appendLedgerEntry(db, {
          userId: req.userId,
          type: 'recharge_credit',
          amount: req.amount,
          description: `Approved demo recharge (${req.referenceNumber})`,
          referenceId: req.id,
          actor: `admin:${admin.username || admin.id}`,
          auditReason: req.reviewReason,
        });
      }

      pushNotification(
        db,
        req.userId,
        'recharge',
        `Demo Recharge ${decision === 'approved' ? 'Approved' : 'Rejected'}`,
        `${req.id} (Br ${req.amount.toLocaleString()}) was ${decision}.`
      );

      pushAuditLog(
        db,
        admin.id,
        admin.username || admin.displayName,
        decision === 'approved' ? 'APPROVE_RECHARGE_DEMO' : 'REJECT_RECHARGE_DEMO',
        decision === 'approved' ? 'Approved' : 'Rejected',
        'recharge',
        req.id,
        req.reviewReason,
        `Amount: Br ${req.amount.toLocaleString()} · ${req.userDisplayName}`
      );

      return req;
    });
  },

  async listWithdrawalsForUser(userId: string) {
    const db = loadDemoDatabase();
    return db.withdrawalRequests.filter((w) => w.userId === userId);
  },

  async listAllWithdrawalsAdmin() {
    const db = loadDemoDatabase();
    requireActiveAdmin(db);
    return db.withdrawalRequests;
  },

  async submitWithdrawalRequest(userId, amount, transactionPin, maskedBankLabel) {
    // Backend-boundary security setup enforcement before PIN check
    const dbPre = loadDemoDatabase();
    const userPre = dbPre.users.find((u) => u.id === userId);
    if (!userPre) throw new Error('User not found.');
    if (userPre.maskedBankMethods.length === 0) {
      throw new Error('Bank account setup is required before submitting a demo withdrawal.');
    }
    if (!userPre.transactionPinHash) {
      throw new Error('Transaction password setup is required before submitting a demo withdrawal.');
    }

    const isValidPin = await authService.verifyTransactionPin(userId, transactionPin);
    if (!isValidPin) {
      throw new Error('Invalid transaction password.');
    }

    return withDb((db) => {
      const user = db.users.find((u) => u.id === userId);
      if (!user) throw new Error('User not found.');
      if (user.maskedBankMethods.length === 0 || !user.transactionPinHash) {
        throw new Error('Withdrawal security setup incomplete.');
      }

      const wallet = calculateWalletFromLedger(db.ledger, userId, db.withdrawalRequests);
      if (amount < db.config.minWithdrawalAmount) {
        throw new Error(`Minimum demo withdrawal is Br ${db.config.minWithdrawalAmount}.`);
      }
      if (amount > wallet.availableBalance) {
        throw new Error('Requested amount exceeds available demo balance.');
      }

      const matchedMethod =
        user.maskedBankMethods.find(
          (m) => `${m.bankName} (${m.maskedAccount})` === maskedBankLabel
        ) || user.maskedBankMethods[0];
      const safeBankLabel = `${matchedMethod.bankName} (${matchedMethod.maskedAccount})`;

      const breakdown = calculateWithdrawalBreakdown(amount, db.config.withdrawalFeeRate);
      const reqId = generateId('WDR');
      const withinWindow = isWithinWithdrawalWindow(new Date(), db.config);

      const req: WithdrawalRequest = {
        id: reqId,
        userId,
        userDisplayName: user.displayName,
        userPhone: user.fullPhone,
        grossAmount: breakdown.grossAmount,
        feeRate: breakdown.feeRate,
        feeAmount: breakdown.feeAmount,
        netAmount: breakdown.netAmount,
        maskedBankLabel: safeBankLabel,
        status: 'pending',
        submittedAt: new Date().toISOString(),
        reviewReason: withinWindow
          ? undefined
          : 'Submitted outside 05:00–17:00 window (queued for review)',
      };

      db.withdrawalRequests.unshift(req);

      appendLedgerEntry(db, {
        userId,
        type: 'withdrawal_debit',
        amount: -breakdown.grossAmount,
        description: `Demo withdrawal ${reqId} (Est. net: Br ${breakdown.netAmount.toLocaleString()})`,
        referenceId: reqId,
        actor: `user:${userId}`,
      });

      pushNotification(
        db,
        userId,
        'withdrawal',
        'Withdrawal Request Submitted',
        `${reqId} for Br ${breakdown.grossAmount.toLocaleString()} is pending review.`
      );

      return req;
    });
  },

  async reviewWithdrawalAdmin(adminId, requestId, decision, reason) {
    return withDb((db) => {
      const admin = requireActiveAdmin(db, adminId);
      const req = db.withdrawalRequests.find((w) => w.id === requestId);
      if (!req) throw new Error('Withdrawal request not found.');
      if (req.status === 'rejected' || req.status === 'completed') {
        throw new Error('This withdrawal request is already finalized.');
      }
      if (decision === 'approved' && req.status === 'approved') {
        throw new Error('This withdrawal request is already approved.');
      }

      if (decision === 'rejected') {
        const alreadyReversed = db.ledger.some(
          (e) => e.referenceId === req.id && e.type === 'withdrawal_reversal'
        );
        if (alreadyReversed) {
          throw new Error('Duplicate withdrawal reversal prevented by idempotency check.');
        }
      }

      req.status = decision;
      req.reviewedAt = new Date().toISOString();
      req.reviewedBy = admin.username || admin.displayName;
      req.reviewReason = reason.trim() || `Demo ${decision}`;

      if (decision === 'rejected') {
        appendLedgerEntry(db, {
          userId: req.userId,
          type: 'withdrawal_reversal',
          amount: req.grossAmount,
          description: `Reversal of rejected demo withdrawal ${req.id}`,
          referenceId: req.id,
          actor: `admin:${admin.username || admin.id}`,
          auditReason: req.reviewReason,
        });
      }

      pushNotification(
        db,
        req.userId,
        'withdrawal',
        `Demo Withdrawal ${decision.charAt(0).toUpperCase() + decision.slice(1)}`,
        `${req.id} (Br ${req.grossAmount.toLocaleString()}) is now ${decision}.`
      );

      pushAuditLog(
        db,
        admin.id,
        admin.username || admin.displayName,
        `${decision.toUpperCase()}_WITHDRAWAL_DEMO`,
        decision.charAt(0).toUpperCase() + decision.slice(1),
        'withdrawal',
        req.id,
        req.reviewReason,
        `Gross: Br ${req.grossAmount.toLocaleString()} · Net: Br ${req.netAmount.toLocaleString()}`
      );

      return req;
    });
  },

  async listGiftCodesAdmin() {
    const db = loadDemoDatabase();
    requireActiveAdmin(db);
    return db.giftCodes;
  },

  async listGiftRedemptionsForUser(userId: string) {
    const db = loadDemoDatabase();
    return db.giftCodeRedemptions.filter((r) => r.userId === userId);
  },

  async redeemGiftCode(userId: string, code: string) {
    return withDb((db) => {
      const normalized = code.trim().toUpperCase();
      if (!normalized) throw new Error('Enter a demo gift code.');

      const gift = db.giftCodes.find((g) => g.code.toUpperCase() === normalized);
      if (!gift) throw new Error('Gift code not recognized.');
      if (!gift.isActive) throw new Error('This demo gift code is inactive.');
      if (gift.redeemedCount >= gift.maxRedemptions) {
        throw new Error('Redemption limit reached.');
      }

      const alreadyUsed = db.giftCodeRedemptions.some(
        (r) => r.userId === userId && r.giftCodeId === gift.id
      );
      if (alreadyUsed) {
        throw new Error('You have already redeemed this gift code.');
      }

      gift.redeemedCount += 1;
      const redemption: GiftCodeRedemption = {
        id: generateId('GCR'),
        giftCodeId: gift.id,
        code: gift.code,
        userId,
        demoAmount: gift.demoAmount,
        redeemedAt: new Date().toISOString(),
      };
      db.giftCodeRedemptions.unshift(redemption);

      appendLedgerEntry(db, {
        userId,
        type: 'gift_code_credit',
        amount: gift.demoAmount,
        description: `Demo gift code redeemed: ${gift.code}`,
        referenceId: redemption.id,
        actor: `user:${userId}`,
      });

      pushNotification(
        db,
        userId,
        'reward',
        `Gift Code ${gift.code} Redeemed`,
        `Added Br ${gift.demoAmount.toLocaleString()} demo credits.`
      );

      return { demoAmount: gift.demoAmount, redemption };
    });
  },

  async createGiftCodeAdmin(adminId, code, demoAmount, maxRedemptions, description) {
    return withDb((db) => {
      const admin = requireActiveAdmin(db, adminId);
      const cleanCode = code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
      if (cleanCode.length < 4) throw new Error('Code must be at least 4 characters.');
      if (db.giftCodes.some((g) => g.code.toUpperCase() === cleanCode)) {
        throw new Error('Gift code already exists.');
      }
      const created: GiftCode = {
        id: generateId('GC'),
        code: cleanCode,
        demoAmount: roundCurrency(demoAmount),
        maxRedemptions: Math.max(1, Math.floor(maxRedemptions)),
        redeemedCount: 0,
        isActive: true,
        description: description.trim() || 'Admin created demo gift code',
        createdAt: new Date().toISOString(),
      };
      db.giftCodes.unshift(created);
      pushAuditLog(
        db,
        admin.id,
        admin.username || admin.displayName,
        'CREATE_GIFT_CODE_DEMO',
        'Created',
        'gift_code',
        created.id,
        `Created ${created.code} for Br ${created.demoAmount}`,
        `Limit: ${created.maxRedemptions}`
      );
      return created;
    });
  },

  async toggleGiftCodeAdmin(adminId, giftCodeId, isActive, reason) {
    return withDb((db) => {
      const admin = requireActiveAdmin(db, adminId);
      const gift = db.giftCodes.find((g) => g.id === giftCodeId);
      if (!gift) throw new Error('Gift code not found.');
      gift.isActive = isActive;
      pushAuditLog(
        db,
        admin.id,
        admin.username || admin.displayName,
        isActive ? 'ACTIVATE_GIFT_CODE_DEMO' : 'DEACTIVATE_GIFT_CODE_DEMO',
        isActive ? 'Activated' : 'Deactivated',
        'gift_code',
        gift.id,
        reason || `Active set to ${isActive}`,
        `Code: ${gift.code}`
      );
      return gift;
    });
  },

  async listSupportMessagesForUser(userId: string) {
    const db = loadDemoDatabase();
    return db.supportMessages.filter((m) => m.userId === userId);
  },

  async listAllSupportMessagesAdmin() {
    const db = loadDemoDatabase();
    requireActiveAdmin(db);
    return db.supportMessages;
  },

  async submitSupportMessage(userId, subject, message, attachmentName) {
    return withDb((db) => {
      const user = db.users.find((u) => u.id === userId);
      if (!user) throw new Error('User not found.');
      const ticket: SupportMessage = {
        id: generateId('SUP'),
        userId,
        userDisplayName: user.displayName,
        userPhone: user.fullPhone,
        subject: subject.trim(),
        message: message.trim(),
        attachmentName: attachmentName?.trim() || undefined,
        status: 'open',
        submittedAt: new Date().toISOString(),
      };
      db.supportMessages.unshift(ticket);
      return ticket;
    });
  },

  async replySupportMessageAdmin(adminId, messageId, reply) {
    return withDb((db) => {
      const admin = requireActiveAdmin(db, adminId);
      const ticket = db.supportMessages.find((m) => m.id === messageId);
      if (!ticket) throw new Error('Support message not found.');
      ticket.adminReply = reply.trim();
      ticket.status = 'replied';
      ticket.repliedAt = new Date().toISOString();
      ticket.repliedBy = admin.username || admin.displayName;

      pushNotification(
        db,
        ticket.userId,
        'support',
        `Support Reply: ${ticket.subject}`,
        reply.trim()
      );

      pushAuditLog(
        db,
        admin.id,
        admin.username || admin.displayName,
        'REPLY_SUPPORT_DEMO',
        'Replied',
        'support',
        ticket.id,
        'Replied to support inquiry',
        `Subject: ${ticket.subject}`
      );
      return ticket;
    });
  },
};

export const teamAndReferralService: ITeamAndReferralService = {
  async getReferralStats(userId: string) {
    const db = loadDemoDatabase();
    const user = db.users.find((u) => u.id === userId);
    if (!user) throw new Error('User not found.');
    const members = buildTeamMembersForUser(db, user);
    return {
      invitationCode: user.invitationCode,
      totalMembers: members.length,
      level1Count: members.filter((m) => m.level === 1).length,
      level2Count: members.filter((m) => m.level === 2).length,
      level3Count: members.filter((m) => m.level === 3).length,
      cumulativeTopUp: roundCurrency(members.reduce((sum, m) => sum + m.demoTopUpTotal, 0)),
    };
  },

  async getTeamHierarchy(userId: string) {
    const db = loadDemoDatabase();
    const user = db.users.find((u) => u.id === userId);
    if (!user) throw new Error('User not found.');
    const members = buildTeamMembersForUser(db, user);
    const rewardProgress = calculateTeamRewardProgress(
      members,
      db.config.teamRewardThreshold,
      db.config.teamRewardReferenceAmount
    );
    return { members, rewardProgress };
  },

  async getGlobalTeamStatsAdmin() {
    const db = loadDemoDatabase();
    requireActiveAdmin(db);
    const customers = db.users.filter((u) => u.role === 'customer');
    const totalTeamConnections = customers.filter((u) => Boolean(u.referredByCode)).length;
    const totalSimulatedTopUps = roundCurrency(
      db.ledger
        .filter((e) => e.type === 'recharge_credit' && e.status === 'posted')
        .reduce((sum, e) => sum + e.amount, 0)
    );
    let eligibleForThresholdCount = 0;
    for (const c of customers) {
      const members = buildTeamMembersForUser(db, c);
      const progress = calculateTeamRewardProgress(
        members,
        db.config.teamRewardThreshold,
        db.config.teamRewardReferenceAmount
      );
      if (progress.isEligibleDemo) eligibleForThresholdCount += 1;
    }
    return {
      totalCustomers: customers.length,
      totalTeamConnections,
      totalSimulatedTopUps,
      eligibleForThresholdCount,
    };
  },
};

export const notificationService: INotificationService = {
  async listForUser(userId: string) {
    const db = loadDemoDatabase();
    return db.notifications.filter((n) => n.userId === userId || n.userId === 'all');
  },

  async markAsRead(notificationId: string) {
    withDb((db) => {
      const item = db.notifications.find((n) => n.id === notificationId);
      if (item) item.isRead = true;
    });
  },

  async markAllAsRead(userId: string) {
    withDb((db) => {
      for (const n of db.notifications) {
        if (n.userId === userId || n.userId === 'all') {
          n.isRead = true;
        }
      }
    });
  },

  async listAnnouncements() {
    const db = loadDemoDatabase();
    return db.announcements;
  },

  async createAnnouncementAdmin(adminId, title, highlights, ctaLabel) {
    return withDb((db) => {
      const admin = requireActiveAdmin(db, adminId);
      const ann: Announcement = {
        id: generateId('ANN'),
        title: title.trim(),
        highlights: highlights.map((h) => h.trim()).filter(Boolean),
        ctaLabel: ctaLabel.trim() || 'Acknowledge',
        isActive: true,
        createdAt: new Date().toISOString(),
        createdBy: admin.username || admin.displayName,
      };
      db.announcements.unshift(ann);
      pushNotification(db, 'all', 'announcement', ann.title, ann.highlights[0] || 'New notice posted.');
      pushAuditLog(
        db,
        admin.id,
        admin.username || admin.displayName,
        'CREATE_ANNOUNCEMENT_DEMO',
        'Published',
        'announcement',
        ann.id,
        'Published demo announcement',
        ann.title
      );
      return ann;
    });
  },

  async toggleAnnouncementAdmin(adminId, announcementId, isActive) {
    return withDb((db) => {
      const admin = requireActiveAdmin(db, adminId);
      const ann = db.announcements.find((a) => a.id === announcementId);
      if (!ann) throw new Error('Announcement not found.');
      ann.isActive = isActive;
      pushAuditLog(
        db,
        admin.id,
        admin.username || admin.displayName,
        isActive ? 'ENABLE_ANNOUNCEMENT_DEMO' : 'DISABLE_ANNOUNCEMENT_DEMO',
        isActive ? 'Enabled' : 'Disabled',
        'announcement',
        ann.id,
        `Set announcement active=${isActive}`,
        ann.title
      );
      return ann;
    });
  },
};

export const adminConfigAndAuditService: IAdminConfigAndAuditService = {
  async getConfig() {
    const db = loadDemoDatabase();
    return db.config;
  },

  async updateConfigAdmin(adminId: string, updates: Partial<DemoConfig>, reason: string) {
    return withDb((db) => {
      const admin = requireActiveAdmin(db, adminId);
      db.config = { ...db.config, ...updates };
      pushAuditLog(
        db,
        admin.id,
        admin.username || admin.displayName,
        'UPDATE_DEMO_CONFIG',
        'Updated',
        'config',
        'demo-config',
        reason || 'Updated demo parameters',
        JSON.stringify(updates)
      );
      return db.config;
    });
  },

  async listAuditLogs() {
    const db = loadDemoDatabase();
    requireActiveAdmin(db);
    return db.auditLogs;
  },

  async resetDemoEnvironment() {
    const db = loadDemoDatabase();
    requireActiveAdmin(db);
    resetDemoDatabase();
  },
};
