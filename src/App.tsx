import React, { useCallback, useEffect, useState } from 'react';
import { AuthProvider, useAuth } from './hooks/useAuth';
import { ToastProvider } from './hooks/useToast';
import { CustomerLayout } from './layouts/CustomerLayout';
import { AdminDashboardPage } from './pages/admin/AdminDashboardPage';
import { LoginPage } from './pages/auth/LoginPage';
import { RegisterPage } from './pages/auth/RegisterPage';
import { GiftCodePage } from './pages/customer/GiftCodePage';
import { HomePage } from './pages/customer/HomePage';
import { IncomePage } from './pages/customer/IncomePage';
import { MePage } from './pages/customer/MePage';
import { NotificationsPage } from './pages/customer/NotificationsPage';
import { RechargePage } from './pages/customer/RechargePage';
import { SecuritySetupPage } from './pages/customer/SecuritySetupPage';
import { SharePage } from './pages/customer/SharePage';
import { SupportPage } from './pages/customer/SupportPage';
import { TeamPage } from './pages/customer/TeamPage';
import { TransactionHistoryPage } from './pages/customer/TransactionHistoryPage';
import { WithdrawPage } from './pages/customer/WithdrawPage';

function AppRouter() {
  const { user, isLoading, loginDemoCustomer } = useAuth();
  const [locationState, setLocationState] = useState(() => ({
    pathname: typeof window !== 'undefined' ? window.location.pathname : '/login',
    search: typeof window !== 'undefined' ? window.location.search : '',
  }));

  const navigate = useCallback((to: string) => {
    const url = new URL(to, window.location.origin);
    window.history.pushState({}, '', url.pathname + url.search);
    setLocationState({ pathname: url.pathname, search: url.search });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setLocationState({
        pathname: window.location.pathname,
        search: window.location.search,
      });
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(locationState.search);
    if (!isLoading && !user && params.get('autostart') === '1') {
      loginDemoCustomer().then(() => navigate('/home'));
    }
  }, [isLoading, user, locationState.search, loginDemoCustomer, navigate]);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-white flex items-center justify-center p-6">
        <div className="text-center space-y-3">
          <div className="w-10 h-10 rounded-full border-3 border-royal-800 border-t-amber-400 animate-spin mx-auto" />
          <p className="text-xs font-semibold text-slate-600">Loading ROYAL Demo...</p>
        </div>
      </div>
    );
  }

  const params = new URLSearchParams(locationState.search);
  const path = locationState.pathname;

  if (!user) {
    if (path === '/register') {
      return (
        <RegisterPage
          initialReferralCode={params.get('ref') || ''}
          onNavigate={navigate}
        />
      );
    }
    return (
      <LoginPage
        prefillUsername={params.get('username') || ''}
        onNavigate={navigate}
      />
    );
  }

  if (user.role === 'admin') {
    return <AdminDashboardPage onNavigate={navigate} />;
  }

  const effectivePath =
    path === '/' || path === '/login' || path === '/register' || path === '/admin'
      ? '/home'
      : path;

  const renderCustomerPage = () => {
    switch (effectivePath) {
      case '/home':
        return <HomePage onNavigate={navigate} />;
      case '/income':
        return <IncomePage onNavigate={navigate} />;
      case '/share':
        return <SharePage />;
      case '/team':
        return <TeamPage />;
      case '/me':
        return <MePage onNavigate={navigate} />;
      case '/recharge':
        return <RechargePage onNavigate={navigate} />;
      case '/withdraw':
        return <WithdrawPage onNavigate={navigate} />;
      case '/transactions':
      case '/wallet':
        return <TransactionHistoryPage onNavigate={navigate} />;
      case '/security/bank-account':
        return (
          <SecuritySetupPage
            mode="bank-account"
            search={locationState.search}
            onNavigate={navigate}
          />
        );
      case '/security/transaction-password':
        return (
          <SecuritySetupPage
            mode="transaction-password"
            search={locationState.search}
            onNavigate={navigate}
          />
        );
      case '/gift-code':
        return <GiftCodePage />;
      case '/support':
        return <SupportPage />;
      case '/notifications':
        return <NotificationsPage />;
      default:
        return <HomePage onNavigate={navigate} />;
    }
  };

  return (
    <CustomerLayout currentPath={effectivePath} onNavigate={navigate}>
      {renderCustomerPage()}
    </CustomerLayout>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <AppRouter />
      </AuthProvider>
    </ToastProvider>
  );
}
