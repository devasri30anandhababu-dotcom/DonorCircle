import React, { useEffect } from 'react';
import { X, CheckCircle2, AlertCircle, ChevronLeft, ChevronRight, Inbox } from 'lucide-react';

export interface ToastMessage {
  id: number;
  kind: 'success' | 'error' | 'info';
  text: string;
}

export function ToastHost({
  toasts,
  onDismiss,
}: {
  toasts: ToastMessage[];
  onDismiss: (id: number) => void;
}) {
  if (toasts.length === 0) return null;
  return (
    <div
      className="fixed bottom-5 right-5 z-50 flex flex-col gap-2.5 max-w-sm w-full pointer-events-none"
      role="status"
      aria-live="polite"
    >
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`pointer-events-auto flex items-start gap-3 px-4 py-3 rounded-lg border shadow-sm bg-white text-sm ${
            t.kind === 'error'
              ? 'border-[#7A0C18]/35 text-[#520710]'
              : t.kind === 'success'
              ? 'border-emerald-300 text-slate-900'
              : 'border-[#F9B8CB] text-[#4A0815]'
          }`}
        >
          {t.kind === 'error' ? (
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-[#7A0C18]" />
          ) : (
            <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0 text-emerald-700" />
          )}
          <span className="flex-1 leading-snug">{t.text}</span>
          <button
            type="button"
            onClick={() => onDismiss(t.id)}
            className="text-slate-400 hover:text-slate-700 transition-colors p-0.5"
            aria-label="Dismiss notification"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      ))}
    </div>
  );
}

const STATUS_STYLE: Record<string, string> = {
  APPROVED: 'text-emerald-800 bg-emerald-50 border-emerald-200',
  ACTIVE: 'text-emerald-800 bg-emerald-50 border-emerald-200',
  COMPLETED: 'text-[#4A0815] bg-[#FFE4EC] border-[#F9B8CB]',
  FULFILLED: 'text-[#4A0815] bg-[#FFE4EC] border-[#F9B8CB]',
  RESOLVED: 'text-emerald-800 bg-emerald-50 border-emerald-200',
  PENDING: 'text-amber-800 bg-amber-50 border-amber-200',
  PENDING_APPROVAL: 'text-amber-800 bg-amber-50 border-amber-200',
  PENDING_VERIFICATION: 'text-amber-800 bg-amber-50 border-amber-200',
  IN_PROGRESS: 'text-amber-800 bg-amber-50 border-amber-200',
  OPEN: 'text-[#7A0C18] bg-[#FFF0F3] border-[#F9B8CB]',
  HIGH: 'text-amber-900 bg-amber-50 border-amber-200',
  CRITICAL: 'text-[#520710] bg-[#FFE4EC] border-[#F28BAA]',
  STANDARD: 'text-[#5C0C1B] bg-[#FFF5F7] border-[#F9B8CB]',
  REJECTED: 'text-[#520710] bg-[#FFE4EC] border-[#F28BAA]',
  CANCELLED: 'text-slate-600 bg-rose-50/60 border-rose-200',
  SUSPENDED: 'text-[#520710] bg-[#FFE4EC] border-[#F28BAA]',
  INACTIVE: 'text-slate-600 bg-rose-50/60 border-rose-200',
  EXPIRED: 'text-slate-600 bg-rose-50/60 border-rose-200',
  DRAFT: 'text-[#5C0C1B] bg-[#FFF5F7] border-[#F9B8CB]',
  DEFERRED: 'text-amber-800 bg-amber-50 border-amber-200',
  VOLUNTEERED: 'text-emerald-800 bg-emerald-50 border-emerald-200',
  WITHDRAWN: 'text-slate-600 bg-rose-50/60 border-rose-200',
};

export function StatusTag({ status }: { status: string }) {
  const key = status.toUpperCase();
  const cls = STATUS_STYLE[key] || 'text-slate-700 bg-slate-50 border-slate-200';
  const label = key
    .replace(/_/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
  return (
    <span className={`inline-flex items-center px-2 py-0.5 text-xs font-medium border rounded whitespace-nowrap shrink-0 ${cls}`}>
      {label}
    </span>
  );
}

export function BrandMark({ className = 'w-7 h-7' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      className={className}
      fill="none"
      aria-hidden="true"
    >
      <rect width="32" height="32" rx="7" fill="#7A0C18" />
      <path
        d="M16 7.5C16 7.5 10.5 13.8 10.5 18.2C10.5 21.24 12.96 23.7 16 23.7C19.04 23.7 21.5 21.24 21.5 18.2C21.5 13.8 16 7.5 16 7.5Z"
        fill="#FFE4EC"
      />
      <circle cx="16" cy="18.3" r="2.2" fill="#7A0C18" />
    </svg>
  );
}

export function StatTile({
  label,
  value,
  note,
}: {
  label: string;
  value: string | number;
  note?: string;
}) {
  return (
    <div className="bg-white border border-[#F4C8D6] rounded-lg p-5 flex flex-col justify-between shadow-sm shadow-rose-950/5">
      <div className="text-xs font-medium text-[#7A3545]">{label}</div>
      <div className="mt-2 text-2xl font-bold text-[#4A0815] tabular-nums font-display">
        {value}
      </div>
      {note ? <div className="mt-1.5 text-xs text-[#8C4D5C]">{note}</div> : null}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="border border-dashed border-slate-300 rounded-lg bg-white px-6 py-12 text-center">
      <Inbox className="w-8 h-8 mx-auto text-slate-400" strokeWidth={1.5} />
      <h3 className="mt-3 text-base font-semibold text-slate-900">{title}</h3>
      <p className="mt-1 text-sm text-slate-500 max-w-md mx-auto">{description}</p>
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}

export function SkeletonRows({ count = 4 }: { count?: number }) {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading data">
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="h-12 w-full rounded bg-slate-200/70 animate-pulse"
        />
      ))}
    </div>
  );
}

export function Modal({
  open,
  title,
  onClose,
  children,
  wide = false,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  wide?: boolean;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/45"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className={`bg-white border border-slate-200 rounded-lg shadow-lg w-full ${
          wide ? 'max-w-2xl' : 'max-w-lg'
        } max-h-[90vh] flex flex-col`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#F4C8D6]">
          <h2 className="text-lg font-semibold text-[#4A0815]">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-700 p-1 rounded transition-colors"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="px-6 py-5 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

export function Pagination({
  page,
  totalPages,
  onPage,
}: {
  page: number;
  totalPages: number;
  onPage: (p: number) => void;
}) {
  if (totalPages <= 1) return null;
  return (
    <div className="flex items-center justify-between gap-4 pt-4 border-t border-slate-200 text-sm text-slate-600">
      <span className="tabular-nums">
        Page {page} of {totalPages}
      </span>
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPage(page - 1)}
          className="inline-flex items-center gap-1 px-3 py-1.5 border border-slate-300 rounded-md bg-white hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
        >
          <ChevronLeft className="w-4 h-4" />
          Previous
        </button>
        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => onPage(page + 1)}
          className="inline-flex items-center gap-1 px-3 py-1.5 border border-slate-300 rounded-md bg-white hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
        >
          Next
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}

export function HorizontalBarList({
  data,
  accent = '#7A0C18',
  emptyLabel = 'No data recorded yet.',
}: {
  data: Array<{ label: string; value: number }>;
  accent?: string;
  emptyLabel?: string;
}) {
  if (!data.length) {
    return <p className="text-sm text-slate-500 py-4">{emptyLabel}</p>;
  }
  const maxVal = Math.max(1, ...data.map((d) => d.value));
  return (
    <div className="space-y-3">
      {data.map((item, idx) => {
        const pct = Math.max(3, Math.round((item.value / maxVal) * 100));
        return (
          <div key={`${item.label}-${idx}`} className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-700 truncate pr-2">{item.label}</span>
              <span className="font-mono tabular-nums text-slate-600 shrink-0">{item.value}</span>
            </div>
            <div className="h-2.5 w-full rounded bg-slate-100 overflow-hidden">
              <div
                className="h-full rounded transition-all duration-300"
                style={{ width: `${pct}%`, backgroundColor: accent }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function SvgColumnChart({
  data,
  color = '#7A0C18',
  emptyLabel = 'No monthly records available yet.',
}: {
  data: Array<{ label: string; value: number }>;
  color?: string;
  emptyLabel?: string;
}) {
  if (!data.length) {
    return <p className="text-sm text-slate-500 py-6">{emptyLabel}</p>;
  }
  const maxVal = Math.max(1, ...data.map((d) => d.value));
  const width = 520;
  const height = 210;
  const padX = 36;
  const padTop = 24;
  const padBottom = 34;
  const innerW = width - padX * 2;
  const innerH = height - padTop - padBottom;
  const slotW = innerW / data.length;
  const barW = Math.min(48, Math.max(18, slotW * 0.56));

  return (
    <div className="w-full overflow-x-auto">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto min-w-[320px]"
        role="img"
        aria-label="Bar chart of donation counts by period"
      >
        {[0, 0.5, 1].map((frac) => {
          const y = padTop + innerH - frac * innerH;
          const v = Math.round(maxVal * frac);
          return (
            <g key={frac}>
              <line x1={padX} y1={y} x2={width - padX} y2={y} stroke="#E2E8F0" strokeWidth="1" />
              <text x={padX - 8} y={y + 4} textAnchor="end" fontSize="11" fill="#64748B" className="font-mono">
                {v}
              </text>
            </g>
          );
        })}
        {data.map((d, idx) => {
          const h = (d.value / maxVal) * innerH;
          const x = padX + idx * slotW + (slotW - barW) / 2;
          const y = padTop + innerH - h;
          return (
            <g key={`${d.label}-${idx}`}>
              <rect x={x} y={y} width={barW} height={Math.max(2, h)} rx="3" fill={color} />
              <text
                x={x + barW / 2}
                y={y - 6}
                textAnchor="middle"
                fontSize="11"
                fontWeight="600"
                fill="#0F172A"
                className="font-mono"
              >
                {d.value}
              </text>
              <text
                x={x + barW / 2}
                y={height - 12}
                textAnchor="middle"
                fontSize="11"
                fill="#475569"
              >
                {d.label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function ResilientImage({
  src,
  alt,
  className = '',
  fallbackTitle,
}: {
  src: string;
  alt: string;
  className?: string;
  fallbackTitle?: string;
}) {
  const [failed, setFailed] = React.useState(false);
  if (failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#3B0712] via-[#7A0C18] to-[#EC4899] text-white p-6 text-center ${className}`}
      >
        <BrandMark className="w-10 h-10 mb-3" />
        <span className="text-sm font-medium opacity-90">{fallbackTitle || alt}</span>
      </div>
    );
  }
  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
