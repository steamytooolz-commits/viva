import { errorMessage, fail, ok, readJson } from '@/lib/api';
import { updateSubject } from '@/lib/store';

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  try {
    const body = await readJson<{ name?: string; code?: string; yearLabel?: string; yearWeight?: number; finalWeight?: number }>(req);
    const yw = body.yearWeight !== undefined ? Number(body.yearWeight) : undefined;
    const fw = body.finalWeight !== undefined ? Number(body.finalWeight) : undefined;
    if (yw !== undefined && (!Number.isFinite(yw) || yw < 0)) return fail('Year weight must be zero or more.');
    if (fw !== undefined && (!Number.isFinite(fw) || fw < 0)) return fail('Finals weight must be zero or more.');
    await updateSubject(id, { name: body.name, code: body.code, yearLabel: body.yearLabel, yearWeight: yw, finalWeight: fw });
    return ok({ ok: true });
  } catch (e) {
    return fail(errorMessage(e), 400);
  }
}
