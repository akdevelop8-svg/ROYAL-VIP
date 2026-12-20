import React from 'react';
import { AlertTriangle, CheckCircle2, Clock, XCircle } from 'lucide-react';

interface StatusTextProps {
  status: string;
  label?: string;
}

export function StatusText({ status, label }: StatusTextProps) {
  const normalized = status.toLowerCase();
  const display = label || status.charAt(0).toUpperCase() + status.slice(1);

  if (normalized === 'approved' || normalized === 'completed' || normalized === 'active' || normalized === 'replied' || normalized === 'posted' || normalized === 'eligible') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 whitespace-nowrap">
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
        <span>{display}</span>
      </span>
    );
  }

  if (normalized === 'pending' || normalized === 'open' || normalized === 'in progress') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 whitespace-nowrap">
        <Clock className="w-3.5 h-3.5 shrink-0" />
        <span>{display}</span>
      </span>
    );
  }

  if (normalized === 'read') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-royal-800 whitespace-nowrap">
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
        <span>{display}</span>
      </span>
    );
  }

  if (normalized === 'rejected' || normalized === 'restricted' || normalized === 'inactive' || normalized === 'discrepancy') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700 whitespace-nowrap">
        {normalized === 'discrepancy' ? (
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
        ) : (
          <XCircle className="w-3.5 h-3.5 shrink-0" />
        )}
        <span>{display}</span>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 whitespace-nowrap">
      <span>{display}</span>
    </span>
  );
}
