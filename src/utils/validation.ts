export interface ValidationResult {
  valid: boolean;
  error?: string;
}

export function normalizePhoneDigits(raw: string): string {
  return raw.replace(/\D/g, '');
}

export function validateEthiopiaPhone(rawDigits: string): ValidationResult {
  const digits = normalizePhoneDigits(rawDigits);
  if (!digits) {
    return { valid: false, error: 'Phone number is required.' };
  }
  if (digits.length < 9 || digits.length > 10) {
    return {
      valid: false,
      error: 'Enter 9 or 10 local digits after +251 (e.g. 912345678).',
    };
  }
  return { valid: true };
}

export function validateLoginPassword(password: string): ValidationResult {
  if (!password) {
    return { valid: false, error: 'Password is required.' };
  }
  if (password.length < 6) {
    return { valid: false, error: 'Password must be at least 6 characters.' };
  }
  return { valid: true };
}

export function validateConfirmPassword(password: string, confirmPassword: string): ValidationResult {
  if (!confirmPassword) {
    return { valid: false, error: 'Please confirm your password.' };
  }
  if (password !== confirmPassword) {
    return { valid: false, error: 'Passwords do not match.' };
  }
  return { valid: true };
}

export function validateNumericInvitationCode(code: string): ValidationResult {
  const trimmed = code.trim();
  if (!trimmed) {
    return { valid: false, error: 'Numeric invitation code is required.' };
  }
  if (!/^\d{4,10}$/.test(trimmed)) {
    return { valid: false, error: 'Invitation code must be 4 to 10 numeric digits.' };
  }
  return { valid: true };
}

export function validateBankAccountSetup(input: {
  accountHolderName: string;
  bankName: string;
  accountNumber: string;
  label?: string;
}): ValidationResult {
  if (!input.accountHolderName.trim() || input.accountHolderName.trim().length < 2) {
    return { valid: false, error: 'Account holder name is required.' };
  }
  if (!input.bankName.trim() || input.bankName.trim().length < 2) {
    return { valid: false, error: 'Bank name is required.' };
  }
  const digits = input.accountNumber.replace(/\D/g, '');
  if (digits.length < 6 || digits.length > 18) {
    return {
      valid: false,
      error: 'Enter a synthetic test account number (6 to 18 digits).',
    };
  }
  return { valid: true };
}

export function validateTransactionPin(pin: string): ValidationResult {
  const trimmed = pin.trim();
  if (!trimmed) {
    return { valid: false, error: 'Transaction password is required.' };
  }
  if (trimmed.length < 4 || trimmed.length > 16) {
    return { valid: false, error: 'Transaction password must be 4 to 16 characters.' };
  }
  return { valid: true };
}

export function validateTransactionPasswordSetup(
  newPin: string,
  confirmPin: string,
  loginPassword?: string
): ValidationResult {
  const pinCheck = validateTransactionPin(newPin);
  if (!pinCheck.valid) return pinCheck;
  if (!confirmPin.trim()) {
    return { valid: false, error: 'Please confirm your transaction password.' };
  }
  if (newPin.trim() !== confirmPin.trim()) {
    return { valid: false, error: 'Transaction passwords do not match.' };
  }
  if (loginPassword && newPin.trim() === loginPassword.trim()) {
    return {
      valid: false,
      error: 'Transaction password must be separate from your login password.',
    };
  }
  return { valid: true };
}

export function validateRechargeForm(amount: number, minAmount: number, referenceNumber: string): ValidationResult {
  if (!Number.isFinite(amount) || amount <= 0) {
    return { valid: false, error: 'Enter a valid demo recharge amount.' };
  }
  if (amount < minAmount) {
    return { valid: false, error: `Minimum demo recharge amount is Br ${minAmount.toLocaleString()}.` };
  }
  if (!referenceNumber.trim() || referenceNumber.trim().length < 4) {
    return { valid: false, error: 'Enter a demo transaction or reference number (min 4 characters).' };
  }
  return { valid: true };
}

export function validateWithdrawalForm(
  amount: number,
  minAmount: number,
  availableBalance: number
): ValidationResult {
  if (!Number.isFinite(amount) || amount <= 0) {
    return { valid: false, error: 'Enter a valid demo withdrawal amount.' };
  }
  if (amount < minAmount) {
    return { valid: false, error: `Minimum demo withdrawal is Br ${minAmount.toLocaleString()}.` };
  }
  if (amount > availableBalance) {
    return { valid: false, error: 'Withdrawal amount exceeds available demo balance.' };
  }
  return { valid: true };
}
