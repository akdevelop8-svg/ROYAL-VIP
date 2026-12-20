import test from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import { signSessionToken, verifySessionToken, getAdminProfile } from './auth.ts';
import { rowToUserProfile } from './db.ts';

test('signSessionToken and verifySessionToken roundtrip and reject tampered tokens', () => {
  const token = signSessionToken('usr_cust_01', 'customer');
  const payload = verifySessionToken(token);
  assert.ok(payload);
  assert.equal(payload.userId, 'usr_cust_01');
  assert.equal(payload.role, 'customer');

  const [body, sig] = token.split('.');
  const fakePayload = Buffer.from(
    JSON.stringify({ userId: 'usr_cust_01', role: 'admin', exp: payload.exp + 1000 })
  ).toString('base64url');
  const tamperedToken = `${fakePayload}.${sig}`;
  assert.equal(verifySessionToken(tamperedToken), null);
  assert.equal(verifySessionToken(`${body}.invalid_signature`), null);
});

test('bcrypt hashes verify matching password and reject wrong password', async () => {
  const hash = await bcrypt.hash('TestPass123!', 10);
  assert.equal(await bcrypt.compare('TestPass123!', hash), true);
  assert.equal(await bcrypt.compare('WrongPass!', hash), false);
});

test('rowToUserProfile and getAdminProfile never leak password hashes or wallet balances', () => {
  const rawRow = {
    id: 'usr_cust_99',
    role: 'customer',
    display_name: 'Member 9999',
    username: null,
    country_code: '+251',
    phone_number: '911999999',
    full_phone: '+251911999999',
    password_hash: '$2a$10$secretHashShouldNeverLeak',
    transaction_pin_hash: '$2a$10$secretPinShouldNeverLeak',
    invitation_code: '999999',
    referred_by_code: '100001',
    status: 'active',
    masked_bank_methods_json: '[]',
    created_at: '2026-12-20T00:00:00.000Z',
  };

  const projected = rowToUserProfile(rawRow) as unknown as Record<string, unknown>;
  assert.equal(projected.passwordHash, undefined);
  assert.equal(projected.password_hash, undefined);
  assert.equal(projected.transactionPinHash, undefined);
  assert.equal(projected.transaction_pin_hash, undefined);
  assert.equal(projected.availableBalance, undefined);
  assert.equal(projected.walletBalance, undefined);
  assert.equal(projected.hasTransactionPassword, true);

  const admin = getAdminProfile() as unknown as Record<string, unknown>;
  assert.equal(admin.role, 'admin');
  assert.equal(admin.passwordHash, undefined);
});
