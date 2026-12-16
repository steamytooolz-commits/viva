import { testConnection } from '@/lib/ai';
import { resolveModel } from '@/lib/ai-config';
import { errorMessage, fail, ok, readJson } from '@/lib/api';
import { getPublicSettings, getRawSettings, saveSettings, type RawSettings } from '@/lib/store';
import type { ModelEntry } from '@/lib/types';

export const dynamic = 'force-dynamic';

export async function GET() {
  return ok(await getPublicSettings());
}

export async function PUT(req: Request) {
  try {
    const body = await readJson<{
      apiBaseUrl?: string;
      apiKey?: string;
      clearKey?: boolean;
      models?: ModelEntry[];
      chiefModel?: string;
      parserModel?: string;
      reportModel?: string;
      schoolName?: string;
      yearLabel?: string;
      ownerName?: string;
    }>(req);
    const raw = await getRawSettings();
    const patch: Partial<RawSettings> & { clearKey?: boolean } = {};
    if (body.apiBaseUrl !== undefined) patch.apiBaseUrl = String(body.apiBaseUrl);
    if (body.clearKey) patch.clearKey = true;
    else if (typeof body.apiKey === 'string' && body.apiKey.trim() !== '') patch.apiKey = body.apiKey;
    if (body.models !== undefined && Array.isArray(body.models)) patch.models = body.models;
    if (body.chiefModel !== undefined) patch.chiefModel = String(body.chiefModel);
    if (body.parserModel !== undefined) patch.parserModel = String(body.parserModel);
    if (body.reportModel !== undefined) patch.reportModel = String(body.reportModel);
    if (body.schoolName !== undefined) patch.schoolName = String(body.schoolName);
    if (body.yearLabel !== undefined) patch.yearLabel = String(body.yearLabel);
    if (body.ownerName !== undefined) patch.ownerName = String(body.ownerName);
    await saveSettings(patch, raw.ownerName || 'Owner');
    return ok(await getPublicSettings());
  } catch (e) {
    return fail(errorMessage(e), 400);
  }
}

/** Test the connection with the values in the form (falls back to saved values). */
export async function POST(req: Request) {
  try {
    const body = await readJson<{ action?: string; apiBaseUrl?: string; apiKey?: string; model?: string }>(req);
    const raw = await getRawSettings();
    const baseUrl = (body.apiBaseUrl ?? '').trim() || raw.apiBaseUrl;
    const apiKey = (body.apiKey ?? '').trim() || raw.apiKey;
    const model = (body.model ?? '').trim() || resolveModel(raw, 'first');
    const result = await testConnection(baseUrl, apiKey, model);
    return ok(result);
  } catch (e) {
    return fail(errorMessage(e), 400);
  }
}
