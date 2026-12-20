import React, { useEffect, useState } from 'react';
import { Bell } from 'lucide-react';

export const ROYAL_LOGO_VARIANTS = [
  {
    src: '/assets/aistudio/copilot_image_1797675162337_d538f548.png',
    alt: 'ROYAL — Crown & Growth Crest',
    label: 'Royal Crown',
  },
  {
    src: '/assets/aistudio/1797753656374_b1c66c3f.jpg',
    alt: 'ROYAL — Heraldic Shield Crest',
    label: 'Royal Shield',
  },
  {
    src: '/assets/aistudio/1797753663230_b811b77e.jpg',
    alt: 'ROYAL — Sovereign Gold Seal',
    label: 'Royal Seal',
  },
] as const;

export const ROYAL_LOGO_SRC = ROYAL_LOGO_VARIANTS[0].src;

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  showText?: boolean;
  className?: string;
  darkText?: boolean;
}

const SIZE_MAP = {
  sm: 'w-7 h-7',
  md: 'w-9 h-9',
  lg: 'w-14 h-14',
  xl: 'w-16 h-16',
};

export function BrandLogo({
  size = 'md',
  showText = false,
  className = '',
  darkText = true,
}: BrandLogoProps) {
  return (
    <div className={`inline-flex items-center gap-2.5 shrink-0 ${className}`}>
      <div
        className={`${SIZE_MAP[size]} rounded-lg overflow-hidden bg-[#060a14] border border-amber-400/60 shadow-xs shrink-0 flex items-center justify-center`}
      >
        <img
          src={ROYAL_LOGO_SRC}
          alt="ROYAL — Invest like royalty"
          referrerPolicy="no-referrer"
          className="w-full h-full object-contain"
        />
      </div>
      {showText && (
        <div className="min-w-0">
          <div
            className={`text-base font-extrabold tracking-tight leading-tight whitespace-nowrap ${
              darkText ? 'text-slate-950' : 'text-white'
            }`}
          >
            ROYAL
          </div>
          <div
            className={`text-[10px] font-medium whitespace-nowrap ${
              darkText ? 'text-amber-700' : 'text-amber-300'
            }`}
          >
            Invest like royalty.
          </div>
        </div>
      )}
    </div>
  );
}

interface RotatingRoyalHeroBannerProps {
  hasNotice?: boolean;
  onOpenNotice?: () => void;
}

export function RotatingRoyalHeroBanner({
  hasNotice = false,
  onOpenNotice,
}: RotatingRoyalHeroBannerProps) {
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % ROYAL_LOGO_VARIANTS.length);
    }, 5000);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <section
      aria-label="ROYAL Brand Showcase"
      className="relative w-full rounded-xl border border-amber-400/55 bg-black overflow-hidden shadow-md royal-sheen-overlay"
    >
      {/* Top & bottom brushed gold metallic trim */}
      <div className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-royal-900 via-amber-300 to-royal-900 z-20" />
      <div className="absolute inset-x-0 bottom-0 h-[1px] bg-gradient-to-r from-transparent via-amber-400/60 to-transparent z-20" />

      {/* Seamless ambient radial halo behind logo */}
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(234,179,8,0.12)_0%,rgba(15,37,87,0.18)_42%,transparent_72%)] pointer-events-none"
      />

      {hasNotice && onOpenNotice && (
        <button
          type="button"
          onClick={onOpenNotice}
          aria-label="Open announcement notice"
          className="absolute top-2.5 right-3 z-30 h-7 px-2.5 rounded-md border border-amber-300/45 bg-white/10 hover:bg-white/20 backdrop-blur-sm text-amber-200 text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer"
        >
          <Bell className="w-3 h-3 text-amber-300" />
          <span>Notice</span>
        </button>
      )}

      {/* Wide Side-to-Side Desktop Presentation */}
      <div className="relative z-10 w-full px-4 sm:px-8 py-2.5 flex items-center justify-between gap-4">
        {/* Left ornamental brand lockup */}
        <div className="hidden md:flex flex-1 items-center gap-4 min-w-0">
          <div className="shrink-0">
            <p className="text-lg font-extrabold tracking-[0.22em] text-amber-300 uppercase leading-none">
              ROYAL
            </p>
            <p className="text-xs text-slate-300 mt-1">Invest like royalty.</p>
          </div>
          <div className="h-px flex-1 bg-gradient-to-r from-amber-400/70 via-amber-400/30 to-transparent" />
        </div>

        {/* Center wide rotating logo stage (preserves aspect ratio & blends cleanly without seams) */}
        <div className="relative w-full md:w-[260px] lg:w-[320px] h-28 sm:h-36 shrink-0 flex items-center justify-center mx-auto">
          {ROYAL_LOGO_VARIANTS.map((item, idx) => {
            const isActive = idx === activeIndex;
            return (
              <img
                key={item.src}
                src={item.src}
                alt={item.alt}
                referrerPolicy="no-referrer"
                data-active={isActive ? 'true' : 'false'}
                className={`absolute inset-0 w-full h-full object-contain transition-all duration-700 ${
                  isActive
                    ? 'opacity-100 scale-105'
                    : 'opacity-0 scale-95 pointer-events-none'
                }`}
              />
            );
          })}
        </div>

        {/* Right ornamental wing with 3 live logo switcher previews */}
        <div className="hidden md:flex flex-1 items-center justify-end gap-3 min-w-0 pr-20">
          <div className="h-px flex-1 bg-gradient-to-l from-amber-400/70 via-amber-400/30 to-transparent" />
          <div className="flex items-center gap-2 shrink-0" role="tablist" aria-label="Logo switch">
            {ROYAL_LOGO_VARIANTS.map((item, idx) => {
              const isActive = idx === activeIndex;
              return (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => setActiveIndex(idx)}
                  aria-label={`Show ${item.label}`}
                  aria-selected={isActive}
                  role="tab"
                  className={`w-11 h-11 rounded-lg overflow-hidden bg-black border transition-all cursor-pointer p-0.5 ${
                    isActive
                      ? 'border-amber-400 ring-1 ring-amber-300/70 scale-105'
                      : 'border-white/20 opacity-60 hover:opacity-100'
                  }`}
                >
                  <img
                    src={item.src}
                    alt={item.label}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-contain"
                  />
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Mobile compact tagline + dots */}
      <div className="md:hidden relative z-10 pb-2 px-4 flex items-center justify-between text-[11px]">
        <span className="font-semibold text-amber-200">Invest like royalty.</span>
        <div className="flex items-center gap-1.5" role="tablist" aria-label="Logo switch">
          {ROYAL_LOGO_VARIANTS.map((item, idx) => (
            <button
              key={item.label}
              type="button"
              onClick={() => setActiveIndex(idx)}
              aria-label={`Show ${item.label}`}
              aria-selected={idx === activeIndex}
              role="tab"
              className={`h-1.5 rounded-full transition-all cursor-pointer ${
                idx === activeIndex ? 'w-4 bg-amber-400' : 'w-1.5 bg-white/30'
              }`}
            />
          ))}
        </div>
      </div>
    </section>
  );
}

export function DemoEnvironmentBanner() {
  return (
    <div
      role="region"
      aria-label="Demo notice"
      className="bg-[#060a14] text-white text-[11px] px-4 py-1 border-b border-amber-500/40"
    >
      <div className="max-w-[1320px] mx-auto flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-bold text-amber-400 tracking-wide shrink-0">DEMO</span>
          <span className="text-slate-300 truncate">
            Synthetic test environment only — no real deposits or payouts.
          </span>
        </div>
        <span className="hidden sm:inline text-[11px] font-semibold text-amber-300 shrink-0">
          VIRTUAL Br
        </span>
      </div>
    </div>
  );
}
