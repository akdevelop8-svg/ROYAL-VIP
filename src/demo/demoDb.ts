import type { AuthSession, DemoDatabase } from '../types';
import { createInitialDemoDatabase } from './seedData';

const DB_STORAGE_KEY = 'royal_demo_db_v1';
const SESSION_STORAGE_KEY = 'royal_demo_session_v1';

export function loadDemoDatabase(): DemoDatabase {
  if (typeof window === 'undefined' || !window.localStorage) {
    return createInitialDemoDatabase();
  }
  try {
    const raw = window.localStorage.getItem(DB_STORAGE_KEY);
    if (!raw) {
      const initial = createInitialDemoDatabase();
      window.localStorage.setItem(DB_STORAGE_KEY, JSON.stringify(initial));
      return initial;
    }
    const parsed = JSON.parse(raw) as DemoDatabase;
    if (!parsed || !Array.isArray(parsed.users) || !Array.isArray(parsed.plans)) {
      const initial = createInitialDemoDatabase();
      window.localStorage.setItem(DB_STORAGE_KEY, JSON.stringify(initial));
      return initial;
    }
    // Backfill newly introduced optional/required fields cleanly for existing sessions
    parsed.users = parsed.users.map((u) => ({
      ...u,
      maskedBankMethods: (u.maskedBankMethods || []).map((m) => ({
        ...m,
        accountHolderName: m.accountHolderName || u.displayName,
        last4: m.last4 || m.maskedAccount.slice(-4),
      })),
    }));
    parsed.auditLogs = (parsed.auditLogs || []).map((a) => ({
      ...a,
      decision: a.decision || 'Recorded',
    }));
    return parsed;
  } catch {
    return createInitialDemoDatabase();
  }
}

export function saveDemoDatabase(db: DemoDatabase): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  window.localStorage.setItem(DB_STORAGE_KEY, JSON.stringify(db));
}

export function resetDemoDatabase(): DemoDatabase {
  const initial = createInitialDemoDatabase();
  saveDemoDatabase(initial);
  return initial;
}

export function loadSession(): AuthSession | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const raw = window.localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as AuthSession;
  } catch {
    return null;
  }
}

export function saveSession(session: AuthSession | null): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  if (!session) {
    window.localStorage.removeItem(SESSION_STORAGE_KEY);
  } else {
    window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
  }
}
