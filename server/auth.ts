import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import type { NextFunction, Request, Response } from 'express';
import { db } from './db.ts';
import type { UserProfile, UserRole } from '../src/types/index.ts';

const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const TOKEN_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

export const ADMIN_USER_ID = 'usr_admin_zentro';
export function getConfiguredAdminUsername(): string {
  return (process.env.ADMIN_USERNAME || 'Zentro').trim();
}

let cachedEnvPasswordRaw: string | null = null;
let cachedEnvPasswordHash: string | null = null;

async function getAdminPasswordHash(): Promise<string | null> {
  const envPass = process.env.ADMIN_INITIAL_PASSWORD;
  if (envPass && envPass.length > 0) {
    if (cachedEnvPasswordRaw !== envPass || !cachedEnvPasswordHash) {
      cachedEnvPasswordRaw = envPass;
      cachedEnvPasswordHash = await bcrypt.hash(envPass, 10);
    }
    return cachedEnvPasswordHash;
  }

  const row = db.prepare('SELECT value FROM admin_meta WHERE key = ?').get('claimed_password_hash') as
    | { value: string }
    | undefined;
  return row ? row.value : null;
}

export async function isAdminSetupRequired(): Promise<boolean> {
  const hash = await getAdminPasswordHash();
  return !hash;
}

export async function claimInitialAdminPassword(password: string): Promise<void> {
  const existingHash = await getAdminPasswordHash();
  if (existingHash) {
    throw new Error('Admin password is already configured.');
  }
  const hashed = await bcrypt.hash(password, 10);
  db.prepare('INSERT INTO admin_meta (key, value) VALUES (?, ?)').run('claimed_password_hash', hashed);
}

export async function verifyAdminCredentials(identifier: string, password: string): Promise<UserProfile | null> {
  const adminUsername = getConfiguredAdminUsername();
  if (identifier.trim().toLowerCase() !== adminUsername.toLowerCase()) {
    return null;
  }
  const hash = await getAdminPasswordHash();
  if (!hash) {
    throw new Error('Admin password not yet initialized.');
  }
  const valid = await bcrypt.compare(password, hash);
  if (!valid) return null;

  return getAdminProfile();
}

export function getAdminProfile(): UserProfile {
  const adminUsername = getConfiguredAdminUsername();
  return {
    id: ADMIN_USER_ID,
    role: 'admin',
    displayName: `${adminUsername} Admin`,
    username: adminUsername,
    countryCode: '+251',
    phoneNumber: '000000000',
    fullPhone: 'Admin Console',
    hasTransactionPassword: false,
    invitationCode: '100000',
    status: 'active',
    createdAt: '2026-12-01T08:00:00.000Z',
    maskedBankMethods: [],
  };
}

export interface SignedTokenPayload {
  userId: string;
  role: UserRole;
  exp: number;
}

export function signSessionToken(userId: string, role: UserRole): string {
  const payload: SignedTokenPayload = {
    userId,
    role,
    exp: Date.now() + TOKEN_TTL_MS,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payloadB64).digest('base64url');
  return `${payloadB64}.${sig}`;
}

export function verifySessionToken(token: string): SignedTokenPayload | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [payloadB64, sig] = parts;
    const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(payloadB64).digest('base64url');
    const a = Buffer.from(sig, 'utf8');
    const b = Buffer.from(expectedSig, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return null;
    }
    const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as SignedTokenPayload;
    if (!payload.userId || !payload.role || typeof payload.exp !== 'number') return null;
    if (Date.now() > payload.exp) return null;
    return payload;
  } catch {
    return null;
  }
}

export interface AuthenticatedRequest extends Request {
  auth?: {
    userId: string;
    role: UserRole;
    usernameOrPhone: string;
  };
}

export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const token = header.slice('Bearer '.length).trim();
  const payload = verifySessionToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Session expired or invalid.' });
    return;
  }

  if (payload.role === 'admin' && payload.userId === ADMIN_USER_ID) {
    req.auth = {
      userId: ADMIN_USER_ID,
      role: 'admin',
      usernameOrPhone: getConfiguredAdminUsername(),
    };
    next();
    return;
  }

  const row = db
    .prepare('SELECT id, role, status, full_phone FROM users WHERE id = ?')
    .get(payload.userId) as { id: string; role: string; status: string; full_phone: string } | undefined;

  if (!row || row.role !== payload.role || row.status !== 'active') {
    res.status(401).json({ error: 'Account inactive or unauthorized.' });
    return;
  }

  req.auth = {
    userId: row.id,
    role: row.role === 'admin' ? 'admin' : 'customer',
    usernameOrPhone: row.full_phone,
  };
  next();
}

export function requireAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  if (!req.auth || req.auth.role !== 'admin') {
    res.status(403).json({ error: 'Forbidden: Administrator authorization required.' });
    return;
  }
  next();
}
