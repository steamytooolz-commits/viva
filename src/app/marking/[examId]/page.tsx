import { notFound } from 'next/navigation';
import { getPaper, getRawSettings, getSittingLive, listSittings } from '@/lib/store';
import { PageHeader } from '@/components/ui';
import { MarkingWorkspace, type MarkingSitting } from '@/components/MarkingWorkspace';

export const dynamic = 'force-dynamic';

export default async function MarkingExamPage({
  params,
  searchParams,
}: {
  params: Promise<{ examId: string }>;
  searchParams: Promise<{ attempt?: string }>;
}) {
  const { examId } = await params;
  const sp = await searchParams;
  const [paper, settings] = await Promise.all([getPaper(examId), getRawSettings()]);
  if (!paper) notFound();

  const sittingSummaries = await listSittings(examId);
  const sittings: MarkingSitting[] = [];
  for (const sum of sittingSummaries) {
    const live = await getSittingLive(sum.sitting.id);
    if (live && live.attempts.length > 0) {
      sittings.push({ sitting: live.sitting, attempts: live.attempts });
    }
  }

  const data = JSON.parse(JSON.stringify({ sections: paper.sections, questions: paper.questions, sittings, exam: paper.exam, subject: paper.subject }));

  return (
    <div>
      <PageHeader
        back={{ href: `/exams/${examId}`, label: paper.exam.title }}
        eyebrow="Marking workspace"
        title={paper.exam.title}
        subtitle={`${paper.subject.name} · ${paper.sections.length} section${paper.sections.length === 1 ? '' : 's'} · ${paper.questions.length} questions · ${paper.totalMarks} marks. Pick a candidate, read the answer beside the question and memo, then enter the mark.`}
      />
      <MarkingWorkspace
        exam={data.exam}
        subject={data.subject}
        sections={data.sections}
        questions={data.questions}
        sittings={data.sittings}
        ownerName={settings.ownerName}
        initialAttemptId={sp.attempt}
      />
    </div>
  );
}
