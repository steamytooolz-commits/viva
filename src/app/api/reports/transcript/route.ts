import { chat, parseJsonLoose } from '@/lib/ai';
import { getAiContext } from '@/lib/ai-config';
import { errorMessage, fail, ok, readJson } from '@/lib/api';
import { buildTranscriptSnapshot } from '@/lib/analytics';
import { fallbackNarrative, normalizeNarrative } from '@/lib/narrative';
import { buildNarrativeMessages } from '@/lib/prompts';
import { createReportCard, getCandidate, getRawSettings } from '@/lib/store';
import type { TranscriptNarrative } from '@/lib/types';

export const maxDuration = 150;

export async function POST(req: Request) {
  try {
    const body = await readJson<{ candidateId?: string; year?: string }>(req);
    const candidateId = String(body.candidateId ?? '');
    const candidate = await getCandidate(candidateId);
    if (!candidate) return fail('Candidate not found.', 404);
    const settings = await getRawSettings();
    const year = String(body.year ?? '').trim() || settings.yearLabel;

    const snapshot = await buildTranscriptSnapshot(candidateId, year);
    if (!snapshot) return fail('Candidate not found.', 404);

    let narrative: TranscriptNarrative | null = null;
    let usedAI = false;
    let warning: string | null = null;
    let source: 'ai' | 'computed' = 'computed';
    let generatedBy = 'Auto-generated narrative (no AI model)';

    const ai = await getAiContext('report');
    if (ai.ok) {
      try {
        const res = await chat({
          ...ai.config,
          messages: buildNarrativeMessages(snapshot),
          temperature: 0.4,
          maxTokens: 1600,
          timeoutMs: 90000,
          retries: 1,
        });
        const n = normalizeNarrative(parseJsonLoose(res.text));
        if (n) {
          narrative = n;
          usedAI = true;
          source = 'ai';
          generatedBy = `Chief AI Examiner (${res.model})`;
        } else {
          warning = 'The AI reply could not be read. A computed narrative was used instead.';
        }
      } catch (e) {
        warning = `AI narrative failed: ${errorMessage(e)} A computed narrative was used instead.`;
      }
    } else {
      warning = `${ai.error} A computed narrative was used instead.`;
    }
    if (!narrative) narrative = fallbackNarrative(snapshot);

    snapshot.narrative = narrative;
    snapshot.generatedBy = generatedBy;
    snapshot.source = source;

    const reportId = await createReportCard({
      candidateId,
      year,
      title: `Year ${year} Transcript — ${candidate.name}`,
      snapshot,
      narrative: JSON.stringify(narrative),
      achievement: snapshot.overall.achievement,
      generatedBy,
    });
    return ok({ reportId, usedAI, warning });
  } catch (e) {
    return fail(errorMessage(e), 400);
  }
}
