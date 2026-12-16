// Chief AI Examiner: runs moderation and applies the owner's decisions.

import { db, iso, newId } from './db';
import { AiError, chat, parseJsonLoose } from './ai';
import { getAiContext } from './ai-config';
import { attemptResultsForExam, latestPerCandidate } from './analytics';
import { clampSuggestedScore, effectiveMark } from './grading';
import { buildModerationMessages, type ModerationPromptCandidate } from './prompts';
import {
  createModerationReport,
  getAnswers,
  getMarksForAttempt,
  getModerationReport,
  getPaper,
  getRawSettings,
  logAudit,
  mapMark,
} from './store';
import { QUESTION_TYPE_LABELS, isQuestionType } from './types';
import type { ModerationItemType, PaperReview } from './types';

const ITEM_TYPES: ModerationItemType[] = ['over_mark', 'under_mark', 'consistency', 'fairness', 'difficulty', 'evidence'];

interface SampleEntry {
  attemptId: string;
  candidateName: string;
  modelId: string;
  questionId: string;
  questionNumber: string;
  marksAvailable: number;
  questionType: string;
  memo: string;
  answerText: string;
  ownerScore: number | null;
  ownerComment: string;
}

/** Pick a balanced sample across candidates and questions. */
export function selectSample<T extends { candidateName: string; questionNumber: string }>(items: T[], size: number): T[] {
  if (size <= 0 || items.length <= size) return items;
  const byCandidate = new Map<string, T[]>();
  for (const it of items) {
    const list = byCandidate.get(it.candidateName);
    if (list) list.push(it);
    else byCandidate.set(it.candidateName, [it]);
  }
  // Spread each candidate's items across different questions first.
  const queues = [...byCandidate.values()].map((list) => {
    const byQ = new Map<string, T[]>();
    for (const it of list) {
      const l = byQ.get(it.questionNumber);
      if (l) l.push(it);
      else byQ.set(it.questionNumber, [it]);
    }
    const interleaved: T[] = [];
    const groups = [...byQ.values()];
    let more = true;
    for (let i = 0; more; i++) {
      more = false;
      for (const g of groups) {
        if (i < g.length) {
          interleaved.push(g[i]);
          more = true;
        }
      }
    }
    return interleaved;
  });
  const out: T[] = [];
  let more = true;
  for (let i = 0; more && out.length < size; i++) {
    more = false;
    for (const q of queues) {
      if (i < q.length && out.length < size) {
        out.push(q[i]);
        more = true;
      }
    }
  }
  return out;
}

export async function runModeration(
  examId: string,
  opts: { sittingId?: string | null; focusQuestionId?: string | null; sampleSize?: number } = {},
  actor = 'Owner',
): Promise<{ reportId: string }> {
  const ai = await getAiContext('chief');
  if (!ai.ok) throw new AiError(ai.error, { code: 'no_key' });

  const paper = await getPaper(examId);
  const data = await attemptResultsForExam(examId, { sittingId: opts.sittingId ?? undefined });
  if (!paper || !data) throw new Error('Exam not found.');
  const settings = await getRawSettings();
  const qMap = new Map(paper.questions.map((q) => [q.id, q]));

  // Latest active attempt per candidate; only marked answers are moderated.
  const latest = latestPerCandidate(data.results).filter((r) => r.answered > 0);
  const all: SampleEntry[] = [];
  for (const r of latest) {
    const answers = await getAnswers(r.attempt.id);
    const ansByQ = new Map(answers.filter((a) => a.status === 'answered' && a.text.trim()).map((a) => [a.questionId, a]));
    const marksByQ = new Map<string, ReturnType<typeof mapMark>[]>();
    for (const m of r.score ? await getMarksForAttempt(r.attempt.id) : []) {
      const list = marksByQ.get(m.questionId);
      if (list) list.push(m);
      else marksByQ.set(m.questionId, [m]);
    }
    for (const q of paper.questions) {
      const ans = ansByQ.get(q.id);
      if (!ans) continue;
      const eff = effectiveMark(marksByQ.get(q.id) ?? [], settings.ownerName);
      if (!eff || eff.score === null) continue;
      all.push({
        attemptId: r.attempt.id,
        candidateName: r.candidate.name,
        modelId: r.candidate.modelId,
        questionId: q.id,
        questionNumber: q.number,
        marksAvailable: q.marks,
        questionType: QUESTION_TYPE_LABELS[q.type],
        memo: q.memo,
        answerText: ans.text,
        ownerScore: eff.score,
        ownerComment: eff.comment,
      });
    }
  }
  if (all.length === 0) {
    throw new Error('There are no marked answers to moderate yet. Mark some answers first.');
  }

  const focus = opts.focusQuestionId && qMap.has(opts.focusQuestionId) ? opts.focusQuestionId : null;
  const pool = focus ? all.filter((e) => e.questionId === focus) : all;
  if (pool.length === 0) throw new Error('That question has no marked answers yet.');
  const sampleSize = focus ? pool.length : Math.max(1, Math.min(24, Math.round(opts.sampleSize || 12)));
  const sample = selectSample(pool, sampleSize);

  // Group the sample by candidate for the prompt.
  const grouped = new Map<string, ModerationPromptCandidate>();
  for (const e of sample) {
    let c = grouped.get(e.attemptId);
    if (!c) {
      c = { attemptId: e.attemptId, candidateName: e.candidateName, modelId: e.modelId, answers: [] };
      grouped.set(e.attemptId, c);
    }
    c.answers.push({
      questionId: e.questionId,
      questionNumber: e.questionNumber,
      marksAvailable: e.marksAvailable,
      questionType: e.questionType,
      memo: e.memo,
      answerText: e.answerText,
      ownerScore: e.ownerScore,
      ownerComment: e.ownerComment,
    });
  }

  const messages = buildModerationMessages({
    examTitle: paper.exam.title,
    subjectName: paper.subject.name,
    kind: paper.exam.kind,
    totalMarks: paper.exam.totalMarks,
    durationMinutes: paper.exam.durationMinutes,
    questions: paper.questions.map((q) => ({ id: q.id, number: q.number, type: q.type, marks: q.marks, text: q.text, context: q.context, memo: q.memo })),
    candidates: [...grouped.values()],
    focusQuestionId: focus ?? undefined,
    candidateCount: grouped.size,
  });

  const res = await chat({
    ...ai.config,
    messages,
    temperature: 0.2,
    maxTokens: 4500,
    timeoutMs: 180000,
    retries: 1,
  });

  const parsed = parseJsonLoose<{
    summary?: unknown;
    general_comments?: unknown;
    paper_review?: { difficulty?: unknown; fairness?: unknown; comments?: unknown };
    items?: unknown;
  }>(res.text);
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('The Chief Examiner reply could not be read. Try again, or use a stronger model in Settings.');
  }

  const sampleKeys = new Set(sample.map((e) => `${e.attemptId}|${e.questionId}`));
  const sampleByKey = new Map(sample.map((e) => [`${e.attemptId}|${e.questionId}`, e]));
  const rawItems = Array.isArray(parsed.items) ? parsed.items : [];
  const items: Parameters<typeof createModerationReport>[0]['items'] = [];
  const seen = new Set<string>();
  for (const raw of rawItems) {
    if (!raw || typeof raw !== 'object') continue;
    const r = raw as Record<string, unknown>;
    const attemptId = typeof r.attempt_id === 'string' ? r.attempt_id : '';
    const questionId = typeof r.question_id === 'string' ? r.question_id : '';
    const type = ITEM_TYPES.includes(r.type as ModerationItemType) ? (r.type as ModerationItemType) : 'evidence';
    const evidence = String(r.evidence ?? '').trim().slice(0, 1200);
    const reason = String(r.reason ?? '').trim().slice(0, 1200);
    const severity = r.severity === 'high' || r.severity === 'low' ? r.severity : 'medium';
    if (!evidence && !reason) continue;
    const key = `${attemptId}|${questionId}|${type}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const entry = sampleKeys.has(`${attemptId}|${questionId}`) ? sampleByKey.get(`${attemptId}|${questionId}`)! : undefined;
    if (entry) {
      const suggestedRaw = typeof r.suggested_score === 'number' ? r.suggested_score : typeof r.suggested_score === 'string' && r.suggested_score.trim() !== '' ? Number(r.suggested_score) : null;
      const suggested = suggestedRaw !== null && Number.isFinite(suggestedRaw) ? clampSuggestedScore(suggestedRaw, entry.marksAvailable) : null;
      items.push({
        attemptId: entry.attemptId,
        questionId: entry.questionId,
        candidateName: entry.candidateName,
        questionNumber: entry.questionNumber,
        type,
        currentScore: entry.ownerScore,
        suggestedScore: suggested,
        evidence,
        reason,
        severity,
      });
    } else if (!attemptId && !questionId && (type === 'fairness' || type === 'difficulty' || type === 'evidence')) {
      // Paper-level finding without a specific answer.
      items.push({
        attemptId: null,
        questionId: null,
        candidateName: 'Whole paper',
        questionNumber: '—',
        type,
        currentScore: null,
        suggestedScore: null,
        evidence,
        reason,
        severity,
      });
    }
  }

  const pr = parsed.paper_review ?? {};
  const paperReview: PaperReview = {
    difficulty: String(pr.difficulty ?? '').trim(),
    fairness: String(pr.fairness ?? '').trim(),
    comments: String(pr.comments ?? '').trim(),
  };
  const sampleMeta = sample.map((e) => ({ attemptId: e.attemptId, candidateName: e.candidateName, questionId: e.questionId, questionNumber: e.questionNumber }));
  const titles = focus
    ? `${paper.exam.title} — consistency check on Q${qMap.get(focus)?.number}`
    : `${paper.exam.title} — moderation`;

  const reportId = await createModerationReport(
    {
      examId,
      sittingId: opts.sittingId ?? null,
      title: titles,
      model: res.model,
      summary: String(parsed.summary ?? '').trim() || `Checked ${sample.length} marked answers across ${grouped.size} candidates. ${items.length} finding(s).`,
      generalComments: String(parsed.general_comments ?? '').trim(),
      paperReview,
      sample: sampleMeta,
      items,
      tokensIn: res.tokensIn,
      tokensOut: res.tokensOut,
    },
    actor,
  );
  return { reportId };
}

export interface DecisionResult {
  ok: true;
  applied: boolean;
  status: 'accepted' | 'rejected';
  from?: number | null;
  to?: number | null;
}

/** Accept or reject one moderation recommendation. Marks only change on "accept". */
export async function decideModerationItem(itemId: string, action: 'accept' | 'reject', actor = 'Owner'): Promise<DecisionResult> {
  const d = await db();
  const item = await d.get<Record<string, unknown>>(`SELECT * FROM moderation_items WHERE id = ?`, [itemId]);
  if (!item) throw new Error('Recommendation not found.');
  if (String(item.status) !== 'pending') throw new Error('This recommendation was already decided.');
  const reportId = String(item.report_id);
  const report = await getModerationReport(reportId);
  const now = iso();
  const attemptId = item.attempt_id ? String(item.attempt_id) : null;
  const questionId = item.question_id ? String(item.question_id) : null;
  const type = String(item.type);
  const suggested = item.suggested_score === null || item.suggested_score === undefined ? null : Number(item.suggested_score);

  if (action === 'reject') {
    await d.run(`UPDATE moderation_items SET status = 'rejected', decided_at = ?, decided_by = ? WHERE id = ?`, [now, actor, itemId]);
    await logAudit(actor, 'moderation_rejected', 'moderation_item', itemId, {
      reportId,
      attemptId,
      questionId,
      candidate: String(item.candidate_name ?? ''),
      questionNumber: String(item.question_number ?? ''),
      suggested,
      reason: String(item.reason ?? ''),
    });
    return { ok: true, applied: false, status: 'rejected' };
  }

  let applied = false;
  let from: number | null = null;
  let to: number | null = null;
  if (attemptId && questionId && suggested !== null) {
    const q = await d.get<Record<string, unknown>>(`SELECT * FROM questions WHERE id = ?`, [questionId]);
    const attempt = await d.get<Record<string, unknown>>(`SELECT * FROM attempts WHERE id = ?`, [attemptId]);
    if (q && attempt && String(attempt.exam_id) === String(report?.examId ?? '')) {
      const settings = await getRawSettings();
      const marks = (await getMarksForAttempt(attemptId)).filter((m) => m.questionId === questionId);
      const eff = effectiveMark(marks, settings.ownerName);
      const marker = eff?.marker ?? settings.ownerName;
      const newScore = clampSuggestedScore(suggested, Number(q.marks));
      from = eff?.score ?? null;
      to = newScore;
      const note = `[Moderation: ${type.replace('_', '-')} ${from ?? '–'} → ${newScore}]`;
      if (eff) {
        const comment = eff.comment ? `${eff.comment} ${note}` : note;
        await d.run(
          `UPDATE marks SET original_score = COALESCE(original_score, score), score = ?, moderated = 1, comment = ?, updated_at = ? WHERE id = ?`,
          [newScore, comment, now, eff.id],
        );
      } else {
        await d.run(
          `INSERT INTO marks (id, attempt_id, question_id, marker, score, original_score, moderated, comment, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`,
          [newId('mrk'), attemptId, questionId, marker, newScore, from, note, now, now],
        );
      }
      applied = true;
    }
  }
  await d.run(`UPDATE moderation_items SET status = 'accepted', decided_at = ?, decided_by = ? WHERE id = ?`, [now, actor, itemId]);
  await logAudit(actor, 'moderation_accepted', 'moderation_item', itemId, {
    reportId,
    attemptId,
    questionId,
    candidate: String(item.candidate_name ?? ''),
    questionNumber: String(item.question_number ?? ''),
    type,
    from,
    to,
    applied,
    reason: String(item.reason ?? ''),
  });
  return { ok: true, applied, status: 'accepted', from, to };
}

export { isQuestionType };
