import { errorMessage, fail, ok, readJson } from '@/lib/api';
import { decideModerationItem } from '@/lib/moderation';
import { getRawSettings } from '@/lib/store';

type Ctx = { params: Promise<{ id: string; itemId: string }> };

export async function POST(req: Request, ctx: Ctx) {
  const { id, itemId } = await ctx.params;
  try {
    const body = await readJson<{ action?: string }>(req);
    const action = body.action === 'accept' ? 'accept' : body.action === 'reject' ? 'reject' : null;
    if (!action) return fail('Action must be accept or reject.');
    const settings = await getRawSettings();
    const result = await decideModerationItem(itemId, action, settings.ownerName);
    return ok(result);
  } catch (e) {
    return fail(errorMessage(e), 400);
  }
}
