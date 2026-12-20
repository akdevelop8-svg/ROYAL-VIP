import React, { useEffect, useState } from 'react';
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Crown,
  Gift,
  Headphones,
  LayoutGrid,
  Table as TableIcon,
} from 'lucide-react';
import { AnnouncementModal } from '../../components/AnnouncementModal';
import { RotatingRoyalHeroBanner } from '../../components/BrandLogo';
import { PlanDetailModal } from '../../components/PlanDetailModal';
import { VipPlanVisual } from '../../components/VipPlanVisual';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { notificationService, plansService } from '../../services/demoServices';
import type { Announcement, PurchasedPlan, VipPlan } from '../../types';
import { formatBr } from '../../utils/format';

interface HomePageProps {
  onNavigate: (path: string) => void;
}

export function HomePage({ onNavigate }: HomePageProps) {
  const { user, wallet, refreshUserState } = useAuth();
  const { showToast } = useToast();

  const [plans, setPlans] = useState<VipPlan[]>([]);
  const [purchases, setPurchases] = useState<PurchasedPlan[]>([]);
  const [announcement, setAnnouncement] = useState<Announcement | null>(null);
  const [showAnnouncement, setShowAnnouncement] = useState(false);
  const [selectedPlan, setSelectedPlan] = useState<VipPlan | null>(null);
  const [desktopView, setDesktopView] = useState<'table' | 'cards'>('table');
  const [loading, setLoading] = useState(true);
  const [purchasingId, setPurchasingId] = useState<string | null>(null);

  const loadData = async () => {
    if (!user) return;
    setLoading(true);
    try {
      const [planList, purchaseList, annList] = await Promise.all([
        plansService.listPlans(),
        plansService.listUserPurchases(user.id),
        notificationService.listAnnouncements(),
      ]);
      setPlans(planList);
      setPurchases(purchaseList);
      const activeAnn = annList.find((a) => a.isActive) || null;
      setAnnouncement(activeAnn);

      const dismissedKey = `royal_ann_dismissed_${user.id}`;
      if (activeAnn && !sessionStorage.getItem(dismissedKey)) {
        setShowAnnouncement(true);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  const handleCloseAnnouncement = () => {
    setShowAnnouncement(false);
    if (user) {
      sessionStorage.setItem(`royal_ann_dismissed_${user.id}`, '1');
    }
  };

  const getOwnedCount = (planId: string) =>
    purchases.filter((p) => p.planId === planId).length;

  const handleDemoPurchase = async (planId: string) => {
    if (!user) return;
    setPurchasingId(planId);
    try {
      const created = await plansService.purchasePlanDemo(user.id, planId);
      await Promise.all([loadData(), refreshUserState()]);
      showToast('Purchase Recorded', 'success', `${created.planName} activated.`);
    } catch (err) {
      showToast(
        'Purchase Failed',
        'error',
        err instanceof Error ? err.message : 'Check your demo balance.'
      );
      throw err;
    } finally {
      setPurchasingId(null);
    }
  };

  const quickActions = [
    {
      label: 'Recharge',
      path: '/recharge',
      icon: ArrowDownToLine,
      tone: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    },
    {
      label: 'Withdraw',
      path: '/withdraw',
      icon: ArrowUpFromLine,
      tone: 'bg-amber-50 text-amber-800 border-amber-200',
    },
    {
      label: 'Gift Code',
      path: '/gift-code',
      icon: Gift,
      tone: 'bg-royal-50 text-royal-800 border-royal-200',
    },
    {
      label: 'Support',
      path: '/support',
      icon: Headphones,
      tone: 'bg-slate-100 text-slate-800 border-slate-200',
    },
  ];

  return (
    <div className="space-y-3.5 animate-royal-in">
      {/* 1. Wide Side-to-Side Rotating ROYAL Brand Presentation (5s rotation across 3 logos) */}
      <RotatingRoyalHeroBanner
        hasNotice={Boolean(announcement)}
        onOpenNotice={() => setShowAnnouncement(true)}
      />

      <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-[11px] sm:text-xs text-amber-950 flex flex-wrap items-center justify-between gap-2">
        <span className="font-bold">ROYAL STAGING · DEMO ONLY</span>
        <span>All balances are synthetic DEMO_CREDIT with no cash value. No deposits, investments or payouts are processed.</span>
      </div>

      {/* 2. Compact Shiny Quick Actions */}
      <section aria-label="Quick actions" className="grid grid-cols-4 gap-2 sm:gap-3">
        {quickActions.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.label}
              type="button"
              onClick={() => onNavigate(item.path)}
              className="royal-shiny-card rounded-xl border border-slate-200/90 px-2.5 py-2 sm:px-3.5 sm:py-2 flex flex-col sm:flex-row items-center justify-center gap-1.5 sm:gap-2 hover:border-amber-400/70 transition-all cursor-pointer"
            >
              <span
                className={`w-7 h-7 rounded-full border flex items-center justify-center shrink-0 ${item.tone}`}
              >
                <Icon className="w-3.5 h-3.5" />
              </span>
              <span className="text-[11px] sm:text-xs font-bold text-slate-900 whitespace-nowrap">
                {item.label}
              </span>
            </button>
          );
        })}
      </section>

      {/* 3. ROYAL VIP Plans (Compact Desktop & Side Visuals for All 10 Plans) */}
      <section aria-labelledby="vip-plans-heading" className="space-y-2.5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Crown className="w-4 h-4 text-amber-600 shrink-0" />
            <h1 id="vip-plans-heading" className="text-base sm:text-lg font-extrabold text-slate-950 tracking-tight">
              VIP Plans
            </h1>
          </div>

          <div className="hidden lg:inline-flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg border border-slate-200">
            <button
              type="button"
              onClick={() => setDesktopView('table')}
              className={`h-6 px-2.5 rounded-md text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer ${
                desktopView === 'table'
                  ? 'bg-white text-slate-950 shadow-xs'
                  : 'text-slate-600 hover:text-slate-950'
              }`}
            >
              <TableIcon className="w-3 h-3" />
              <span>Table</span>
            </button>
            <button
              type="button"
              onClick={() => setDesktopView('cards')}
              className={`h-6 px-2.5 rounded-md text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer ${
                desktopView === 'cards'
                  ? 'bg-white text-slate-950 shadow-xs'
                  : 'text-slate-600 hover:text-slate-950'
              }`}
            >
              <LayoutGrid className="w-3 h-3" />
              <span>Grid</span>
            </button>
          </div>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-28 rounded-xl bg-slate-100 animate-pulse border border-slate-200" />
            ))}
          </div>
        ) : (
          <>
            {desktopView === 'table' && (
              <div className="hidden lg:block royal-shiny-card rounded-xl border border-slate-200 overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="royal-shiny-navy text-white text-[11px]">
                        <th className="py-2 px-3 font-semibold">Plan</th>
                        <th className="py-2 px-2.5 font-semibold text-right">Plan Price (DEMO_CREDIT)</th>
                        <th className="py-2 px-2.5 font-semibold text-right">Daily Demo Credit</th>
                        <th className="py-2 px-2.5 font-semibold text-right">Duration</th>
                        <th className="py-2 px-2.5 font-semibold text-right">Maximum Demo Credits</th>
                        <th className="py-2 px-2.5 font-semibold text-right">Commission</th>
                        <th className="py-2 px-2.5 font-semibold text-center">Limit</th>
                        <th className="py-2 px-2.5 font-semibold text-right">Reward</th>
                        <th className="py-2 px-3 font-semibold text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/80 text-xs">
                      {plans.map((plan) => {
                        const owned = getOwnedCount(plan.id);
                        const limitReached = owned >= plan.purchaseRestriction;
                        return (
                          <tr key={plan.id} className="hover:bg-amber-50/35 transition-colors">
                            <td className="py-1.5 px-3">
                              <div className="font-bold text-slate-950 flex items-center gap-2.5">
                                <VipPlanVisual
                                  tierNumber={plan.tierNumber}
                                  name={plan.name}
                                  size="xs"
                                />
                                <span>{plan.name}</span>
                              </div>
                            </td>
                            <td className="py-1.5 px-2.5 text-right tabular-nums font-bold text-slate-950">
                              {formatBr(plan.price)}
                            </td>
                            <td className="py-1.5 px-2.5 text-right tabular-nums font-bold text-royal-800">
                              {formatBr(plan.dailyIncome)}
                            </td>
                            <td className="py-1.5 px-2.5 text-right tabular-nums text-slate-700">
                              {plan.daysOfIncome}d
                            </td>
                            <td className="py-1.5 px-2.5 text-right tabular-nums font-bold text-amber-700">
                              {formatBr(plan.totalRevenue)}
                            </td>
                            <td className="py-1.5 px-2.5 text-right text-[10px] text-slate-500">
                              Disabled in DEMO
                            </td>
                            <td className="py-1.5 px-2.5 text-center tabular-nums text-slate-700">
                              {owned}/{plan.purchaseRestriction}
                            </td>
                            <td className="py-1.5 px-2.5 text-right text-[10px] text-slate-500">
                              Disabled in DEMO
                            </td>
                            <td className="py-1.5 px-3 text-right">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setSelectedPlan(plan)}
                                  className="h-7 px-2.5 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-[11px] font-semibold text-slate-800 cursor-pointer"
                                >
                                  Details
                                </button>
                                <button
                                  type="button"
                                  disabled={!plan.isActive || limitReached || purchasingId === plan.id}
                                  onClick={() => setSelectedPlan(plan)}
                                  className="h-7 px-2.5 rounded-md royal-shiny-gold disabled:text-slate-500 text-[11px] font-bold text-slate-950 cursor-pointer disabled:cursor-not-allowed"
                                >
                                  View & Confirm
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            <div
              className={`grid grid-cols-1 md:grid-cols-2 gap-2.5 ${
                desktopView === 'table' ? 'lg:hidden' : 'lg:grid-cols-2 xl:grid-cols-3'
              }`}
            >
              {plans.map((plan) => {
                const owned = getOwnedCount(plan.id);
                const limitReached = owned >= plan.purchaseRestriction;

                return (
                  <article
                    key={plan.id}
                    className="royal-shiny-card rounded-xl border border-slate-200 overflow-hidden p-3 flex items-stretch gap-3"
                  >
                    {/* Distinct Plan Image on the Side */}
                    <div className="flex flex-col items-center justify-between shrink-0">
                      <VipPlanVisual tierNumber={plan.tierNumber} name={plan.name} size="md" />
                      <span className="text-[10px] font-bold text-royal-800 tabular-nums mt-1">
                        {owned}/{plan.purchaseRestriction}
                      </span>
                    </div>

                    {/* Compact Plan Metrics & Small Buttons */}
                    <div className="flex-1 min-w-0 flex flex-col justify-between gap-2">
                      <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-1.5">
                        <h2 className="text-sm font-extrabold text-slate-950 truncate">{plan.name}</h2>
                        <span className="text-right shrink-0">
                          <span className="block text-[9px] uppercase tracking-wide text-slate-500">Plan Price · DEMO_CREDIT</span>
                          <span className="block text-xs font-extrabold tabular-nums text-slate-950">{formatBr(plan.price)}</span>
                        </span>
                      </div>

                      <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px]">
                        <div className="flex items-center justify-between">
                          <dt className="text-slate-500">Daily Demo Credit</dt>
                          <dd className="font-bold text-royal-800 tabular-nums">
                            {formatBr(plan.dailyIncome)}
                          </dd>
                        </div>
                        <div className="flex items-center justify-between">
                          <dt className="text-slate-500">Duration</dt>
                          <dd className="font-bold text-slate-900 tabular-nums">
                            {plan.daysOfIncome}d
                          </dd>
                        </div>
                        <div className="flex items-center justify-between">
                          <dt className="text-slate-500">Maximum Demo Credits</dt>
                          <dd className="font-bold text-amber-700 tabular-nums">
                            {formatBr(plan.totalRevenue)}
                          </dd>
                        </div>
                        <div className="flex items-center justify-between">
                          <dt className="text-slate-500">Commission / Reward</dt>
                          <dd className="font-semibold text-slate-500">Disabled in DEMO</dd>
                        </div>
                      </dl>

                      <div className="grid grid-cols-2 gap-2 pt-0.5">
                        <button
                          type="button"
                          onClick={() => setSelectedPlan(plan)}
                          className="h-7 px-2.5 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-[11px] font-semibold text-slate-800 transition-colors cursor-pointer"
                        >
                          Details
                        </button>
                        <button
                          type="button"
                          disabled={!plan.isActive || limitReached || purchasingId === plan.id}
                          onClick={() => setSelectedPlan(plan)}
                          className="h-7 px-2.5 rounded-md royal-shiny-gold disabled:text-slate-500 text-[11px] font-bold text-slate-950 transition-colors cursor-pointer disabled:cursor-not-allowed"
                        >
                          {purchasingId === plan.id
                            ? 'Buying...'
                            : !plan.isActive
                            ? 'Paused'
                            : limitReached
                            ? 'Limit'
                             : 'View & Confirm'}
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </>
        )}
      </section>

      <AnnouncementModal
        open={showAnnouncement}
        announcement={announcement}
        onClose={handleCloseAnnouncement}
        onAcknowledge={handleCloseAnnouncement}
      />

      <PlanDetailModal
        plan={selectedPlan}
        availableBalance={wallet.availableBalance}
        ownedCount={selectedPlan ? getOwnedCount(selectedPlan.id) : 0}
        onClose={() => setSelectedPlan(null)}
        onConfirmDemoPurchase={handleDemoPurchase}
      />
    </div>
  );
}
