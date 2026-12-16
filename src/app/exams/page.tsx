import Link from 'next/link';
import { CheckCircle2, FileText, Plus, Timer, Upload } from 'lucide-react';
import { fmtDate, fmtNum } from '@/lib/format';
import { listExams } from '@/lib/store';
import { KindBadge, PageHeader } from '@/components/ui';

export const dynamic = 'force-dynamic';

export default async function ExamsPage({ searchParams }: { searchParams: Promise<{ kind?: string }> }) {
  const sp = await searchParams;
  const kind = sp.kind === 'year' || sp.kind === 'finals' ? sp.kind : undefined;
  const exams = await listExams({ kind });
  const tabs = [
    { href: '/exams', label: 'All papers', active: !kind },
    { href: '/exams?kind=year', label: 'Year mark', active: kind === 'year' },
    { href: '/exams?kind=finals', label: 'Finals', active: kind === 'finals' },
  ];

  return (
    <div>
      <PageHeader
        eyebrow="Exam office"
        title="Exams & papers"
        subtitle="Year-mark assessments (tests, assignments, class work) and finals live side by side but never mix."
        actions={
          <>
            <Link href="/exams/new?mode=build" className="btn btn-ghost">
              <Plus size={16} /> Build question by question
            </Link>
            <Link href="/exams/new" className="btn btn-primary">
              <Upload size={16} /> Paste a paper
            </Link>
          </>
        }
      />

      <div className="mb-4 flex flex-wrap gap-2">
        {tabs.map((t) => (
          <Link key={t.href} href={t.href} className="tab" data-active={t.active}>
            {t.label}
          </Link>
        ))}
      </div>

      {exams.length === 0 ? (
        <div className="card px-5 py-10 text-center">
          <p className="display text-lg font-bold">No papers here yet</p>
          <p className="muted mx-auto mt-1 max-w-md text-sm">
            Paste any exam paper as plain text and Viva will sort it into sections, questions, parts and marks. You can fix everything in the review screen before saving.
          </p>
          <Link href="/exams/new" className="btn btn-primary mt-4">
            <Upload size={16} /> Paste your first paper
          </Link>
        </div>
      ) : (
        <div className="grid gap-3.5 sm:grid-cols-2">
          {exams.map((e) => (
            <Link key={e.id} href={`/exams/${e.id}`} className="card card-pad card-accent group flex flex-col no-underline transition hover:-translate-y-0.5 hover:border-[var(--accent)]">
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <KindBadge kind={e.kind} />
                <span className="badge badge-muted">{e.category}</span>
                <span className="faint ml-auto text-[0.76rem]">{fmtDate(e.createdAt)}</span>
              </div>
              <h2 className="display text-[1.18rem] leading-snug font-bold text-[var(--ink)]">{e.title}</h2>
              <p className="muted mt-1 text-[0.86rem]">
                {e.subjectName}
                {e.subjectCode ? ` (${e.subjectCode})` : ''} · {e.term} · {e.year}
              </p>
              <div className="faint mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[0.8rem]">
                <span className="inline-flex items-center gap-1.5">
                  <FileText size={14} /> {e.questionCount} question{e.questionCount === 1 ? '' : 's'}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 size={14} /> {fmtNum(e.totalMarks)} marks
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Timer size={14} /> {e.durationMinutes} min
                </span>
                <span>{e.sittingCount} sitting{e.sittingCount === 1 ? '' : 's'}</span>
                {e.weight !== 1 && <span className="font-semibold text-[var(--accent-2)]">Weight ×{fmtNum(e.weight)}</span>}
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
