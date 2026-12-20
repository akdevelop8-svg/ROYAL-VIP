import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { AuthSession, UserProfile } from '../types';
import type { WalletBalanceSummary } from '../utils/ledgerMath';
import { authService, notificationService, userProfileService, walletService } from '../services/demoServices';
import type { LoginInput, RegisterInput, WithdrawalSecurityStatus } from '../services/interfaces';

interface AuthContextValue {
  session: AuthSession | null;
  user: UserProfile | null;
  wallet: WalletBalanceSummary;
  securityStatus: WithdrawalSecurityStatus;
  unreadNotifications: number;
  isLoading: boolean;
  refreshUserState: () => Promise<void>;
  login: (input: LoginInput) => Promise<UserProfile>;
  loginDemoCustomer: () => Promise<UserProfile>;
  registerCustomer: (input: RegisterInput) => Promise<UserProfile>;
  logout: () => Promise<void>;
}

const EMPTY_WALLET: WalletBalanceSummary = {
  walletBalance: 0,
  availableBalance: 0,
  pendingWithdrawalHold: 0,
  totalRecharged: 0,
  totalWithdrawnNet: 0,
  totalDailyIncome: 0,
  totalDemoRewards: 0,
  totalPlanPurchases: 0,
};

const EMPTY_SECURITY: WithdrawalSecurityStatus = {
  hasBankAccount: false,
  hasTransactionPassword: false,
  isReadyForWithdrawal: false,
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<AuthSession | null>(null);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [wallet, setWallet] = useState<WalletBalanceSummary>(EMPTY_WALLET);
  const [securityStatus, setSecurityStatus] = useState<WithdrawalSecurityStatus>(EMPTY_SECURITY);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [isLoading, setIsLoading] = useState(true);

  const refreshUserState = useCallback(async () => {
    const activeSession = await authService.getSession();
    setSession(activeSession);
    if (!activeSession) {
      setUser(null);
      setWallet(EMPTY_WALLET);
      setSecurityStatus(EMPTY_SECURITY);
      setUnreadNotifications(0);
      return;
    }

    const profile = await userProfileService.getById(activeSession.userId);
    setUser(profile);
    if (!profile) {
      setWallet(EMPTY_WALLET);
      setSecurityStatus(EMPTY_SECURITY);
      setUnreadNotifications(0);
      return;
    }

    if (profile.role === 'customer') {
      const [bal, notifications, secStatus] = await Promise.all([
        walletService.getBalanceSummary(profile.id),
        notificationService.listForUser(profile.id),
        userProfileService.getWithdrawalSecurityStatus(profile.id),
      ]);
      setWallet(bal);
      setSecurityStatus(secStatus);
      setUnreadNotifications(notifications.filter((n) => !n.isRead).length);
    } else {
      setWallet(EMPTY_WALLET);
      setSecurityStatus(EMPTY_SECURITY);
      setUnreadNotifications(0);
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        await refreshUserState();
      } finally {
        if (mounted) setIsLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [refreshUserState]);

  const clearAnnouncementDismissals = () => {
    try {
      for (let i = sessionStorage.length - 1; i >= 0; i -= 1) {
        const k = sessionStorage.key(i);
        if (k && k.startsWith('royal_ann_dismissed_')) {
          sessionStorage.removeItem(k);
        }
      }
    } catch {
      // ignore storage errors
    }
  };

  const login = useCallback(
    async (input: LoginInput) => {
      clearAnnouncementDismissals();
      const result = await authService.login(input);
      await refreshUserState();
      return result.user;
    },
    [refreshUserState]
  );

  const loginDemoCustomer = useCallback(async () => {
    clearAnnouncementDismissals();
    const result = await authService.loginDemoCustomer();
    await refreshUserState();
    return result.user;
  }, [refreshUserState]);

  const registerCustomer = useCallback(async (input: RegisterInput) => {
    return authService.registerCustomer(input);
  }, []);

  const logout = useCallback(async () => {
    clearAnnouncementDismissals();
    await authService.logout();
    setSession(null);
    setUser(null);
    setWallet(EMPTY_WALLET);
    setSecurityStatus(EMPTY_SECURITY);
    setUnreadNotifications(0);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        session,
        user,
        wallet,
        securityStatus,
        unreadNotifications,
        isLoading,
        refreshUserState,
        login,
        loginDemoCustomer,
        registerCustomer,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
