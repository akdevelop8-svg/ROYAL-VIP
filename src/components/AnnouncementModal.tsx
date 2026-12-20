import React from 'react';
import { createPortal } from 'react-dom';
import { ArrowUpFromLine, Check, Crown, Gift, Users, X } from 'lucide-react';
import type { Announcement } from '../types';
import { ROYAL_LOGO_SRC } from './BrandLogo';

interface AnnouncementModalProps {
  open: boolean;
  announcement: Announcement | null;
  onClose: () => void;
  onAcknowledge?: () => void;
  onNavigate?: (path: string) => void;
  onViewVipPlans?: () => void;
}

export function AnnouncementModal({
  open,
  announcement,
  onClose,
  onAcknowledge,
  onNavigate,
  onViewVipPlans,
}: AnnouncementModalProps) {
  if (!open || !announcement || typeof document === 'undefined') return null;

  const handleAction = (fn?: () => void) => {
    onAcknowledge?.();
    onClose();
    fn?.();
  };

  const quickButtons = [
    {
      label: 'ገንዘብ ማውጣት',
      sublabel: 'Withdraw',
      icon: ArrowUpFromLine,
      tone: 'bg-amber-50 hover:bg-amber-100 border-amber-300 text-amber-950',
      iconTone: 'bg-amber-400/25 text-amber-800',
      onClick: () => handleAction(() => onNavigate?.('/withdraw')),
    },
    {
      label: 'ቪአይፒዎች',
      sublabel: 'VIP Plans',
      icon: Crown,
      tone: 'bg-royal-50 hover:bg-royal-100 border-royal-200 text-royal-950',
      iconTone: 'bg-royal-800/10 text-royal-800',
      onClick: () =>
        handleAction(() => {
          if (onViewVipPlans) {
            onViewVipPlans();
          } else {
            onNavigate?.('/home');
          }
        }),
    },
    {
      label: 'የምዝገባ ጉርሻ',
      sublabel: 'Signup Bonus',
      icon: Gift,
      tone: 'bg-emerald-50 hover:bg-emerald-100 border-emerald-200 text-emerald-950',
      iconTone: 'bg-emerald-500/15 text-emerald-800',
      onClick: () => handleAction(() => onNavigate?.('/gift-code')),
    },
    {
      label: 'የቡድን መቀላቀል',
      sublabel: 'Join Team',
      icon: Users,
      tone: 'bg-slate-100 hover:bg-slate-200 border-slate-300 text-slate-950',
      iconTone: 'bg-slate-900/10 text-slate-800',
      onClick: () => handleAction(() => onNavigate?.('/team')),
    },
  ];

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="announcement-modal-title"
      className="fixed inset-0 z-50 flex items-start justify-center pt-5 sm:pt-10 px-3.5 pb-4 bg-slate-950/75 backdrop-blur-xs overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md max-h-[88vh] flex flex-col bg-white rounded-2xl border-2 border-amber-400/75 shadow-[0_24px_64px_rgba(6,10,20,0.55)] overflow-hidden animate-royal-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="royal-shiny-navy px-4 sm:px-5 py-3.5 text-white flex items-center justify-between gap-3 shrink-0 border-b border-amber-400/40">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src={ROYAL_LOGO_SRC}
              alt="ROYAL"
              referrerPolicy="no-referrer"
              className="w-10 h-10 rounded-lg object-contain border border-amber-400/70 shrink-0 bg-slate-950"
            />
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-amber-300 uppercase tracking-wider">
                ROYAL Announcement
              </p>
              <h2
                id="announcement-modal-title"
                className="text-sm sm:text-base font-extrabold text-white leading-snug"
              >
                {announcement.title}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close announcement"
            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl bg-white/15 hover:bg-white/25 text-white border border-white/20 transition-colors shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-5 space-y-4 overflow-y-auto">
          {announcement.imageUrl && (
            <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-50">
              <img
                src={announcement.imageUrl}
                alt={announcement.title}
                referrerPolicy="no-referrer"
                className="w-full max-h-48 object-cover"
              />
            </div>
          )}

          {/* 4 Immediate Action Buttons inside Announcement */}
          <div aria-label="Announcement quick actions" className="grid grid-cols-2 gap-2.5">
            {quickButtons.map((btn) => {
              const Icon = btn.icon;
              return (
                <button
                  key={btn.sublabel}
                  type="button"
                  onClick={btn.onClick}
                  className={`rounded-xl border px-3 py-2.5 flex items-center gap-2.5 text-left transition-all shadow-xs cursor-pointer ${btn.tone}`}
                >
                  <span
                    className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${btn.iconTone}`}
                  >
                    <Icon className="w-4 h-4" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-xs font-extrabold leading-tight truncate">
                      {btn.label}
                    </span>
                    <span className="block text-[10px] font-semibold opacity-75 truncate">
                      {btn.sublabel}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>

          <ul className="space-y-2 text-sm text-slate-800">
            {announcement.highlights.map((line, idx) => (
              <li key={idx} className="flex items-start gap-2.5">
                <span className="mt-0.5 w-5 h-5 rounded-md bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
                  <Check className="w-3.5 h-3.5" />
                </span>
                <span className="text-xs text-slate-700 leading-snug">{line}</span>
              </li>
            ))}
          </ul>

          <button
            type="button"
            onClick={() => handleAction()}
            className="w-full min-h-[42px] px-4 py-2.5 rounded-xl royal-shiny-gold text-slate-950 font-bold text-sm transition-colors cursor-pointer"
          >
            {announcement.ctaLabel || 'Got It'}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
