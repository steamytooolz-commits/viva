import { errorMessage, fail, ok, readJson } from '@/lib/api';
import { publishFinalGrades } from '@/lib/analytics';

/** Compute and publish final grades for a subject and year (keeps year mark and finals separate). */
export async function POST(req: Request) {
  try {
    const body = await readJson<{ subjectId?: string; year?: string }>(req);
    const subjectId = String(body.subjectId ?? '');
    const year = String(body.year ?? '').trim();
    if (!subjectId || !year) return fail('Pick a subject and a year.');
    const rows = await publishFinalGrades(subjectId, year);
    return ok({ ok: true, count: rows.length });
  } catch (e) {
    return fail(errorMessage(e), 400);
  }
}
