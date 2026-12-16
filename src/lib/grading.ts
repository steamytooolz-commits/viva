// Pure grading and final-mark maths. No I/O here, so it is easy to test.

import type { ExamKind } from './types';

export const round1 = (n: number): number => Math.round(n * 10) / 10;
export const round2 = (n: number): number => Math.round(n * 100) / 100;

export function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

/** Percentage for a raw score, or null when there is no score or no marks. */
export function percentage(score: number | null | undefined, total: number | null | undefined): number | null {
  if (score === null || score === undefined || Number.isNaN(score)) return null;
  if (!total || total <= 0) return null;
  return round1((score / total) * 100);
}

export interface AssessmentResult {
  examId: string;
  title: string;
  kind: ExamKind;
  category?: string;
  term?: string;
  weight: number;
  score: number | null;
  total: number;
  taken: boolean;
}

export interface YearMarkDetail {
  examId: string;
  title: string;
  percentage: number | null;
  weight: number;
  counted: boolean;
}

export interface YearMarkResult {
  mark: number | null;
  taken: number;
  total: number;
  detail: YearMarkDetail[];
}

function weightedAverage(entries: { pct: number; weight: number }[]): number | null {
  if (entries.length === 0) return null;
  let sum = 0;
  let wsum = 0;
  for (const e of entries) {
    const w = e.weight > 0 ? e.weight : 1;
    sum += e.pct * w;
    wsum += w;
  }
  if (wsum <= 0) return null;
  return round1(sum / wsum);
}

/**
 * Year mark = weighted average of YEAR assessments only.
 * Finals are never included here. Absent or unmarked assessments are left out
 * of the average, and the weights of the assessments actually taken are
 * re-normalised, so an absent candidate is not punished twice.
 */
export function yearMark(assessments: AssessmentResult[]): YearMarkResult {
  const yearOnly = assessments.filter((a) => a.kind === 'year');
  const entries: { pct: number; weight: number }[] = [];
  const detail: YearMarkDetail[] = yearOnly.map((a) => {
    const pct = a.taken ? percentage(a.score, a.total) : null;
    const counted = pct !== null;
    if (pct !== null) entries.push({ pct, weight: a.weight });
    return { examId: a.examId, title: a.title, percentage: pct, weight: a.weight, counted };
  });
  return {
    mark: weightedAverage(entries),
    taken: detail.filter((d) => d.counted).length,
    total: yearOnly.length,
    detail,
  };
}

/** Finals = weighted average of FINALS assessments only (normally one final exam). */
export function finalsMark(assessments: AssessmentResult[]): number | null {
  const finals = assessments.filter((a) => a.kind === 'finals');
  const entries: { pct: number; weight: number }[] = [];
  for (const a of finals) {
    if (!a.taken) continue;
    const pct = percentage(a.score, a.total);
    if (pct !== null) entries.push({ pct, weight: a.weight });
  }
  return weightedAverage(entries);
}

/**
 * Final grade = weighted mix of the year mark and the finals mark.
 * Rules:
 *  - Finals missing -> no final grade yet (null). The year mark stands on its own.
 *  - Year mark missing but finals present -> final grade equals the finals mark.
 *  - Both present -> weighted average with the configured weights.
 */
export function combineFinalGrade(
  year: number | null,
  finals: number | null,
  yearWeight: number,
  finalWeight: number,
): number | null {
  if (finals === null || finals === undefined) return null;
  const wF = Math.max(0, finalWeight);
  if (year === null || year === undefined) return round1(finals);
  const wY = Math.max(0, yearWeight);
  if (wY + wF === 0) return round1(finals);
  return round1((year * wY + finals * wF) / (wY + wF));
}

export interface AchievementBand {
  min: number;
  label: string;
  letter: string;
}

export const ACHIEVEMENT_BANDS: AchievementBand[] = [
  { min: 85, label: 'Outstanding', letter: 'A*' },
  { min: 70, label: 'Exceeding expectations', letter: 'A' },
  { min: 55, label: 'Meeting expectations', letter: 'B' },
  { min: 40, label: 'Approaching expectations', letter: 'C' },
  { min: 0, label: 'Below expectations', letter: 'D' },
];

export function achievementFor(pct: number | null | undefined): { label: string; letter: string } {
  if (pct === null || pct === undefined || Number.isNaN(pct)) {
    return { label: 'Not assessed', letter: '–' };
  }
  const band = ACHIEVEMENT_BANDS.find((b) => pct >= b.min) ?? ACHIEVEMENT_BANDS[ACHIEVEMENT_BANDS.length - 1];
  return { label: band.label, letter: band.letter };
}

/** Clamp a moderation suggestion into the valid range for the question. */
export function clampSuggestedScore(suggested: number, maxMarks: number): number {
  if (Number.isNaN(suggested)) return 0;
  const rounded = Math.round(suggested * 2) / 2; // half marks allowed
  return clamp(rounded, 0, Math.max(0, maxMarks));
}

export function marksToString(score: number | null | undefined): string {
  if (score === null || score === undefined) return '–';
  return Number.isInteger(score) ? String(score) : score.toFixed(1);
}

export function distributionBand(pct: number): string {
  if (pct < 40) return '0–39';
  if (pct < 50) return '40–49';
  if (pct < 60) return '50–59';
  if (pct < 70) return '60–69';
  if (pct < 80) return '70–79';
  if (pct < 90) return '80–89';
  return '90–100';
}

export const DISTRIBUTION_BANDS = ['0–39', '40–49', '50–59', '60–69', '70–79', '80–89', '90–100'];

export function distribution(percentages: number[]): { band: string; count: number }[] {
  const counts = new Map<string, number>(DISTRIBUTION_BANDS.map((b) => [b, 0]));
  for (const p of percentages) {
    const b = distributionBand(p);
    counts.set(b, (counts.get(b) ?? 0) + 1);
  }
  return DISTRIBUTION_BANDS.map((band) => ({ band, count: counts.get(band) ?? 0 }));
}

export interface RankedEntry<T> {
  item: T;
  value: number;
  rank: number;
}

/** Rank entries by value (highest first). Ties share a rank (standard competition ranking). */
export function rankBy<T>(items: T[], value: (item: T) => number | null): { ranked: RankedEntry<T>[]; unranked: T[] } {
  const ranked: RankedEntry<T>[] = [];
  const unranked: T[] = [];
  const withValues: { item: T; value: number }[] = [];
  for (const item of items) {
    const v = value(item);
    if (v === null || Number.isNaN(v)) unranked.push(item);
    else withValues.push({ item, value: v });
  }
  withValues.sort((a, b) => b.value - a.value);
  let lastValue: number | null = null;
  let lastRank = 0;
  withValues.forEach((entry, i) => {
    const rank = lastValue !== null && entry.value === lastValue ? lastRank : i + 1;
    lastValue = entry.value;
    lastRank = rank;
    ranked.push({ item: entry.item, value: entry.value, rank });
  });
  return { ranked, unranked };
}

/** Format a score against available marks: "7.5 / 10". */
export function scoreLabel(score: number | null | undefined, total: number): string {
  return `${marksToString(score)} / ${marksToString(total)}`;
}

/** Attendance: an assessment counts as attended when the candidate has a marked or answered attempt. */
export function attendanceLabel(taken: boolean): string {
  return taken ? 'Sat' : 'Absent';
}

/**
 * Effective mark when more than one marker has marked an answer:
 * the main marker's (owner's) mark wins; otherwise the most recent mark.
 */
export function effectiveMark<T extends { marker: string; updatedAt: string }>(marks: T[], ownerName: string): T | null {
  if (marks.length === 0) return null;
  const owner = marks.find((m) => m.marker === ownerName);
  if (owner) return owner;
  return [...marks].sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : a.updatedAt > b.updatedAt ? -1 : 0))[0];
}
