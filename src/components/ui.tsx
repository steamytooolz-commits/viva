import Link from 'next/link';
import type { ReactNode } from 'react';
import { AlertTriangle, ArrowLeft, Inbox } from 'lucide-react';
import { cn } from '@/lib/format';
import { QUESTION_TYPE_LABELS, type AnswerStatus, type ExamKind, type QuestionType } from '@/lib/types';

export function KindBadge({ kind, className }: { kind: ExamKind; className?: string }) {
  return (
    <span className={cn('badge', kind === 'finals' ? 'badge-finals' : 'badge-year', className)}>
      {kind === 'finals' ? 'Finals' : 'Year mark'}
    </span>
  );
}

export function TypeBadge({ type }: { type: QuestionType }) {
  return <span className="badge badge-muted">{QUESTION_TYPE_LABELS[type] ?? type}</span>;
}

export function Avatar({
  initial,
  color,
  size = 36,
  className,
}: {
  initial: string;
  color?: string;
  size?: number;
  className?: string;
}) {
  return (
    <span
      className={cn('avatar', className)}
      data-color={color || 'navy'}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.44) }}
      aria-hidden="true"
    >
      {(initial || '?').slice(0, 2)}
    </span>
  );
}

export function PageHeader({
  eyebrow,
  title,
  subtitle,
  actions,
  back,
}: {
  eyebrow?: string;
  title: string;
  subtitle?: ReactNode;
  actions?: ReactNode;
  back?: { href: string; label: string };
}) {
  return (
    <div className="mb-5 flex flex-col gap-3 sm:mb-6">
      {back && (
        <Link href={back.href} className="inline-flex w-fit items-center gap-1.5 text-sm font-semibold text-[var(--ink-2)] no-underline hover:text-[var(--ink)]">
          <ArrowLeft size={15} /> {back.label}
        </Link>
      )}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          {eyebrow && <p className="eyebrow mb-1">{eyebrow}</p>}
          <h1 className="display text-[1.7rem] font-bold leading-[1.12] sm:text-[2.05rem]">{title}</h1>
          {subtitle && <div className="muted mt-1.5 max-w-2xl text-[0.93rem] leading-relaxed">{subtitle}</div>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </div>
  );
}

export function SectionHeading({ children, action, className }: { children: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn('mb-3 flex items-center justify-between gap-3', className)}>
      <h2 className="display text-[1.15rem] font-bold">{children}</h2>
      {action}
    </div>
  );
}

export function StatCard({ label, value, hint, tone = 'default' }: { label: string; value: ReactNode; hint?: ReactNode; tone?: 'default' | 'accent' | 'ok' | 'bad' }) {
  return (
    <div className="card card-pad">
      <p className="label">{label}</p>
      <p
        className="stat-value mt-1.5"
        style={
          tone === 'accent'
            ? { color: 'var(--accent-2)' }
            : tone === 'ok'
              ? { color: 'var(--ok)' }
              : tone === 'bad'
                ? { color: 'var(--bad)' }
                : undefined
        }
      >
        {value}
      </p>
      {hint && <p className="faint mt-1 text-[0.8rem] leading-snug">{hint}</p>}
    </div>
  );
}

export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="card flex flex-col items-center px-5 py-9 text-center">
      <span className="mb-3 inline-flex h-11 w-11 items-center justify-center rounded-full bg-[var(--surface-2)] text-[var(--ink-3)]">
        <Inbox size={20} />
      </span>
      <p className="display text-lg font-bold">{title}</p>
      {children && <div className="muted mt-1 max-w-md text-sm leading-relaxed">{children}</div>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Notice({ tone = 'info', children, className }: { tone?: 'info' | 'warn' | 'bad' | 'ok'; children: ReactNode; className?: string }) {
  return (
    <div className={cn('notice', `notice-${tone}`, className)} role={tone === 'bad' ? 'alert' : undefined}>
      {tone === 'bad' || tone === 'warn' ? <AlertTriangle size={17} className="mt-0.5 flex-none" /> : null}
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

export function ProgressBar({ value, max, ok = false }: { value: number; max: number; ok?: boolean }) {
  const pct = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
  return (
    <div className={cn('progress', ok && value >= max && max > 0 && 'progress-ok')} role="progressbar" aria-valuenow={value} aria-valuemax={max}>
      <span style={{ width: `${pct}%` }} />
    </div>
  );
}

export function PctBadge({ value }: { value: number | null | undefined }) {
  if (value === null || value === undefined) return <span className="badge badge-muted">Not marked</span>;
  const tone = value >= 70 ? 'badge-ok' : value >= 50 ? 'badge-info' : 'badge-bad';
  return <span className={cn('badge tnum', tone)}>{Number.isInteger(value) ? value : value.toFixed(1)}%</span>;
}

const ANSWER_STATUS: Record<AnswerStatus | 'pending' | 'running' | 'completed' | 'partial' | 'draft', { label: string; tone: string }> = {
  waiting: { label: 'Waiting', tone: 'badge-muted' },
  thinking: { label: 'Thinking', tone: 'badge-accent' },
  answered: { label: 'Answered', tone: 'badge-ok' },
  failed: { label: 'Failed', tone: 'badge-bad' },
  pending: { label: 'Not started', tone: 'badge-muted' },
  running: { label: 'In progress', tone: 'badge-accent' },
  completed: { label: 'Completed', tone: 'badge-ok' },
  partial: { label: 'Partly done', tone: 'badge-warn' },
  draft: { label: 'Draft', tone: 'badge-muted' },
};

export function StatusBadge({ status }: { status: string }) {
  const meta = ANSWER_STATUS[status as keyof typeof ANSWER_STATUS] ?? { label: status, tone: 'badge-muted' };
  return <span className={cn('badge', meta.tone)}>{meta.label}</span>;
}

export function RankMedal({ rank }: { rank: number | null }) {
  if (rank === null) return <span className="faint">–</span>;
  const tone =
    rank === 1
      ? 'bg-[#f3e2b5] text-[#6b4c0d]'
      : rank === 2
        ? 'bg-[#e4e7ee] text-[#3d4759]'
        : rank === 3
          ? 'bg-[#f0d9c7] text-[#6e4426]'
          : 'bg-[var(--surface-2)] text-[var(--ink-2)]';
  return <span className={cn('inline-flex h-6 min-w-6 items-center justify-center rounded-full px-1.5 text-[0.78rem] font-bold tnum', tone)}>{rank}</span>;
}

export function KeyValue({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="label">{label}</dt>
      <dd className="mt-0.5 text-[0.92rem] font-medium">{children}</dd>
    </div>
  );
}
