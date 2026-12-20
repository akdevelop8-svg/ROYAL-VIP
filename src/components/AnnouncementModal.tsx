import React from 'react';
import { Check, X } from 'lucide-react';
import type { Announcement } from '../types';
import { ROYAL_LOGO_SRC } from './BrandLogo';

interface AnnouncementModalProps {
  open: boolean;
  announcement: Announcement | null;
  onClose: () => void;
  onAcknowledge?: () => void;
}

export function AnnouncementModal({
  open,
  announcement,
  onClose,
  onAcknowledge,
}: AnnouncementModalProps) {
  if (!open || !announcement) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="announcement-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md max-h-[90vh] flex flex-col bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden animate-royal-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-royal-950 px-5 py-4 text-white flex items-center justify-between gap-3 shrink-0 border-b border-amber-400/30">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src={ROYAL_LOGO_SRC}
              alt="ROYAL"
              referrerPolicy="no-referrer"
              className="w-10 h-10 rounded-lg object-contain border border-amber-400/60 shrink-0 bg-slate-950"
            />
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-amber-300 uppercase tracking-wider">
                Demo Notice
              </p>
              <h2
                id="announcement-modal-title"
                className="text-base font-bold text-white truncate"
              >
                {announcement.title}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close announcement"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-white/80 hover:text-white hover:bg-white/10 transition-colors shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto">
          <ul className="space-y-2.5 text-sm text-slate-800">
            {announcement.highlights.map((line, idx) => (
              <li key={idx} className="flex items-start gap-2.5">
                <span className="mt-0.5 w-5 h-5 rounded-md bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
                  <Check className="w-3.5 h-3.5" />
                </span>
                <span className="text-xs sm:text-sm text-slate-700 leading-snug">{line}</span>
              </li>
            ))}
          </ul>

          <button
            type="button"
            onClick={() => {
              onAcknowledge?.();
              onClose();
            }}
            className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-sm transition-colors cursor-pointer"
          >
            {announcement.ctaLabel || 'Got It'}
          </button>
        </div>
      </div>
    </div>
  );
}
