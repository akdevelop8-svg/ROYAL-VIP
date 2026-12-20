import React from 'react';
import { Bell, Home, Share2, TrendingUp, User, Users, Wallet } from 'lucide-react';
import { DemoEnvironmentBanner, ROYAL_LOGO_SRC } from '../components/BrandLogo';
import { useAuth } from '../hooks/useAuth';
import { formatBr } from '../utils/format';

interface CustomerLayoutProps {
  currentPath: string;
  onNavigate: (path: string) => void;
  children: React.ReactNode;
}

const NAV_ITEMS = [
  { label: 'Home', path: '/home', icon: Home },
  { label: 'Income', path: '/income', icon: TrendingUp },
  { label: 'Share', path: '/share', icon: Share2 },
  { label: 'Team', path: '/team', icon: Users },
  { label: 'Me', path: '/me', icon: User },
];

export function CustomerLayout({ currentPath, onNavigate, children }: CustomerLayoutProps) {
  const { wallet, unreadNotifications } = useAuth();

  return (
    <div className="min-h-screen bg-slate-50/80 text-slate-950 flex flex-col">
      <DemoEnvironmentBanner />

      {/* Compact Glossy Top Navigation Bar */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200/90 shadow-[0_1px_12px_-6px_rgba(9,21,52,0.18)]">
        <div className="max-w-[1320px] mx-auto px-4 sm:px-6 h-12 flex items-center justify-between gap-4 md:gap-8">
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('/notifications')}
              aria-label={`Notifications (${unreadNotifications} unread)`}
              className="md:hidden relative h-8 w-8 flex items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              <Bell className="w-4 h-4" />
              {unreadNotifications > 0 && (
                <span className="absolute top-0.5 right-0.5 min-w-[14px] h-3.5 px-1 rounded-full bg-amber-400 text-slate-950 text-[9px] font-bold tabular-nums flex items-center justify-center">
                  {unreadNotifications}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => onNavigate('/home')}
              className="flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <img
                src={ROYAL_LOGO_SRC}
                alt="ROYAL"
                referrerPolicy="no-referrer"
                className="w-7 h-7 rounded-md object-contain bg-[#060a14] border border-amber-400/70"
              />
              <span className="text-base font-extrabold tracking-tight text-slate-950 whitespace-nowrap">
                ROYAL
              </span>
            </button>
          </div>

          <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-6">
            {NAV_ITEMS.map((item) => {
              const active = currentPath === item.path;
              return (
                <button
                  key={item.path}
                  type="button"
                  onClick={() => onNavigate(item.path)}
                  className={`py-1 text-[13px] font-semibold whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer ${
                    active
                      ? 'text-royal-800 border-amber-400'
                      : 'text-slate-600 border-transparent hover:text-slate-950'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('/notifications')}
              aria-label={`Notifications (${unreadNotifications} unread)`}
              className="hidden md:flex relative h-8 w-8 items-center justify-center rounded-lg text-slate-600 hover:text-slate-950 hover:bg-slate-100 transition-colors cursor-pointer"
            >
              <Bell className="w-4 h-4" />
              {unreadNotifications > 0 && (
                <span className="absolute top-0.5 right-0.5 min-w-[14px] h-3.5 px-1 rounded-full bg-amber-400 text-slate-950 text-[9px] font-bold tabular-nums flex items-center justify-center">
                  {unreadNotifications}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => onNavigate('/transactions')}
              aria-label={`Transaction History (${formatBr(wallet.availableBalance)})`}
              className="h-8 px-2.5 rounded-lg royal-shiny-navy text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 border border-amber-400/35 hover:brightness-110 transition-all cursor-pointer"
            >
              <Wallet className="w-3.5 h-3.5 text-amber-300 shrink-0" />
              <span className="tabular-nums font-bold">{formatBr(wallet.availableBalance)}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-[1320px] mx-auto px-4 sm:px-6 pt-3.5 pb-16 md:pb-6">
        {children}
      </main>

      {/* Mobile Compact 5-Tab Bottom Navigation Bar */}
      <nav
        aria-label="Mobile bottom navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-13 bg-white/95 backdrop-blur-md border-t border-slate-200 grid grid-cols-5 items-center"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = currentPath === item.path;
          return (
            <button
              key={item.path}
              type="button"
              onClick={() => onNavigate(item.path)}
              className={`h-full flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                active ? 'text-royal-800' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <Icon className={`w-4 h-4 ${active ? 'stroke-[2.4]' : 'stroke-[1.8]'}`} />
              <span
                className={`text-[10px] tracking-tight ${
                  active ? 'font-bold text-royal-900' : 'font-medium'
                }`}
              >
                {item.label}
              </span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
