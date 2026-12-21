import type {
  AccountStatus,
  AdminOverviewSummary,
  AuditLogEntry,
  AuthSession,
  CustomerAdminDetail,
  DemoConfig,
  LedgerEntry,
  MaskedBankMethod,
  PurchasedPlan,
  RechargeRequest,
  UserProfile,
  VipPlan,
  WithdrawalRequest,
} from '../types';
import type { TeamRewardProgress, WalletBalanceSummary } from '../utils/ledgerMath';
import type { RegisterInput, LoginInput, WithdrawalSecurityStatus, BankAccountInput } from './interfaces';

const SUPABASE_URL = (import.meta as any).env?.VITE_SUPABASE_URL as string | undefined;
const SUPABASE_KEY = (import.meta as any).env?.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;
const SESSION_KEY = 'royal.supabase.session.v1';

type SupabaseSession = {
  access_token: string;
  refresh_token: string;
  token_type?: string;
  expires_in?: number;
  expires_at?: number;
  user: { id: string; phone?: string; email?: string; created_at?: string };
};

type DbProfile = {
  id: string;
  display_name: string;
  phone_e164: string | null;
  username: string | null;
  invitation_code: string | null;
  referred_by_code: string | null;
  account_status: AccountStatus;
  created_at: string;
  phone_verified_at?: string | null;
};

type DbPlan = {
  id: string;
  code: string;
  title: string;
  demo_credit_price: number;
  duration_days: number;
  demo_daily_credit: number;
  claim_interval_hours: number;
  max_purchases_per_user: number;
  is_active: boolean;
  sort_order: number;
};

type DbPurchase = {
  id: string;
  user_id: string;
  plan_id: string;
  status: 'active' | 'expired' | 'cancelled';
  charged_demo_credits: number;
  starts_at: string;
  expires_at: string;
  created_at: string;
};

type DbLedger = {
  id: string;
  user_id: string;
  entry_type: string;
  amount_delta: number;
  reference_id: string | null;
  note: string;
  created_by: string | null;
  created_at: string;
};

type DbRequest = {
  id: string;
  user_id: string;
  request_type: 'deposit' | 'withdrawal';
  demo_credit_amount: number;
  reference_note: string;
  status: 'pending' | 'approved' | 'rejected';
  review_reason: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
};

type DbClaim = {
  id: string;
  user_id: string;
  claim_type: string;
  purchase_id: string | null;
  demo_credit_amount: number;
  claimed_at: string;
};

export function isSupabaseConfigured(): boolean {
  return Boolean(SUPABASE_URL && SUPABASE_KEY);
}

function assertConfigured(): void {
  if (!isSupabaseConfigured()) {
    throw new Error('Supabase DEMO environment is not configured for this deployment.');
  }
}

function readStoredSession(): SupabaseSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const value = JSON.parse(raw) as SupabaseSession;
    return value?.access_token && value?.refresh_token && value?.user?.id ? value : null;
  } catch {
    return null;
  }
}

function writeStoredSession(session: SupabaseSession | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (session) window.sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
    else window.sessionStorage.removeItem(SESSION_KEY);
  } catch {
    // Private browsing may disable storage; the active request can still finish.
  }
}

function withExpiry(session: SupabaseSession): SupabaseSession {
  if (session.expires_at) return session;
  return { ...session, expires_at: Math.floor(Date.now() / 1000) + (session.expires_in || 3600) };
}

async function authFetch(path: string, body?: unknown, token?: string): Promise<any> {
  assertConfigured();
  const headers = new Headers({ apikey: SUPABASE_KEY!, 'Content-Type': 'application/json' });
  if (token) headers.set('Authorization', 'Bearer ' + token);
  const response = await fetch(SUPABASE_URL + '/auth/v1/' + path, {
    method: 'POST',
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  let payload: any = {};
  try { payload = text ? JSON.parse(text) : {}; } catch { payload = { message: text }; }
  if (!response.ok) {
    const message = payload.msg || payload.message || payload.error_description || payload.error || 'Authentication request failed.';
    throw new Error(String(message));
  }
  return payload;
}

async function currentSession(): Promise<SupabaseSession | null> {
  assertConfigured();
  let session = readStoredSession();
  if (!session) return null;
  const expiry = session.expires_at || 0;
  if (expiry > Math.floor(Date.now() / 1000) + 75) return session;

  try {
    const refreshed = await authFetch('token?grant_type=refresh_token', { refresh_token: session.refresh_token });
    if (!refreshed.access_token || !refreshed.refresh_token || !refreshed.user?.id) {
      writeStoredSession(null);
      return null;
    }
    session = withExpiry(refreshed as SupabaseSession);
    writeStoredSession(session);
    return session;
  } catch {
    writeStoredSession(null);
    return null;
  }
}

async function request<T>(
  path: string,
  options: { method?: string; body?: unknown; token?: string; prefer?: string } = {}
): Promise<T> {
  assertConfigured();
  const session = options.token ? null : await currentSession();
  const token = options.token || session?.access_token;
  const headers = new Headers({ apikey: SUPABASE_KEY!, Accept: 'application/json' });
  if (token) headers.set('Authorization', 'Bearer ' + token);
  if (options.body !== undefined) headers.set('Content-Type', 'application/json');
  if (options.prefer) headers.set('Prefer', options.prefer);

  const response = await fetch(SUPABASE_URL + '/rest/v1/' + path, {
    method: options.method || 'GET',
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  const text = await response.text();
  let payload: any = null;
  try { payload = text ? JSON.parse(text) : null; } catch { payload = { message: text }; }
  if (!response.ok) {
    const message = payload?.message || payload?.details || payload?.hint || 'Database request failed (' + response.status + ').';
    throw new Error(String(message));
  }
  return payload as T;
}

async function invoke<T>(name: string, body: unknown): Promise<T> {
  const session = await currentSession();
  if (!session?.access_token) throw new Error('Please sign in again.');
  const response = await fetch(SUPABASE_URL + '/functions/v1/' + name, {
    method: 'POST',
    headers: {
      apikey: SUPABASE_KEY!,
      Authorization: 'Bearer ' + session.access_token,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  const text = await response.text();
  let payload: any = {};
  try { payload = text ? JSON.parse(text) : {}; } catch { payload = { error: text }; }
  if (!response.ok) throw new Error(payload.error || payload.message || 'Demo server action failed.');
  return payload as T;
}

function e164(input: string, countryCode = '+251'): string {
  const raw = input.trim();
  const digits = raw.replace(/\D/g, '');
  if (raw.startsWith('+')) return '+' + digits;
  if (digits.startsWith('251')) return '+' + digits;
  return countryCode + digits.replace(/^0+/, '');
}

function mapProfile(profile: DbProfile, role: 'customer' | 'admin' = 'customer'): UserProfile {
  const phone = profile.phone_e164 || '';
  return {
    id: profile.id,
    role,
    displayName: profile.display_name || 'ROYAL Member',
    username: profile.username || undefined,
    countryCode: phone.startsWith('+') ? phone.slice(0, 4) : '+251',
    phoneNumber: phone.replace(/^\+251/, ''),
    fullPhone: phone,
    hasTransactionPassword: false,
    invitationCode: profile.invitation_code || '',
    referredByCode: profile.referred_by_code || undefined,
    status: profile.account_status || 'pending',
    createdAt: profile.created_at,
    phoneVerifiedAt: profile.phone_verified_at || null,
    maskedBankMethods: [],
  };
}

async function getRole(userId: string): Promise<'customer' | 'admin'> {
  const rows = await request<Array<{ role: string }>>(
    'user_roles?select=role&user_id=eq.' + encodeURIComponent(userId) + '&limit=1'
  );
  return rows[0]?.role === 'admin' ? 'admin' : 'customer';
}

export async function getSupabaseSession(): Promise<AuthSession | null> {
  const session = await currentSession();
  if (!session?.user?.id) return null;
  const profile = await getSupabaseProfile(session.user.id);
  if (!profile || profile.status !== 'active') {
    writeStoredSession(null);
    return null;
  }
  return {
    userId: session.user.id,
    role: profile.role,
    issuedAt: session.user.created_at || new Date().toISOString(),
  };
}

export async function getSupabaseProfile(userId: string): Promise<UserProfile | null> {
  const rows = await request<DbProfile[]>(
    'profiles?select=id,display_name,phone_e164,username,invitation_code,referred_by_code,account_status,created_at,phone_verified_at&id=eq.' +
      encodeURIComponent(userId) + '&limit=1'
  );
  if (!rows.length) return null;
  const role = await getRole(userId);
  return mapProfile(rows[0], role);
}

export async function registerWithSupabase(input: RegisterInput): Promise<UserProfile> {
  assertConfigured();
  const response = await fetch(SUPABASE_URL + '/functions/v1/register-by-phone', {
    method: 'POST',
    headers: {
      apikey: SUPABASE_KEY!,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      phoneNumber: input.phoneNumber,
      password: input.password,
      invitationCode: input.invitationCode.trim(),
    }),
  });
  const text = await response.text();
  let payload: {
    user?: {
      id: string;
      displayName: string;
      phone: string;
      username?: string | null;
      invitationCode: string | null;
      referredByCode: string | null;
      accountStatus: AccountStatus;
      createdAt: string;
      phoneVerifiedAt?: string | null;
      role: 'customer' | 'admin';
    };
    error?: string;
    message?: string;
  } = {};
  try { payload = text ? JSON.parse(text) : {}; } catch { payload = { error: text }; }
  if (!response.ok || !payload.user) {
    throw new Error(payload.error || payload.message || 'Unable to register.');
  }

  const created = payload.user;
  const phone = created.phone || '';
  return {
    id: created.id,
    role: 'customer',
    displayName: created.displayName,
    username: created.username || undefined,
    countryCode: phone.startsWith('+') ? phone.slice(0, 4) : '+251',
    phoneNumber: phone.replace(/^\\+251/, ''),
    fullPhone: phone,
    hasTransactionPassword: false,
    invitationCode: created.invitationCode || '',
    referredByCode: created.referredByCode || undefined,
    status: created.accountStatus,
    createdAt: created.createdAt,
    phoneVerifiedAt: created.phoneVerifiedAt || null,
    maskedBankMethods: [],
  };
}

export async function loginWithSupabase(input: LoginInput): Promise<{ session: AuthSession; user: UserProfile }> {
  assertConfigured();
  // Phone/password login is enabled only after an administrator approves the account.
  const response = await fetch(SUPABASE_URL + '/functions/v1/login-by-identifier', {
    method: 'POST',
    headers: {
      apikey: SUPABASE_KEY!,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ identifier: input.identifier, password: input.password }),
  });
  const text = await response.text();
  let payload: {
    session?: SupabaseSession;
    user?: {
      id: string;
      displayName: string;
      phone: string;
      username?: string | null;
      invitationCode: string | null;
      referredByCode: string | null;
      accountStatus: AccountStatus;
      createdAt: string;
      phoneVerifiedAt?: string | null;
      role: 'customer' | 'admin';
    };
    error?: string;
    message?: string;
  } = {};
  try { payload = text ? JSON.parse(text) : {}; } catch { payload = { error: text }; }
  if (!response.ok || !payload.session || !payload.user) {
    throw new Error(payload.error || payload.message || 'Unable to sign in.');
  }
  const stored = withExpiry(payload.session);
  writeStoredSession(stored);
  const phone = payload.user.phone || '';
  const user: UserProfile = {
    id: payload.user.id,
    role: payload.user.role,
    displayName: payload.user.displayName,
    username: payload.user.username || undefined,
    countryCode: phone.startsWith('+') ? phone.slice(0, 4) : '+251',
    phoneNumber: phone.replace(/^\\+251/, ''),
    fullPhone: phone,
    hasTransactionPassword: false,
    invitationCode: payload.user.invitationCode || '',
    referredByCode: payload.user.referredByCode || undefined,
    status: payload.user.accountStatus,
    createdAt: payload.user.createdAt,
    phoneVerifiedAt: payload.user.phoneVerifiedAt || null,
    maskedBankMethods: [],
  };
  return {
    session: { userId: user.id, role: user.role, issuedAt: new Date().toISOString() },
    user,
  };
}

export async function logoutFromSupabase(): Promise<void> {
  const session = await currentSession();
  try {
    if (session?.access_token) await authFetch('logout', undefined, session.access_token);
  } finally {
    writeStoredSession(null);
  }
}

export async function changeSupabasePassword(currentPassword: string, newPassword: string): Promise<void> {
  const session = await currentSession();
  if (!session?.access_token || (!session.user?.email && !session.user?.phone)) throw new Error('Please sign in again.');
  if (!currentPassword || !newPassword || newPassword.length < 8) {
    throw new Error('Enter your current password and a new password of at least 8 characters.');
  }

  // Verify the current password with Supabase Auth before changing it.
  const verified = await authFetch('token?grant_type=password', {
    ...(session.user.email ? { email: session.user.email } : { phone: session.user.phone }),
    password: currentPassword,
  });
  if (!verified.access_token) throw new Error('The current password could not be verified.');

  const response = await fetch(SUPABASE_URL + '/auth/v1/user', {
    method: 'PUT',
    headers: {
      apikey: SUPABASE_KEY!,
      Authorization: 'Bearer ' + verified.access_token,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ password: newPassword }),
  });
  const text = await response.text();
  let payload: any = null;
  try { payload = text ? JSON.parse(text) : null; } catch { /* non-JSON response */ }
  if (!response.ok) {
    throw new Error(payload?.message || payload?.msg || 'Unable to change the password.');
  }
  if (payload?.access_token && payload?.refresh_token && payload?.user?.id) {
    writeStoredSession(withExpiry(payload as SupabaseSession));
  }
}

function mapPlan(row: DbPlan): VipPlan {
  const tier = Number((row.code.match(/(\d+)$/) || [])[1] || 0);
  return {
    id: row.id,
    name: row.title,
    tierNumber: tier,
    price: Number(row.demo_credit_price),
    dailyIncome: Number(row.demo_daily_credit),
    daysOfIncome: Number(row.duration_days),
    totalRevenue: Number(row.demo_daily_credit) * Number(row.duration_days),
    commission: 0,
    purchaseRestriction: Number(row.max_purchases_per_user),
    purchaseReward: 0,
    isActive: row.is_active,
    accentTone: tier >= 7 ? 'obsidian' : tier >= 4 ? 'gold' : 'blue',
  };
}

export async function getPlans(): Promise<VipPlan[]> {
  const rows = await request<DbPlan[]>('vip_plans?select=id,code,title,demo_credit_price,duration_days,demo_daily_credit,claim_interval_hours,max_purchases_per_user,is_active,sort_order&is_active=eq.true&order=sort_order.asc');
  return rows.map(mapPlan);
}

export async function getPurchases(userId: string): Promise<PurchasedPlan[]> {
  const purchases = await request<DbPurchase[]>(
    'vip_purchases?select=id,user_id,plan_id,status,charged_demo_credits,starts_at,expires_at,created_at&user_id=eq.' +
      encodeURIComponent(userId) + '&order=created_at.desc'
  );
  if (!purchases.length) return [];
  const planIds = Array.from(new Set(purchases.map((p) => p.plan_id)));
  const planRows = await request<DbPlan[]>(
    'vip_plans?select=id,code,title,demo_credit_price,duration_days,demo_daily_credit,claim_interval_hours,max_purchases_per_user,is_active,sort_order&id=in.(' +
      planIds.map(encodeURIComponent).join(',') + ')'
  );
  const claims = await request<DbClaim[]>(
    'demo_claims?select=id,user_id,claim_type,purchase_id,demo_credit_amount,claimed_at&user_id=eq.' +
      encodeURIComponent(userId) + '&claim_type=eq.vip_daily&order=claimed_at.desc'
  );
  const planMap = new Map(planRows.map((p) => [p.id, p]));
  return purchases.map((p) => {
    const plan = planMap.get(p.plan_id);
    const rows = claims.filter((c) => c.purchase_id === p.id);
    const lastClaim = rows[0]?.claimed_at || null;
    const days = plan?.duration_days || 0;
    const completed = p.status !== 'active' || new Date(p.expires_at).getTime() <= Date.now();
    return {
      id: p.id,
      userId: p.user_id,
      planId: p.plan_id,
      planName: plan?.title || 'ROYAL DEMO Plan',
      pricePaid: Number(p.charged_demo_credits),
      dailyIncome: Number(plan?.demo_daily_credit || 0),
      totalDays: days,
      daysCredited: Math.min(rows.length, days),
      totalDemoCredited: rows.reduce((sum, row) => sum + Number(row.demo_credit_amount), 0),
      status: completed ? 'completed' : 'active',
      purchasedAt: p.starts_at,
      lastClaimAt: lastClaim,
      lastCreditedDemoDay: Math.min(rows.length, days),
    };
  });
}

export async function purchaseDemoPlan(planId: string): Promise<PurchasedPlan> {
  const result = await invoke<any>('purchase-demo-vip', {
    planId,
    idempotencyKey: crypto.randomUUID(),
  });
  const purchaseId = result.purchase?.purchase_id;
  const session = await currentSession();
  if (!purchaseId || !session?.user?.id) throw new Error('The demo purchase did not return a purchase record.');
  const purchases = await getPurchases(session.user.id);
  const purchase = purchases.find((p) => p.id === purchaseId);
  if (!purchase) throw new Error('The demo purchase succeeded but its record could not be reloaded.');
  return purchase;
}

export async function claimDemoVipDaily(userId: string, purchaseId: string): Promise<{ purchase: PurchasedPlan; creditedAmount: number; nextClaimAt: string | null; completed: boolean }> {
  const result = await invoke<any>('claim-demo-benefit', {
    claimType: 'vip_daily',
    purchaseId,
    idempotencyKey: crypto.randomUUID(),
  });
  const purchases = await getPurchases(userId);
  const purchase = purchases.find((p) => p.id === purchaseId);
  if (!purchase) throw new Error('The claimed demo plan could not be reloaded.');
  return {
    purchase,
    creditedAmount: Number(result.claim?.demo_credit_amount || 0),
    nextClaimAt: result.claim?.next_claim_at || null,
    completed: purchase.status === 'completed',
  };
}

export async function listDemoClaims(userId: string): Promise<DbClaim[]> {
  return request<DbClaim[]>(
    'demo_claims?select=id,user_id,claim_type,purchase_id,demo_credit_amount,claimed_at&user_id=eq.' +
      encodeURIComponent(userId) + '&order=claimed_at.desc'
  );
}

export async function claimDemoWelfare(ruleCode: 'welfare_5d' | 'welfare_7d'): Promise<DbClaim> {
  const result = await invoke<any>('claim-demo-benefit', {
    claimType: ruleCode,
    idempotencyKey: crypto.randomUUID(),
  });
  return result.claim as DbClaim;
}

export async function listDemoWelfareRules(): Promise<Array<{ code: 'welfare_5d' | 'welfare_7d'; title: string; eligibility_days: number; is_active: boolean }>> {
  return request<Array<{ code: 'welfare_5d' | 'welfare_7d'; title: string; eligibility_days: number; is_active: boolean }>>(
    'demo_benefit_rules?select=code,title,eligibility_days,is_active&is_active=eq.true&order=eligibility_days.asc'
  );
}

export async function listDemoRequests(userId?: string, requestType?: 'deposit' | 'withdrawal'): Promise<DbRequest[]> {
  let path = 'demo_requests?select=id,user_id,request_type,demo_credit_amount,reference_note,status,review_reason,reviewed_by,reviewed_at,created_at&order=created_at.desc';
  if (userId) path += '&user_id=eq.' + encodeURIComponent(userId);
  if (requestType) path += '&request_type=eq.' + requestType;
  return request<DbRequest[]>(path);
}

export async function createDemoRequest(requestType: 'deposit' | 'withdrawal', amount: number, referenceNote: string): Promise<DbRequest> {
  const result = await invoke<any>('submit-demo-request', { requestType, amount, referenceNote });
  const id = result.request?.request_id;
  if (!id) throw new Error('The demo request was not created.');
  const rows = await listDemoRequests(undefined);
  const created = rows.find((row) => row.id === id);
  if (!created) throw new Error('The demo request was created but could not be reloaded.');
  return created;
}

export async function reviewDemoRequest(requestId: string, decision: 'approved' | 'rejected', reason: string): Promise<DbRequest> {
  await invoke('admin-review-demo-request', { requestId, decision, reason });
  const rows = await listDemoRequests();
  const updated = rows.find((row) => row.id === requestId);
  if (!updated) throw new Error('The reviewed demo request could not be reloaded.');
  return updated;
}

function maskPhone(phone: string): string {
  if (!phone) return '';
  return phone.length > 7 ? phone.slice(0, 4) + '••••' + phone.slice(-3) : phone;
}

function mapRequest(row: DbRequest, profile?: DbProfile): RechargeRequest | WithdrawalRequest {
  const common = {
    id: row.id,
    userId: row.user_id,
    userDisplayName: profile?.display_name || 'ROYAL Demo Member',
    userPhone: maskPhone(profile?.phone_e164 || ''),
    status: row.status,
    submittedAt: row.created_at,
    reviewedAt: row.reviewed_at || undefined,
    reviewedBy: row.reviewed_by || undefined,
    reviewReason: row.review_reason || undefined,
  };
  if (row.request_type === 'deposit') {
    return {
      ...common,
      amount: Number(row.demo_credit_amount),
      referenceNumber: row.reference_note || 'DEMO REQUEST',
      paymentMethodId: 'DEMO',
      paymentMethodName: 'DEMO CREDITS ONLY',
    } as RechargeRequest;
  }
  return {
    ...common,
    grossAmount: Number(row.demo_credit_amount),
    feeRate: 0,
    feeAmount: 0,
    netAmount: Number(row.demo_credit_amount),
    paymentMethodName: 'DEMO ONLY — no external payout',
    maskedBankLabel: 'No bank account connected',
    serverBalanceSufficient: true,
  } as WithdrawalRequest;
}

async function mapRequests(rows: DbRequest[]): Promise<Array<RechargeRequest | WithdrawalRequest>> {
  if (!rows.length) return [];
  const ids = Array.from(new Set(rows.map((r) => r.user_id)));
  const profiles = await request<DbProfile[]>(
    'profiles?select=id,display_name,phone_e164,username,invitation_code,referred_by_code,account_status,created_at&id=in.(' +
      ids.map(encodeURIComponent).join(',') + ')'
  );
  const profileMap = new Map(profiles.map((p) => [p.id, p]));
  return rows.map((row) => mapRequest(row, profileMap.get(row.user_id)));
}

export async function mapDemoRequests(rows: DbRequest[]): Promise<Array<RechargeRequest | WithdrawalRequest>> {
  return mapRequests(rows);
}

export async function listLedger(userId: string): Promise<LedgerEntry[]> {
  const rows = await request<DbLedger[]>(
    'demo_credit_ledger?select=id,user_id,entry_type,amount_delta,reference_id,note,created_by,created_at&user_id=eq.' +
      encodeURIComponent(userId) + '&order=created_at.desc'
  );
  return rows.map((row) => {
    const map: Record<string, LedgerEntry['type']> = {
      demo_seed: 'recharge_credit',
      demo_request_credit: 'recharge_credit',
      demo_request_debit: 'withdrawal_debit',
      demo_daily_claim: 'daily_income_credit',
      demo_purchase: 'plan_purchase_debit',
      demo_refund: 'withdrawal_reversal',
      demo_adjustment: 'admin_adjustment',
    };
    return {
      id: row.id,
      userId: row.user_id,
      type: map[row.entry_type] || 'admin_adjustment',
      amount: Number(row.amount_delta),
      description: row.note,
      referenceId: row.reference_id || row.id,
      timestamp: row.created_at,
      status: 'posted',
      actor: row.created_by || 'system',
    };
  });
}

export async function getWalletSummary(userId: string): Promise<WalletBalanceSummary> {
  const [walletRows, ledger, requests] = await Promise.all([
    request<Array<{ balance: number }>>('demo_wallets?select=balance&user_id=eq.' + encodeURIComponent(userId) + '&limit=1'),
    listLedger(userId),
    listDemoRequests(userId, 'withdrawal'),
  ]);
  const balance = Number(walletRows[0]?.balance || 0);
  const pendingHold = requests.filter((r) => r.status === 'pending').reduce((sum, r) => sum + Number(r.demo_credit_amount), 0);
  return {
    walletBalance: balance,
    // Withdrawal holds are debited from the DEMO ledger at request creation, so the current balance is already spendable.
    availableBalance: balance,
    pendingWithdrawalHold: pendingHold,
    totalRecharged: ledger.filter((r) => r.type === 'recharge_credit').reduce((sum, r) => sum + r.amount, 0),
    totalWithdrawnNet: ledger.filter((r) => r.type === 'withdrawal_debit').reduce((sum, r) => sum + Math.abs(r.amount), 0),
    totalDailyIncome: ledger.filter((r) => r.type === 'daily_income_credit').reduce((sum, r) => sum + r.amount, 0),
    totalDemoRewards: ledger.filter((r) => r.type === 'gift_code_credit' || r.type === 'demo_reward_preview_credit').reduce((sum, r) => sum + r.amount, 0),
    totalPlanPurchases: ledger.filter((r) => r.type === 'plan_purchase_debit').reduce((sum, r) => sum + Math.abs(r.amount), 0),
  };
}

export async function getProfilesAndRoles(searchUsername?: string): Promise<UserProfile[]> {
  const q = searchUsername?.trim();
  let path = 'profiles?select=id,display_name,phone_e164,username,invitation_code,referred_by_code,account_status,created_at,phone_verified_at&order=created_at.desc';
  if (q) path += '&username=ilike.*' + encodeURIComponent(q.replace(/[*,]/g, '')) + '*';
  const profiles = await request<DbProfile[]>(path);
  const roles = await request<Array<{ user_id: string; role: string }>>('user_roles?select=user_id,role');
  const roleMap = new Map(roles.map((r) => [r.user_id, r.role]));
  return profiles.map((p) => mapProfile(p, roleMap.get(p.id) === 'admin' ? 'admin' : 'customer'));
}

export async function updateCustomerStatus(customerId: string, status: AccountStatus, reason: string): Promise<UserProfile> {
  const target = await request<Array<{ account_status: AccountStatus }>>(
    'profiles?select=account_status&id=eq.' + encodeURIComponent(customerId) + '&limit=1'
  );
  if (!target.length) throw new Error('Customer account was not found.');

  if (status === 'active' && target[0].account_status === 'pending') {
    await invoke('admin-approve-registration', { customerId, reason });
  } else if (status === 'active' || status === 'restricted') {
    await invoke('admin-update-customer', { customerId, status, reason });
  } else {
    throw new Error('Unsupported account status change.');
  }

  const profiles = await getProfilesAndRoles();
  const updated = profiles.find((p) => p.id === customerId);
  if (!updated) throw new Error('The customer status was updated but the profile could not be reloaded.');
  return updated;
}

export async function getAdminOverview(): Promise<AdminOverviewSummary> {
  const [profiles, requests, plans, audit] = await Promise.all([
    getProfilesAndRoles(),
    listDemoRequests(),
    getPlans(),
    listAdminAuditLogs(),
  ]);
  const customers = profiles.filter((profile) => profile.role === 'customer');
  return {
    totalCustomers: customers.length,
    activeCustomers: customers.filter((profile) => profile.status === 'active').length,
    pendingDepositsCount: requests.filter((r) => r.request_type === 'deposit' && r.status === 'pending').length,
    pendingWithdrawalsCount: requests.filter((r) => r.request_type === 'withdrawal' && r.status === 'pending').length,
    openFeedbackCount: 0,
    activePlansCount: plans.length,
    flaggedPlansCount: 0,
    currentDemoDay: 0,
    recentAuditLogs: audit.slice(0, 8),
  };
}

export async function listAdminAuditLogs(): Promise<AuditLogEntry[]> {
  const rows = await request<Array<{
    id: string; actor_user_id: string | null; action: string; target_type: string | null;
    target_id: string | null; metadata: Record<string, unknown>; created_at: string;
  }>>('admin_audit_logs?select=id,actor_user_id,action,target_type,target_id,metadata,created_at&order=created_at.desc&limit=100');
  return rows.map((row) => ({
    id: row.id,
    actorId: row.actor_user_id || 'system',
    actorName: 'ROYAL Admin',
    action: row.action,
    decision: String(row.metadata.decision || row.metadata.status || 'recorded'),
    targetType: row.target_type === 'demo_request' ? 'ledger' : 'customer',
    targetId: row.target_id || '',
    reason: String(row.metadata.reason || ''),
    timestamp: row.created_at,
    details: JSON.stringify(row.metadata),
  }));
}

export async function getCustomerDetail(customerId: string): Promise<CustomerAdminDetail> {
  const profile = (await request<DbProfile[]>('profiles?select=id,display_name,phone_e164,username,invitation_code,referred_by_code,account_status,created_at,phone_verified_at&id=eq.' + encodeURIComponent(customerId) + '&limit=1'))[0];
  if (!profile) throw new Error('Customer was not found.');
  const [roles, claims, purchases, requests, ledger, parentRows, teamRows] = await Promise.all([
    request<Array<{ role: string }>>('user_roles?select=role&user_id=eq.' + encodeURIComponent(customerId) + '&limit=1'),
    listDemoClaims(customerId),
    getPurchases(customerId),
    listDemoRequests(customerId),
    listLedger(customerId),
    profile.referred_by_code ? request<DbProfile[]>('profiles?select=id,display_name,username,invitation_code&invitation_code=eq.' + encodeURIComponent(profile.referred_by_code) + '&limit=1') : Promise.resolve([]),
    profile.invitation_code ? request<DbProfile[]>('profiles?select=id,display_name,username,invitation_code,account_status,created_at&referred_by_code=eq.' + encodeURIComponent(profile.invitation_code)) : Promise.resolve([]),
  ]);
  const mappedRequests = await mapRequests(requests);
  const deposits = mappedRequests.filter((r) => 'amount' in r) as RechargeRequest[];
  const withdrawals = mappedRequests.filter((r) => 'grossAmount' in r) as WithdrawalRequest[];
  const invitedBy = parentRows[0] ? {
    id: parentRows[0].id,
    displayName: parentRows[0].display_name,
    username: parentRows[0].username || '',
    invitationCode: parentRows[0].invitation_code || '',
  } : null;
  return {
    profile: mapProfile(profile, roles[0]?.role === 'admin' ? 'admin' : 'customer'),
    invitedBy,
    teamMembers: teamRows.map((m) => ({
      userId: m.id,
      displayName: m.display_name,
      username: m.username || '',
      invitationCode: m.invitation_code || '',
      level: 1 as const,
      status: m.account_status,
      registeredAt: m.created_at,
    })),
    deposits,
    withdrawals,
    purchasedPlans: purchases,
    incomeClaimHistory: ledger.filter((entry) => entry.type === 'daily_income_credit'),
    feedbackMessages: [],
    activityTimeline: [
      ...claims.map((c) => ({ id: c.id, label: c.claim_type, category: 'claim', timestamp: c.claimed_at, status: 'completed', amount: c.demo_credit_amount })),
      ...ledger.map((entry) => ({ id: entry.id, label: entry.description, category: entry.type, timestamp: entry.timestamp, status: entry.status, amount: entry.amount })),
    ].sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()),
  };
}

export async function getDemoTeamStats(userId: string): Promise<{
  invitationCode: string; totalMembers: number; level1Count: number; level2Count: number; level3Count: number; cumulativeTopUp: number;
}> {
  const profile = await getSupabaseProfile(userId);
  if (!profile) throw new Error('Profile not found.');
  const children = await request<DbProfile[]>(
    'profiles?select=id,invitation_code,referred_by_code&referred_by_code=eq.' + encodeURIComponent(profile.invitationCode)
  );
  return {
    invitationCode: profile.invitationCode,
    totalMembers: children.length,
    level1Count: children.length,
    level2Count: 0,
    level3Count: 0,
    cumulativeTopUp: 0,
  };
}

export async function getDemoConfig(): Promise<DemoConfig> {
  return {
    minRechargeAmount: 800,
    minWithdrawalAmount: 140,
    withdrawalFeeRate: 0,
    withdrawalWindowStartHour: 0,
    withdrawalWindowEndHour: 24,
    withdrawalDaysLabel: 'DEMO only — no payments',
    teamRewardThreshold: 0,
    teamRewardReferenceAmount: 0,
    level1Percent: 0,
    level2Percent: 0,
    level3Percent: 0,
    currentDemoDay: 0,
    lastTestClockRunAt: new Date().toISOString(),
  };
}

export async function listSupportMessagesForUser(): Promise<[]> { return []; }
export async function listAllSupportMessages(): Promise<[]> { return []; }
export async function listAllAnnouncements(): Promise<[]> { return []; }
export async function listGiftCodes(): Promise<[]> { return []; }
export async function listPaymentSettings(): Promise<[]> { return []; }

export async function addBankMethod(_userId: string, _input: BankAccountInput): Promise<MaskedBankMethod[]> {
  throw new Error('Bank-account details are disabled in the non-cash DEMO environment.');
}
export async function removeBankMethod(): Promise<MaskedBankMethod[]> { return []; }


export async function verifyCustomerPhoneAdmin(customerId: string): Promise<UserProfile> {
  await invoke('admin-verify-phone', { customerId });
  const profile = await getSupabaseProfile(customerId);
  if (!profile?.phoneVerifiedAt) throw new Error('Phone verification was not confirmed.');
  return profile;
}

export async function updateSupabaseDisplayName(userId: string, displayName: string): Promise<UserProfile> {
  await request<unknown>('profiles?id=eq.' + encodeURIComponent(userId), {
    method: 'PATCH',
    body: { display_name: displayName.trim().slice(0,80) },
    prefer: 'return=minimal',
  });
  const updated = await getSupabaseProfile(userId);
  if (!updated) throw new Error('Profile update could not be confirmed.');
  return updated;
}

export async function listWelfareStatus(userId: string): Promise<Array<{
  code: 'welfare_5d' | 'welfare_7d';
  title: string;
  eligibilityDays: number;
  eligibleAt: string;
  isEligible: boolean;
  claimedAt: string | null;
}>> {
  const [profile, rules, claims] = await Promise.all([
    request<DbProfile[]>('profiles?select=id,display_name,phone_e164,username,invitation_code,referred_by_code,account_status,created_at&id=eq.' + encodeURIComponent(userId) + '&limit=1'),
    listDemoWelfareRules(),
    listDemoClaims(userId),
  ]);
  if (!profile[0]) throw new Error('Profile not found.');
  return rules.map((rule) => {
    const claim = claims.find((c) => c.claim_type === rule.code);
    const eligibleAtDate = new Date(new Date(profile[0].created_at).getTime() + rule.eligibility_days * 86400000);
    return {
      code: rule.code,
      title: rule.title,
      eligibilityDays: rule.eligibility_days,
      eligibleAt: eligibleAtDate.toISOString(),
      isEligible: !claim && eligibleAtDate.getTime() <= Date.now(),
      claimedAt: claim?.claimed_at || null,
    };
  });
}
