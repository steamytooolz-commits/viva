import { getRawSettings, listSubjects } from '@/lib/store';
import { PageHeader } from '@/components/ui';
import { ExamBuilder } from '@/components/ExamBuilder';

export const dynamic = 'force-dynamic';

export default async function NewExamPage({ searchParams }: { searchParams: Promise<{ mode?: string }> }) {
  const sp = await searchParams;
  const [subjects, settings] = await Promise.all([listSubjects(), getRawSettings()]);
  return (
    <div>
      <PageHeader
        back={{ href: '/exams', label: 'Exams & papers' }}
        eyebrow="New exam"
        title={sp.mode === 'build' ? 'Build an exam question by question' : 'Paste a paper'}
        subtitle="Paste any exam or scenario-based paper. Viva sorts it into sections, parts, marks and question types. You review everything before it is saved."
      />
      <ExamBuilder
        mode="new"
        subjects={subjects.map((s) => ({ id: s.id, name: s.name, code: s.code, yearLabel: s.yearLabel }))}
        defaultYear={settings.yearLabel}
        hasApiKey={Boolean(settings.apiKey)}
        startWithBuild={sp.mode === 'build'}
      />
    </div>
  );
}
