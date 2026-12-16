import Link from 'next/link';
import { ArrowRight, Scale } from 'lucide-react';
import { fmtDate } from '@/lib/format';
import { getPaper, getRawSettings, listExams, listModerationReports, listSittings } from '@/lib/store';
import { PageHeader, SectionHeading } from '@/components/ui';
import { StartModerationPanel, type ModerationExamOption } from '@/components/ModerationPanels';

export const dynamic = 'force-dynamic';

export default async function ModerationPage({ searchParams }: { searchParams: Promise<{ exam?: string }> }) {
  const sp = await searchParams;
  const [exams, reports, settings] = await Promise.all([listExams(), listModerationReports(), getRawSettings()]);

  const options: ModerationExamOption[] = [];
  for (const e of exams) {
    if (e.questionCount === 0) continue;
    const sittings = await listSittings(e.id);
    const withAttempts = sittings.filter((s) => s.attempts.length > 0);
    if (withAttempts.length === 0) continue;
    const paper = await getPaper(e.id);
    if (!paper) continue;
    const questions = [];
    for (const q of paper.questions) {
      questions.push({ id: q.id, number: q.number, marked: await countMarkedAnswers(e.id, q.id) });
    }
    if (questions.every((q) => q.marked === 0)) continue;
    options.push({
      id: e.id,
      title: e.title,
      kind: e.kind,
      subjectName: e.subjectName,
      sittings: withAttempts.map((s) => ({ id: s.sitting.id, label: s.sitting.label || 'Sitting' })),
      questions,
    });
  }

  return (
    <div>
      <PageHeader
        eyebrow="Quality assurance"
        title="Chief AI Examiner"
        subtitle="A senior AI examiner moderates your marking against the mark scheme, the question and the candidate's answer. It flags over-marking, under-marking, inconsistent marks across candidates and paper-level fairness or difficulty. You accept or reject every recommendation, and nothing changes without your approval."
      />

      <div className="grid gap-5 lg:grid-cols-3">
        <section className="lg:col-span-2">
          <SectionHeading>Moderation reports</SectionHeading>
          {reports.length === 0 ? (
            <div className="card flex flex-col items-center px-5 py-9 text-center">
              <span className="mb-3 inline-flex h-11 w-11 items-center justify-center rounded-full bg-[var(--surface-2)] text-[var(--accent-2)]">
                <Scale size={20} />
              </span>
              <p className="display text-lg font-bold">No moderation reports yet</p>
              <p className="muted mt-1 max-w-md text-sm leading-relaxed">
                Mark some answers first, then run the Chief Examiner from the panel. A sample moderation report is already included with the sample finals, so you can try accepting and rejecting recommendations now.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {reports.map((r) => (
                <Link key={r.id} href={`/moderation/${r.id}`} className="card card-pad group block no-underline transition hover:border-[var(--accent)]">
                  <div className="mb-1.5 flex flex-wrap items-center gap-2">
                    <span className="badge badge-violet">Moderation report</span>
                    <span className="faint text-[0.78rem]">
                      {r.subjectName} · {fmtDate(r.createdAt)} · {r.model || 'model not recorded'}
                    </span>
                  </div>
                  <h3 className="display text-[1.1rem] font-bold leading-snug">{r.title}</h3>
                  <p className="muted mt-1 text-[0.84rem]">
                    {r.examTitle} · {r.itemsTotal} finding{r.itemsTotal === 1 ? '' : 's'}
                  </p>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <span className="badge badge-accent">{r.itemsPending} awaiting decision</span>
                    <span className="badge badge-ok">{r.itemsAccepted} accepted</span>
                    <span className="badge badge-muted">{r.itemsRejected} rejected</span>
                    <span className="ml-auto inline-flex items-center gap-1 text-[0.82rem] font-bold text-[var(--accent-2)]">
                      Open report <ArrowRight size={14} className="transition group-hover:translate-x-0.5" />
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>

        <aside>
          <StartModerationPanel exams={options} initialExamId={sp.exam} hasApiKey={Boolean(settings.apiKey)} />
        </aside>
      </div>
    </div>
  );
}

/** Count answers on one question that have an owner (or any) mark with a score. */
async function countMarkedAnswers(examId: string, questionId: string): Promise<number> {
  const { db } = await import('@/lib/db');
  const d = await db();
  const row = await d.get<{ c: number }>(
    `SELECT COUNT(DISTINCT m.attempt_id) AS c FROM marks m JOIN attempts a ON a.id = m.attempt_id
     WHERE a.exam_id = ? AND m.question_id = ? AND m.score IS NOT NULL AND a.id IN (
       SELECT id FROM attempts a2 WHERE a2.exam_id = ? AND a2.attempt_no = (SELECT MAX(attempt_no) FROM attempts a3 WHERE a3.exam_id = a2.exam_id AND a3.candidate_id = a2.candidate_id)
     )`,
    [examId, questionId, examId],
  );
  return row?.c ?? 0;
}
