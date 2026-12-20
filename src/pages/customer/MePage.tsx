import React, { useEffect, useState } from 'react';
import {
  Bell,
  BookOpenCheck,
  ChevronRight,
  Crown,
  Gift,
  Headphones,
  KeyRound,
  Landmark,
  Lock,
  LogOut,
  Users,
} from 'lucide-react';
import { ROYAL_LOGO_SRC } from '../../components/BrandLogo';
import { Modal } from '../../components/Modal';
import { StatusText } from '../../components/StatusText';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { authService, isSupabaseConfigured, plansService } from '../../services/demoServices';
import { formatBr } from '../../utils/format';
import { validateLoginPassword } from '../../utils/validation';

interface MePageProps {
  onNavigate: (path: string) => void;
}

export function MePage({ onNavigate }: MePageProps) {
  const { user, wallet, securityStatus, unreadNotifications, logout } = useAuth();
  const { showToast } = useToast();

  const [purchasedCount, setPurchasedCount] = useState(0);
  const [passwordModalOpen, setPasswordModalOpen] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [securityError, setSecurityError] = useState<string | null>(null);
  const [savingSecurity, setSavingSecurity] = useState(false);

  useEffect(() => {
    if (!user) return;
    plansService.listUserPurchases(user.id).then((list) => setPurchasedCount(list.length));
  }, [user]);

  const handleChangeLoginPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSecurityError(null);
    const check = validateLoginPassword(newPassword);
    if (!check.valid) return setSecurityError(check.error!);
    if (newPassword !== confirmNewPassword) {
      return setSecurityError('Passwords do not match.');
    }

    setSavingSecurity(true);
    try {
      await authService.changeLoginPassword(user.id, currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setPasswordModalOpen(false);
      showToast('Login Password Updated', 'success');
    } catch (err) {
      setSecurityError(err instanceof Error ? err.message : 'Unable to update password.');
    } finally {
      setSavingSecurity(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    onNavigate('/login');
  };

  const menuRows = [
    {
      label: 'Transaction History',
      sub: 'Recharge, withdrawal, purchases & rewards',
      icon: BookOpenCheck,
      statusBadge: null,
      onClick: () => onNavigate('/transactions'),
    },
    {
      label: 'Bank Account Setup',
      sub: user?.maskedBankMethods.length
        ? `${user.maskedBankMethods[0].bankName} (${user.maskedBankMethods[0].maskedAccount})`
        : 'Required before withdrawal',
      icon: Landmark,
      statusBadge: securityStatus.hasBankAccount
        ? { status: 'active', label: 'Configured' }
        : { status: 'pending', label: 'Required' },
      onClick: () => onNavigate('/security/bank-account'),
    },
    {
      label: 'Transaction Password',
      sub: securityStatus.hasTransactionPassword
        ? 'Separate withdrawal password active'
        : 'Required before withdrawal',
      icon: KeyRound,
      statusBadge: securityStatus.hasTransactionPassword
        ? { status: 'active', label: 'Set' }
        : { status: 'pending', label: 'Required' },
      onClick: () => onNavigate('/security/transaction-password'),
    },
    {
      label: 'Team & Rewards',
      sub: 'Level 1–3 invitees & reward progress',
      icon: Users,
      statusBadge: null,
      onClick: () => onNavigate('/team'),
    },
    {
      label: 'Gift Code',
      sub: 'Redeem synthetic test codes',
      icon: Gift,
      statusBadge: null,
      onClick: () => onNavigate('/gift-code'),
    },
    {
      label: 'Notifications',
      sub: unreadNotifications > 0 ? `${unreadNotifications} unread` : 'All read',
      icon: Bell,
      statusBadge: null,
      onClick: () => onNavigate('/notifications'),
    },
    {
      label: 'Support',
      sub: 'Channel, Group & Personal Account',
      icon: Headphones,
      statusBadge: null,
      onClick: () => onNavigate('/support'),
    },
    {
      label: 'Change Login Password',
      sub: 'Update account sign-in password',
      icon: Lock,
      statusBadge: null,
      onClick: () => {
        setSecurityError(null);
        setPasswordModalOpen(true);
      },
    },
  ].filter((row) => !isSupabaseConfigured() || (row.label !== 'Bank Account Setup' && row.label !== 'Transaction Password'));

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 animate-royal-in">
      {/* Left Profile & Wallet Card */}
      <section className="lg:col-span-5 royal-shiny-card rounded-xl border border-slate-200 p-4 space-y-3.5 self-start">
        <div className="flex items-center justify-between gap-3 pb-3.5 border-b border-slate-100">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src={ROYAL_LOGO_SRC}
              alt="ROYAL"
              referrerPolicy="no-referrer"
              className="w-11 h-11 rounded-xl object-contain border border-amber-400/60 bg-[#060a14] p-1 shrink-0"
            />
            <div className="min-w-0">
              <h1 className="text-base font-extrabold text-slate-950 truncate">
                {user?.displayName}
              </h1>
              <p className="text-xs font-semibold text-slate-600 tabular-nums">
                {user?.username ? `@${user.username}` : user?.displayName}
              </p>
              <p className="text-[11px] text-royal-800 font-semibold tabular-nums">
                Invite ID: {user?.invitationCode}
              </p>
            </div>
          </div>

          <div className="inline-flex items-center gap-1 text-[11px] font-bold royal-shiny-navy text-amber-300 px-2.5 py-1 rounded-lg shrink-0 tabular-nums">
            <Crown className="w-3 h-3" />
            <span>{purchasedCount} Plans</span>
          </div>
        </div>

        {isSupabaseConfigured() && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-[11px] text-amber-950">
            DEMO ONLY — wallet figures are virtual DEMO_CREDIT. Bank accounts, transaction passwords and external payouts are not connected.
          </div>
        )}

        <div className="grid grid-cols-2 gap-2.5">
          <div className="rounded-lg bg-slate-50 border border-slate-200 p-2.5">
            <p className="text-[11px] text-slate-500">Available Balance</p>
            <p className="text-base font-extrabold text-slate-950 tabular-nums mt-0.5">
              {formatBr(wallet.availableBalance)}
            </p>
          </div>
          <div className="rounded-lg bg-slate-50 border border-slate-200 p-2.5">
            <p className="text-[11px] text-slate-500">Total Recharged</p>
            <p className="text-base font-extrabold text-royal-900 tabular-nums mt-0.5">
              {formatBr(wallet.totalRecharged)}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate('/recharge')}
            className="h-8 rounded-lg royal-shiny-navy hover:brightness-110 text-white font-bold text-xs transition-all cursor-pointer"
          >
            Recharge
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/withdraw')}
            className="h-8 rounded-lg royal-shiny-gold text-slate-950 font-bold text-xs transition-all cursor-pointer"
          >
            Withdraw
          </button>
        </div>
      </section>

      {/* Right Account & Security Menu */}
      <section className="lg:col-span-7 royal-shiny-card rounded-xl border border-slate-200 divide-y divide-slate-100 overflow-hidden self-start">
        {menuRows.map((row) => {
          const Icon = row.icon;
          return (
            <button
              key={row.label}
              type="button"
              onClick={row.onClick}
              className="w-full min-h-[46px] px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-amber-50/35 transition-colors text-left cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-7 h-7 rounded-lg bg-royal-50 text-royal-800 flex items-center justify-center shrink-0">
                  <Icon className="w-3.5 h-3.5" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-950 truncate">{row.label}</p>
                  <p className="text-[11px] text-slate-500 truncate">{row.sub}</p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {row.statusBadge && (
                  <StatusText status={row.statusBadge.status} label={row.statusBadge.label} />
                )}
                <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
              </div>
            </button>
          );
        })}

        <button
          type="button"
          onClick={handleLogout}
          className="w-full min-h-[44px] px-4 py-2 flex items-center justify-between gap-3 hover:bg-red-50/70 transition-colors text-left cursor-pointer"
        >
          <div className="flex items-center gap-3">
            <span className="w-7 h-7 rounded-lg bg-red-50 text-red-700 flex items-center justify-center shrink-0">
              <LogOut className="w-3.5 h-3.5" />
            </span>
            <p className="text-xs font-bold text-red-700">Sign Out</p>
          </div>
          <ChevronRight className="w-3.5 h-3.5 text-red-400 shrink-0" />
        </button>
      </section>

      <Modal
        open={passwordModalOpen}
        onClose={() => setPasswordModalOpen(false)}
        title="Change Login Password"
      >
        <form onSubmit={handleChangeLoginPassword} className="space-y-3.5">
          {securityError && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800"
            >
              {securityError}
            </div>
          )}
          <div>
            <label htmlFor="sec-curr-pass" className="block text-xs font-semibold text-slate-700 mb-1">
              Current Password
            </label>
            <input
              id="sec-curr-pass"
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="Current login password"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label htmlFor="sec-new-pass" className="block text-xs font-semibold text-slate-700 mb-1">
              New Password
            </label>
            <input
              id="sec-new-pass"
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Minimum 6 characters"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label htmlFor="sec-conf-pass" className="block text-xs font-semibold text-slate-700 mb-1">
              Confirm New Password
            </label>
            <input
              id="sec-conf-pass"
              type="password"
              value={confirmNewPassword}
              onChange={(e) => setConfirmNewPassword(e.target.value)}
              placeholder="Repeat new password"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={savingSecurity}
            className="w-full min-h-[42px] px-4 py-2 rounded-xl bg-royal-900 hover:bg-royal-950 text-white text-xs font-bold cursor-pointer"
          >
            {savingSecurity ? 'Updating...' : 'Update Password'}
          </button>
        </form>
      </Modal>
    </div>
  );
}
