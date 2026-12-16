import { fail, ok, readJson } from '@/lib/api';
import { createSitting, getExam, listCandidates } from '@/lib/store';

type Ctx = { params: Promise<{ id: string }> };

export async function POST(req: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  try {
    const body = await readJson<{ candidateIds?: string[]; label?: string }>(req);
    const exam = await getExam(id);
    if (!exam) return fail('Exam not found.', 404);
    const valid = new Set((await listCandidates()).map((c) => c.id));
    const ids = [...new Set((body.candidateIds ?? []).filter((c) => valid.has(c)))];
    if (ids.length === 0) return fail('Pick at least one candidate.');
    const label =
      (body.label ?? '').trim() ||
      `Sitting — ${new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}`;
    const sittingId = await createSitting(id, ids, label);
    return ok({ sittingId });
  } catch (e) {
    return fail(e instanceof Error ? e.message : 'Could not start the sitting.');
  }
}
