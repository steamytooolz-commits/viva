import { fail, ok } from '@/lib/api';
import { getSittingLive } from '@/lib/store';

export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  const live = await getSittingLive(id);
  if (!live) return fail('Sitting not found.', 404);
  return ok(live);
}
