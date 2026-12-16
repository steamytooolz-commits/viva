import { fallbackNarrative, normalizeNarrative } from '@/lib/narrative';
import { buildNarrativeMessages, buildParserMessages, buildSittingMessages } from '@/lib/prompts';
import { buildTranscriptSnapshot } from '@/lib/analytics';
import { parseExamText, normalizeParsedExam } from '@/lib/parser';

/**
 * Engine flow: paste paper -> parsed exam -> sitting messages -> transcript narrative.
 * No network, no database: uses the plain parser and the fallback narrative path.
 */
describe('engine flow', () => {
  const PAPER = `SECTION A — Multiple choice (10 marks)\n\n1. Which organelle produces ATP in a cell? (2)\nA. Nucleus\nB. Mitochondrion\nC. Ribosome\nD. Golgi body\n\n2. Name the process by which plants make food. (2)\n\nSECTION B — Structured questions (18 marks)\n\n3. Explain how the structure of a root hair cell helps it absorb water. (6)\n\n4. A student placed a potato in a salt solution. Describe what happened to its mass. (5)\n\n5. State TWO functions of the cell membrane. (5)\n`;

  it('turns a pasted paper into sections, questions and total marks', () => {
    const parsed = normalizeParsedExam(parseExamText(PAPER));
    expect(parsed).not.toBeNull();
    expect(parsed!.sections.length).toBe(2);
    expect(parsed!.sections[0].questions.length).toBe(2);
    expect(parsed!.sections[1].questions.length).toBe(3);
    const total = parsed!.sections.flatMap((s) => s.questions).reduce((a, q) => a + q.marks, 0);
    expect(total).toBe(20);
  });

  it('builds sitting messages for a candidate question', () => {
    const msgs = buildSittingMessages({
      exam: { title: 'Biology Paper 1', durationMinutes: 60, instructions: 'Answer ALL questions.' },
      candidate: { id: 'c1', name: 'Nova Sonnet', provider: 'Anthropic', modelId: 'claude', initial: 'N' },
      question: { number: '1', type: 'multiple_choice', text: 'Which organelle produces ATP in a cell?', context: '', marks: 2, options: ['Nucleus', 'Mitochondrion', 'Ribosome', 'Golgi body'] },
      answeredCount: 0,
      totalQuestions: 5,
    });
    expect(msgs.length).toBe(2);
    expect(msgs[0].role).toBe('system');
    expect(msgs[1].content).toContain('Mitochondrion');
    expect(msgs[1].content).toContain('Which organelle produces ATP');
  });

  it('builds parser messages and narrative messages', () => {
    const p = buildParserMessages(PAPER);
    expect(p.length).toBe(2);
    expect(p[0].content.length).toBeGreaterThan(50);
    const snapshot = buildTranscriptSnapshotFromFixture();
    const n = buildNarrativeMessages(snapshot);
    expect(n.length).toBe(2);
    expect(n[1].content).toContain('Nova Sonnet');
  });

  it('creates a fallback narrative even without an AI model', () => {
    const snapshot = buildTranscriptSnapshotFromFixture();
    const narrative = fallbackNarrative(snapshot);
    expect(narrative.strengths.length).toBeGreaterThan(0);
    expect(narrative.weaknesses.length).toBeGreaterThan(0);
    expect(narrative.overall).toContain('Nova Sonnet');
    expect(normalizeNarrative(narrative)?.overall).toBe(narrative.overall);
    expect(normalizeNarrative({ strengths: 'a\nb', areas_for_improvement: ['c'], overall_comment: 'ok' })).toEqual({
      strengths: ['a', 'b'],
      weaknesses: ['c'],
      overall: 'ok',
    });
    expect(normalizeNarrative('nope')).toBeNull();
  });
});

import type { TranscriptSnapshot } from '@/lib/types';

function buildTranscriptSnapshotFromFixture(): TranscriptSnapshot {
  return {
    candidate: { id: 'c1', name: 'Nova Sonnet', provider: 'Anthropic', modelId: 'claude', initial: 'N', color: 'plum' },
    year: '2026',
    schoolName: 'Viva College',
    generatedAt: '2026-01-01T00:00:00.000Z',
    generatedBy: 'test',
    source: 'computed',
    rows: [
      {
        examId: 'e1',
        examTitle: 'Biology Test 1',
        subjectId: 's1',
        subjectName: 'Biology',
        kind: 'year',
        category: 'Test',
        term: 'Term 1',
        weight: 1,
        totalMarks: 20,
        rawScore: 16,
        moderatedAdjustment: 0,
        finalScore: 16,
        finalPercentage: 80,
        taken: true,
        markedCount: 2,
        questionCount: 2,
        comment: 'Good work',
        moderated: false,
      },
    ],
    subjects: [],
    overall: {
      assessments: 1,
      taken: 1,
      marked: 1,
      average: 80,
      achievement: 'Exceeding expectations',
      absent: 0,
    },
    narrative: { strengths: [], weaknesses: [], overall: '' },
  };
}
