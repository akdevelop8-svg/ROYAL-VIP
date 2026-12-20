import React, { useEffect, useState } from 'react';
import { Check, Copy, Share2, Users } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { adminConfigAndAuditService, teamAndReferralService } from '../../services/demoServices';
import type { DemoConfig } from '../../types';
import { formatBr } from '../../utils/format';

export function SharePage() {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [stats, setStats] = useState({
    invitationCode: user?.invitationCode || '',
    totalMembers: 0,
    level1Count: 0,
    level2Count: 0,
    level3Count: 0,
    cumulativeTopUp: 0,
  });
  const [config, setConfig] = useState<DemoConfig | null>(null);
  const [copiedKey, setCopiedKey] = useState<'link' | 'code' | null>(null);

  useEffect(() => {
    if (!user) return;
    Promise.all([
      teamAndReferralService.getReferralStats(user.id),
      adminConfigAndAuditService.getConfig(),
    ]).then(([s, c]) => {
      setStats(s);
      setConfig(c);
    });
  }, [user]);

  const inviteUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/register?ref=${stats.invitationCode}`
      : `/register?ref=${stats.invitationCode}`;

  const copyText = async (text: string, which: 'link' | 'code', label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(which);
      showToast(`${label} Copied`, 'success', text);
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      showToast('Copy Manually', 'info', text);
    }
  };

  const handleShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'ROYAL Demo Invite',
          text: `Invitation code: ${stats.invitationCode}`,
          url: inviteUrl,
        });
        return;
      } catch {
        // fallback to copy
      }
    }
    copyText(inviteUrl, 'link', 'Invitation Link');
  };

  return (
    <div className="space-y-4 animate-royal-in">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <section className="lg:col-span-7 royal-shiny-card rounded-xl border border-slate-200 p-4 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h1 className="text-base font-extrabold text-slate-950 tracking-tight">
                Share &amp; Invite
              </h1>
              <p className="text-[11px] text-slate-500">Three-level demo referral network</p>
            </div>
            <span className="text-xs font-bold text-royal-800 inline-flex items-center gap-1.5 tabular-nums">
              <Users className="w-3.5 h-3.5" />
              {stats.totalMembers} Invitees
            </span>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="share-invite-url" className="block text-xs font-semibold text-slate-700">
              Invitation Link
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                id="share-invite-url"
                type="text"
                readOnly
                value={inviteUrl}
                className="flex-1 px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs text-slate-800"
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => copyText(inviteUrl, 'link', 'Invitation Link')}
                  className="h-8 px-3 rounded-lg royal-shiny-gold text-slate-950 font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  {copiedKey === 'link' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedKey === 'link' ? 'Copied' : 'Copy Link'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleShare}
                  className="h-8 px-3 rounded-lg royal-shiny-navy text-white font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>Share</span>
                </button>
              </div>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-4">
            <div>
              <p className="text-[11px] text-slate-500">Invitation Code</p>
              <p className="text-xl font-extrabold tracking-wider text-royal-900 tabular-nums mt-0.5">
                {stats.invitationCode}
              </p>
            </div>
            <button
              type="button"
              onClick={() => copyText(stats.invitationCode, 'code', 'Invitation Code')}
              className="h-8 px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-900 font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer"
            >
              {copiedKey === 'code' ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedKey === 'code' ? 'Copied' : 'Copy Code'}</span>
            </button>
          </div>
        </section>

        <section className="lg:col-span-5 space-y-3">
          <div className="grid grid-cols-3 gap-2.5">
            <div className="royal-shiny-card rounded-xl border border-slate-200 p-3">
              <p className="text-[11px] font-semibold text-slate-500">Level 1</p>
              <p className="text-lg font-extrabold tabular-nums text-royal-800 mt-0.5">
                {config?.level1Percent ?? 25}%
              </p>
              <p className="text-[11px] text-slate-600 mt-0.5 tabular-nums">{stats.level1Count} users</p>
            </div>
            <div className="royal-shiny-card rounded-xl border border-slate-200 p-3">
              <p className="text-[11px] font-semibold text-slate-500">Level 2</p>
              <p className="text-lg font-extrabold tabular-nums text-amber-600 mt-0.5">
                {config?.level2Percent ?? 3}%
              </p>
              <p className="text-[11px] text-slate-600 mt-0.5 tabular-nums">{stats.level2Count} users</p>
            </div>
            <div className="royal-shiny-card rounded-xl border border-slate-200 p-3">
              <p className="text-[11px] font-semibold text-slate-500">Level 3</p>
              <p className="text-lg font-extrabold tabular-nums text-slate-900 mt-0.5">
                {config?.level3Percent ?? 2}%
              </p>
              <p className="text-[11px] text-slate-600 mt-0.5 tabular-nums">{stats.level3Count} users</p>
            </div>
          </div>

          <div className="royal-shiny-card rounded-xl border border-slate-200 p-4 space-y-1">
            <p className="text-[11px] font-semibold text-slate-500">Team Top-Up Total</p>
            <p className="text-xl font-extrabold text-slate-950 tabular-nums">
              {formatBr(stats.cumulativeTopUp)}
            </p>
            <p className="text-[11px] text-slate-500">
              Threshold target: {formatBr(config?.teamRewardThreshold ?? 20000)} (Reward ref {formatBr(config?.teamRewardReferenceAmount ?? 800)}).
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}
