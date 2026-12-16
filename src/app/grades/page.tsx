import Link from 'next/link';
import { computeSubjectGrades } from '@/lib/analytics';
import { listExams, listSubjects } from '@/lib/store';
import { EmptyState, PageHeader } from '@/components/ui';
import { GradesPanel, type GradeExamDTO, type GradeRowDTO } from '@/components/GradesPanel';

export const dynamic = 'force-dynamic';

export default async function GradesPage({ searchParams }: { searchParams: Promise<{ subject?: string; year?: string }> }) {
  const sp = await searchParams;
  const subjects = await listSubjects();
  if (subjects.length === 0) {
    return (
      <div>
        <PageHeader eyebrow="Results office" title="Year mark & finals" />
        <EmptyState title="No subjects yet" action={<Link href="/exams/new" className="btn btn-primary">Create an exam</Link>}>
          A subject is created when you save your first exam. Year marks and finals are then tracked separately for every candidate in that subject.
        </EmptyState>
      </div>
    );
  }
  const subject = subjects.find((s) => s.id === sp.subject) ?? subjects[0];
  const year = sp.year || subject.yearLabel;
  const [computed, exams] = await Promise.all([computeSubjectGrades(subject.id, year), listExams({ subjectId: subject.id, year })]);

  const rows: GradeRowDTO[] = JSON.parse(JSON.stringify(computed?.rows ?? []));
  const examDtos: GradeExamDTO[] = exams.map((e) => ({
    id: e.id,
    title: e.title,
    kind: e.kind,
    category: e.category,
    term: e.term,
    weight: e.weight,
    totalMarks: e.totalMarks,
  }));

  return (
    <div>
      <PageHeader
        eyebrow="Results office"
        title="Year mark & finals"
        subtitle="Two separate records for every candidate: the year mark from year assessments, and the finals result from the final exam. The final grade combines them with the weights you set. Nothing here can overwrite the other."
      />

      <div className="mb-5 flex flex-wrap items-center gap-2">
        {subjects.map((s) => (
          <Link key={s.id} href={`/grades?subject=${s.id}&year=${s.yearLabel}`} className="tab" data-active={s.id === subject.id}>
            {s.name}
          </Link>
        ))}
        <span className="faint ml-auto text-[0.82rem]">
          Subject: <strong>{subject.name}</strong> · Year: <strong>{year}</strong>
        </span>
      </div>

      <GradesPanel subject={subject} year={year} rows={rows} exams={examDtos} />
    </div>
  );
}
