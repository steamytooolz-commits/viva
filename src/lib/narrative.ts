// Deterministic report narrative, used when no AI model is available.
// The AI version (Chief Examiner) replaces this when an API key is set.

import type { TranscriptNarrative, TranscriptSnapshot } from './types';

export function fallbackNarrative(snapshot: TranscriptSnapshot): TranscriptNarrative {
  const { candidate, year, rows, subjects, overall } = snapshot;
  const marked = rows.filter((r) => r.finalPercentage !== null);
  const strengths: string[] = [];
  const weaknesses: string[] = [];

  const best = [...marked].sort((a, b) => (b.finalPercentage ?? 0) - (a.finalPercentage ?? 0))[0];
  const worst = [...marked].sort((a, b) => (a.finalPercentage ?? 0) - (b.finalPercentage ?? 0))[0];

  if (best && best.finalPercentage !== null) {
    strengths.push(`Best result: ${best.finalPercentage}% in ${best.examTitle} (${best.kind === 'finals' ? 'finals' : 'year mark'}).`);
  }
  if (overall.average !== null && overall.average >= 70) {
    strengths.push(`Mean of ${overall.average}% across ${marked.length} marked assessment${marked.length === 1 ? '' : 's'} shows a consistently strong standard.`);
  }
  if (best?.comment) {
    const first = best.comment.split(' | ').find((c) => c.trim());
    if (first) strengths.push(`Examiner comment: ${first}`);
  }
  if (strengths.length === 0 && marked.length > 0) {
    strengths.push(`Completed ${marked.length} marked assessment${marked.length === 1 ? '' : 's'} in ${year}.`);
  }
  if (strengths.length === 0) strengths.push('No marked assessments are available for this year yet.');

  const absent = rows.filter((r) => !r.taken);
  if (absent.length > 0) {
    weaknesses.push(`Absent for ${absent.length} assessment${absent.length === 1 ? '' : 's'}: ${absent.map((a) => a.examTitle).join('; ')}.`);
  }
  const pending = rows.filter((r) => r.taken && r.finalPercentage === null);
  if (pending.length > 0) {
    weaknesses.push(`Marking is still in progress for ${pending.map((p) => p.examTitle).join('; ')}.`);
  }
  if (worst && worst.finalPercentage !== null && marked.length > 1 && worst.finalPercentage < 65) {
    weaknesses.push(`Weakest result: ${worst.finalPercentage}% in ${worst.examTitle}. Focus revision on this topic.`);
  }
  for (const s of subjects) {
    if (s.finalGrade !== null && s.finalGrade < 55) {
      weaknesses.push(`${s.subjectName}: final grade ${s.finalGrade}% is below the expected standard. A structured revision plan is needed.`);
    }
  }
  if (weaknesses.length === 0) {
    weaknesses.push('No clear weakness in the marked assessments so far. Keep practising extended answers and data-response questions.');
  }

  const subjectLine = subjects
    .map((s) => {
      const parts: string[] = [];
      parts.push(`year mark ${s.yearMark ?? 'n/a'}%`);
      parts.push(`finals ${s.finalsMark ?? 'n/a'}%`);
      if (s.finalGrade !== null) parts.push(`final grade ${s.finalGrade}% (${s.yearWeight}% year, ${s.finalWeight}% finals)`);
      return `${s.subjectName}: ${parts.join(', ')}`;
    })
    .join('; ');

  const overallText =
    marked.length === 0
      ? `${candidate.name} has no marked assessments for ${year} yet. An achievement level will be issued when marking is complete.`
      : `${candidate.name} sat ${overall.taken} of ${overall.assessments} assessments in ${year} and achieved a mean of ${overall.average}% across marked papers. ${subjectLine ? `${subjectLine}. ` : ''}Achievement level: ${overall.achievement}. ${overall.average !== null && overall.average >= 70 ? 'This is a strong year overall; the target is to keep this standard in every paper and to tighten evaluation in extended answers.' : 'The target for next year is to close the gap in the weakest paper through regular practice and careful reading of mark schemes.'}`;

  return { strengths: strengths.slice(0, 4), weaknesses: weaknesses.slice(0, 3), overall: overallText };
}

/** Accept loosely shaped AI narrative JSON; returns null if unusable. */
export function normalizeNarrative(input: unknown): TranscriptNarrative | null {
  if (!input || typeof input !== 'object') return null;
  const r = input as Record<string, unknown>;
  const arr = (v: unknown): string[] =>
    Array.isArray(v) ? v.map((x) => String(x ?? '').trim()).filter(Boolean) : typeof v === 'string' ? v.split(/\n+/).map((x) => x.replace(/^[-•*]\s*/, '').trim()).filter(Boolean) : [];
  const strengths = arr(r.strengths);
  const weaknesses = arr(r.weaknesses ?? r.areas_for_improvement);
  const overall = typeof r.overall === 'string' ? r.overall.trim() : typeof r.overall_comment === 'string' ? r.overall_comment.trim() : '';
  if (strengths.length === 0 && weaknesses.length === 0 && !overall) return null;
  return {
    strengths: strengths.slice(0, 5),
    weaknesses: weaknesses.slice(0, 4),
    overall: overall || 'No overall comment was produced.',
  };
}
