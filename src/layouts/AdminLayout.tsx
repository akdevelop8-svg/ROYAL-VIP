import React, { useState } from 'react';
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Bell,
  BookOpenCheck,
  ClipboardList,
  Crown,
  Gift,
  Headphones,
  LayoutDashboard,
  LogOut,
  Menu,
  Network,
  Settings,
  Users,
  X,
} from 'lucide-react';
import { DemoEnvironmentBanner, ROYAL_LOGO_SRC } from '../components/BrandLogo';
import { useAuth } from '../hooks/useAuth';

export type AdminSectionId =
  | 'overview'
  | 'customers'
  | 'plans'
  | 'recharges'
  | 'withdrawals'
  | 'transactions'
  | 'teams'
  | 'gift-codes'
  | 'announcements'
  | 'support'
  | 'audit-logs'
  | 'config';

export const ADMIN_SECTIONS: {
  id: AdminSectionId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'customers', label: 'Customers', icon: Users },
  { id: 'plans', label: 'VIP Plans', icon: Crown },
  { id: 'recharges', label: 'Recharges', icon: ArrowDownToLine },
  { id: 'withdrawals', label: 'Withdrawals', icon: ArrowUpFromLine },
  { id: 'transactions', label: 'Transactions', icon: BookOpenCheck },
  { id: 'teams', label: 'Teams', icon: Network },
  { id: 'gift-codes', label: 'Gift Codes', icon: Gift },
  { id: 'announcements', label: 'Notices', icon: Bell },
  { id: 'support', label: 'Support', icon: Headphones },
  { id: 'audit-logs', label: 'Audit Logs', icon: ClipboardList },
  { id: 'config', label: 'Config', icon: Settings },
];

interface AdminLayoutProps {
  activeSection: AdminSectionId;
  onSelectSection: (section: AdminSectionId) => void;
  onNavigate: (path: string) => void;
  children: React.ReactNode;
}

export function AdminLayout({
  activeSection,
  onSelectSection,
  onNavigate,
  children,
}: AdminLayoutProps) {
  const { user, logout } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const activeLabel =
    ADMIN_SECTIONS.find((s) => s.id === activeSection)?.label || 'Overview';
  const adminLabel = user?.username || user?.displayName || 'Administrator';

  const handleSignOut = async () => {
    await logout();
    onNavigate('/login');
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-950 flex flex-col">
      <DemoEnvironmentBanner />

      <div className="flex-1 flex">
        {/* Compact Desktop Sidebar */}
        <aside className="hidden lg:flex w-56 bg-white border-r border-slate-200 flex-col justify-between shrink-0">
          <div>
            <div className="px-4 py-3 border-b border-slate-200 flex items-center gap-2.5">
              <img
                src={ROYAL_LOGO_SRC}
                alt="ROYAL Admin"
                referrerPolicy="no-referrer"
                className="w-8 h-8 rounded-lg object-contain bg-[#060a14] border border-amber-400/60"
              />
              <div className="min-w-0">
                <p className="text-sm font-extrabold text-slate-950 leading-tight">
                  ROYAL
                </p>
                <p className="text-[10px] font-semibold text-amber-700">Admin Console</p>
              </div>
            </div>

            <nav aria-label="Admin sections" className="p-2.5 space-y-0.5">
              {ADMIN_SECTIONS.map((sec) => {
                const Icon = sec.icon;
                const active = activeSection === sec.id;
                return (
                  <button
                    key={sec.id}
                    type="button"
                    onClick={() => onSelectSection(sec.id)}
                    className={`w-full h-8 px-2.5 rounded-lg text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer text-left ${
                      active
                        ? 'royal-shiny-navy text-white'
                        : 'text-slate-700 hover:bg-slate-100 hover:text-slate-950'
                    }`}
                  >
                    <Icon className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-amber-300' : 'text-slate-500'}`} />
                    <span className="truncate">{sec.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="p-2.5 border-t border-slate-200 space-y-2">
            <div className="px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-xs">
              <p className="font-semibold text-slate-950 truncate">{user?.displayName}</p>
              <p className="text-[10px] text-slate-500 truncate">{adminLabel}</p>
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              className="w-full h-8 px-2.5 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-800 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </aside>

        {/* Main Content Column */}
        <div className="flex-1 min-w-0 flex flex-col">
          <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200 px-4 sm:px-5 h-12 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Open admin navigation"
                className="lg:hidden h-8 w-8 flex items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <Menu className="w-4 h-4" />
              </button>
              <p className="text-xs text-slate-500 truncate">
                ROYAL Admin / <span className="font-bold text-slate-950">{activeLabel}</span>
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <span className="hidden sm:inline text-xs font-semibold text-royal-800">
                {adminLabel}
              </span>
              <button
                type="button"
                onClick={handleSignOut}
                className="lg:hidden h-7 px-2.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Sign Out
              </button>
            </div>
          </header>

          <main className="flex-1 p-4 max-w-[1320px] w-full mx-auto">
            {children}
          </main>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Admin navigation menu"
          className="fixed inset-0 z-50 lg:hidden flex bg-slate-950/60"
          onClick={() => setMobileMenuOpen(false)}
        >
          <div
            className="w-68 bg-white h-full p-3.5 overflow-y-auto flex flex-col justify-between"
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <div className="flex items-center justify-between pb-2.5 mb-2.5 border-b border-slate-200">
                <span className="font-bold text-sm text-slate-950">ROYAL Admin</span>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Close admin menu"
                  className="p-1 rounded-lg text-slate-500 hover:bg-slate-100"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <nav className="space-y-0.5">
                {ADMIN_SECTIONS.map((sec) => {
                  const Icon = sec.icon;
                  const active = activeSection === sec.id;
                  return (
                    <button
                      key={sec.id}
                      type="button"
                      onClick={() => {
                        onSelectSection(sec.id);
                        setMobileMenuOpen(false);
                      }}
                      className={`w-full h-9 px-2.5 rounded-lg text-xs font-semibold flex items-center gap-2 text-left ${
                        active ? 'royal-shiny-navy text-white' : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span>{sec.label}</span>
                    </button>
                  );
                })}
              </nav>
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              className="mt-3 w-full h-9 px-3 rounded-lg border border-red-200 bg-red-50 text-red-800 text-xs font-semibold flex items-center justify-center gap-1.5"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
