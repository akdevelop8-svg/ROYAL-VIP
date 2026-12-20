import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  KeyRound,
  Landmark,
  Lock,
  Plus,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { StatusText } from '../../components/StatusText';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { authService, paymentSettingsService, userProfileService } from '../../services/demoServices';
import type { PaymentMethodSetting } from '../../types';
import {
  validateBankAccountSetup,
  validateTransactionPasswordSetup,
} from '../../utils/validation';

interface SecuritySetupPageProps {
  mode: 'bank-account' | 'transaction-password';
  search?: string;
  onNavigate: (path: string) => void;
}

export function SecuritySetupPage({
  mode,
  search = '',
  onNavigate,
}: SecuritySetupPageProps) {
  const { user, securityStatus, refreshUserState } = useAuth();
  const { showToast } = useToast();

  const params = new URLSearchParams(search);
  const nextFlow = params.get('next');
  const fromWithdraw = nextFlow === 'withdraw';

  const [withdrawalMethods, setWithdrawalMethods] = useState<PaymentMethodSetting[]>([]);
  const [accountHolderName, setAccountHolderName] = useState('');
  const [bankName, setBankName] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [label, setLabel] = useState('');
  const [bankError, setBankError] = useState<string | null>(null);
  const [savingBank, setSavingBank] = useState(false);

  const [loginPassword, setLoginPassword] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [showLoginPass, setShowLoginPass] = useState(false);
  const [showNewPin, setShowNewPin] = useState(false);
  const [showConfirmPin, setShowConfirmPin] = useState(false);
  const [pinError, setPinError] = useState<string | null>(null);
  const [savingPin, setSavingPin] = useState(false);

  useEffect(() => {
    paymentSettingsService.listActiveSettings().then((settings) => {
      const wMethods = settings.filter((s) => s.direction === 'withdrawal' && s.isEnabled);
      setWithdrawalMethods(wMethods);
      if (wMethods.length > 0 && !bankName) {
        setBankName(wMethods[0].methodName);
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSaveBank = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setBankError(null);

    const check = validateBankAccountSetup({
      accountHolderName,
      bankName,
      accountNumber,
      label,
    });
    if (!check.valid) {
      setBankError(check.error || 'Enter valid bank details.');
      return;
    }

    setSavingBank(true);
    try {
      await userProfileService.addMaskedBankMethod(user.id, {
        accountHolderName,
        bankName,
        accountNumber,
        label,
      });
      setAccountHolderName('');
      setAccountNumber('');
      setLabel('');
      await refreshUserState();
      showToast('Bank Account Saved', 'success', 'Masked bank method configured.');

      if (fromWithdraw) {
        if (!securityStatus.hasTransactionPassword) {
          onNavigate('/security/transaction-password?next=withdraw');
        } else {
          onNavigate('/withdraw');
        }
      }
    } catch (err) {
      setBankError(err instanceof Error ? err.message : 'Unable to save bank account.');
    } finally {
      setSavingBank(false);
    }
  };

  const handleRemoveBank = async (methodId: string) => {
    if (!user) return;
    await userProfileService.removeMaskedBankMethod(user.id, methodId);
    await refreshUserState();
    showToast('Bank Method Removed', 'info');
  };

  const handleSaveTransactionPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setPinError(null);

    if (!loginPassword.trim()) {
      setPinError('Enter your current login password to authorize.');
      return;
    }

    const check = validateTransactionPasswordSetup(newPin, confirmPin, loginPassword);
    if (!check.valid) {
      setPinError(check.error || 'Invalid transaction password.');
      return;
    }

    setSavingPin(true);
    try {
      await authService.setupOrResetTransactionPin(user.id, newPin, confirmPin, loginPassword);
      setLoginPassword('');
      setNewPin('');
      setConfirmPin('');
      await refreshUserState();
      showToast('Transaction Password Saved', 'success', 'Stored securely with bcrypt.');

      if (fromWithdraw) {
        if (!securityStatus.hasBankAccount) {
          onNavigate('/security/bank-account?next=withdraw');
        } else {
          onNavigate('/withdraw');
        }
      }
    } catch (err) {
      setPinError(err instanceof Error ? err.message : 'Unable to save transaction password.');
    } finally {
      setSavingPin(false);
    }
  };

  return (
    <div className="space-y-4 animate-royal-in">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate('/me')}
            aria-label="Back to account"
            className="h-8 w-8 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 flex items-center justify-center text-slate-700 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
          </button>
          <div>
            <h1 className="text-lg font-extrabold text-slate-950 tracking-tight">
              Withdrawal Security Setup
            </h1>
            <p className="text-[11px] text-slate-500">
              Both steps are required before submitting a withdrawal request.
            </p>
          </div>
        </div>

        {securityStatus.isReadyForWithdrawal && (
          <button
            type="button"
            onClick={() => onNavigate('/withdraw')}
            className="h-8 px-3 rounded-lg royal-shiny-gold text-slate-950 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
          >
            <span>Continue to Withdraw</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <button
          type="button"
          onClick={() =>
            onNavigate(
              fromWithdraw ? '/security/bank-account?next=withdraw' : '/security/bank-account'
            )
          }
          className={`bg-white rounded-2xl border p-4 text-left flex items-center justify-between gap-3 transition-colors cursor-pointer ${
            mode === 'bank-account' ? 'border-royal-800 ring-2 ring-royal-700/10' : 'border-slate-200 hover:border-slate-300'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-10 h-10 rounded-xl bg-royal-50 text-royal-800 flex items-center justify-center shrink-0">
              <Landmark className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-bold text-slate-950">1. Withdrawal Bank Account</p>
              <p className="text-xs text-slate-500 truncate">
                {user?.maskedBankMethods.length
                  ? `${user.maskedBankMethods.length} method(s) saved`
                  : 'Required for withdrawals'}
              </p>
            </div>
          </div>
          <StatusText
            status={securityStatus.hasBankAccount ? 'active' : 'pending'}
            label={securityStatus.hasBankAccount ? 'Configured' : 'Required'}
          />
        </button>

        <button
          type="button"
          onClick={() =>
            onNavigate(
              fromWithdraw
                ? '/security/transaction-password?next=withdraw'
                : '/security/transaction-password'
            )
          }
          className={`bg-white rounded-2xl border p-4 text-left flex items-center justify-between gap-3 transition-colors cursor-pointer ${
            mode === 'transaction-password'
              ? 'border-royal-800 ring-2 ring-royal-700/10'
              : 'border-slate-200 hover:border-slate-300'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-10 h-10 rounded-xl bg-amber-50 text-amber-800 flex items-center justify-center shrink-0">
              <KeyRound className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-bold text-slate-950">2. Transaction Password</p>
              <p className="text-xs text-slate-500 truncate">
                {securityStatus.hasTransactionPassword
                  ? 'Separate withdrawal credential saved'
                  : 'Required for withdrawals'}
              </p>
            </div>
          </div>
          <StatusText
            status={securityStatus.hasTransactionPassword ? 'active' : 'pending'}
            label={securityStatus.hasTransactionPassword ? 'Set' : 'Required'}
          />
        </button>
      </section>

      {mode === 'bank-account' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <section className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-4">
            <div>
              <h2 className="text-lg font-extrabold text-slate-950">Add Withdrawal Bank Account</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Only active withdrawal methods configured in Payment Settings are shown.
              </p>
            </div>

            {bankError && (
              <div
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800"
              >
                {bankError}
              </div>
            )}

            <form onSubmit={handleSaveBank} className="space-y-4" noValidate>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label htmlFor="bank-holder" className="block text-xs font-semibold text-slate-700 mb-1">
                    Account Holder Name
                  </label>
                  <input
                    id="bank-holder"
                    type="text"
                    value={accountHolderName}
                    onChange={(e) => setAccountHolderName(e.target.value)}
                    placeholder="Full name on account"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-950 focus:outline-none focus:border-royal-700"
                  />
                </div>
                <div>
                  <label htmlFor="bank-name-input" className="block text-xs font-semibold text-slate-700 mb-1">
                    Bank / Payment Method
                  </label>
                  {withdrawalMethods.length > 0 ? (
                    <select
                      id="bank-name-input"
                      value={bankName}
                      onChange={(e) => setBankName(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-950 focus:outline-none focus:border-royal-700"
                    >
                      {withdrawalMethods.map((m) => (
                        <option key={m.id} value={m.methodName}>
                          {m.methodName}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      id="bank-name-input"
                      type="text"
                      value={bankName}
                      onChange={(e) => setBankName(e.target.value)}
                      placeholder="Commercial Bank of Ethiopia (CBE)"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-950 focus:outline-none focus:border-royal-700"
                    />
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label htmlFor="bank-number" className="block text-xs font-semibold text-slate-700 mb-1">
                    Account Number
                  </label>
                  <input
                    id="bank-number"
                    type="text"
                    inputMode="numeric"
                    value={accountNumber}
                    onChange={(e) => setAccountNumber(e.target.value)}
                    placeholder="1000456789012"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm tabular-nums text-slate-950 focus:outline-none focus:border-royal-700"
                  />
                </div>
                <div>
                  <label htmlFor="bank-label-input" className="block text-xs font-semibold text-slate-700 mb-1">
                    Label (Optional)
                  </label>
                  <input
                    id="bank-label-input"
                    type="text"
                    value={label}
                    onChange={(e) => setLabel(e.target.value)}
                    placeholder="Primary CBE Account"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-950 focus:outline-none focus:border-royal-700"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={savingBank || withdrawalMethods.length === 0}
                className="h-8 px-4 rounded-lg royal-shiny-gold text-slate-950 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{savingBank ? 'Saving...' : 'Save Bank Account'}</span>
              </button>
            </form>
          </section>

          <section className="lg:col-span-5 royal-shiny-card rounded-xl border border-slate-200 p-4 space-y-3">
            <h2 className="text-sm font-extrabold text-slate-950">Saved Payout Accounts</h2>
            {!user?.maskedBankMethods.length ? (
              <div className="rounded-xl border border-dashed border-slate-200 py-8 text-center text-xs text-slate-500">
                No bank account configured yet.
              </div>
            ) : (
              <div className="space-y-3">
                {user.maskedBankMethods.map((m) => (
                  <div
                    key={m.id}
                    className="rounded-xl border border-slate-200 p-3.5 flex items-center justify-between gap-3 bg-slate-50"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-950 truncate">{m.bankName}</p>
                      <p className="text-xs text-slate-600 truncate">
                        {m.accountHolderName} · <span className="tabular-nums font-semibold">{m.maskedAccount}</span>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveBank(m.id)}
                      aria-label={`Remove ${m.bankName} ${m.maskedAccount}`}
                      className="p-2 text-slate-400 hover:text-red-700 rounded-lg cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <section className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-4">
            <div>
              <h2 className="text-lg font-extrabold text-slate-950">
                {securityStatus.hasTransactionPassword
                  ? 'Update Transaction Password'
                  : 'Create Transaction Password'}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Must be separate from your login password. Stored hashed and never displayed.
              </p>
            </div>

            {pinError && (
              <div
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800"
              >
                {pinError}
              </div>
            )}

            <form onSubmit={handleSaveTransactionPassword} className="space-y-4" noValidate>
              <div>
                <label htmlFor="sec-login-pass" className="block text-xs font-semibold text-slate-700 mb-1">
                  Verify Current Login Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="sec-login-pass"
                    type={showLoginPass ? 'text' : 'password'}
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder="Login password"
                    className="w-full pl-9 pr-11 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-950 focus:outline-none focus:border-royal-700"
                  />
                  <button
                    type="button"
                    onClick={() => setShowLoginPass((v) => !v)}
                    aria-label={showLoginPass ? 'Hide login password' : 'Show login password'}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 min-h-[36px] min-w-[36px] flex items-center justify-center text-slate-500"
                  >
                    {showLoginPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label htmlFor="sec-tx-pass" className="block text-xs font-semibold text-slate-700 mb-1">
                    Transaction Password (4–16 chars)
                  </label>
                  <div className="relative">
                    <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      id="sec-tx-pass"
                      type={showNewPin ? 'text' : 'password'}
                      value={newPin}
                      onChange={(e) => setNewPin(e.target.value)}
                      placeholder="4829"
                      className="w-full pl-9 pr-11 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-950 focus:outline-none focus:border-royal-700"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPin((v) => !v)}
                      aria-label={showNewPin ? 'Hide transaction password' : 'Show transaction password'}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 min-h-[36px] min-w-[36px] flex items-center justify-center text-slate-500"
                    >
                      {showNewPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label htmlFor="sec-tx-confirm" className="block text-xs font-semibold text-slate-700 mb-1">
                    Confirm Transaction Password
                  </label>
                  <div className="relative">
                    <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      id="sec-tx-confirm"
                      type={showConfirmPin ? 'text' : 'password'}
                      value={confirmPin}
                      onChange={(e) => setConfirmPin(e.target.value)}
                      placeholder="Repeat transaction password"
                      className="w-full pl-9 pr-11 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-950 focus:outline-none focus:border-royal-700"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPin((v) => !v)}
                      aria-label={showConfirmPin ? 'Hide confirm transaction password' : 'Show confirm transaction password'}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 min-h-[36px] min-w-[36px] flex items-center justify-center text-slate-500"
                    >
                      {showConfirmPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              </div>

              <button
                type="submit"
                disabled={savingPin}
                className="h-8 px-4 rounded-lg royal-shiny-gold text-slate-950 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>{savingPin ? 'Saving...' : 'Save Transaction Password'}</span>
              </button>
            </form>
          </section>

          <aside className="lg:col-span-5 royal-shiny-card rounded-xl border border-slate-200 p-4 space-y-2.5 self-start">
            <h2 className="text-sm font-extrabold text-slate-950">Security Policy</h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              Your transaction password is stored hashed with bcrypt on the server, must differ from your login password, and is never visible to administrators.
            </p>
          </aside>
        </div>
      )}
    </div>
  );
}
