import { fail, ok, readJson } from '@/lib/api';
import { deleteExam, getExam, updateExamMeta } from '@/lib/store';
import type { ExamKind } from '@/lib/types';

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  const exam = await getExam(id);
  if (!exam) return fail('Exam not found.', 404);
  return ok({ exam });
}

export async function PATCH(req: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  try {
    const body = await readJson<{
      title?: string;
      kind?: ExamKind;
      category?: string;
      term?: string;
      year?: string;
      weight?: number;
      durationMinutes?: number;
      instructions?: string;
    }>(req);
    await updateExamMeta(id, {
      title: body.title,
      kind: body.kind === 'finals' || body.kind === 'year' ? body.kind : undefined,
      category: body.category,
      term: body.term,
      year: body.year,
      weight: body.weight !== undefined ? Number(body.weight) : undefined,
      durationMinutes: body.durationMinutes !== undefined ? Number(body.durationMinutes) : undefined,
      instructions: body.instructions,
    });
    return ok({ ok: true });
  } catch (e) {
    return fail(e instanceof Error ? e.message : 'Could not update the exam.');
  }
}

export async function DELETE(_req: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  try {
    await deleteExam(id);
    return ok({ ok: true });
  } catch (e) {
    return fail(e instanceof Error ? e.message : 'Could not delete the exam.');
  }
}
