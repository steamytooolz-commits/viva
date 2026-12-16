import { errorMessage, fail, ok, readJson } from '@/lib/api';
import { runModeration } from '@/lib/moderation';

export const maxDuration = 240;

export async function POST(req: Request) {
  try {
    const body = await readJson<{ examId?: string; sittingId?: string | null; focusQuestionId?: string | null; sampleSize?: number }>(req);
    const examId = String(body.examId ?? '');
    if (!examId) return fail('Pick an exam to moderate.');
    const result = await runModeration(examId, {
      sittingId: body.sittingId || null,
      focusQuestionId: body.focusQuestionId || null,
      sampleSize: body.sampleSize ? Number(body.sampleSize) : undefined,
    });
    return ok(result);
  } catch (e) {
    return fail(errorMessage(e), 400);
  }
}
