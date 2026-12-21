import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validateBankAccountSetup,
  validateConfirmPassword,
  validateEthiopiaPhone,
  validateNumericInvitationCode,
  validateRechargeForm,
  validateTransactionPasswordSetup,
  validateWithdrawalForm,
} from './validation';

test('validateEthiopiaPhone validates +251 local digits', () => {
  assert.equal(validateEthiopiaPhone('912345678').valid, true);
  assert.equal(validateEthiopiaPhone('0912345678').valid, true);
  assert.equal(validateEthiopiaPhone('812345678').valid, false);
  assert.equal(validateEthiopiaPhone('1234').valid, false);
  assert.equal(validateEthiopiaPhone('').valid, false);
});

test('validateConfirmPassword checks equality', () => {
  assert.equal(validateConfirmPassword('secret123', 'secret123').valid, true);
  assert.equal(validateConfirmPassword('secret123', 'secret999').valid, false);
});

test('validateNumericInvitationCode accepts 4-10 digits only', () => {
  assert.equal(validateNumericInvitationCode('100001').valid, true);
  assert.equal(validateNumericInvitationCode('ABC123').valid, false);
  assert.equal(validateNumericInvitationCode('12').valid, false);
});

test('validateBankAccountSetup requires holder, bank name, and 6-18 digit synthetic account number', () => {
  assert.equal(
    validateBankAccountSetup({
      accountHolderName: 'Selam Demo',
      bankName: 'Commercial Bank Demo',
      accountNumber: '100045678901',
    }).valid,
    true
  );
  assert.equal(
    validateBankAccountSetup({
      accountHolderName: '',
      bankName: 'Commercial Bank Demo',
      accountNumber: '100045678901',
    }).valid,
    false
  );
  assert.equal(
    validateBankAccountSetup({
      accountHolderName: 'Selam Demo',
      bankName: 'Commercial Bank Demo',
      accountNumber: '123',
    }).valid,
    false
  );
});

test('validateTransactionPasswordSetup enforces match and separation from login password', () => {
  assert.equal(validateTransactionPasswordSetup('4829', '4829', 'RoyalDemo!1').valid, true);
  assert.equal(validateTransactionPasswordSetup('4829', '9999', 'RoyalDemo!1').valid, false);
  assert.equal(validateTransactionPasswordSetup('RoyalDemo!1', 'RoyalDemo!1', 'RoyalDemo!1').valid, false);
});

test('validateRechargeForm and validateWithdrawalForm enforce minimums and balance limits', () => {
  assert.equal(validateRechargeForm(800, 100, 'REF-1001').valid, true);
  assert.equal(validateRechargeForm(50, 100, 'REF-1001').valid, false);
  assert.equal(validateRechargeForm(800, 100, '').valid, false);

  assert.equal(validateWithdrawalForm(200, 140, 500).valid, true);
  assert.equal(validateWithdrawalForm(100, 140, 500).valid, false);
  assert.equal(validateWithdrawalForm(600, 140, 500).valid, false);
});
