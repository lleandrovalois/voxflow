import React from 'react';
import { CheckCircle2, Clock, AlertTriangle, Eye } from 'lucide-react';
import { HomologationStatus, STATUS_CONFIG } from '../types/project';

interface StatusBadgeProps {
  status: HomologationStatus;
  compact?: boolean;
  className?: string;
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({
  status,
  compact = false,
  className = '',
}) => {
  const cfg = STATUS_CONFIG[status];
  const Icon =
    status === 'approved'
      ? CheckCircle2
      : status === 'in_review'
        ? Eye
        : status === 'changes_requested'
          ? AlertTriangle
          : Clock;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${cfg.badgeClass} ${className}`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" />
      {compact ? cfg.shortLabel : cfg.label}
    </span>
  );
};

interface StatusSelectorProps {
  value: HomologationStatus;
  onChange: (next: HomologationStatus) => void;
  size?: 'sm' | 'md';
}

const ORDERED_STATUSES: HomologationStatus[] = [
  'pending',
  'in_review',
  'approved',
  'changes_requested',
];

export const StatusSelector: React.FC<StatusSelectorProps> = ({
  value,
  onChange,
  size = 'md',
}) => {
  return (
    <div className="grid grid-cols-2 gap-1.5">
      {ORDERED_STATUSES.map((st) => {
        const cfg = STATUS_CONFIG[st];
        const active = value === st;
        return (
          <button
            key={st}
            type="button"
            onClick={() => onChange(st)}
            className={`flex items-center gap-2 rounded-lg border text-left transition-all cursor-pointer ${
              size === 'sm' ? 'px-2.5 py-1.5 text-xs' : 'px-3 py-2 text-xs'
            } ${
              active
                ? `${cfg.badgeClass} ring-2 ${cfg.ringClass} font-semibold`
                : 'border-slate-800 bg-slate-900/70 text-slate-400 hover:border-slate-700 hover:text-slate-200'
            }`}
          >
            <span className={`h-2 w-2 rounded-full shrink-0 ${cfg.dotClass}`} />
            <span className="truncate">{cfg.label}</span>
          </button>
        );
      })}
    </div>
  );
};
