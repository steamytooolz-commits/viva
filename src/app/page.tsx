import Link from 'next/link';
import {
  ArrowRight,
  ClipboardCheck,
  FileText,
  KeyRound,
  Scale,
  ScrollText,
  Sparkles,
  Upload,
} from 'lucide-react';
import {
  attemptResultsForExam,
  computeSubjectGrades,
  latestPerCandidate,
  listModerationReportsSafe,
} from '@/lib/dashboard';
import { fmtDate, fmtNum } from '@/lib/format';
import { getRawSettings, listCandidates, listExams, listReportCards, listSubjects, listAudit } from '@/lib/store';
import { Avatar, KindBadge, Notice, PageHeader, SectionHeading, StatCard } from '@/components/ui';

export const dynamic = 'force-dynamic';

export default async function DashboardPage() {
  const settings = await getRawSettings();
  const [exams, candidates, subjects, reportCards, moderation, audit] = await Promise.all([
    listExams(),
    listCandidates(),
    listSubjects(),
    listReportCards(),
    listModerationReportsSafe(),
    listAudit(6),
  ]);

  let totalSittings = 0;
  let pendingMarks = 0;
  for (const e of exams) {
    totalSittings += e.sittingCount;
    const data = await attemptResultsForExam(e.id);
    if (!data) continue;
    for (const r of latestPerCandidate(data.results)) {
      if (r.answered > 0) pendingMarks += Math.max(0, data.questions.length - r.score.markedCount);
    }
  }
  const pendingMod = moderation.reduce((a, m) => a + m.itemsPending, 0);
  const activeCandidates = candidates.filter((c) => c.active);
  const subject = subjects[0];
  const grades = subject ? await computeSubjectGrades(subject.id, subject.yearLabel) : null;
  const gradedRows = (grades?.rows ?? []).filter((r) => r.finalGrade !== null || r.yearMark !== null);

  const quick = [
    { href: '/exams/new', title: 'Paste a paper', text: 'Turn any exam text into a structured paper.', icon: Upload },
    { href: '/marking', title: 'Mark answers', text: 'Score scripts beside each question and memo.', icon: ClipboardCheck },
    { href: '/moderation', title: 'Chief Examiner', text: 'Moderate your marking and accept or reject changes.', icon: Scale },
    { href: '/reports', title: 'Reports & transcripts', text: 'Year transcripts, class reports and leaderboard.', icon: ScrollText },
  ];

  return (
    <div>
      <PageHeader
        eyebrow={`Exam office · ${settings.yearLabel}`}
        title={`Welcome, ${settings.ownerName}`}
        subtitle="Paste a paper, let the AI candidates sit it, mark the scripts, moderate the marking and issue the year's transcripts."
        actions={
          <Link href="/exams/new" className="btn btn-primary">
            <Sparkles size={16} /> New exam from pasted text
          </Link>
        }
      />

      {/* Hero band */}
      <section className="card card-accent mb-5 overflow-hidden bg-[linear-gradient(120deg,#16264a_0%,#1d3159_55%,#243a66_100%)] p-5 text-[#f3ecdc] sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="text-[0.68rem] font-bold uppercase tracking-[0.16em] text-[#d9b56a]">Viva AI Examination Board</p>
            <h2 className="display mt-1 text-[1.45rem] leading-tight font-bold text-[#fbf5e8] sm:text-[1.7rem]">
              {subject ? `${subject.name} · Academic year ${subject.yearLabel}` : `Academic year ${settings.yearLabel}`}
            </h2>
            <p className="mt-1.5 max-w-xl text-[0.9rem] leading-relaxed text-[#c9d2e4]">
              {subject
                ? `Final grade = ${fmtNum(subject.yearWeight, 0)}% year mark + ${fmtNum(subject.finalWeight, 0)}% finals. Year marks and finals are calculated and stored separately.`
                : 'Create a subject when you save your first exam.'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {settings.apiKey ? (
              <span className="badge border-[#3c5a8f] bg-[#22386a] text-[#b9f0d2]">AI connected</span>
            ) : (
              <Link href="/settings" className="badge border-[#8a6a2a] bg-[#3b2f16] text-[#f6d48d] no-underline">
                <KeyRound size={12} /> Add your API key
              </Link>
            )}
            <span className="badge border-[#3c5a8f] bg-[#1a2c52] text-[#d9b56a]">{settings.apiBaseUrl.replace(/^https?:\/\//, '').slice(0, 28)}</span>
          </div>
        </div>
      </section>

      {!settings.apiKey && (
        <Notice tone="warn" className="mb-5">
          <strong>Live AI calls are off.</strong> Add an OpenAI-compatible API base URL, key and model in{' '}
          <Link href="/settings" className="link">Settings</Link> to parse hard papers with AI, let candidates sit exams, and run the Chief Examiner. Everything else, including the sample data, works now.
        </Notice>
      )}

      {/* Stats */}
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Exams on file" value={exams.length} hint={`${exams.filter((e) => e.kind === 'finals').length} finals · ${exams.filter((e) => e.kind === 'year').length} year mark`} />
        <StatCard label="AI candidates" value={activeCandidates.length} hint={activeCandidates.map((c) => c.name).slice(0, 3).join(', ') || 'Add models in Settings'} />
        <StatCard label="Answers to mark" value={pendingMarks} tone={pendingMarks > 0 ? 'accent' : 'default'} hint={`${totalSittings} sitting${totalSittings === 1 ? '' : 's'} recorded`} />
        <StatCard label="Decisions waiting" value={pendingMod} tone={pendingMod > 0 ? 'accent' : 'default'} hint={`${moderation.length} moderation report${moderation.length === 1 ? '' : 's'}`} />
      </div>

      {/* Quick actions */}
      <section className="mb-7">
        <SectionHeading>What do you want to do?</SectionHeading>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {quick.map((q) => {
            const Icon = q.icon;
            return (
              <Link key={q.href} href={q.href} className="card card-pad group flex flex-col no-underline transition hover:-translate-y-0.5 hover:border-[var(--accent)]">
                <span className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent-2)]">
                  <Icon size={19} />
                </span>
                <span className="display text-[1.05rem] font-bold text-[var(--ink)]">{q.title}</span>
                <span className="muted mt-1 flex-1 text-[0.84rem] leading-snug">{q.text}</span>
                <span className="mt-3 inline-flex items-center gap-1 text-[0.82rem] font-bold text-[var(--accent-2)]">
                  Open <ArrowRight size={14} className="transition group-hover:translate-x-0.5" />
                </span>
              </Link>
            );
          })}
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-5">
        {/* Results snapshot */}
        <section className="min-w-0 lg:col-span-3">
          <SectionHeading
            action={
              <Link href="/grades" className="link text-sm">
                Open results
              </Link>
            }
          >
            {subject ? `${subject.name} ${subject.yearLabel}: year mark, finals, final grade` : 'Results'}
          </SectionHeading>
          <div className="card overflow-hidden">
            {gradedRows.length === 0 ? (
              <p className="muted p-5 text-sm">No marks yet. Start a sitting or open the sample exam to see results here.</p>
            ) : (
              <div className="table-wrap" style={{ border: 0, borderRadius: 0 }}>
                <table className="table">
                  <thead>
                    <tr>
                      <th>Candidate</th>
                      <th className="num">Year mark</th>
                      <th className="num">Finals</th>
                      <th className="num">Final grade</th>
                      <th className="hidden sm:table-cell">Achievement</th>
                    </tr>
                  </thead>
                  <tbody>
                    {gradedRows.map((r) => (
                      <tr key={r.candidate.id}>
                        <td>
                          <span className="flex items-center gap-2.5">
                            <Avatar initial={r.candidate.initial} color={r.candidate.color} size={30} />
                            <span>
                              <span className="block font-semibold">{r.candidate.name}</span>
                              <span className="faint block text-[0.75rem]">{r.candidate.provider || r.candidate.modelId}</span>
                            </span>
                          </span>
                        </td>
                        <td className="num font-semibold">{fmtNum(r.yearMark)}</td>
                        <td className="num font-semibold">{fmtNum(r.finalsMark)}</td>
                        <td className="num font-bold text-[var(--accent-2)]">{fmtNum(r.finalGrade)}</td>
                        <td className="hidden text-[0.82rem] sm:table-cell">{r.achievement}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {subject && (
              <div className="border-t border-[var(--line)] bg-[var(--surface-2)] px-4 py-2.5 text-[0.78rem] text-[var(--ink-2)]">
                Final grade = {fmtNum(subject.yearWeight, 0)}% × year mark + {fmtNum(subject.finalWeight, 0)}% × finals. Values are percentages.
              </div>
            )}
          </div>
        </section>

        {/* Recent exams */}
        <section className="min-w-0 lg:col-span-2">
          <SectionHeading
            action={
              <Link href="/exams" className="link text-sm">
                All exams
              </Link>
            }
          >
            Recent papers
          </SectionHeading>
          <div className="card divide-y divide-[var(--line)]">
            {exams.length === 0 && <p className="muted p-5 text-sm">No exams yet. Paste your first paper to begin.</p>}
            {exams.slice(0, 5).map((e) => (
              <Link key={e.id} href={`/exams/${e.id}`} className="flex items-center gap-3 p-3.5 no-underline transition hover:bg-[var(--surface-2)]">
                <span className="inline-flex h-9 w-9 flex-none items-center justify-center rounded-lg bg-[var(--surface-2)] text-[var(--ink-2)]">
                  <FileText size={17} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[0.92rem] font-semibold">{e.title}</span>
                  <span className="faint block text-[0.76rem]">
                    {e.subjectName} · {e.category} · {e.term} · {fmtDate(e.createdAt)}
                  </span>
                </span>
                <KindBadge kind={e.kind} />
              </Link>
            ))}
          </div>
        </section>
      </div>

      {/* Activity + reports */}
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section>
          <SectionHeading
            action={
              <Link href="/reports" className="link text-sm">
                All reports
              </Link>
            }
          >
            Report cards
          </SectionHeading>
          <div className="card divide-y divide-[var(--line)]">
            {reportCards.length === 0 && <p className="muted p-5 text-sm">No transcripts yet. Generate one from Reports.</p>}
            {reportCards.slice(0, 3).map((r) => (
              <Link key={r.id} href={`/transcript/${r.id}`} className="flex items-center justify-between gap-3 p-3.5 no-underline transition hover:bg-[var(--surface-2)]">
                <span className="min-w-0">
                  <span className="block truncate text-[0.92rem] font-semibold">{r.title}</span>
                  <span className="faint block text-[0.76rem]">
                    {r.achievement} · {fmtDate(r.createdAt)} · {r.generatedBy}
                  </span>
                </span>
                <ArrowRight size={16} className="faint flex-none" />
              </Link>
            ))}
          </div>
        </section>
        <section>
          <SectionHeading>Recent activity</SectionHeading>
          <div className="card divide-y divide-[var(--line)]">
            {audit.length === 0 && <p className="muted p-5 text-sm">No activity yet.</p>}
            {audit.map((a) => (
              <div key={a.id} className="flex items-start gap-3 p-3.5">
                <span className="mt-1.5 h-2 w-2 flex-none rounded-full bg-[var(--accent)]" />
                <div className="min-w-0 flex-1">
                  <p className="text-[0.88rem] font-semibold">{labelAction(a.action)}</p>
                  <p className="faint text-[0.76rem]">
                    {a.actor} · {fmtDate(a.at)} · {a.entity}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}

function labelAction(action: string): string {
  const map: Record<string, string> = {
    sample_data_seeded: 'Sample exam and candidates loaded',
    exam_created: 'Exam created',
    exam_updated: 'Exam updated',
    exam_deleted: 'Exam deleted',
    sitting_created: 'Exam sitting started',
    mark_set: 'Mark saved',
    moderation_created: 'Chief Examiner moderation report created',
    moderation_accepted: 'Moderation recommendation accepted',
    moderation_rejected: 'Moderation recommendation rejected',
    report_card_created: 'Report card generated',
    final_grades_published: 'Final grades published',
    settings_updated: 'Settings updated',
    subject_created: 'Subject created',
    subject_updated: 'Subject updated',
  };
  return map[action] ?? action.replace(/_/g, ' ');
}
