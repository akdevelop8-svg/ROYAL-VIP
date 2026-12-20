import React from 'react';
import { createPortal } from 'react-dom';
import { Check, Users, X } from 'lucide-react';
import { ROYAL_ANNOUNCEMENT_GROUP } from '../config/supportLinks';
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
  if (!open || !announcement || typeof document === 'undefined') return null;

  const handleJoinGroupClick = () => {
    onAcknowledge?.();
    onClose();
  };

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

          {/* Featured ROYAL Logo Showcase */}
          <div className="rounded-xl border border-amber-400/50 bg-[#060a14] px-4 py-3.5 flex flex-col items-center justify-center text-center shadow-sm">
            <img
              src={ROYAL_LOGO_SRC}
              alt="ROYAL — Invest like royalty"
              referrerPolicy="no-referrer"
              className="h-24 w-auto object-contain"
            />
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

          <a
            href={ROYAL_ANNOUNCEMENT_GROUP.url}
            target="_blank"
            rel="noopener noreferrer"
            onClick={handleJoinGroupClick}
            className="w-full min-h-[42px] px-4 py-2.5 rounded-xl royal-shiny-gold text-slate-950 font-bold text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Users className="w-4 h-4" />
            <span>Join Group</span>
          </a>
        </div>
      </div>
    </div>,
    document.body
  );
}
