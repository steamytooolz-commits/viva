import { describe, expect, it } from 'vitest';
import {
  achievementFor,
  clampSuggestedScore,
  combineFinalGrade,
  distribution,
  finalsMark,
  percentage,
  rankBy,
  yearMark,
  type AssessmentResult,
} from '@/lib/grading';

const A = (over: Partial<AssessmentResult>): AssessmentResult => ({
  examId: 'e',
  title: 'Exam',
  kind: 'year',
  weight: 1,
  score: null,
  total: 100,
  taken: true,
  ...over,
});

describe('percentage', () => {
  it('computes percentages rounded to one decimal', () => {
    expect(percentage(15, 20)).toBe(75);
    expect(percentage(2, 3)).toBe(66.7);
    expect(percentage(0, 10)).toBe(0);
  });
  it('returns null for missing scores or zero totals', () => {
    expect(percentage(null, 10)).toBeNull();
    expect(percentage(5, 0)).toBeNull();
    expect(percentage(undefined, 10)).toBeNull();
  });
});

describe('yearMark', () => {
  it('is the weighted average of year assessments only', () => {
    const res = yearMark([
      A({ examId: 't1', title: 'Test 1', weight: 1, score: 16, total: 20 }), // 80%
      A({ examId: 't2', title: 'Test 2', weight: 2, score: 15, total: 30 }), // 50%
      A({ examId: 't3', title: 'Class work', weight: 1, score: 9, total: 10 }), // 90%
      A({ examId: 'f', title: 'Final exam', kind: 'finals', weight: 1, score: 70, total: 100 }),
    ]);
    // (80*1 + 50*2 + 90*1) / 4 = 270/4 = 67.5
    expect(res.mark).toBe(67.5);
    expect(res.taken).toBe(3);
    expect(res.total).toBe(3);
    expect(res.detail.map((d) => d.examId)).toEqual(['t1', 't2', 't3']); // finals never appear
  });

  it('ignores finals even when no year assessments exist', () => {
    const res = yearMark([A({ kind: 'finals', score: 88, total: 100 })]);
    expect(res.mark).toBeNull();
    expect(res.total).toBe(0);
  });

  it('leaves out absent or unmarked assessments and re-normalises weights', () => {
    const res = yearMark([
      A({ examId: 't1', weight: 1, score: 10, total: 20 }), // 50%
      A({ examId: 't2', weight: 3, score: null, total: 20, taken: false }),
      A({ examId: 't3', weight: 1, score: null, total: 20, taken: true }), // sat but not marked yet
    ]);
    expect(res.mark).toBe(50);
    expect(res.taken).toBe(1);
    expect(res.total).toBe(3);
    expect(res.detail[1].counted).toBe(false);
  });

  it('treats a zero weight as weight 1', () => {
    // 60% at weight 1 and 50% at weight 1 -> 55%
    const res = yearMark([A({ weight: 0, score: 30, total: 50 }), A({ weight: 1, score: 50, total: 100 })]);
    expect(res.mark).toBe(55);
  });

  it('returns null when nothing is marked', () => {
    expect(yearMark([]).mark).toBeNull();
    expect(yearMark([A({ score: null })]).mark).toBeNull();
  });
});

describe('finalsMark', () => {
  it('uses finals only and ignores year assessments', () => {
    const res = finalsMark([
      A({ kind: 'year', score: 100, total: 100 }),
      A({ kind: 'finals', weight: 1, score: 54, total: 60 }),
    ]);
    expect(res).toBe(90);
  });
  it('is null when the candidate was absent from the final', () => {
    expect(finalsMark([A({ kind: 'finals', taken: false, score: null })])).toBeNull();
  });
});

describe('combineFinalGrade', () => {
  it('mixes year and finals with configured weights', () => {
    expect(combineFinalGrade(60, 80, 40, 60)).toBe(72);
    expect(combineFinalGrade(70, 50, 30, 70)).toBe(56);
    expect(combineFinalGrade(80, 80, 40, 60)).toBe(80);
  });

  it('works with other weight splits', () => {
    expect(combineFinalGrade(67.5, 90, 50, 50)).toBe(78.8);
    expect(combineFinalGrade(100, 0, 25, 75)).toBe(25);
  });

  it('gives no final grade until the final exam is marked', () => {
    expect(combineFinalGrade(72, null, 40, 60)).toBeNull();
  });

  it('falls back to the finals mark when there is no year mark', () => {
    expect(combineFinalGrade(null, 84, 40, 60)).toBe(84);
  });

  it('uses finals only when both weights are zero', () => {
    expect(combineFinalGrade(10, 77, 0, 0)).toBe(77);
  });

  it('rounds to one decimal', () => {
    expect(combineFinalGrade(66.7, 51.3, 40, 60)).toBe(57.5);
  });
});

describe('achievementFor', () => {
  it('maps percentages to bands', () => {
    expect(achievementFor(90).label).toBe('Outstanding');
    expect(achievementFor(85).label).toBe('Outstanding');
    expect(achievementFor(84.9).label).toBe('Exceeding expectations');
    expect(achievementFor(70).label).toBe('Exceeding expectations');
    expect(achievementFor(55).label).toBe('Meeting expectations');
    expect(achievementFor(40).label).toBe('Approaching expectations');
    expect(achievementFor(39.9).label).toBe('Below expectations');
    expect(achievementFor(0).label).toBe('Below expectations');
    expect(achievementFor(null).label).toBe('Not assessed');
  });
});

describe('clampSuggestedScore', () => {
  it('clamps to the marks available and snaps to half marks', () => {
    expect(clampSuggestedScore(12, 10)).toBe(10);
    expect(clampSuggestedScore(-2, 10)).toBe(0);
    expect(clampSuggestedScore(6.3, 10)).toBe(6.5);
    expect(clampSuggestedScore(6.2, 10)).toBe(6);
    expect(clampSuggestedScore(Number.NaN, 10)).toBe(0);
  });
});

describe('rankBy', () => {
  it('ranks highest first and shares ranks on ties', () => {
    const { ranked, unranked } = rankBy(
      [
        { id: 'a', v: 70 },
        { id: 'b', v: 85 },
        { id: 'c', v: 85 },
        { id: 'd', v: 60 },
        { id: 'e', v: null },
      ],
      (x) => x.v,
    );
    expect(ranked.map((r) => [r.item.id, r.rank])).toEqual([
      ['b', 1],
      ['c', 1],
      ['a', 3],
      ['d', 4],
    ]);
    expect(unranked.map((u) => u.id)).toEqual(['e']);
  });
});

describe('distribution', () => {
  it('counts percentages into bands', () => {
    const d = distribution([85, 82, 71, 64, 50, 49, 12, 90, 45, 69.5]);
    const map = Object.fromEntries(d.map((x) => [x.band, x.count]));
    expect(map['90–100']).toBe(1);
    expect(map['80–89']).toBe(2);
    expect(map['70–79']).toBe(1);
    expect(map['60–69']).toBe(2);
    expect(map['50–59']).toBe(1);
    expect(map['40–49']).toBe(2);
    expect(map['0–39']).toBe(1);
    expect(d.reduce((a, b) => a + b.count, 0)).toBe(10);
  });
});
