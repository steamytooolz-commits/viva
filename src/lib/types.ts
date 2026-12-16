// Shared domain types for Viva (safe to import from client and server).

export type QuestionType =
  | 'multiple_choice'
  | 'short_answer'
  | 'essay'
  | 'long_answer'
  | 'table_completion'
  | 'calculation'
  | 'data_response';

export const QUESTION_TYPES: { value: QuestionType; label: string; hint: string }[] = [
  { value: 'multiple_choice', label: 'Multiple choice', hint: 'Pick one letter (A–D)' },
  { value: 'short_answer', label: 'Short answer', hint: '1–3 sentences' },
  { value: 'table_completion', label: 'Table completion', hint: 'Markdown table with blanks filled' },
  { value: 'calculation', label: 'Calculation', hint: 'Working and final answer with units' },
  { value: 'data_response', label: 'Data response', hint: 'Use the source or data given' },
  { value: 'long_answer', label: 'Long answer', hint: 'Structured paragraphs' },
  { value: 'essay', label: 'Essay', hint: 'Introduction, body, conclusion' },
];

export const QUESTION_TYPE_LABELS: Record<QuestionType, string> = Object.fromEntries(
  QUESTION_TYPES.map((t) => [t.value, t.label]),
) as Record<QuestionType, string>;

export function isQuestionType(v: unknown): v is QuestionType {
  return typeof v === 'string' && QUESTION_TYPES.some((t) => t.value === v);
}

export type ExamKind = 'year' | 'finals';

export const EXAM_KIND_LABELS: Record<ExamKind, string> = {
  year: 'Year mark',
  finals: 'Finals',
};

export const YEAR_CATEGORIES = ['Test', 'Assignment', 'Class work', 'Project', 'Practical', 'Mid-term'];
export const FINALS_CATEGORIES = ['Final exam'];

export interface Subject {
  id: string;
  name: string;
  code: string;
  yearLabel: string;
  yearWeight: number;
  finalWeight: number;
  createdAt: string;
}

export interface Candidate {
  id: string;
  name: string;
  provider: string;
  modelId: string;
  initial: string;
  color: string;
  active: boolean;
  createdAt: string;
}

export interface Exam {
  id: string;
  subjectId: string;
  title: string;
  kind: ExamKind;
  category: string;
  term: string;
  year: string;
  durationMinutes: number;
  instructions: string;
  weight: number;
  totalMarks: number;
  createdAt: string;
  updatedAt: string;
}

export interface Section {
  id: string;
  examId: string;
  title: string;
  instructions: string;
  position: number;
  marks: number;
}

export interface Question {
  id: string;
  examId: string;
  sectionId: string;
  number: string;
  position: number;
  type: QuestionType;
  text: string;
  context: string;
  marks: number;
  options: string[];
}

export interface Rubric {
  id: string;
  questionId: string;
  content: string;
  updatedAt: string;
}

export interface Sitting {
  id: string;
  examId: string;
  label: string;
  createdAt: string;
  completedAt: string | null;
}

export type AnswerStatus = 'waiting' | 'thinking' | 'answered' | 'failed';

export interface Attempt {
  id: string;
  sittingId: string;
  examId: string;
  candidateId: string;
  attemptNo: number;
  status: 'pending' | 'running' | 'completed' | 'partial' | 'failed';
  startedAt: string | null;
  completedAt: string | null;
  tokensIn: number;
  tokensOut: number;
  timeMs: number;
  modelUsed: string;
  error: string;
}

export interface Answer {
  id: string;
  attemptId: string;
  questionId: string;
  text: string;
  status: AnswerStatus;
  tokensIn: number;
  tokensOut: number;
  timeMs: number;
  modelUsed: string;
  error: string;
  updatedAt: string;
}

export interface Mark {
  id: string;
  attemptId: string;
  questionId: string;
  marker: string;
  score: number | null;
  originalScore: number | null;
  moderated: boolean;
  comment: string;
  createdAt: string;
  updatedAt: string;
}

export type ModerationItemType = 'over_mark' | 'under_mark' | 'consistency' | 'fairness' | 'difficulty' | 'evidence';

export interface ModerationItem {
  id: string;
  reportId: string;
  attemptId: string | null;
  questionId: string | null;
  candidateName: string;
  questionNumber: string;
  type: ModerationItemType;
  currentScore: number | null;
  suggestedScore: number | null;
  evidence: string;
  reason: string;
  severity: 'low' | 'medium' | 'high';
  status: 'pending' | 'accepted' | 'rejected';
  decidedAt: string | null;
  decidedBy: string;
}

export interface PaperReview {
  difficulty: string;
  fairness: string;
  comments: string;
}

export interface ModerationReport {
  id: string;
  examId: string;
  sittingId: string | null;
  title: string;
  model: string;
  status: string;
  summary: string;
  generalComments: string;
  paperReview: PaperReview;
  sample: { attemptId: string; candidateName: string; questionId: string; questionNumber: string }[];
  tokensIn: number;
  tokensOut: number;
  createdAt: string;
  items: ModerationItem[];
}

export interface AuditEntry {
  id: string;
  at: string;
  actor: string;
  action: string;
  entity: string;
  entityId: string;
  details: string;
}

export interface FinalGrade {
  id: string;
  candidateId: string;
  subjectId: string;
  year: string;
  yearMark: number | null;
  finalsMark: number | null;
  finalGrade: number | null;
  yearWeight: number;
  finalWeight: number;
  achievement: string;
  computedAt: string;
}

export interface TranscriptRow {
  examId: string;
  subjectId: string;
  subjectName: string;
  examTitle: string;
  kind: ExamKind;
  category: string;
  term: string;
  date: string | null;
  taken: boolean;
  attempts: number;
  rawScore: number | null;
  rawTotal: number;
  rawPercentage: number | null;
  moderated: boolean;
  moderatedScore: number | null;
  moderatedPercentage: number | null;
  finalPercentage: number | null;
  comment: string;
  marker: string;
  timeMs: number;
  tokensIn: number;
  tokensOut: number;
}

export interface SubjectSummary {
  subjectId: string;
  subjectName: string;
  subjectCode: string;
  yearMark: number | null;
  finalsMark: number | null;
  finalGrade: number | null;
  yearWeight: number;
  finalWeight: number;
  achievement: string;
  yearAssessments: number;
  yearTaken: number;
}

export interface TranscriptNarrative {
  strengths: string[];
  weaknesses: string[];
  overall: string;
}

export interface TranscriptSnapshot {
  candidate: { id: string; name: string; provider: string; modelId: string; initial: string };
  year: string;
  school: string;
  generatedAt: string;
  rows: TranscriptRow[];
  subjects: SubjectSummary[];
  overall: { assessments: number; taken: number; average: number | null; achievement: string };
  narrative: TranscriptNarrative;
  generatedBy: string;
  source: 'ai' | 'sample' | 'computed';
}

export interface ReportCard {
  id: string;
  candidateId: string;
  year: string;
  title: string;
  snapshot: TranscriptSnapshot;
  narrative: string;
  achievement: string;
  generatedBy: string;
  createdAt: string;
}

export interface ParsedQuestion {
  number: string;
  text: string;
  context: string;
  type: QuestionType;
  marks: number;
  marksEstimated: boolean;
  options: string[];
  memo: string;
}

export interface ParsedSection {
  title: string;
  instructions: string;
  questions: ParsedQuestion[];
}

export interface ParsedExam {
  title: string;
  durationMinutes: number;
  instructions: string;
  sections: ParsedSection[];
  totalMarks: number;
  warnings: string[];
}

export interface ModelEntry {
  id: string; // stable id, also candidate id when it exists
  name: string;
  provider: string;
  modelId: string;
  initial: string;
  color: string;
}

export interface AppSettings {
  apiBaseUrl: string;
  apiKey: string; // server only; never sent to the client unmasked
  hasApiKey: boolean;
  models: ModelEntry[];
  chiefModel: string; // model id used by the Chief AI Examiner
  parserModel: string; // model id used to parse papers ("" = first model)
  reportModel: string; // model id used by the report creator ("" = chief model)
  schoolName: string;
  yearLabel: string;
  ownerName: string;
}

export const DEFAULT_SETTINGS: AppSettings = {
  apiBaseUrl: 'https://api.openai.com/v1',
  apiKey: '',
  hasApiKey: false,
  models: [],
  chiefModel: '',
  parserModel: '',
  reportModel: '',
  schoolName: 'Viva AI Examination Board',
  yearLabel: new Date().getFullYear().toString(),
  ownerName: 'Owner',
};
