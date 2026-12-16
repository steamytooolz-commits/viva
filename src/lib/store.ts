// Data access for Viva. All functions are server-only.

import { db, iso, newId, type SqlDb } from './db';
import type {
  Answer,
  AnswerStatus,
  AppSettings,
  Attempt,
  AuditEntry,
  Candidate,
  Exam,
  ExamKind,
  FinalGrade,
  Mark,
  ModerationItem,
  ModerationItemType,
  ModerationReport,
  ModelEntry,
  PaperReview,
  Question,
  QuestionType,
  ReportCard,
  Rubric,
  Section,
  Sitting,
  Subject,
  TranscriptSnapshot,
} from './types';
import { DEFAULT_SETTINGS } from './types';

// ---------------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------------

function safeJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

type Row = Record<string, unknown>;
const s = (v: unknown): string => (v === null || v === undefined ? '' : String(v));
const n = (v: unknown): number => (v === null || v === undefined ? 0 : Number(v));
const nOrNull = (v: unknown): number | null => (v === null || v === undefined ? null : Number(v));

// ---------------------------------------------------------------------------
// settings + audit
// ---------------------------------------------------------------------------

export async function logAudit(
  actor: string,
  action: string,
  entity: string,
  entityId: string,
  details?: unknown,
): Promise<void> {
  const d = await db();
  await d.run(
    `INSERT INTO audit_log (id, at, actor, action, entity, entity_id, details) VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [newId('aud'), iso(), actor || 'Owner', action, entity, entityId, details === undefined ? '' : JSON.stringify(details)],
  );
}

export async function listAudit(limit = 150, entityId?: string): Promise<AuditEntry[]> {
  const d = await db();
  const rows = entityId
    ? await d.all<Row>(`SELECT * FROM audit_log WHERE entity_id = ? ORDER BY at DESC, id DESC LIMIT ?`, [entityId, limit])
    : await d.all<Row>(`SELECT * FROM audit_log ORDER BY at DESC, id DESC LIMIT ?`, [limit]);
  return rows.map((r) => ({
    id: s(r.id),
    at: s(r.at),
    actor: s(r.actor),
    action: s(r.action),
    entity: s(r.entity),
    entityId: s(r.entity_id),
    details: s(r.details),
  }));
}

export interface RawSettings {
  apiBaseUrl: string;
  apiKey: string;
  models: ModelEntry[];
  chiefModel: string;
  parserModel: string;
  reportModel: string;
  schoolName: string;
  yearLabel: string;
  ownerName: string;
}

function sanitizeModels(raw: unknown): ModelEntry[] {
  if (!Array.isArray(raw)) return [];
  const out: ModelEntry[] = [];
  for (const m of raw) {
    if (!m || typeof m !== 'object') continue;
    const r = m as Record<string, unknown>;
    const name = s(r.name).trim();
    const modelId = s(r.modelId).trim();
    if (!name || !modelId) continue;
    out.push({
      id: s(r.id).trim() || newId('cand'),
      name,
      provider: s(r.provider).trim(),
      modelId,
      initial: (s(r.initial).trim() || name.slice(0, 1)).slice(0, 2).toUpperCase(),
      color: s(r.color).trim() || 'navy',
    });
  }
  return out;
}

export async function getRawSettings(): Promise<RawSettings> {
  const d = await db();
  const rows = await d.all<{ key: string; value: string }>(`SELECT key, value FROM settings`);
  const m = new Map(rows.map((r) => [r.key, r.value]));
  return {
    apiBaseUrl: m.get('apiBaseUrl') ?? DEFAULT_SETTINGS.apiBaseUrl,
    apiKey: m.get('apiKey') ?? '',
    models: sanitizeModels(safeJson<unknown>(m.get('models'), [])),
    chiefModel: m.get('chiefModel') ?? '',
    parserModel: m.get('parserModel') ?? '',
    reportModel: m.get('reportModel') ?? '',
    schoolName: m.get('schoolName') ?? DEFAULT_SETTINGS.schoolName,
    yearLabel: m.get('yearLabel') ?? DEFAULT_SETTINGS.yearLabel,
    ownerName: m.get('ownerName') ?? DEFAULT_SETTINGS.ownerName,
  };
}

export async function getPublicSettings(): Promise<AppSettings> {
  const raw = await getRawSettings();
  return {
    apiBaseUrl: raw.apiBaseUrl,
    apiKey: '',
    hasApiKey: raw.apiKey.length > 0,
    models: raw.models,
    chiefModel: raw.chiefModel,
    parserModel: raw.parserModel,
    reportModel: raw.reportModel,
    schoolName: raw.schoolName,
    yearLabel: raw.yearLabel,
    ownerName: raw.ownerName,
  };
}

export async function setSetting(key: string, value: string): Promise<void> {
  const d = await db();
  await d.run(`INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`, [key, value]);
}

async function syncCandidates(d: SqlDb, models: ModelEntry[]): Promise<void> {
  const now = iso();
  for (const m of models) {
    await d.run(
      `INSERT INTO candidates (id, name, provider, model_id, initial, color, active, created_at) VALUES (?, ?, ?, ?, ?, ?, 1, ?)
       ON CONFLICT(id) DO UPDATE SET name = excluded.name, provider = excluded.provider, model_id = excluded.model_id,
         initial = excluded.initial, color = excluded.color, active = 1`,
      [m.id, m.name, m.provider, m.modelId, m.initial, m.color, now],
    );
  }
  const ids = models.map((m) => m.id);
  if (ids.length > 0) {
    await d.run(`UPDATE candidates SET active = 0 WHERE id NOT IN (${ids.map(() => '?').join(',')})`, ids);
  } else {
    await d.run(`UPDATE candidates SET active = 0`);
  }
}

export async function saveSettings(
  patch: Partial<RawSettings> & { clearKey?: boolean },
  actor = 'Owner',
): Promise<void> {
  const d = await db();
  if (patch.apiBaseUrl !== undefined) await setSetting('apiBaseUrl', patch.apiBaseUrl.trim());
  if (patch.clearKey) await setSetting('apiKey', '');
  else if (patch.apiKey !== undefined && patch.apiKey.trim() !== '') await setSetting('apiKey', patch.apiKey.trim());
  if (patch.chiefModel !== undefined) await setSetting('chiefModel', patch.chiefModel.trim());
  if (patch.parserModel !== undefined) await setSetting('parserModel', patch.parserModel.trim());
  if (patch.reportModel !== undefined) await setSetting('reportModel', patch.reportModel.trim());
  if (patch.schoolName !== undefined) await setSetting('schoolName', patch.schoolName.trim() || DEFAULT_SETTINGS.schoolName);
  if (patch.yearLabel !== undefined) await setSetting('yearLabel', patch.yearLabel.trim());
  if (patch.ownerName !== undefined) await setSetting('ownerName', patch.ownerName.trim() || 'Owner');
  if (patch.models !== undefined) {
    const models = sanitizeModels(patch.models);
    await setSetting('models', JSON.stringify(models));
    await syncCandidates(d, models);
  }
  await logAudit(actor, 'settings_updated', 'settings', 'app', {
    fields: Object.keys(patch).filter((k) => k !== 'apiKey' && k !== 'clearKey'),
    apiKeyChanged: patch.clearKey ? 'cleared' : patch.apiKey ? 'set' : 'unchanged',
  });
}

// ---------------------------------------------------------------------------
// subjects
// ---------------------------------------------------------------------------

function mapSubject(r: Row): Subject {
  return {
    id: s(r.id),
    name: s(r.name),
    code: s(r.code),
    yearLabel: s(r.year_label),
    yearWeight: n(r.year_weight),
    finalWeight: n(r.final_weight),
    createdAt: s(r.created_at),
  };
}

export async function listSubjects(): Promise<Subject[]> {
  const d = await db();
  const rows = await d.all<Row>(`SELECT * FROM subjects ORDER BY name COLLATE NOCASE`);
  return rows.map(mapSubject);
}

export async function getSubject(id: string): Promise<Subject | null> {
  const d = await db();
  const row = await d.get<Row>(`SELECT * FROM subjects WHERE id = ?`, [id]);
  return row ? mapSubject(row) : null;
}

export async function createSubject(
  input: { name: string; code?: string; yearLabel?: string; yearWeight?: number; finalWeight?: number },
  actor = 'Owner',
): Promise<Subject> {
  const d = await db();
  const settings = await getRawSettings();
  const id = newId('sub');
  const yearWeight = input.yearWeight ?? 40;
  const finalWeight = input.finalWeight ?? 60;
  await d.run(
    `INSERT INTO subjects (id, name, code, year_label, year_weight, final_weight, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [id, input.name.trim(), (input.code ?? '').trim(), input.yearLabel ?? settings.yearLabel, yearWeight, finalWeight, iso()],
  );
  await logAudit(actor, 'subject_created', 'subject', id, { name: input.name, yearWeight, finalWeight });
  return (await getSubject(id))!;
}

export async function updateSubject(
  id: string,
  patch: { name?: string; code?: string; yearLabel?: string; yearWeight?: number; finalWeight?: number },
  actor = 'Owner',
): Promise<void> {
  const d = await db();
  const current = await getSubject(id);
  if (!current) throw new Error('Subject not found');
  const next = {
    name: patch.name !== undefined ? patch.name.trim() || current.name : current.name,
    code: patch.code !== undefined ? patch.code.trim() : current.code,
    yearLabel: patch.yearLabel !== undefined ? patch.yearLabel.trim() || current.yearLabel : current.yearLabel,
    yearWeight: patch.yearWeight !== undefined ? Math.max(0, patch.yearWeight) : current.yearWeight,
    finalWeight: patch.finalWeight !== undefined ? Math.max(0, patch.finalWeight) : current.finalWeight,
  };
  await d.run(`UPDATE subjects SET name = ?, code = ?, year_label = ?, year_weight = ?, final_weight = ? WHERE id = ?`, [
    next.name,
    next.code,
    next.yearLabel,
    next.yearWeight,
    next.finalWeight,
    id,
  ]);
  await logAudit(actor, 'subject_updated', 'subject', id, next);
}

// ---------------------------------------------------------------------------
// candidates
// ---------------------------------------------------------------------------

function mapCandidate(r: Row): Candidate {
  return {
    id: s(r.id),
    name: s(r.name),
    provider: s(r.provider),
    modelId: s(r.model_id),
    initial: s(r.initial),
    color: s(r.color),
    active: n(r.active) === 1,
    createdAt: s(r.created_at),
  };
}

export async function listCandidates(opts: { includeInactive?: boolean } = {}): Promise<Candidate[]> {
  const d = await db();
  const rows = await d.all<Row>(
    opts.includeInactive ? `SELECT * FROM candidates ORDER BY created_at, name` : `SELECT * FROM candidates WHERE active = 1 ORDER BY created_at, name`,
  );
  return rows.map(mapCandidate);
}

export async function getCandidate(id: string): Promise<Candidate | null> {
  const d = await db();
  const row = await d.get<Row>(`SELECT * FROM candidates WHERE id = ?`, [id]);
  return row ? mapCandidate(row) : null;
}

// ---------------------------------------------------------------------------
// exams, sections, questions, rubrics
// ---------------------------------------------------------------------------

export interface ExamWithMeta extends Exam {
  subjectName: string;
  subjectCode: string;
  questionCount: number;
  sittingCount: number;
}

function mapExam(r: Row): Exam {
  return {
    id: s(r.id),
    subjectId: s(r.subject_id),
    title: s(r.title),
    kind: (s(r.kind) === 'finals' ? 'finals' : 'year') as ExamKind,
    category: s(r.category),
    term: s(r.term),
    year: s(r.year),
    durationMinutes: n(r.duration_minutes),
    instructions: s(r.instructions),
    weight: n(r.weight) || 1,
    totalMarks: n(r.total_marks),
    createdAt: s(r.created_at),
    updatedAt: s(r.updated_at),
  };
}

function mapExamMeta(r: Row): ExamWithMeta {
  return {
    ...mapExam(r),
    subjectName: s(r.subject_name),
    subjectCode: s(r.subject_code),
    questionCount: n(r.question_count),
    sittingCount: n(r.sitting_count),
  };
}

const EXAM_SELECT = `
  SELECT e.*, s.name AS subject_name, s.code AS subject_code,
    (SELECT COUNT(*) FROM questions q WHERE q.exam_id = e.id) AS question_count,
    (SELECT COUNT(*) FROM sittings st WHERE st.exam_id = e.id) AS sitting_count
  FROM exams e JOIN subjects s ON s.id = e.subject_id`;

export async function listExams(filter: { subjectId?: string; kind?: ExamKind; year?: string } = {}): Promise<ExamWithMeta[]> {
  const d = await db();
  const where: string[] = [];
  const params: unknown[] = [];
  if (filter.subjectId) {
    where.push('e.subject_id = ?');
    params.push(filter.subjectId);
  }
  if (filter.kind) {
    where.push('e.kind = ?');
    params.push(filter.kind);
  }
  if (filter.year) {
    where.push('e.year = ?');
    params.push(filter.year);
  }
  const rows = await d.all<Row>(
    `${EXAM_SELECT} ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY e.year DESC, e.created_at DESC`,
    params,
  );
  return rows.map(mapExamMeta);
}

export async function getExam(id: string): Promise<ExamWithMeta | null> {
  const d = await db();
  const row = await d.get<Row>(`${EXAM_SELECT} WHERE e.id = ?`, [id]);
  return row ? mapExamMeta(row) : null;
}

export interface PaperQuestion extends Question {
  memo: string;
}
export interface PaperSection extends Section {
  questions: PaperQuestion[];
}
export interface Paper {
  exam: Exam;
  subject: Subject;
  sections: PaperSection[];
  totalMarks: number;
  questions: PaperQuestion[];
  rubricByQuestion: Record<string, string>;
}

function mapQuestion(r: Row): Question {
  return {
    id: s(r.id),
    examId: s(r.exam_id),
    sectionId: s(r.section_id),
    number: s(r.number),
    position: n(r.position),
    type: s(r.type) as QuestionType,
    text: s(r.text),
    context: s(r.context),
    marks: n(r.marks),
    options: safeJson<string[]>(s(r.options), []),
  };
}

/** Full paper: exam, subject, sections, questions with mark schemes (memos). */
export async function getPaper(examId: string): Promise<Paper | null> {
  const d = await db();
  const eRow = await d.get<Row>(`SELECT * FROM exams WHERE id = ?`, [examId]);
  if (!eRow) return null;
  const exam = mapExam(eRow);
  const subject = (await getSubject(exam.subjectId)) ?? {
    id: exam.subjectId,
    name: 'General',
    code: '',
    yearLabel: exam.year,
    yearWeight: 40,
    finalWeight: 60,
    createdAt: exam.createdAt,
  };
  const secRows = await d.all<Row>(`SELECT * FROM sections WHERE exam_id = ? ORDER BY position, id`, [examId]);
  const qRows = await d.all<Row>(`SELECT * FROM questions WHERE exam_id = ? ORDER BY position, id`, [examId]);
  const rRows = await d.all<Row>(
    `SELECT r.question_id, r.content FROM rubrics r JOIN questions q ON q.id = r.question_id WHERE q.exam_id = ?`,
    [examId],
  );
  const rubricByQuestion: Record<string, string> = {};
  for (const r of rRows) rubricByQuestion[s(r.question_id)] = s(r.content);

  const sections: PaperSection[] = secRows.map((sr) => {
    const section: Section = {
      id: s(sr.id),
      examId: s(sr.exam_id),
      title: s(sr.title),
      instructions: s(sr.instructions),
      position: n(sr.position),
      marks: n(sr.marks),
    };
    const questions: PaperQuestion[] = qRows
      .filter((q) => s(q.section_id) === section.id)
      .map((q) => ({ ...mapQuestion(q), memo: rubricByQuestion[s(q.id)] ?? '' }));
    return { ...section, questions };
  });
  const questions = sections.flatMap((sec) => sec.questions);
  return { exam, subject, sections, totalMarks: exam.totalMarks, questions, rubricByQuestion };
}

export interface ExamSaveQuestion {
  id?: string;
  number: string;
  type: QuestionType;
  text: string;
  context?: string;
  marks: number;
  options?: string[];
  memo?: string;
}
export interface ExamSaveSection {
  id?: string;
  title: string;
  instructions?: string;
  questions: ExamSaveQuestion[];
}
export interface ExamSaveInput {
  id?: string;
  subjectId: string;
  title: string;
  kind: ExamKind;
  category: string;
  term: string;
  year: string;
  durationMinutes: number;
  instructions: string;
  weight: number;
  sections: ExamSaveSection[];
}

/** Create or update an exam. Existing questions keep their ids, so answers and marks survive edits. */
export async function saveExam(input: ExamSaveInput, actor = 'Owner'): Promise<string> {
  const d = await db();
  const now = iso();
  if (!input.title.trim()) throw new Error('The exam needs a title.');
  const kind: ExamKind = input.kind === 'finals' ? 'finals' : 'year';
  const totalMarks = Math.round(
    input.sections.reduce((sum, sec) => sum + sec.questions.reduce((a, q) => a + (Number(q.marks) || 0), 0), 0) * 100,
  ) / 100;
  const weight = Number.isFinite(input.weight) && input.weight > 0 ? input.weight : 1;
  const duration = Math.max(1, Math.round(Number(input.durationMinutes) || 60));

  let examId = input.id;
  if (examId) {
    const existing = await getExam(examId);
    if (!existing) throw new Error('Exam not found');
    await d.run(
      `UPDATE exams SET subject_id = ?, title = ?, kind = ?, category = ?, term = ?, year = ?, duration_minutes = ?,
         instructions = ?, weight = ?, total_marks = ?, updated_at = ? WHERE id = ?`,
      [
        input.subjectId,
        input.title.trim(),
        kind,
        input.category.trim() || (kind === 'finals' ? 'Final exam' : 'Test'),
        input.term.trim() || 'Term 1',
        input.year.trim() || existing.year,
        duration,
        input.instructions ?? '',
        weight,
        totalMarks,
        now,
        examId,
      ],
    );
  } else {
    examId = newId('exam');
    await d.run(
      `INSERT INTO exams (id, subject_id, title, kind, category, term, year, duration_minutes, instructions, weight, total_marks, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        examId,
        input.subjectId,
        input.title.trim(),
        kind,
        input.category.trim() || (kind === 'finals' ? 'Final exam' : 'Test'),
        input.term.trim() || 'Term 1',
        input.year.trim() || (await getRawSettings()).yearLabel,
        duration,
        input.instructions ?? '',
        weight,
        totalMarks,
        now,
        now,
      ],
    );
  }

  const keepSectionIds: string[] = [];
  const keepQuestionIds: string[] = [];
  let qPos = 0;

  for (let si = 0; si < input.sections.length; si++) {
    const sec = input.sections[si];
    let sectionId = sec.id;
    if (sectionId) {
      const found = await d.get<Row>(`SELECT id FROM sections WHERE id = ? AND exam_id = ?`, [sectionId, examId]);
      if (!found) sectionId = undefined;
    }
    if (!sectionId) sectionId = newId('sec');
    keepSectionIds.push(sectionId);
    const secMarks = Math.round(sec.questions.reduce((a, q) => a + (Number(q.marks) || 0), 0) * 100) / 100;
    if (sec.id) {
      await d.run(`UPDATE sections SET title = ?, instructions = ?, position = ?, marks = ? WHERE id = ?`, [
        sec.title.trim() || `Section ${String.fromCharCode(65 + si)}`,
        sec.instructions ?? '',
        si,
        secMarks,
        sectionId,
      ]);
    } else {
      await d.run(`INSERT INTO sections (id, exam_id, title, instructions, position, marks) VALUES (?, ?, ?, ?, ?, ?)`, [
        sectionId,
        examId,
        sec.title.trim() || `Section ${String.fromCharCode(65 + si)}`,
        sec.instructions ?? '',
        si,
        secMarks,
      ]);
    }

    for (const q of sec.questions) {
      const marks = Math.max(0, Number(q.marks) || 0);
      const options = JSON.stringify(q.type === 'multiple_choice' ? (q.options ?? []) : []);
      let questionId = q.id;
      if (questionId) {
        const found = await d.get<Row>(`SELECT id FROM questions WHERE id = ? AND exam_id = ?`, [questionId, examId]);
        if (!found) questionId = undefined;
      }
      if (questionId) {
        await d.run(
          `UPDATE questions SET section_id = ?, number = ?, position = ?, type = ?, text = ?, context = ?, marks = ?, options = ? WHERE id = ?`,
          [sectionId, q.number, qPos, q.type, q.text, q.context ?? '', marks, options, questionId],
        );
      } else {
        questionId = newId('q');
        await d.run(
          `INSERT INTO questions (id, exam_id, section_id, number, position, type, text, context, marks, options, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [questionId, examId, sectionId, q.number, qPos, q.type, q.text, q.context ?? '', marks, options, now],
        );
      }
      keepQuestionIds.push(questionId);
      const memo = (q.memo ?? '').trim();
      if (memo) {
        await d.run(
          `INSERT INTO rubrics (id, question_id, content, updated_at) VALUES (?, ?, ?, ?)
           ON CONFLICT(question_id) DO UPDATE SET content = excluded.content, updated_at = excluded.updated_at`,
          [newId('rub'), questionId, memo, now],
        );
      } else {
        await d.run(`DELETE FROM rubrics WHERE question_id = ?`, [questionId]);
      }
      qPos++;
    }
  }

  // Remove sections/questions the owner deleted in the editor.
  const existingSections = await d.all<Row>(`SELECT id FROM sections WHERE exam_id = ?`, [examId]);
  for (const r of existingSections) {
    if (!keepSectionIds.includes(s(r.id))) await d.run(`DELETE FROM sections WHERE id = ?`, [s(r.id)]);
  }
  // Questions that were moved to another section are still in keepQuestionIds; remove the rest.
  const existingQuestions = await d.all<Row>(`SELECT id FROM questions WHERE exam_id = ?`, [examId]);
  for (const r of existingQuestions) {
    if (!keepQuestionIds.includes(s(r.id))) await d.run(`DELETE FROM questions WHERE id = ?`, [s(r.id)]);
  }

  await logAudit(actor, input.id ? 'exam_updated' : 'exam_created', 'exam', examId, {
    title: input.title,
    kind,
    totalMarks,
    questions: keepQuestionIds.length,
  });
  return examId;
}

export async function updateExamMeta(
  id: string,
  patch: { title?: string; kind?: ExamKind; category?: string; term?: string; year?: string; weight?: number; durationMinutes?: number; instructions?: string },
  actor = 'Owner',
): Promise<void> {
  const d = await db();
  const current = await getExam(id);
  if (!current) throw new Error('Exam not found');
  const next = {
    title: patch.title?.trim() || current.title,
    kind: patch.kind ?? current.kind,
    category: patch.category?.trim() || current.category,
    term: patch.term?.trim() || current.term,
    year: patch.year?.trim() || current.year,
    weight: patch.weight !== undefined && patch.weight > 0 ? patch.weight : current.weight,
    durationMinutes: patch.durationMinutes !== undefined && patch.durationMinutes > 0 ? Math.round(patch.durationMinutes) : current.durationMinutes,
    instructions: patch.instructions !== undefined ? patch.instructions : current.instructions,
  };
  await d.run(
    `UPDATE exams SET title = ?, kind = ?, category = ?, term = ?, year = ?, weight = ?, duration_minutes = ?, instructions = ?, updated_at = ? WHERE id = ?`,
    [next.title, next.kind, next.category, next.term, next.year, next.weight, next.durationMinutes, next.instructions, iso(), id],
  );
  await logAudit(actor, 'exam_updated', 'exam', id, patch);
}

export async function deleteExam(id: string, actor = 'Owner'): Promise<void> {
  const d = await db();
  const exam = await getExam(id);
  if (!exam) return;
  await d.run(`DELETE FROM exams WHERE id = ?`, [id]);
  await logAudit(actor, 'exam_deleted', 'exam', id, { title: exam.title });
}

export async function setRubric(questionId: string, content: string): Promise<void> {
  const d = await db();
  if (content.trim()) {
    await d.run(
      `INSERT INTO rubrics (id, question_id, content, updated_at) VALUES (?, ?, ?, ?)
       ON CONFLICT(question_id) DO UPDATE SET content = excluded.content, updated_at = excluded.updated_at`,
      [newId('rub'), questionId, content.trim(), iso()],
    );
  } else {
    await d.run(`DELETE FROM rubrics WHERE question_id = ?`, [questionId]);
  }
}

export async function listRubrics(examId: string): Promise<Rubric[]> {
  const d = await db();
  const rows = await d.all<Row>(
    `SELECT r.* FROM rubrics r JOIN questions q ON q.id = r.question_id WHERE q.exam_id = ? ORDER BY q.position`,
    [examId],
  );
  return rows.map((r) => ({ id: s(r.id), questionId: s(r.question_id), content: s(r.content), updatedAt: s(r.updated_at) }));
}

// ---------------------------------------------------------------------------
// sittings, attempts, answers
// ---------------------------------------------------------------------------

function mapSitting(r: Row): Sitting {
  return { id: s(r.id), examId: s(r.exam_id), label: s(r.label), createdAt: s(r.created_at), completedAt: r.completed_at ? s(r.completed_at) : null };
}

function mapAttempt(r: Row): Attempt {
  return {
    id: s(r.id),
    sittingId: s(r.sitting_id),
    examId: s(r.exam_id),
    candidateId: s(r.candidate_id),
    attemptNo: n(r.attempt_no),
    status: s(r.status) as Attempt['status'],
    startedAt: r.started_at ? s(r.started_at) : null,
    completedAt: r.completed_at ? s(r.completed_at) : null,
    tokensIn: n(r.tokens_in),
    tokensOut: n(r.tokens_out),
    timeMs: n(r.time_ms),
    modelUsed: s(r.model_used),
    error: s(r.error),
  };
}

function mapAnswer(r: Row): Answer {
  return {
    id: s(r.id),
    attemptId: s(r.attempt_id),
    questionId: s(r.question_id),
    text: s(r.text),
    status: s(r.status) as AnswerStatus,
    tokensIn: n(r.tokens_in),
    tokensOut: n(r.tokens_out),
    timeMs: n(r.time_ms),
    modelUsed: s(r.model_used),
    error: s(r.error),
    updatedAt: s(r.updated_at),
  };
}

export function mapMark(r: Row): Mark {
  return {
    id: s(r.id),
    attemptId: s(r.attempt_id),
    questionId: s(r.question_id),
    marker: s(r.marker),
    score: nOrNull(r.score),
    originalScore: nOrNull(r.original_score),
    moderated: n(r.moderated) === 1,
    comment: s(r.comment),
    createdAt: s(r.created_at),
    updatedAt: s(r.updated_at),
  };
}

export async function createSitting(examId: string, candidateIds: string[], label: string, actor = 'Owner'): Promise<string> {
  const d = await db();
  const sittingId = newId('sit');
  await d.run(`INSERT INTO sittings (id, exam_id, label, created_at) VALUES (?, ?, ?, ?)`, [sittingId, examId, label.trim(), iso()]);
  for (const cid of candidateIds) {
    await addAttempt(sittingId, cid);
  }
  await logAudit(actor, 'sitting_created', 'sitting', sittingId, { examId, label, candidates: candidateIds });
  return sittingId;
}

/** Add another attempt for a candidate in a sitting (re-run). attempt_no always increases. */
export async function addAttempt(sittingId: string, candidateId: string): Promise<string> {
  const d = await db();
  const sitting = await d.get<Row>(`SELECT * FROM sittings WHERE id = ?`, [sittingId]);
  if (!sitting) throw new Error('Sitting not found');
  const examId = s(sitting.exam_id);
  const prev = await d.get<Row>(`SELECT MAX(attempt_no) AS m FROM attempts WHERE exam_id = ? AND candidate_id = ?`, [examId, candidateId]);
  const attemptNo = n(prev?.m) + 1;
  const id = newId('att');
  await d.run(
    `INSERT INTO attempts (id, sitting_id, exam_id, candidate_id, attempt_no, status, started_at, tokens_in, tokens_out, time_ms, model_used, error)
     VALUES (?, ?, ?, ?, ?, 'pending', NULL, 0, 0, 0, '', '')`,
    [id, sittingId, examId, candidateId, attemptNo],
  );
  return id;
}

export async function getAttempt(id: string): Promise<Attempt | null> {
  const d = await db();
  const row = await d.get<Row>(`SELECT * FROM attempts WHERE id = ?`, [id]);
  return row ? mapAttempt(row) : null;
}

export async function updateAttempt(
  id: string,
  patch: { status?: Attempt['status']; startedAt?: string | null; completedAt?: string | null; tokensIn?: number; tokensOut?: number; timeMs?: number; modelUsed?: string; error?: string },
): Promise<void> {
  const d = await db();
  const cur = await getAttempt(id);
  if (!cur) return;
  await d.run(
    `UPDATE attempts SET status = ?, started_at = ?, completed_at = ?, tokens_in = ?, tokens_out = ?, time_ms = ?, model_used = ?, error = ? WHERE id = ?`,
    [
      patch.status ?? cur.status,
      patch.startedAt !== undefined ? patch.startedAt : cur.startedAt,
      patch.completedAt !== undefined ? patch.completedAt : cur.completedAt,
      patch.tokensIn ?? cur.tokensIn,
      patch.tokensOut ?? cur.tokensOut,
      patch.timeMs ?? cur.timeMs,
      patch.modelUsed ?? cur.modelUsed,
      patch.error ?? cur.error,
      id,
    ],
  );
}

export async function upsertAnswer(
  attemptId: string,
  questionId: string,
  a: { text?: string; status: AnswerStatus; tokensIn?: number; tokensOut?: number; timeMs?: number; modelUsed?: string; error?: string },
): Promise<void> {
  const d = await db();
  await d.run(
    `INSERT INTO answers (id, attempt_id, question_id, text, status, tokens_in, tokens_out, time_ms, model_used, error, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(attempt_id, question_id) DO UPDATE SET
       text = excluded.text, status = excluded.status, tokens_in = excluded.tokens_in, tokens_out = excluded.tokens_out,
       time_ms = excluded.time_ms, model_used = excluded.model_used, error = excluded.error, updated_at = excluded.updated_at`,
    [
      newId('ans'),
      attemptId,
      questionId,
      a.text ?? '',
      a.status,
      a.tokensIn ?? 0,
      a.tokensOut ?? 0,
      a.timeMs ?? 0,
      a.modelUsed ?? '',
      a.error ?? '',
      iso(),
    ],
  );
}

export async function getAnswers(attemptId: string): Promise<Answer[]> {
  const d = await db();
  const rows = await d.all<Row>(`SELECT * FROM answers WHERE attempt_id = ?`, [attemptId]);
  return rows.map(mapAnswer);
}

export interface LiveAttempt {
  attempt: Attempt;
  candidate: Candidate;
  answers: Answer[];
  marks: Mark[];
}
export interface SittingLive {
  sitting: Sitting;
  exam: Exam;
  subject: Subject;
  sections: PaperSection[];
  questions: PaperQuestion[];
  attempts: LiveAttempt[];
}

/** Everything the sitting view and marking workspace need for one sitting. */
export async function getSittingLive(sittingId: string): Promise<SittingLive | null> {
  const d = await db();
  const sRow = await d.get<Row>(`SELECT * FROM sittings WHERE id = ?`, [sittingId]);
  if (!sRow) return null;
  const sitting = mapSitting(sRow);
  const paper = await getPaper(sitting.examId);
  if (!paper) return null;
  const attRows = await d.all<Row>(`SELECT * FROM attempts WHERE sitting_id = ? ORDER BY candidate_id, attempt_no`, [sittingId]);
  const candidates = await listCandidates({ includeInactive: true });
  const candMap = new Map(candidates.map((c) => [c.id, c]));
  const attempts: LiveAttempt[] = [];
  for (const ar of attRows) {
    const attempt = mapAttempt(ar);
    const cand = candMap.get(attempt.candidateId);
    if (!cand) continue;
    const answers = await getAnswers(attempt.id);
    const markRows = await d.all<Row>(`SELECT * FROM marks WHERE attempt_id = ?`, [attempt.id]);
    attempts.push({ attempt, candidate: cand, answers, marks: markRows.map(mapMark) });
  }
  return { sitting, exam: paper.exam, subject: paper.subject, sections: paper.sections, questions: paper.questions, attempts };
}

export interface SittingSummary {
  sitting: Sitting;
  attempts: { id: string; candidateId: string; candidateName: string; initial: string; color: string; status: string; attemptNo: number; answered: number; marked: number; total: number; tokens: number; timeMs: number }[];
  totalQuestions: number;
}

export async function listSittings(examId: string): Promise<SittingSummary[]> {
  const d = await db();
  const sRows = await d.all<Row>(`SELECT * FROM sittings WHERE exam_id = ? ORDER BY created_at DESC`, [examId]);
  const totalQ = n((await d.get<Row>(`SELECT COUNT(*) AS c FROM questions WHERE exam_id = ?`, [examId]))?.c);
  const out: SittingSummary[] = [];
  for (const sr of sRows) {
    const sitting = mapSitting(sr);
    const aRows = await d.all<Row>(
      `SELECT a.*, c.name AS candidate_name, c.initial AS initial, c.color AS color,
         (SELECT COUNT(*) FROM answers an WHERE an.attempt_id = a.id AND an.status = 'answered') AS answered,
         (SELECT COUNT(*) FROM marks m WHERE m.attempt_id = a.id AND m.score IS NOT NULL) AS marked
       FROM attempts a JOIN candidates c ON c.id = a.candidate_id WHERE a.sitting_id = ? ORDER BY a.attempt_no, c.name`,
      [sitting.id],
    );
    out.push({
      sitting,
      totalQuestions: totalQ,
      attempts: aRows.map((r) => ({
        id: s(r.id),
        candidateId: s(r.candidate_id),
        candidateName: s(r.candidate_name),
        initial: s(r.initial),
        color: s(r.color),
        status: s(r.status),
        attemptNo: n(r.attempt_no),
        answered: n(r.answered),
        marked: n(r.marked),
        total: totalQ,
        tokens: n(r.tokens_in) + n(r.tokens_out),
        timeMs: n(r.time_ms),
      })),
    });
  }
  return out;
}

// ---------------------------------------------------------------------------
// marks
// ---------------------------------------------------------------------------

export async function getMarksForAttempt(attemptId: string): Promise<Mark[]> {
  const d = await db();
  const rows = await d.all<Row>(`SELECT * FROM marks WHERE attempt_id = ?`, [attemptId]);
  return rows.map(mapMark);
}

/** Save (or clear) a marker's mark for one answer. A manual change resets the moderated flag. */
export async function setMark(
  input: { attemptId: string; questionId: string; score: number | null; comment?: string; marker: string },
  actor?: string,
): Promise<void> {
  const d = await db();
  const marker = input.marker.trim() || 'Owner';
  const now = iso();
  const existing = await d.get<Row>(`SELECT * FROM marks WHERE attempt_id = ? AND question_id = ? AND marker = ?`, [
    input.attemptId,
    input.questionId,
    marker,
  ]);
  const comment = input.comment ?? (existing ? s(existing.comment) : '');
  let from: number | null = null;
  if (existing) {
    from = nOrNull(existing.score);
    await d.run(
      `UPDATE marks SET score = ?, original_score = NULL, moderated = 0, comment = ?, updated_at = ? WHERE id = ?`,
      [input.score, comment, now, s(existing.id)],
    );
  } else {
    await d.run(
      `INSERT INTO marks (id, attempt_id, question_id, marker, score, original_score, moderated, comment, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, NULL, 0, ?, ?, ?)`,
      [newId('mrk'), input.attemptId, input.questionId, marker, input.score, comment, now, now],
    );
  }
  if (from !== input.score) {
    await logAudit(actor || marker, 'mark_set', 'mark', input.attemptId, {
      attemptId: input.attemptId,
      questionId: input.questionId,
      marker,
      from,
      to: input.score,
    });
  }
}

// ---------------------------------------------------------------------------
// moderation reports
// ---------------------------------------------------------------------------

function mapModerationItem(r: Row): ModerationItem {
  return {
    id: s(r.id),
    reportId: s(r.report_id),
    attemptId: r.attempt_id ? s(r.attempt_id) : null,
    questionId: r.question_id ? s(r.question_id) : null,
    candidateName: s(r.candidate_name),
    questionNumber: s(r.question_number),
    type: s(r.type) as ModerationItemType,
    currentScore: nOrNull(r.current_score),
    suggestedScore: nOrNull(r.suggested_score),
    evidence: s(r.evidence),
    reason: s(r.reason),
    severity: (s(r.severity) === 'high' ? 'high' : s(r.severity) === 'low' ? 'low' : 'medium') as ModerationItem['severity'],
    status: (s(r.status) === 'accepted' ? 'accepted' : s(r.status) === 'rejected' ? 'rejected' : 'pending') as ModerationItem['status'],
    decidedAt: r.decided_at ? s(r.decided_at) : null,
    decidedBy: s(r.decided_by),
  };
}

export async function createModerationReport(
  input: {
    examId: string;
    sittingId: string | null;
    title: string;
    model: string;
    summary: string;
    generalComments: string;
    paperReview: PaperReview;
    sample: ModerationReport['sample'];
    items: Omit<ModerationItem, 'id' | 'reportId' | 'status' | 'decidedAt' | 'decidedBy'>[];
    tokensIn: number;
    tokensOut: number;
  },
  actor = 'Owner',
): Promise<string> {
  const d = await db();
  const id = newId('mod');
  await d.run(
    `INSERT INTO moderation_reports (id, exam_id, sitting_id, title, model, status, summary, general_comments, paper_review, sample_json, tokens_in, tokens_out, created_at)
     VALUES (?, ?, ?, ?, ?, 'complete', ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      input.examId,
      input.sittingId,
      input.title,
      input.model,
      input.summary,
      input.generalComments,
      JSON.stringify(input.paperReview),
      JSON.stringify(input.sample),
      input.tokensIn,
      input.tokensOut,
      iso(),
    ],
  );
  for (const it of input.items) {
    await d.run(
      `INSERT INTO moderation_items (id, report_id, attempt_id, question_id, candidate_name, question_number, type, current_score, suggested_score, evidence, reason, severity, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')`,
      [
        newId('mit'),
        id,
        it.attemptId,
        it.questionId,
        it.candidateName,
        it.questionNumber,
        it.type,
        it.currentScore,
        it.suggestedScore,
        it.evidence,
        it.reason,
        it.severity,
      ],
    );
  }
  await logAudit(actor, 'moderation_created', 'moderation', id, { examId: input.examId, model: input.model, items: input.items.length });
  return id;
}

export async function getModerationReport(id: string): Promise<ModerationReport | null> {
  const d = await db();
  const r = await d.get<Row>(`SELECT * FROM moderation_reports WHERE id = ?`, [id]);
  if (!r) return null;
  const items = await d.all<Row>(`SELECT * FROM moderation_items WHERE report_id = ? ORDER BY id`, [id]);
  return {
    id: s(r.id),
    examId: s(r.exam_id),
    sittingId: r.sitting_id ? s(r.sitting_id) : null,
    title: s(r.title),
    model: s(r.model),
    status: s(r.status),
    summary: s(r.summary),
    generalComments: s(r.general_comments),
    paperReview: safeJson<PaperReview>(s(r.paper_review), { difficulty: '', fairness: '', comments: '' }),
    sample: safeJson<ModerationReport['sample']>(s(r.sample_json), []),
    tokensIn: n(r.tokens_in),
    tokensOut: n(r.tokens_out),
    createdAt: s(r.created_at),
    items: items.map(mapModerationItem),
  };
}

export interface ModerationSummary {
  id: string;
  title: string;
  examId: string;
  examTitle: string;
  subjectName: string;
  model: string;
  createdAt: string;
  itemsTotal: number;
  itemsPending: number;
  itemsAccepted: number;
  itemsRejected: number;
}

export async function listModerationReports(examId?: string): Promise<ModerationSummary[]> {
  const d = await db();
  const rows = await d.all<Row>(
    `SELECT r.*, e.title AS exam_title, sub.name AS subject_name,
       (SELECT COUNT(*) FROM moderation_items i WHERE i.report_id = r.id) AS items_total,
       (SELECT COUNT(*) FROM moderation_items i WHERE i.report_id = r.id AND i.status = 'pending') AS items_pending,
       (SELECT COUNT(*) FROM moderation_items i WHERE i.report_id = r.id AND i.status = 'accepted') AS items_accepted,
       (SELECT COUNT(*) FROM moderation_items i WHERE i.report_id = r.id AND i.status = 'rejected') AS items_rejected
     FROM moderation_reports r JOIN exams e ON e.id = r.exam_id JOIN subjects sub ON sub.id = e.subject_id
     ${examId ? 'WHERE r.exam_id = ?' : ''} ORDER BY r.created_at DESC`,
    examId ? [examId] : [],
  );
  return rows.map((r) => ({
    id: s(r.id),
    title: s(r.title),
    examId: s(r.exam_id),
    examTitle: s(r.exam_title),
    subjectName: s(r.subject_name),
    model: s(r.model),
    createdAt: s(r.created_at),
    itemsTotal: n(r.items_total),
    itemsPending: n(r.items_pending),
    itemsAccepted: n(r.items_accepted),
    itemsRejected: n(r.items_rejected),
  }));
}

// ---------------------------------------------------------------------------
// report cards
// ---------------------------------------------------------------------------

function mapReportCard(r: Row): ReportCard {
  return {
    id: s(r.id),
    candidateId: s(r.candidate_id),
    year: s(r.year),
    title: s(r.title),
    snapshot: safeJson<TranscriptSnapshot>(s(r.snapshot), {} as TranscriptSnapshot),
    narrative: s(r.narrative),
    achievement: s(r.achievement),
    generatedBy: s(r.generated_by),
    createdAt: s(r.created_at),
  };
}

export async function createReportCard(input: {
  candidateId: string;
  year: string;
  title: string;
  snapshot: TranscriptSnapshot;
  narrative: string;
  achievement: string;
  generatedBy: string;
}): Promise<string> {
  const d = await db();
  const id = newId('rep');
  await d.run(
    `INSERT INTO report_cards (id, candidate_id, year, title, snapshot, narrative, achievement, generated_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [id, input.candidateId, input.year, input.title, JSON.stringify(input.snapshot), input.narrative, input.achievement, input.generatedBy, iso()],
  );
  await logAudit(input.generatedBy || 'Owner', 'report_card_created', 'report', id, {
    candidateId: input.candidateId,
    year: input.year,
    generatedBy: input.generatedBy,
  });
  return id;
}

export async function getReportCard(id: string): Promise<ReportCard | null> {
  const d = await db();
  const r = await d.get<Row>(`SELECT * FROM report_cards WHERE id = ?`, [id]);
  return r ? mapReportCard(r) : null;
}

export async function listReportCards(): Promise<ReportCard[]> {
  const d = await db();
  const rows = await d.all<Row>(`SELECT * FROM report_cards ORDER BY created_at DESC`);
  return rows.map(mapReportCard);
}

export async function getFinalGrades(subjectId: string, year: string): Promise<FinalGrade[]> {
  const d = await db();
  const rows = await d.all<Row>(`SELECT * FROM final_grades WHERE subject_id = ? AND year = ?`, [subjectId, year]);
  return rows.map((r) => ({
    id: s(r.id),
    candidateId: s(r.candidate_id),
    subjectId: s(r.subject_id),
    year: s(r.year),
    yearMark: nOrNull(r.year_mark),
    finalsMark: nOrNull(r.finals_mark),
    finalGrade: nOrNull(r.final_grade),
    yearWeight: n(r.year_weight),
    finalWeight: n(r.final_weight),
    achievement: s(r.achievement),
    computedAt: s(r.computed_at),
  }));
}

export type { SqlDb };
