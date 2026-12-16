import { fail, ok, readJson } from '@/lib/api';
import { addAttempt, getSittingLive } from '@/lib/store';

type Ctx = { params: Promise<{ id: string }> };

/** Re-run a candidate on the same paper: adds a new attempt to the sitting. */
export async function POST(req: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  try {
    const body = await readJson<{ candidateId?: string }>(req);
    const candidateId = String(body.candidateId ?? '');
    if (!candidateId) return fail('Pick a candidate to re-run.');
    const live = await getSittingLive(id);
    if (!live) return fail('Sitting not found.', 404);
    if (!live.attempts.some((a) => a.candidate.id === candidateId)) {
      return fail('That candidate is not part of this sitting.');
    }
    const attemptId = await addAttempt(id, candidateId);
    return ok({ attemptId });
  } catch (e) {
    return fail(e instanceof Error ? e.message : 'Could not create a new attempt.');
  }
}
