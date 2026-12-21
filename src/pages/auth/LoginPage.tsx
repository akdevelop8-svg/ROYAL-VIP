import React, { useEffect, useState } from 'react';
import { Crown, Eye, EyeOff, KeyRound, Lock, Phone } from 'lucide-react';
import { DemoEnvironmentBanner, ROYAL_LOGO_VARIANTS } from '../../components/BrandLogo';
import { Modal } from '../../components/Modal';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { authService, isSupabaseConfigured } from '../../services/demoServices';

interface LoginPageProps {
  prefillPhone?: string;
  onNavigate: (path: string) => void;
}

export function LoginPage({ prefillPhone = '', onNavigate }: LoginPageProps) {
  const { login, loginDemoCustomer } = useAuth();
  const { showToast } = useToast();

  const [identifier, setIdentifier] = useState(prefillPhone);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [logoIndex, setLogoIndex] = useState(0);

  const [adminSetupRequired, setAdminSetupRequired] = useState(false);
  const [adminUsername, setAdminUsername] = useState('ROYAL');
  const [claimModalOpen, setClaimModalOpen] = useState(false);
  const [claimPassword, setClaimPassword] = useState('');
  const [claimConfirm, setClaimConfirm] = useState('');
  const [claimError, setClaimError] = useState<string | null>(null);
  const [claiming, setClaiming] = useState(false);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setLogoIndex((prev) => (prev + 1) % ROYAL_LOGO_VARIANTS.length);
    }, 5000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (prefillPhone) setIdentifier(prefillPhone);
  }, [prefillPhone]);

  useEffect(() => {
    authService
      .getBootstrapStatus()
      .then((s) => {
        setAdminSetupRequired(s.adminSetupRequired);
        setAdminUsername(s.adminUsername);
      })
      .catch(() => {
        // ignore status check error
      });
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!identifier.trim()) {
      setErrorMsg('Enter your phone number.');
      return;
    }
    if (!password) {
      setErrorMsg('Enter your password.');
      return;
    }

    setSubmitting(true);
    try {
      const loggedIn = await login({ identifier: identifier.trim(), password });
      showToast('Signed In', 'success', loggedIn.displayName);
      onNavigate(loggedIn.role === 'admin' ? '/admin' : '/home');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoCustomerLogin = async () => {
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const loggedIn = await loginDemoCustomer();
      showToast('Demo Customer', 'info', loggedIn.displayName);
      onNavigate('/home');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleClaimAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setClaimError(null);
    if (claimPassword.length < 6) {
      setClaimError('Admin password must be at least 6 characters.');
      return;
    }
    if (claimPassword !== claimConfirm) {
      setClaimError('Passwords do not match.');
      return;
    }
    setClaiming(true);
    try {
      await authService.claimInitialAdminPassword(claimPassword, claimConfirm);
      setAdminSetupRequired(false);
      setClaimModalOpen(false);
      setClaimPassword('');
      setClaimConfirm('');
      setIdentifier(adminUsername);
      showToast('Admin Initialized', 'success', `Sign in as ${adminUsername} using your configured password.`);
    } catch (err) {
      setClaimError(err instanceof Error ? err.message : 'Setup failed.');
    } finally {
      setClaiming(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <DemoEnvironmentBanner />

      <main className="flex-1 flex flex-col items-center justify-center px-4 sm:px-6 py-6 gap-3">
        <div className="w-full max-w-[920px] grid grid-cols-1 lg:grid-cols-12 royal-shiny-card rounded-2xl border border-slate-200 overflow-hidden">
          {/* Left Rotating Brand Panel */}
          <div className="lg:col-span-5 bg-black border-b lg:border-b-0 lg:border-r border-amber-400/25 p-6 flex flex-col items-center justify-center text-center relative overflow-hidden royal-sheen-overlay">
            <div className="relative w-full h-44 flex items-center justify-center">
              {ROYAL_LOGO_VARIANTS.map((item, idx) => (
                <img
                  key={item.src}
                  src={item.src}
                  alt={item.alt}
                  referrerPolicy="no-referrer"
                  className={`absolute inset-0 w-full h-full object-contain transition-opacity duration-700 ${
                    idx === logoIndex ? 'opacity-100' : 'opacity-0 pointer-events-none'
                  }`}
                />
              ))}
            </div>
            <p className="mt-3 text-xs font-semibold text-amber-300 tracking-wide">
              Invest like royalty.
            </p>
          </div>

          {/* Right Shared Login Form (Strictly 2 Login Fields) */}
          <div className="lg:col-span-7 p-6 sm:p-8 bg-white">
            <div className="max-w-md mx-auto">
              <h1 className="text-xl font-extrabold text-slate-950 tracking-tight">Login</h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Enter your phone number and password
              </p>

              {errorMsg && (
                <div
                  role="alert"
                  className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800"
                >
                  {errorMsg}
                </div>
              )}

              <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
                <div>
                  <label htmlFor="login-identifier" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Phone Number
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      id="login-identifier"
                      type="tel"
                      inputMode="numeric"
                      autoComplete="tel"
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder="09... or +251..."
                      className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-950 placeholder:text-slate-400 focus:outline-none focus:border-royal-700 focus:ring-2 focus:ring-royal-700/15"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="login-password" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      id="login-password"
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter password"
                      className="w-full pl-9 pr-11 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-950 placeholder:text-slate-400 focus:outline-none focus:border-royal-700 focus:ring-2 focus:ring-royal-700/15"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 min-h-[36px] min-w-[36px] flex items-center justify-center text-slate-500 hover:text-slate-800 cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full h-9 rounded-lg royal-shiny-gold text-slate-950 font-bold text-xs transition-all cursor-pointer"
                >
                  {submitting ? 'Signing In...' : 'Login'}
                </button>
              </form>

              <div className="mt-4 pt-4 border-t border-slate-200 space-y-2.5">
{!isSupabaseConfigured() && (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleDemoCustomerLogin}
                  className="w-full h-8 px-3 rounded-lg border border-royal-200 bg-royal-50/70 hover:bg-royal-100/70 text-royal-900 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Crown className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  <span>Demo Customer Preview</span>
                </button>
              )}

                <div className="text-center">
                  <button
                    type="button"
                    onClick={() => onNavigate('/register')}
                    className="text-xs font-semibold text-royal-800 hover:text-royal-950 hover:underline cursor-pointer"
                  >
                    Create Account
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        {adminSetupRequired && !isSupabaseConfigured() && (
          <div className="w-full max-w-[920px] rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
            <span className="text-amber-950 font-medium">
              First-run setup: Admin account <strong>{adminUsername}</strong> has no environment password configured yet.
            </span>
            <button
              type="button"
              onClick={() => setClaimModalOpen(true)}
              className="h-7 px-3 rounded-lg royal-shiny-navy text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer self-start sm:self-auto shrink-0"
            >
              <KeyRound className="w-3 h-3 text-amber-300" />
              <span>Set Admin Password</span>
            </button>
          </div>
        )}
      </main>

      {!isSupabaseConfigured() && <Modal
        open={claimModalOpen}
        onClose={() => setClaimModalOpen(false)}
        title={`Initialize Admin (${adminUsername})`}
      >
        <form onSubmit={handleClaimAdmin} className="space-y-3.5">
          <p className="text-xs text-slate-600">
            Configure the initial password for <strong>{adminUsername}</strong>. It will be hashed securely with bcrypt on the server and locked after setup.
          </p>
          {claimError && (
            <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
              {claimError}
            </div>
          )}
          <div>
            <label htmlFor="claim-pass" className="block text-xs font-semibold text-slate-700 mb-1">
              Admin Password
            </label>
            <input
              id="claim-pass"
              type="password"
              value={claimPassword}
              onChange={(e) => setClaimPassword(e.target.value)}
              placeholder="Enter password"
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label htmlFor="claim-confirm" className="block text-xs font-semibold text-slate-700 mb-1">
              Confirm Password
            </label>
            <input
              id="claim-confirm"
              type="password"
              value={claimConfirm}
              onChange={(e) => setClaimConfirm(e.target.value)}
              placeholder="Confirm password"
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={claiming}
            className="w-full h-9 rounded-lg royal-shiny-gold text-slate-950 text-xs font-bold cursor-pointer"
          >
            {claiming ? 'Saving...' : 'Save Admin Password'}
          </button>
        </form>
      </Modal>}
    </div>
  );
}
