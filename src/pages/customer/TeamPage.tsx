import React, { useEffect, useMemo, useState } from 'react';
import { Trophy, Users } from 'lucide-react';
import { StatusText } from '../../components/StatusText';
import { useAuth } from '../../hooks/useAuth';
import { adminConfigAndAuditService, teamAndReferralService } from '../../services/demoServices';
import type { DemoConfig, TeamMemberSummary } from '../../types';
import { formatBr, formatShortDate } from '../../utils/format';
import type { TeamRewardProgress } from '../../utils/ledgerMath';

export function TeamPage() {
  const { user } = useAuth();

  const [members, setMembers] = useState<TeamMemberSummary[]>([]);
  const [rewardProgress, setRewardProgress] = useState<TeamRewardProgress>({
    cumulativeTopUp: 0,
    thresholdAmount: 20000,
    referenceRewardAmount: 800,
    progressPercent: 0,
    isEligibleDemo: false,
    remainingToThreshold: 20000,
  });
  const [config, setConfig] = useState<DemoConfig | null>(null);
  const [activeLevel, setActiveLevel] = useState<1 | 2 | 3>(1);

  useEffect(() => {
    if (!user) return;
    Promise.all([
      teamAndReferralService.getTeamHierarchy(user.id),
      adminConfigAndAuditService.getConfig(),
    ]).then(([teamData, cfg]) => {
      setMembers(teamData.members);
      setRewardProgress(teamData.rewardProgress);
      setConfig(cfg);
    });
  }, [user]);

  const levelMembers = useMemo(
    () => members.filter((m) => m.level === activeLevel),
    [members, activeLevel]
  );

  const l1Count = members.filter((m) => m.level === 1).length;
  const l2Count = members.filter((m) => m.level === 2).length;
  const l3Count = members.filter((m) => m.level === 3).length;
  const totalRewardPreview = members.reduce((sum, m) => sum + m.demoRewardPreview, 0);

  return (
    <div className="space-y-4 animate-royal-in">
      <section className="rounded-xl royal-shiny-navy text-white p-4 border border-amber-400/35 royal-sheen-overlay relative overflow-hidden">
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-extrabold">Team Overview</h1>
            <p className="text-[11px] text-slate-300 mt-0.5 tabular-nums">
              Lv.1 ({config?.level1Percent ?? 25}%) · Lv.2 ({config?.level2Percent ?? 3}%) · Lv.3 ({config?.level3Percent ?? 2}%)
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-lg bg-white/10 px-3 py-1.5">
              <p className="text-[10px] text-slate-300">Members</p>
              <p className="text-base font-extrabold tabular-nums">{members.length}</p>
            </div>
            <div className="rounded-lg bg-white/10 px-3 py-1.5">
              <p className="text-[10px] text-slate-300">Top-Up</p>
              <p className="text-base font-extrabold tabular-nums text-amber-300">
                {formatBr(rewardProgress.cumulativeTopUp)}
              </p>
            </div>
            <div className="rounded-lg bg-white/10 px-3 py-1.5">
              <p className="text-[10px] text-slate-300">Preview</p>
              <p className="text-base font-extrabold tabular-nums">
                {formatBr(totalRewardPreview)}
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="royal-shiny-card rounded-xl border border-slate-200 p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-lg bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
              <Trophy className="w-4 h-4" />
            </span>
            <div>
              <h2 className="text-sm font-bold text-slate-950">Team Reward Progress</h2>
              <p className="text-[11px] text-slate-500 tabular-nums">
                Target {formatBr(rewardProgress.thresholdAmount)} · Reward {formatBr(rewardProgress.referenceRewardAmount)}
              </p>
            </div>
          </div>

          <StatusText
            status={rewardProgress.isEligibleDemo ? 'eligible' : 'in progress'}
            label={
              rewardProgress.isEligibleDemo
                ? 'Target Reached'
                : `${formatBr(rewardProgress.remainingToThreshold)} Remaining`
            }
          />
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-700 tabular-nums">
            <span>{formatBr(rewardProgress.cumulativeTopUp)}</span>
            <span>{rewardProgress.progressPercent}%</span>
          </div>
          <div className="h-2 rounded-full bg-slate-100 border border-slate-200 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-royal-700 to-amber-400 rounded-full transition-all"
              style={{ width: `${rewardProgress.progressPercent}%` }}
            />
          </div>
        </div>
      </section>

      <section className="royal-shiny-card rounded-xl border border-slate-200 p-4 space-y-3">
        <div className="grid grid-cols-3 gap-1.5 p-0.5 bg-slate-100 rounded-lg border border-slate-200 w-full sm:w-fit">
          {([
            { lv: 1 as const, pct: config?.level1Percent ?? 25, count: l1Count },
            { lv: 2 as const, pct: config?.level2Percent ?? 3, count: l2Count },
            { lv: 3 as const, pct: config?.level3Percent ?? 2, count: l3Count },
          ]).map((tab) => (
            <button
              key={tab.lv}
              type="button"
              onClick={() => setActiveLevel(tab.lv)}
              className={`h-7 px-2.5 rounded-md text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                activeLevel === tab.lv
                  ? 'royal-shiny-navy text-white shadow-xs'
                  : 'text-slate-700 hover:text-slate-950'
              }`}
            >
              Lv.{tab.lv} ({tab.pct}%) · {tab.count}
            </button>
          ))}
        </div>

        {levelMembers.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 py-10 text-center space-y-1.5">
            <Users className="w-7 h-7 text-slate-400 mx-auto" />
            <p className="text-sm font-bold text-slate-900">No Level {activeLevel} members yet</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {levelMembers.map((member) => (
              <div
                key={member.userId}
                className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <span className="font-bold text-sm text-slate-950">{member.displayName}</span>
                    <StatusText status={member.status} />
                  </div>
                  <p className="text-xs text-slate-500 tabular-nums">
                    {member.safeIdentifier} · {formatShortDate(member.registeredAt)}
                  </p>
                </div>

                <div className="grid grid-cols-3 gap-4 text-xs sm:text-right">
                  <div>
                    <p className="text-slate-500">Top-Up</p>
                    <p className="font-bold text-slate-900 tabular-nums">
                      {formatBr(member.demoTopUpTotal)}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500">Status</p>
                    <p className="font-semibold text-royal-800">
                      {member.hasEligibleDemoActivity ? 'Active' : 'Joined'}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500">Preview</p>
                    <p className="font-bold text-amber-700 tabular-nums">
                      {formatBr(member.demoRewardPreview)}
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
