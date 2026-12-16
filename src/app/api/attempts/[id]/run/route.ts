// Runs an attempt: asks each candidate model every unanswered question, streams
// the answer text to the browser as NDJSON, and saves each answer as it arrives.

import { AiError, streamChat } from '@/lib/ai';
import { getAiContext } from '@/lib/ai-config';
import { errorMessage, fail } from '@/lib/api';
import { iso } from '@/lib/db';
import { buildAnswerMessages } from '@/lib/prompts';
import {
  getAnswers,
  getAttempt,
  getCandidate,
  getPaper,
  getRawSettings,
  updateAttempt,
  upsertAnswer,
} from '@/lib/store';
import type { QuestionType } from '@/lib/types';

export const maxDuration = 600;

const running = new Set<string>();

function maxTokensFor(type: QuestionType, marks: number): number {
  switch (type) {
    case 'multiple_choice':
      return 40;
    case 'short_answer':
      return 400;
    case 'calculation':
      return 700;
    case 'table_completion':
      return 700;
    case 'data_response':
      return 1000;
    case 'long_answer':
      return 800;
    case 'essay':
      return Math.min(3000, 250 + Math.round(marks * 150));
    default:
      return 800;
  }
}

type Ctx = { params: Promise<{ id: string }> };

export async function POST(req: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  let mode: 'resume' | 'fresh' = 'resume';
  try {
    const body = (await req.json()) as { mode?: string };
    if (body?.mode === 'fresh') mode = 'fresh';
  } catch {
    // no body: resume by default
  }

  const attempt = await getAttempt(id);
  if (!attempt) return fail('Attempt not found.', 404);
  const paper = await getPaper(attempt.examId);
  const candidate = await getCandidate(attempt.candidateId);
  if (!paper || !candidate) return fail('Attempt data is incomplete.', 404);
  const ai = await getAiContext('first', candidate.modelId);
  if (!ai.ok) return fail(ai.error, 400);
  if (running.has(id)) return fail('This candidate is already answering. Wait for it to finish.', 409);
  running.add(id);

  const { baseUrl, apiKey, model } = ai.config;
  const settings = await getRawSettings();
  const questions = paper.questions;
  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let closed = false;
      const send = (obj: unknown) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(`${JSON.stringify(obj)}\n`));
        } catch {
          closed = true;
        }
      };
      try {
        await updateAttempt(attempt.id, {
          status: 'running',
          startedAt: attempt.startedAt ?? iso(),
          completedAt: null,
          error: '',
          modelUsed: model,
        });
        send({ type: 'attempt_start', attemptId: attempt.id, model });

        const existing = await getAnswers(attempt.id);
        const byQ = new Map(existing.map((a) => [a.questionId, a]));
        let tokensIn = 0;
        let tokensOut = 0;
        let timeMs = 0;

        for (const q of questions) {
          const prev = byQ.get(q.id);
          if (mode === 'resume' && prev && prev.status === 'answered' && prev.text.trim()) {
            tokensIn += prev.tokensIn;
            tokensOut += prev.tokensOut;
            timeMs += prev.timeMs;
            send({ type: 'question_skip', questionId: q.id, answer: prev });
            continue;
          }
          send({ type: 'question_start', questionId: q.id, number: q.number, marks: q.marks, qtype: q.type });
          await upsertAnswer(attempt.id, q.id, { status: 'thinking', text: '', modelUsed: model });
          const started = Date.now();
          let text = '';
          try {
            const messages = buildAnswerMessages({
              candidateName: candidate.name,
              subjectName: paper.subject.name,
              exam: { title: paper.exam.title, kind: paper.exam.kind, instructions: paper.exam.instructions },
              sectionTitle: paper.sections.find((s) => s.id === q.sectionId)?.title ?? '',
              question: q,
            });
            let gotDone = false;
            for await (const ev of streamChat({
              baseUrl,
              apiKey,
              model,
              messages,
              temperature: 0.4,
              maxTokens: maxTokensFor(q.type, q.marks),
              timeoutMs: 150000,
              retries: 1,
            })) {
              if (ev.type === 'delta') {
                text += ev.text;
                send({ type: 'delta', questionId: q.id, text: ev.text });
              } else {
                gotDone = true;
                text = ev.text || text;
                const elapsed = ev.timeMs || Date.now() - started;
                await upsertAnswer(attempt.id, q.id, {
                  status: 'answered',
                  text,
                  tokensIn: ev.tokensIn,
                  tokensOut: ev.tokensOut,
                  timeMs: elapsed,
                  modelUsed: ev.model || model,
                });
                tokensIn += ev.tokensIn;
                tokensOut += ev.tokensOut;
                timeMs += elapsed;
                send({
                  type: 'question_done',
                  questionId: q.id,
                  answer: { text, status: 'answered', tokensIn: ev.tokensIn, tokensOut: ev.tokensOut, timeMs: elapsed, modelUsed: ev.model || model, error: '' },
                });
              }
            }
            if (!gotDone) {
              const elapsed = Date.now() - started;
              await upsertAnswer(attempt.id, q.id, { status: 'failed', text, timeMs: elapsed, modelUsed: model, error: 'The model stopped before the answer was complete.' });
              send({ type: 'question_failed', questionId: q.id, error: 'The model stopped before the answer was complete.' });
            }
          } catch (e) {
            const message = e instanceof AiError || e instanceof Error ? errorMessage(e) : 'The AI call failed.';
            const elapsed = Date.now() - started;
            await upsertAnswer(attempt.id, q.id, {
              status: 'failed',
              text,
              timeMs: elapsed,
              modelUsed: model,
              error: message,
            });
            send({ type: 'question_failed', questionId: q.id, error: message });
          }
        }

        const finalAnswers = await getAnswers(attempt.id);
        const answered = finalAnswers.filter((a) => a.status === 'answered' && a.text.trim()).length;
        const failed = finalAnswers.filter((a) => a.status === 'failed').length;
        const status = answered === questions.length ? 'completed' : answered > 0 ? 'partial' : 'failed';
        await updateAttempt(attempt.id, {
          status,
          completedAt: iso(),
          tokensIn,
          tokensOut,
          timeMs,
          modelUsed: model,
          error: failed > 0 ? `${failed} question${failed === 1 ? '' : 's'} failed` : '',
        });
        send({ type: 'attempt_done', status, answered, failed, total: questions.length, tokensIn, tokensOut, timeMs });
      } catch (e) {
        send({ type: 'error', message: errorMessage(e) });
      } finally {
        running.delete(id);
        try {
          controller.close();
        } catch {
          // already closed
        }
      }
    },
  });

  return new Response(stream, {
    headers: {
      'content-type': 'application/x-ndjson; charset=utf-8',
      'cache-control': 'no-store, no-transform',
      'x-accel-buffering': 'no',
    },
  });
}
