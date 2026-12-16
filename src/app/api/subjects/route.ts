import { errorMessage, fail, ok, readJson } from '@/lib/api';
import { createSubject } from '@/lib/store';

export async function POST(req: Request) {
  try {
    const body = await readJson<{ name?: string; code?: string; yearLabel?: string; yearWeight?: number; finalWeight?: number }>(req);
    const name = String(body.name ?? '').trim();
    if (!name) return fail('Give the subject a name.');
    const yearWeight = body.yearWeight !== undefined ? Number(body.yearWeight) : 40;
    const finalWeight = body.finalWeight !== undefined ? Number(body.finalWeight) : 60;
    if (!Number.isFinite(yearWeight) || !Number.isFinite(finalWeight) || yearWeight < 0 || finalWeight < 0 || yearWeight + finalWeight <= 0) {
      return fail('Weights must be zero or more, and must add up to more than zero.');
    }
    const subject = await createSubject({ name, code: body.code, yearLabel: body.yearLabel, yearWeight, finalWeight });
    return ok({ subject });
  } catch (e) {
    return fail(errorMessage(e), 400);
  }
}
