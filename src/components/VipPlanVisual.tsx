import React, { useState } from 'react';

const PLAN_IMAGE_MAP: Record<number, string> = {
  1: '/src/assets/images/vip_plan_1_gold_coin_1797757474315.jpg',
  2: '/src/assets/images/vip_plan_2_royal_crest_1797757474124.jpg',
  3: '/src/assets/images/vip_plan_3_gold_bullion_1797757474916.jpg',
  4: '/src/assets/images/vip_plan_4_sapphire_gem_1797757475670.jpg',
  5: '/src/assets/images/vip_plan_5_emerald_vault_1797757474714.jpg',
  6: '/src/assets/images/vip_plan_6_ruby_crown_1797757477451.jpg',
};

interface VipPlanVisualProps {
  tierNumber: number;
  name: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<VipPlanVisualProps['size']>, string> = {
  xs: 'w-8 h-8 rounded-lg',
  sm: 'w-10 h-10 rounded-lg',
  md: 'w-16 h-16 rounded-xl',
  lg: 'w-20 h-20 rounded-xl',
};

function TierSvgArtwork({ tierNumber }: { tierNumber: number }) {
  if (tierNumber === 7) {
    // Amethyst Imperial Crest
    return (
      <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
        <defs>
          <linearGradient id="vip7Bg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#091534" />
            <stop offset="100%" stopColor="#1e1b4b" />
          </linearGradient>
          <linearGradient id="vip7Gold" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#fef08a" />
            <stop offset="50%" stopColor="#eab308" />
            <stop offset="100%" stopColor="#b45309" />
          </linearGradient>
          <linearGradient id="vip7Gem" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#c084fc" />
            <stop offset="100%" stopColor="#581c87" />
          </linearGradient>
        </defs>
        <rect width="64" height="64" fill="url(#vip7Bg)" />
        <polygon points="32,8 52,22 45,50 19,50 12,22" fill="none" stroke="url(#vip7Gold)" strokeWidth="2.5" />
        <polygon points="32,14 46,24 41,45 23,45 18,24" fill="url(#vip7Gem)" stroke="url(#vip7Gold)" strokeWidth="1.5" />
        <polygon points="32,14 39,27 32,45 25,27" fill="rgba(255,255,255,0.22)" />
      </svg>
    );
  }
  if (tierNumber === 8) {
    // Platinum Sovereign Vault
    return (
      <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
        <defs>
          <linearGradient id="vip8Bg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#060c1f" />
            <stop offset="100%" stopColor="#163376" />
          </linearGradient>
          <linearGradient id="vip8Plat" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#f8fafc" />
            <stop offset="50%" stopColor="#94a3b8" />
            <stop offset="100%" stopColor="#e2e8f0" />
          </linearGradient>
          <linearGradient id="vip8Gold" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#fef08a" />
            <stop offset="100%" stopColor="#d97706" />
          </linearGradient>
        </defs>
        <rect width="64" height="64" fill="url(#vip8Bg)" />
        <circle cx="32" cy="32" r="21" fill="none" stroke="url(#vip8Gold)" strokeWidth="2.5" />
        <circle cx="32" cy="32" r="15" fill="url(#vip8Plat)" opacity="0.92" />
        <circle cx="32" cy="32" r="6" fill="url(#vip8Gold)" />
        <path d="M32 13v8M32 43v8M13 32h8M43 32h8" stroke="#091534" strokeWidth="2.2" strokeLinecap="round" />
      </svg>
    );
  }
  if (tierNumber === 9) {
    // Imperial Gold Starburst
    return (
      <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
        <defs>
          <linearGradient id="vip9Bg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#070d20" />
            <stop offset="100%" stopColor="#0f2557" />
          </linearGradient>
          <linearGradient id="vip9Gold" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#fef9c3" />
            <stop offset="45%" stopColor="#f59e0b" />
            <stop offset="100%" stopColor="#92400e" />
          </linearGradient>
        </defs>
        <rect width="64" height="64" fill="url(#vip9Bg)" />
        <polygon
          points="32,7 38,24 56,24 41,35 47,53 32,42 17,53 23,35 8,24 26,24"
          fill="url(#vip9Gold)"
          stroke="#fef08a"
          strokeWidth="1.2"
        />
        <circle cx="32" cy="31" r="6" fill="#091534" stroke="#fef08a" strokeWidth="1.5" />
      </svg>
    );
  }
  // Tier 10 (or fallback): Sovereign Diamond Obsidian
  return (
    <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
      <defs>
        <linearGradient id="vip10Bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#050914" />
          <stop offset="100%" stopColor="#163376" />
        </linearGradient>
        <linearGradient id="vip10Gem" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="45%" stopColor="#bae6fd" />
          <stop offset="100%" stopColor="#38bdf8" />
        </linearGradient>
        <linearGradient id="vip10Gold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#fef08a" />
          <stop offset="100%" stopColor="#d97706" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" fill="url(#vip10Bg)" />
      <polygon points="18,16 46,16 55,28 32,54 9,28" fill="url(#vip10Gem)" stroke="url(#vip10Gold)" strokeWidth="2.2" />
      <polyline points="9,28 55,28" stroke="#0f2557" strokeWidth="1.2" opacity="0.55" />
      <polyline points="18,16 25,28 32,54 39,28 46,16" fill="none" stroke="#ffffff" strokeWidth="1.2" opacity="0.7" />
    </svg>
  );
}

export function VipPlanVisual({
  tierNumber,
  name,
  size = 'sm',
  className = '',
}: VipPlanVisualProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const src = PLAN_IMAGE_MAP[tierNumber];

  return (
    <div
      className={`relative overflow-hidden border border-amber-400/55 bg-[#070d1d] shrink-0 shadow-xs flex items-center justify-center ${SIZE_CLASSES[size]} ${className}`}
    >
      {src && !imgFailed ? (
        <img
          src={src}
          alt={`${name} emblem`}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover"
        />
      ) : (
        <TierSvgArtwork tierNumber={tierNumber} />
      )}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-br from-white/25 via-transparent to-black/25"
      />
    </div>
  );
}
