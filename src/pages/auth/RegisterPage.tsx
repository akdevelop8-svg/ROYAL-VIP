import React, { useEffect, useState } from 'react';
import { Eye, EyeOff, Lock, ShieldCheck, UserRound, Users } from 'lucide-react';
import { DemoEnvironmentBanner, ROYAL_LOGO_VARIANTS } from '../../components/BrandLogo';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import {
  validateConfirmPassword,
  validateLoginPassword,
  validateNumericInvitationCode,
} from '../../utils/validation';

interface RegisterPageProps {
  initialReferralCode?: string;
  onNavigate: (path: string) => void;
}

export function RegisterPage({ initialReferralCode = '', onNavigate }: RegisterPageProps) {
  const { registerCustomer } = useAuth();
  const { showToast } = useToast();

  const [nameOrUsername, setNameOrUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [invitationCode, setInvitationCode] = useState(initialReferralCode || '100000');

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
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
    if (initialReferralCode && /^\d+$/.test(initialReferralCode)) {
      setInvitationCode(initialReferralCode);
    }
  }, [initialReferralCode]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const cleanName = nameOrUsername.normalize('NFKC').trim().replace(/\s+/g, ' ');
    if (
      cleanName.length < 3 ||
      cleanName.length > 40 ||
      !/^[\p{L}\p{N}][\p{L}\p{N} ._-]*$/u.test(cleanName)
    ) {
      return setErrorMsg('Enter a name or username using 3 to 40 letters, numbers, spaces, dots, underscores, or hyphens.');
    }

    if (password.length < 8) return setErrorMsg('Password must be at least 8 characters.');
    const passCheck = validateLoginPassword(password);
    if (!passCheck.valid) return setErrorMsg(passCheck.error!);

    const confirmCheck = validateConfirmPassword(password, confirmPassword);
    if (!confirmCheck.valid) return setErrorMsg(confirmCheck.error!);

    const refCheck = validateNumericInvitationCode(invitationCode);
    if (!refCheck.valid) return setErrorMsg(refCheck.error!);

    setSubmitting(true);
    try {
      const created = await registerCustomer({
        nameOrUsername: cleanName,
        password,
        confirmPassword,
        invitationCode,
      });
      showToast(
        'Account Created',
        'success',
        'You can now sign in with your username and password.'
      );
      onNavigate(`/login?username=${encodeURIComponent(created.username || cleanName)}`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to register.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <DemoEnvironmentBanner />

      <main className="flex-1 flex items-center justify-center px-4 sm:px-6 py-6">
        <div className="w-full max-w-[920px] grid grid-cols-1 lg:grid-cols-12 royal-shiny-card rounded-2xl border border-slate-200 overflow-hidden">
          {/* Left Rotating Brand Presentation */}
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
            <div className="mt-4 w-full max-w-xs border-t border-white/10 pt-3.5 space-y-1.5 text-[11px] text-slate-300 text-left">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                <span>Password protected by Supabase Auth</span>
              </div>
              <div className="flex items-center gap-2">
                <Users className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                <span>Personal numeric invitation code included</span>
              </div>
            </div>
          </div>

          {/* Right Form */}
          <div className="lg:col-span-7 p-6 sm:p-8 bg-white">
            <div className="max-w-md mx-auto">
              <h1 className="text-xl font-extrabold text-slate-950 tracking-tight">
                Create Account
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Use your name or username to sign in. No phone or email verification is used.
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
                  <label htmlFor="reg-name" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Name or Username
                  </label>
                  <div className="relative">
                    <UserRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      id="reg-name"
                      type="text"
                      autoComplete="username"
                      value={nameOrUsername}
                      onChange={(e) => setNameOrUsername(e.target.value)}
                      placeholder="Enter your name or username"
                      className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-950 placeholder:text-slate-400 focus:outline-none focus:border-royal-700 focus:ring-2 focus:ring-royal-700/15"
                    />
                  </div>
                  <p className="mt-1.5 text-[11px] text-slate-500">This is the username you will use to log in.</p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label htmlFor="reg-password" className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Password
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        id="reg-password"
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Min 8 characters"
                        className="w-full pl-9 pr-10 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-950 placeholder:text-slate-400 focus:outline-none focus:border-royal-700 focus:ring-2 focus:ring-royal-700/15"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? 'Hide login password' : 'Show login password'}
                        className="absolute right-1 top-1/2 -translate-y-1/2 min-h-[36px] min-w-[36px] flex items-center justify-center text-slate-500 hover:text-slate-800"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label htmlFor="reg-confirm" className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Confirm Password
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        id="reg-confirm"
                        type={showConfirm ? 'text' : 'password'}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Repeat password"
                        className="w-full pl-9 pr-10 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-950 placeholder:text-slate-400 focus:outline-none focus:border-royal-700 focus:ring-2 focus:ring-royal-700/15"
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirm((v) => !v)}
                        aria-label={showConfirm ? 'Hide confirm password' : 'Show confirm password'}
                        className="absolute right-1 top-1/2 -translate-y-1/2 min-h-[36px] min-w-[36px] flex items-center justify-center text-slate-500 hover:text-slate-800"
                      >
                        {showConfirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                </div>

                <div>
                  <label htmlFor="reg-invite" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Invitation Code
                  </label>
                  <div className="relative">
                    <Users className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      id="reg-invite"
                      type="text"
                      inputMode="numeric"
                      value={invitationCode}
                      onChange={(e) => setInvitationCode(e.target.value)}
                      placeholder="Numeric invitation code"
                      className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-300 text-sm tabular-nums text-slate-950 placeholder:text-slate-400 focus:outline-none focus:border-royal-700 focus:ring-2 focus:ring-royal-700/15"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full h-9 rounded-lg royal-shiny-gold text-slate-950 font-bold text-xs transition-all cursor-pointer"
                >
                  {submitting ? 'Creating Account...' : 'Register'}
                </button>
              </form>

              <div className="mt-5 text-center">
                <button
                  type="button"
                  onClick={() => onNavigate('/login')}
                  className="text-sm font-semibold text-royal-800 hover:text-royal-950 hover:underline cursor-pointer"
                >
                  Already have an account? Login
                </button>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
