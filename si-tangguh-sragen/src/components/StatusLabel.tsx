import React from 'react';
import { CATEGORY_COLORS, CATEGORY_LABELS_ID } from '../engine/ikdSp';
import { DataStatusLabel, ShockToleranceStatus, VulnerabilityCategory } from '../engine/types';

export function CategoryBadge({ category }: { category: VulnerabilityCategory }) {
  const color = CATEGORY_COLORS[category];
  const label = CATEGORY_LABELS_ID[category];

  return (
    <span
      className="inline-flex items-center gap-1.5 px-2 py-0.5 text-xs font-medium rounded border whitespace-nowrap shrink-0"
      style={{
        color,
        borderColor: `${color}45`,
        backgroundColor: `${color}15`,
      }}
    >
      <span
        className="w-1.5 h-1.5 rounded-xs shrink-0"
        style={{ backgroundColor: color }}
        aria-hidden="true"
      />
      <span>{label}</span>
    </span>
  );
}

const DATA_STATUS_COLORS: Record<DataStatusLabel, string> = {
  VERIFIED: '#36B37E',
  PROVISIONAL: '#E4BD56',
  ESTIMATED: '#37BFD4',
  'SYNTHETIC / DEMO': '#F2A43A',
  INCOMPLETE: '#E45D5D',
};

export function DataStatusTag({ status }: { status: DataStatusLabel }) {
  const color = DATA_STATUS_COLORS[status] ?? '#91A1B3';
  return (
    <span
      className="inline-flex items-center px-1.5 py-0.5 text-[11px] font-mono font-medium rounded border whitespace-nowrap shrink-0"
      style={{
        color,
        borderColor: `${color}40`,
        backgroundColor: `${color}12`,
      }}
    >
      {status}
    </span>
  );
}

const SHOCK_LABELS: Record<ShockToleranceStatus, { label: string; color: string }> = {
  BELOW_THRESHOLD: { label: 'BELOW THRESHOLD', color: '#36B37E' },
  CRITICAL: { label: 'CRITICAL (≤10%)', color: '#F2A43A' },
  ALREADY_HIGH: { label: 'ALREADY HIGH', color: '#E45D5D' },
  INSUFFICIENT_DATA: { label: 'INSUFFICIENT DATA', color: '#64748B' },
  THRESHOLD_NOT_REACHED: { label: 'NOT REACHED (>300%)', color: '#37BFD4' },
};

export function ShockStatusTag({ status }: { status: ShockToleranceStatus }) {
  const meta = SHOCK_LABELS[status];
  return (
    <span
      className="inline-flex items-center px-2 py-0.5 text-[11px] font-mono font-medium rounded border whitespace-nowrap shrink-0"
      style={{
        color: meta.color,
        borderColor: `${meta.color}45`,
        backgroundColor: `${meta.color}14`,
      }}
    >
      {meta.label}
    </span>
  );
}

export function formatIdr(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  return `Rp ${Math.round(value).toLocaleString('id-ID')}`;
}

export function formatScore(value: number | null | undefined, digits = 3): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return 'null';
  return value.toFixed(digits);
}
