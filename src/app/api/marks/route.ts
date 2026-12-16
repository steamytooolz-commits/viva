import { fail, ok, readJson } from '@/lib/api';
import { db } from '@/lib/db';
import { setMark } from '@/lib/store';

/** Save one mark (partial marks allowed). Score is clamped to 0..marks available. */
export async function POST(req: Request) {
  try {
    const body = await readJson<{ attemptId?: string; questionId?: string; score?: number | string | null; comment?: string; marker?: string }>(req);
    const attemptId = String(body.attemptId ?? '');
    const questionId = String(body.questionId ?? '');
    if (!attemptId || !questionId) return fail('Missing attempt or question.');
    const d = await db();
    const q = await d.get<{ marks: number }>(`SELECT marks FROM questions WHERE id = ?`, [questionId]);
    if (!q) return fail('Question not found.', 404);
    let score: number | null = null;
    if (body.score !== null && body.score !== undefined && String(body.score).trim() !== '') {
      const raw = Number(body.score);
      if (!Number.isFinite(raw)) return fail('Enter a number for the mark.');
      score = Math.round(Math.min(q.marks, Math.max(0, raw)) * 100) / 100;
    }
    const marker = String(body.marker ?? '').trim() || 'Owner';
    await setMark({ attemptId, questionId, score, comment: body.comment !== undefined ? String(body.comment) : undefined, marker });
    return ok({ ok: true, score });
  } catch (e) {
    return fail(e instanceof Error ? e.message : 'Could not save the mark.');
  }
}
