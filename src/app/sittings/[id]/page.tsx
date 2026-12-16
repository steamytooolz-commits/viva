import { notFound } from 'next/navigation';
import { getRawSettings, getSittingLive } from '@/lib/store';
import { PageHeader } from '@/components/ui';
import { SittingRunner } from '@/components/SittingRunner';
import { withAttemptIds, type RawRunnerLive, type RunnerLive } from '@/lib/runner';

export const dynamic = 'force-dynamic';

export default async function SittingPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ attempt?: string; autostart?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const [live, settings] = await Promise.all([getSittingLive(id), getRawSettings()]);
  if (!live) notFound();

  const raw = JSON.parse(JSON.stringify(live)) as RawRunnerLive;
  const initial: RunnerLive = withAttemptIds(raw);

  return (
    <div>
      <PageHeader
        back={{ href: `/exams/${live.exam.id}`, label: live.exam.title }}
        eyebrow={`Exam sitting · ${live.subject.name} · ${live.exam.term}`}
        title={live.sitting.label || live.exam.title}
        subtitle="The exam view mirrors a real paper. Each AI candidate answers one question at a time; answers, time and tokens are saved as they arrive. Choose a candidate in the list (swipe the row on your phone)."
      />
      <SittingRunner initial={initial} hasApiKey={Boolean(settings.apiKey)} focusAttemptId={sp.attempt} autostart={sp.autostart === '1'} />
    </div>
  );
}
