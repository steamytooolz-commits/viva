// Resolves which model + endpoint each AI role should use.

import type { AiConfig } from './ai';
import { getRawSettings, type RawSettings } from './store';

export type AiRole = 'first' | 'parse' | 'chief' | 'report';

export type AiContext = { ok: true; config: AiConfig; model: string } | { ok: false; error: string };

export function resolveModel(settings: RawSettings, role: AiRole): string {
  const ids = settings.models.map((m) => m.modelId).filter(Boolean);
  const first = ids[0] ?? '';
  switch (role) {
    case 'parse':
      return settings.parserModel || first;
    case 'chief':
      return settings.chiefModel || first;
    case 'report':
      return settings.reportModel || settings.chiefModel || first;
    default:
      return first;
  }
}

export async function getAiContext(role: AiRole, modelOverride?: string): Promise<AiContext> {
  const settings = await getRawSettings();
  const model = (modelOverride || resolveModel(settings, role)).trim();
  if (!settings.apiKey) {
    return { ok: false, error: 'No API key is set. Open Settings and add your OpenAI-compatible API key.' };
  }
  if (!model) {
    return { ok: false, error: 'No AI model is configured. Open Settings and add at least one model.' };
  }
  return { ok: true, config: { baseUrl: settings.apiBaseUrl, apiKey: settings.apiKey, model }, model };
}

export function roleModelLabel(role: AiRole, settings: RawSettings): string {
  return resolveModel(settings, role) || 'not set';
}
