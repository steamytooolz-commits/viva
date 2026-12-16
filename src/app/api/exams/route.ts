import { fail, ok, readJson } from '@/lib/api';
import { createSubject, getRawSettings, getSubject, saveExam, type ExamSaveInput } from '@/lib/store';
import { isQuestionType, type QuestionType } from '@/lib/types';

function cleanInput(body: Partial<ExamSaveInput>): ExamSaveInput {
  const sections = Array.isArray(body.sections) ? body.sections : [];
  return {
    id: body.id || undefined,
    subjectId: String(body.subjectId ?? ''),
    title: String(body.title ?? '').trim(),
    kind: body.kind === 'finals' ? 'finals' : 'year',
    category: String(body.category ?? '').trim(),
    term: String(body.term ?? '').trim(),
    year: String(body.year ?? '').trim(),
    durationMinutes: Number(body.durationMinutes) || 60,
    instructions: String(body.instructions ?? ''),
    weight: Number(body.weight) || 1,
    sections: sections.map((sec) => ({
      id: sec.id || undefined,
      title: String(sec.title ?? '').trim(),
      instructions: String(sec.instructions ?? ''),
      questions: (Array.isArray(sec.questions) ? sec.questions : []).map((q) => ({
        id: q.id || undefined,
        number: String(q.number ?? '').trim() || '1',
        type: (isQuestionType(q.type) ? q.type : 'short_answer') as QuestionType,
        text: String(q.text ?? ''),
        context: String(q.context ?? ''),
        marks: Number(q.marks) || 0,
        options: Array.isArray(q.options) ? q.options.map((o) => String(o)) : [],
        memo: String(q.memo ?? ''),
      })),
    })),
  };
}

export async function POST(req: Request) {
  try {
    const body = await readJson<Partial<ExamSaveInput>>(req);
    const input = cleanInput(body);
    if (!input.title) return fail('Give the exam a title.');
    if (input.sections.length === 0) return fail('Add at least one section.');
    const totalQ = input.sections.reduce((a, s) => a + s.questions.length, 0);
    if (totalQ === 0) return fail('Add at least one question.');

    let subjectId = input.subjectId;
    if (!subjectId || !(await getSubject(subjectId))) {
      // No subject chosen: put the paper under a general subject (or the first one).
      const settings = await getRawSettings();
      const sub = await createSubject({ name: 'General', code: 'GEN', yearLabel: input.year || settings.yearLabel });
      subjectId = sub.id;
    }
    input.subjectId = subjectId;
    if (!input.year) input.year = (await getRawSettings()).yearLabel;
    const id = await saveExam(input);
    return ok({ id });
  } catch (e) {
    return fail(e instanceof Error ? e.message : 'Could not save the exam.');
  }
}
