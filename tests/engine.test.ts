import { describe, expect, it } from 'vitest';
import { chatCompletionsUrl, estimateTokens, modelsUrl, parseJsonLoose } from '@/lib/ai';
import { scoreAttempt } from '@/lib/analytics';
import { effectiveMark } from '@/lib/grading';
import { selectSample } from '@/lib/moderation';
import { fallbackNarrative, normalizeNarrative } from '@/lib/narrative';
import type { Mark, TranscriptSnapshot } from '@/lib/types';

const mk = (over: Partial<Mark>): Mark => ({
  id: 'm',
  attemptId: 'a1',
  questionId: 'q1',
  marker: 'Owner',
  score: 3,
  originalScore: null,
  moderated: false,
  comment: '',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  ...over,
});

describe('effectiveMark', () => {
  it('prefers the owner mark over other markers', () => {
    const marks = [mk({ marker: 'Second marker', score: 1, updatedAt: '2026-02-01T00:00:00.000Z' }), mk({ marker: 'Owner', score: 4 })];
    expect(effectiveMark(marks, 'Owner')?.score).toBe(4);
  });
  it('falls back to the most recent mark when the owner has not marked', () => {
    const marks = [
      mk({ id: 'old', marker: 'A', score: 2, updatedAt: '2026-01-01T00:00:00.000Z' }),
      mk({ id: 'new', marker: 'B', score: 5, updatedAt: '2026-03-01T00:00:00.000Z' }),
    ];
    expect(effectiveMark(marks, 'Owner')?.id).toBe('new');
  });
  it('returns null with no marks', () => {
    expect(effectiveMark([], 'Owner')).toBeNull();
  });
});

describe('scoreAttempt', () => {
  const questions = [
    { id: 'q1', marks: 4 },
    { id: 'q2', marks: 6 },
  ];

  it('sums the owner marks and reports completeness', () => {
    const s = scoreAttempt([mk({ questionId: 'q1', score: 3, comment: 'Good' }), mk({ questionId: 'q2', score: 5.5 })], questions, 'Owner');
    expect(s).toMatchObject({ finalScore: 8.5, rawScore: 8.5, total: 10, markedCount: 2, complete: true, moderated: false, comment: 'Good' });
  });

  it('keeps the original mark beside a moderated mark', () => {
    const s2 = scoreAttempt(
      [
        mk({ questionId: 'q1', score: 4, originalScore: 5, moderated: true, comment: 'Changed' }),
        mk({ questionId: 'q2', score: 5, comment: 'Fine' }),
      ],
      questions,
      'Owner',
    );
    expect(s2.finalScore).toBe(9);
    expect(s2.rawScore).toBe(10);
    expect(s2.moderated).toBe(true);
    expect(s2.complete).toBe(true);
    expect(s2.comment).toBe('Changed | Fine');
  });

  it('returns null scores when nothing is marked and flags partial marking', () => {
    const empty = scoreAttempt([], questions, 'Owner');
    expect(empty.finalScore).toBeNull();
    expect(empty.complete).toBe(false);
    expect(empty.markedCount).toBe(0);
    const partial = scoreAttempt([mk({ questionId: 'q1', score: 2 })], questions, 'Owner');
    expect(partial.complete).toBe(false);
    expect(partial.finalScore).toBe(2);
  });

  it('ignores marks with no score (cleared box) and clamps nothing silently', () => {
    const s = scoreAttempt([mk({ questionId: 'q1', score: null, comment: 'cleared' }), mk({ questionId: 'q2', score: 0 })], questions, 'Owner');
    expect(s.markedCount).toBe(1);
    expect(s.finalScore).toBe(0);
    expect(s.complete).toBe(false);
  });
});

describe('selectSample', () => {
  const items: { candidateName: string; questionNumber: string; key: string }[] = [];
  for (let c = 0; c < 4; c++) {
    for (let q = 1; q <= 5; q++) {
      items.push({ candidateName: `Cand ${c}`, questionNumber: String(q), key: `${c}-${q}` });
    }
  }

  it('returns everything when the sample is at least the pool size', () => {
    expect(selectSample(items, 100)).toHaveLength(20);
    expect(selectSample(items, 0)).toHaveLength(20);
  });

  it('takes an exact size, balanced across candidates', () => {
    const sample = selectSample(items, 8);
    expect(sample).toHaveLength(8);
    const perCandidate = new Map<string, number>();
    for (const s of sample) perCandidate.set(s.candidateName, (perCandidate.get(s.candidateName) ?? 0) + 1);
    expect([...perCandidate.values()]).toEqual([2, 2, 2, 2]);
    // each candidate's sampled answers come from different questions before one repeats
    for (const name of ['Cand 0', 'Cand 1', 'Cand 2', 'Cand 3']) {
      const qs = sample.filter((s) => s.candidateName === name).map((s) => s.questionNumber);
      expect(qs).toEqual(['1', '2']);
    }
  });

  it('has no duplicates', () => {
    const sample = selectSample(items, 13);
    expect(new Set(sample.map((s) => s.key)).size).toBe(13);
  });
});

describe('narrative fallback', () => {
  const snapshot: TranscriptSnapshot = {
    candidate: { id: 'c1', name: 'Nova Sonnet', provider: 'Anthropic', modelId: 'claude', initial: 'N' },
    year: '2026',
    school: 'Viva',
    generatedAt: '2026-06-22T10:00:00.000Z',
    rows: [
      {
        examId: 'e1', subjectId: 's1', subjectName: 'Biology', examTitle: 'Class Test 1', kind: 'year', category: 'Test', term: 'Term 1',
        date: '2026-03-12T08:00:00.000Z', taken: true, attempts: 1, rawScore: 15, rawTotal: 15, rawPercentage: 100, moderated: false,
        moderatedScore: null, moderatedPercentage: null, finalPercentage: 100, comment: 'Excellent work | Full marks', marker: 'Owner', timeMs: 0, tokensIn: 0, tokensOut: 0,
      },
      {
        examId: 'e2', subjectId: 's1', subjectName: 'Biology', examTitle: 'Final Exam', kind: 'finals', category: 'Final exam', term: 'Term 4',
        date: '2026-06-18T08:00:00.000Z', taken: true, attempts: 1, rawScore: 21, rawTotal: 35, rawPercentage: 60, moderated: false,
        moderatedScore: null, moderatedPercentage: null, finalPercentage: 60, comment: '', marker: 'Owner', timeMs: 0, tokensIn: 0, tokensOut: 0,
      },
      {
        examId: 'e3', subjectId: 's1', subjectName: 'Biology', examTitle: 'Assignment 2', kind: 'year', category: 'Assignment', term: 'Term 2',
        date: null, taken: false, attempts: 0, rawScore: null, rawTotal: 20, rawPercentage: null, moderated: false,
        moderatedScore: null, moderatedPercentage: null, finalPercentage: null, comment: '', marker: '', timeMs: 0, tokensIn: 0, tokensOut: 0,
      },
    ],
    subjects: [
      { subjectId: 's1', subjectName: 'Biology', subjectCode: 'BIO', yearMark: 100, finalsMark: 60, finalGrade: 76, yearWeight: 40, finalWeight: 60, achievement: 'Exceeding expectations', yearAssessments: 2, yearTaken: 1 },
    ],
    overall: { assessments: 3, taken: 2, average: 80, achievement: 'Exceeding expectations' },
    narrative: { strengths: [], weaknesses: [], overall: '' },
    generatedBy: '',
    source: 'computed',
  };

  it('builds a grounded narrative from the results', () => {
    const n = fallbackNarrative(snapshot);
    expect(n.strengths.length).toBeGreaterThan(0);
    expect(n.strengths[0]).toContain('100%');
    expect(n.strengths.join(' ')).toContain('Excellent work');
    expect(n.weaknesses.join(' ')).toMatch(/Absent for 1 assessment: Assignment 2/);
    expect(n.overall).toContain('Nova Sonnet');
    expect(n.overall).toContain('80%');
    expect(n.overall).toContain('Exceeding expectations');
    expect(n.overall).toContain('final grade 76%');
  });

  it('normalises loosely shaped AI narrative JSON', () => {
    const n = normalizeNarrative({ strengths: 'Clear writing\nGood calculations', areas_for_improvement: ['Show units'], overall_comment: 'Solid year.' });
    expect(n).toEqual({ strengths: ['Clear writing', 'Good calculations'], weaknesses: ['Show units'], overall: 'Solid year.' });
    expect(normalizeNarrative({})).toBeNull();
    expect(normalizeNarrative('nope')).toBeNull();
  });
});

describe('AI helpers', () => {
  it('builds chat and models URLs from any base URL', () => {
    expect(chatCompletionsUrl('https://api.openai.com/v1')).toBe('https://api.openai.com/v1/chat/completions');
    expect(chatCompletionsUrl('https://api.openai.com')).toBe('https://api.openai.com/v1/chat/completions');
    expect(chatCompletionsUrl('https://openrouter.ai/api/v1/')).toBe('https://openrouter.ai/api/v1/chat/completions');
    expect(chatCompletionsUrl('https://api.groq.com/openai/v1')).toBe('https://api.groq.com/openai/v1/chat/completions');
    expect(chatCompletionsUrl('https://generativelanguage.googleapis.com/v1beta/openai')).toBe('https://generativelanguage.googleapis.com/v1beta/openai/chat/completions');
    expect(chatCompletionsUrl('https://example.com/v1/chat/completions')).toBe('https://example.com/v1/chat/completions');
    expect(chatCompletionsUrl('')).toBe('https://api.openai.com/v1/chat/completions');
    expect(modelsUrl('https://api.openai.com/v1')).toBe('https://api.openai.com/v1/models');
  });

  it('parses JSON from prose and code fences', () => {
    expect(parseJsonLoose('```json\n{"a": 1,}\n```')).toEqual({ a: 1 });
    expect(parseJsonLoose('Here you go: {"items": [1, 2], "ok": true} thanks')).toEqual({ items: [1, 2], ok: true });
    expect(parseJsonLoose('no json here')).toBeNull();
  });

  it('estimates tokens from text length', () => {
    expect(estimateTokens('')).toBe(1);
    expect(estimateTokens('12345678')).toBe(2);
  });
});
