import React, { useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import type { VipPlan } from '../types';
import { formatBr } from '../utils/format';
import { validatePlanMath } from '../utils/ledgerMath';
import { Modal } from './Modal';
import { VipPlanVisual } from './VipPlanVisual';

interface PlanDetailModalProps {
  plan: VipPlan | null;
  availableBalance: number;
  ownedCount: number;
  onClose: () => void;
  onConfirmDemoPurchase: (planId: string) => Promise<void>;
}

export function PlanDetailModal({
  plan,
  availableBalance,
  ownedCount,
  onClose,
  onConfirmDemoPurchase,
}: PlanDetailModalProps) {
  const [submitting, setSubmitting] = useState(false);

  if (!plan) return null;

  const mathCheck = validatePlanMath(plan);
  const limitReached = ownedCount >= plan.purchaseRestriction;
  const insufficientBalance = availableBalance < plan.price;

  const handlePurchase = async () => {
    setSubmitting(true);
    try {
      await onConfirmDemoPurchase(plan.id);
      onClose();
    } catch {
      // The parent displays the purchase error; keep details open for correction.
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={Boolean(plan)}
      onClose={onClose}
      title={plan.name}
      subtitle="DEMO ONLY · Review the virtual credit details before confirming"
    >
      <div className="space-y-3">
        <div className="rounded-xl royal-shiny-navy p-3.5 text-white flex items-center justify-between gap-3 border border-amber-400/35">
          <div className="flex items-center gap-3 min-w-0">
            <VipPlanVisual tierNumber={plan.tierNumber} name={plan.name} size="md" />
            <div>
              <p className="text-[11px] text-amber-300 font-semibold">Plan Price · DEMO_CREDIT</p>
              <p className="text-xl font-extrabold tabular-nums">
                {formatBr(plan.price)}
              </p>
            </div>
          </div>
          <div className="text-right shrink-0">
            <p className="text-[11px] text-slate-300">Daily Demo Credit</p>
            <p className="text-base font-bold tabular-nums text-amber-300">
              {formatBr(plan.dailyIncome)}
            </p>
          </div>
        </div>

        <dl className="grid grid-cols-2 gap-2.5 text-xs border border-slate-200 rounded-xl p-3 bg-slate-50/70">
          <div>
            <dt className="text-[11px] text-slate-500">Plan Duration</dt>
            <dd className="font-bold tabular-nums text-slate-950 mt-0.5">
              {plan.daysOfIncome} Days
            </dd>
          </div>
          <div>
            <dt className="text-[11px] text-slate-500">Maximum Demo Credits</dt>
            <dd className="font-bold tabular-nums text-slate-950 mt-0.5">
              {formatBr(plan.totalRevenue)}
            </dd>
          </div>
          <div>
            <dt className="text-[11px] text-slate-500">Commission</dt>
            <dd className="font-semibold text-slate-500 mt-0.5">Disabled in DEMO</dd>
          </div>
          <div>
            <dt className="text-[11px] text-slate-500">Purchase Reward</dt>
            <dd className="font-semibold text-slate-500 mt-0.5">Disabled in DEMO</dd>
          </div>
          <div>
            <dt className="text-[11px] text-slate-500">Limit</dt>
            <dd className="font-bold tabular-nums text-slate-950 mt-0.5">
              {ownedCount} / {plan.purchaseRestriction}
            </dd>
          </div>
          <div>
            <dt className="text-[11px] text-slate-500">Available DEMO_CREDIT</dt>
            <dd className="font-bold tabular-nums text-royal-800 mt-0.5">
              {formatBr(availableBalance)}
            </dd>
          </div>
        </dl>

        <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-950">
          DEMO ONLY — these values are virtual test credits, have no cash value and cannot be withdrawn or exchanged.
        </div>

        {!mathCheck.isConsistent && (
          <div className="rounded-xl border border-amber-300 bg-amber-50 p-2.5 flex items-start gap-2 text-xs text-amber-900">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <p className="leading-relaxed">{mathCheck.discrepancyNote}</p>
          </div>
        )}

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="h-8 px-3.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-semibold transition-colors cursor-pointer"
          >
            Close
          </button>
          <button
            type="button"
            disabled={submitting || !plan.isActive || limitReached || insufficientBalance}
            onClick={handlePurchase}
            className="h-8 px-4 rounded-lg royal-shiny-gold disabled:text-slate-500 text-slate-950 font-bold text-xs transition-colors cursor-pointer disabled:cursor-not-allowed"
          >
            {submitting
              ? 'Processing...'
              : !plan.isActive
              ? 'Paused'
              : limitReached
              ? 'Limit Reached'
              : insufficientBalance
              ? 'Insufficient Balance'
              : `Confirm Demo Purchase (${formatBr(plan.price)})`}
          </button>
        </div>
      </div>
    </Modal>
  );
}
