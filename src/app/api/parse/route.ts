import { chat, parseJsonLoose } from '@/lib/ai';
import { getAiContext } from '@/lib/ai-config';
import { errorMessage, fail, ok, readJson } from '@/lib/api';
import { normalizeParsedExam, parseExamText } from '@/lib/parser';
import { buildParserMessages } from '@/lib/prompts';

export const maxDuration = 120;

export async function POST(req: Request) {
  const body = await readJson<{ text?: string; useAI?: boolean }>(req);
  const text = (body.text ?? '').trim();
  if (text.length < 5) return fail('Paste the exam text first.');
  const plain = parseExamText(text);

  if (body.useAI === false) {
    return ok({ exam: plain, usedAI: false, warning: null });
  }
  const ai = await getAiContext('parse');
  if (!ai.ok) {
    return ok({ exam: plain, usedAI: false, warning: `${ai.error} The plain parser was used.` });
  }
  try {
    const res = await chat({
      ...ai.config,
      messages: buildParserMessages(text),
      temperature: 0,
      maxTokens: 6000,
      timeoutMs: 100000,
      retries: 1,
    });
    const normalized = normalizeParsedExam(parseJsonLoose(res.text));
    if (!normalized) {
      return ok({
        exam: plain,
        usedAI: false,
        warning: 'The AI reply could not be read as an exam. The plain parser was used instead.',
      });
    }
    if ((!normalized.title || normalized.title === 'Untitled paper') && plain.title !== 'Untitled paper') {
      normalized.title = plain.title;
    }
    if (normalized.instructions === 'Answer ALL questions.' && plain.instructions) {
      normalized.instructions = plain.instructions;
    }
    return ok({ exam: normalized, usedAI: true, model: res.model, warning: null });
  } catch (e) {
    return ok({
      exam: plain,
      usedAI: false,
      warning: `AI parsing failed (${errorMessage(e)}). The plain parser was used instead.`,
    });
  }
}
