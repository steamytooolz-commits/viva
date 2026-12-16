import { notFound } from 'next/navigation';
import { getPaper, listSubjects } from '@/lib/store';
import { PageHeader } from '@/components/ui';
import { ExamBuilder, type BuilderInitial } from '@/components/ExamBuilder';

export const dynamic = 'force-dynamic';

export default async function EditExamPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [paper, subjects] = await Promise.all([getPaper(id), listSubjects()]);
  if (!paper) notFound();

  const initial: BuilderInitial = {
    examId: paper.exam.id,
    subjectId: paper.exam.subjectId,
    title: paper.exam.title,
    kind: paper.exam.kind,
    category: paper.exam.category,
    term: paper.exam.term,
    year: paper.exam.year,
    durationMinutes: paper.exam.durationMinutes,
    instructions: paper.exam.instructions,
    weight: paper.exam.weight,
    sections: paper.sections.map((s) => ({
      id: s.id,
      title: s.title,
      instructions: s.instructions,
      questions: s.questions.map((q) => ({
        id: q.id,
        number: q.number,
        type: q.type,
        text: q.text,
        context: q.context,
        marks: q.marks,
        options: q.options,
        memo: q.memo,
      })),
    })),
  };

  return (
    <div>
      <PageHeader
        back={{ href: `/exams/${id}`, label: paper.exam.title }}
        eyebrow="Edit paper"
        title={paper.exam.title}
        subtitle="Changes keep existing answers and marks for questions you do not delete. Deleting a question also removes its answers and marks."
      />
      <ExamBuilder
        mode="edit"
        initial={initial}
        subjects={subjects.map((s) => ({ id: s.id, name: s.name, code: s.code, yearLabel: s.yearLabel }))}
        defaultYear={paper.exam.year}
        hasApiKey={false}
      />
    </div>
  );
}
