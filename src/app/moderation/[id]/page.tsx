import Link from 'next/link';
import { notFound } from 'next/navigation';
import { BookOpenCheck, ClipboardList, FileSearch, ShieldCheck } from 'lucide-react';
import { fmtDateTime, fmtInt } from '@/lib/format';
import { getExam, getModerationReport, getRawSettings, listAudit } from '@/lib/store';
import { Avatar, Notice, PageHeader, SectionHeading, StatCard } from '@/components/ui';
import { ModerationDecisions } from '@/components/ModerationPanels';
import { itemTypeMeta } from '@/lib/moderation-meta';

export const dynamic = 'force-dynamic';

export default async function ModerationReportPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const report = await getModerationReport(id);
  if (!report) notFound();
  const [exam, audit, settings] = await Promise.all([getExam(report.examId), listAudit(400), getRawSettings()]);

  const pending = report.items.filter((i) => i.status === 'pending').length;
  const accepted = report.items.filter((i) => i.status === 'accepted').length;
  const rejected = report.items.filter((i) => i.status === 'rejected').length;
  const adjustments = report.items.filter((i) => i.status === 'accepted' && i.suggestedScore !== null && i.currentScore !== null && i.suggestedScore !== i.currentScore).length;
  const sampleCandidates = new Set(report.sample.map((s) => s.candidateName));
  const sampleQuestions = new Set(report.sample.map((s) => s.questionNumber));
  const trail = audit.filter((a) => a.entityId === id || a.details.includes(`"reportId":"${id}"`));

  return (
    <div>
      <PageHeader
        back={{ href: '/moderation', label: 'Chief AI Examiner' }}
        eyebrow={`Moderation report · ${exam?.subjectName ?? ''} · ${fmtDateTime(report.createdAt)}`}
        title={report.title}
        subtitle={
          <span className="flex flex-wrap items-center gap-2">
            <span className="badge badge-violet">Model: {report.model || 'not recorded'}</span>
            <span className="badge badge-muted">{report.tokensIn + report.tokensOut > 0 ? `${fmtInt(report.tokensIn + report.tokensOut)} tokens` : 'sample report'}</span>
            {exam && (
              <Link href={`/exams/${exam.id}`} className="link">
                {exam.title}
              </Link>
            )}
          </span>
        }
      />

      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Sample checked" value={report.sample.length} hint={`${sampleCandidates.size} candidate${sampleCandidates.size === 1 ? '' : 's'} · ${sampleQuestions.size} question${sampleQuestions.size === 1 ? '' : 's'}`} />
        <StatCard label="Findings" value={report.items.length} hint={report.items.length ? report.items.map((i) => itemTypeMeta(i.type).label).filter((v, i, a) => a.indexOf(v) === i).join(', ') : 'No issues found'} />
        <StatCard label="Awaiting you" value={pending} tone={pending > 0 ? 'accent' : 'default'} hint={`${accepted} accepted · ${rejected} rejected`} />
        <StatCard label="Marks changed" value={adjustments} tone={adjustments > 0 ? 'ok' : 'default'} hint="Only after you accept a recommendation" />
      </div>

      {pending > 0 && (
        <Notice tone="info" className="mb-5">
          <strong>{pending} recommendation{pending === 1 ? '' : 's'} need your decision.</strong> Accepting a mark change updates that answer&apos;s mark and records the original mark as “moderated”. Rejecting keeps your mark. Every decision is written to the audit trail.
        </Notice>
      )}

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <section className="card card-pad card-accent">
            <div className="mb-2 flex items-center gap-2">
              <FileSearch size={17} className="text-[var(--accent-2)]" />
              <h2 className="display text-[1.12rem] font-bold">Summary</h2>
            </div>
            <p className="answer-text text-[0.93rem]">{report.summary || 'No summary was written.'}</p>
            {report.generalComments && (
              <>
                <div className="rule my-3.5" />
                <p className="label mb-1.5">General comments to the marker</p>
                <p className="answer-text muted text-[0.9rem]">{report.generalComments}</p>
              </>
            )}
          </section>

          <section>
            <SectionHeading>Recommended adjustments &amp; findings</SectionHeading>
            {report.items.length === 0 ? (
              <div className="card p-5">
                <p className="flex items-center gap-2 text-[0.92rem] font-semibold text-[var(--ok)]">
                  <ShieldCheck size={17} /> The Chief Examiner found no issues in the sample. Your marking stands.
                </p>
              </div>
            ) : (
              <ModerationDecisions items={report.items} />
            )}
          </section>

          <section className="card card-pad">
            <div className="mb-2 flex items-center gap-2">
              <BookOpenCheck size={17} className="text-[var(--accent-2)]" />
              <h2 className="display text-[1.12rem] font-bold">Paper review: difficulty &amp; fairness</h2>
            </div>
            <dl className="grid gap-3.5 sm:grid-cols-2">
              <div>
                <dt className="label mb-1">Difficulty</dt>
                <dd className="answer-text muted text-[0.89rem]">{report.paperReview.difficulty || 'Not commented on.'}</dd>
              </div>
              <div>
                <dt className="label mb-1">Fairness</dt>
                <dd className="answer-text muted text-[0.89rem]">{report.paperReview.fairness || 'Not commented on.'}</dd>
              </div>
              {report.paperReview.comments && (
                <div className="sm:col-span-2">
                  <dt className="label mb-1">Suggestions for the paper</dt>
                  <dd className="answer-text muted text-[0.89rem]">{report.paperReview.comments}</dd>
                </div>
              )}
            </dl>
          </section>
        </div>

        <aside className="space-y-5">
          <section className="card card-pad">
            <h2 className="display mb-2.5 text-[1.08rem] font-bold">Sample checked</h2>
            <ul className="space-y-1.5">
              {report.sample.map((s, i) => (
                <li key={`${s.attemptId}-${s.questionId}-${i}`} className="flex items-center gap-2.5 text-[0.85rem]">
                  <span className="mono rounded bg-[var(--surface-2)] px-1.5 py-0.5 text-[0.74rem] font-bold">Q{s.questionNumber}</span>
                  <span className="truncate">{s.candidateName}</span>
                </li>
              ))}
              {report.sample.length === 0 && <li className="muted text-sm">No sample recorded.</li>}
            </ul>
          </section>

          <section className="card card-pad">
            <div className="mb-2.5 flex items-center gap-2">
              <ClipboardList size={16} className="text-[var(--accent-2)]" />
              <h2 className="display text-[1.08rem] font-bold">Audit trail</h2>
            </div>
            {trail.length === 0 ? (
              <p className="faint text-[0.82rem]">No decisions recorded yet. Accepting or rejecting a recommendation adds an entry here.</p>
            ) : (
              <ol className="space-y-2.5">
                {trail.map((a) => (
                  <li key={a.id} className="border-l-2 border-[var(--line-strong)] pl-3 text-[0.82rem]">
                    <p className="font-semibold">{auditLabel(a.action)}</p>
                    {a.action.startsWith('moderation_') && a.details && a.details.includes('"from"') && (
                      <p className="muted tnum text-[0.78rem]">{auditMarkLine(a.details)}</p>
                    )}
                    <p className="faint text-[0.74rem]">
                      {a.actor} · {fmtDateTime(a.at)}
                    </p>
                  </li>
                ))}
              </ol>
            )}
          </section>

          <Link href={`/moderation?exam=${report.examId}`} className="btn btn-ghost btn-block">
            Run another check on this exam
          </Link>
        </aside>
      </div>
    </div>
  );
}

function auditLabel(action: string): string {
  const map: Record<string, string> = {
    moderation_created: 'Moderation report created',
    moderation_accepted: 'Recommendation accepted',
    moderation_rejected: 'Recommendation rejected',
  };
  return map[action] ?? action.replace(/_/g, ' ');
}

function auditMarkLine(details: string): string {
  try {
    const d = JSON.parse(details) as { candidate?: string; questionNumber?: string; from?: number | null; to?: number | null; applied?: boolean };
    const name = d.candidate || 'Candidate';
    const qn = d.questionNumber ? ` Q${d.questionNumber}` : '';
    if (d.applied === false || d.from === d.to) return `${name}${qn}: noted, no mark change`;
    return `${name}${qn}: ${d.from ?? '–'} → ${d.to ?? '–'}`;
  } catch {
    return '';
  }
}
