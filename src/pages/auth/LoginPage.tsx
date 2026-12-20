import React, { useEffect, useState } from 'react';
import { Crown, Eye, EyeOff, Lock, Shield, User } from 'lucide-react';
import { DemoEnvironmentBanner, ROYAL_LOGO_VARIANTS } from '../../components/BrandLogo';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';

interface LoginPageProps {
  prefillPhone?: string;
  onNavigate: (path: string) => void;
}

export function LoginPage({ prefillPhone = '', onNavigate }: LoginPageProps) {
  const { login, loginDemoRole } = useAuth();
  const { showToast } = useToast();

  const [identifier, setIdentifier] = useState(prefillPhone);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [logoIndex, setLogoIndex] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setLogoIndex((prev) => (prev + 1) % ROYAL_LOGO_VARIANTS.length);
    }, 5000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (prefillPhone) setIdentifier(prefillPhone);
  }, [prefillPhone]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!identifier.trim()) {
      setErrorMsg('Enter your phone number or username.');
      return;
    }
    if (!password) {
      setErrorMsg('Enter your password.');
      return;
    }

    setSubmitting(true);
    try {
      const loggedIn = await login({ identifier, password });
      showToast('Signed In', 'success', loggedIn.displayName);
      onNavigate(loggedIn.role === 'admin' ? '/admin' : '/home');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoQuickLogin = async (role: 'customer' | 'admin') => {
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const loggedIn = await loginDemoRole(role);
      showToast(
        `Demo ${role === 'admin' ? 'Admin' : 'Customer'}`,
        'info',
        loggedIn.displayName
      );
      onNavigate(loggedIn.role === 'admin' ? '/admin' : '/home');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <DemoEnvironmentBanner />

      <main className="flex-1 flex items-center justify-center px-4 sm:px-6 py-6">
        <div className="w-full max-w-[920px] grid grid-cols-1 lg:grid-cols-12 royal-shiny-card rounded-2xl border border-slate-200 overflow-hidden">
          {/* Left Rotating Brand Panel */}
          <div className="lg:col-span-5 bg-[#060a14] border-b lg:border-b-0 lg:border-r border-amber-400/25 p-6 flex flex-col items-center justify-center text-center relative overflow-hidden royal-sheen-overlay">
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

          {/* Right Shared Login Form */}
          <div className="lg:col-span-7 p-6 sm:p-8 bg-white">
            <div className="max-w-md mx-auto">
              <h1 className="text-xl font-extrabold text-slate-950 tracking-tight">Login</h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Sign in with your phone number or account username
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
                    Phone Number or Username
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      id="login-identifier"
                      type="text"
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder="Phone number or username"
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
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 min-h-[36px] min-w-[36px] flex items-center justify-center text-slate-500 hover:text-slate-800"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs">
                  <label className="inline-flex items-center gap-2 text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                      className="w-4 h-4 rounded border-slate-300 text-royal-800 focus:ring-royal-700"
                    />
                    <span>Keep demo session</span>
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full h-9 rounded-lg royal-shiny-gold text-slate-950 font-bold text-xs transition-all cursor-pointer"
                >
                  {submitting ? 'Signing In...' : 'Login'}
                </button>
              </form>

              <div className="mt-4 pt-4 border-t border-slate-200 space-y-2">
                <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider text-center">
                  Demo Quick Access
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => handleDemoQuickLogin('customer')}
                    className="h-8 px-3 rounded-lg border border-royal-200 bg-royal-50/70 hover:bg-royal-100/70 text-royal-900 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Crown className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                    <span>Demo Customer</span>
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => handleDemoQuickLogin('admin')}
                    className="h-8 px-3 rounded-lg border border-slate-300 bg-slate-100 hover:bg-slate-200 text-slate-900 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Shield className="w-3.5 h-3.5 text-royal-800 shrink-0" />
                    <span>Demo Admin</span>
                  </button>
                </div>
              </div>

              <div className="mt-5 text-center">
                <button
                  type="button"
                  onClick={() => onNavigate('/register')}
                  className="text-sm font-semibold text-royal-800 hover:text-royal-950 hover:underline cursor-pointer"
                >
                  Create Account
                </button>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
