import Link from 'next/link';
import { ClipboardCheck, Users } from 'lucide-react';
import { attemptResultsForExam, latestPerCandidate } from '@/lib/analytics';
import { fmtDate, fmtNum } from '@/lib/format';
import { listExams } from '@/lib/store';
import { KindBadge, PageHeader, ProgressBar } from '@/components/ui';

export const dynamic = 'force-dynamic';

export default async function MarkingIndexPage() {
  const exams = await listExams();
  const items = [];
  for (const e of exams) {
    if (e.sittingCount === 0) {
      items.push({ exam: e, candidates: 0, marked: 0, answers: 0, pending: 0 });
      continue;
    }
    const data = await attemptResultsForExam(e.id);
    const latest = data ? latestPerCandidate(data.results) : [];
    const qCount = e.questionCount;
    let marked = 0;
    let answers = 0;
    for (const r of latest) {
      marked += r.score.markedCount;
      answers += qCount;
    }
    items.push({ exam: e, candidates: latest.length, marked, answers, pending: Math.max(0, answers - marked) });
  }
  const open = items.filter((i) => i.answers > 0).sort((a, b) => b.pending - a.pending || b.answers - a.answers);
  const empty = items.filter((i) => i.answers === 0);

  return (
    <div>
      <PageHeader
        eyebrow="Marking office"
        title="Marking workspace"
        subtitle="Mark each candidate's answers beside the question, with the marks available, a comment box and the mark scheme. Partial marks are allowed. Everything saves as you go, so you can stop and resume on your phone."
      />

      {open.length === 0 ? (
        <div className="card px-5 py-10 text-center">
          <p className="display text-lg font-bold">No answers to mark yet</p>
          <p className="muted mx-auto mt-1 max-w-md text-sm">
            Open an exam, start a sitting with one or more AI candidates, and their answers will arrive here for marking.
          </p>
          <Link href="/exams" className="btn btn-primary mt-4">
            Go to exams
          </Link>
        </div>
      ) : (
        <div className="grid gap-3.5">
          {open.map((it) => {
            const remaining = it.pending;
            return (
              <Link key={it.exam.id} href={`/marking/${it.exam.id}`} className="card card-pad card-accent flex flex-col gap-3 no-underline transition hover:border-[var(--accent)] sm:flex-row sm:items-center">
                <div className="min-w-0 flex-1">
                  <div className="mb-1.5 flex flex-wrap items-center gap-2">
                    <KindBadge kind={it.exam.kind} />
                    <span className="badge badge-muted">{it.exam.category}</span>
                    <span className="faint text-[0.78rem]">
                      {it.exam.subjectName} · {it.exam.term} · {fmtDate(it.exam.createdAt)}
                    </span>
                  </div>
                  <h2 className="display text-[1.18rem] font-bold leading-snug">{it.exam.title}</h2>
                  <p className="muted mt-1 flex items-center gap-1.5 text-[0.84rem]">
                    <Users size={14} /> {it.candidates} candidate{it.candidates === 1 ? '' : 's'} · {fmtNum(it.exam.totalMarks)} marks · {it.exam.questionCount} questions
                  </p>
                </div>
                <div className="w-full sm:w-56">
                  <div className="mb-1.5 flex items-center justify-between text-[0.8rem]">
                    <span className="font-semibold">
                      {remaining === 0 ? 'Marking complete' : `${remaining} answer${remaining === 1 ? '' : 's'} to mark`}
                    </span>
                    <span className="faint tnum">
                      {it.marked}/{it.answers}
                    </span>
                  </div>
                  <ProgressBar value={it.marked} max={it.answers} ok />
                  <span className="btn btn-primary btn-sm mt-3 w-full">
                    <ClipboardCheck size={15} /> {remaining === 0 ? 'Review marks' : 'Open marking'}
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      )}

      {empty.length > 0 && (
        <div className="mt-7">
          <h2 className="label mb-2.5">Waiting for a sitting</h2>
          <div className="grid gap-3.5 sm:grid-cols-2">
            {empty.map((it) => (
              <Link key={it.exam.id} href={`/exams/${it.exam.id}`} className="card-flat flex items-center justify-between gap-3 p-3.5 no-underline hover:border-[var(--accent)]">
                <span className="min-w-0">
                  <span className="block truncate text-[0.92rem] font-semibold">{it.exam.title}</span>
                  <span className="faint block text-[0.76rem]">
                    {it.exam.subjectName} · no answers yet
                  </span>
                </span>
                <KindBadge kind={it.exam.kind} />
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
