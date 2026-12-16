// Types shared by the sitting page (server) and the SittingRunner (client).

import type { Answer, Attempt, Candidate, Exam, Mark, Question, Section, Sitting, Subject } from './types';

export interface RunnerQuestion extends Question {
  memo: string;
}
export interface RunnerSection extends Section {
  questions: RunnerQuestion[];
}
export interface RunnerAttempt {
  id: string;
  attempt: Attempt;
  candidate: Candidate;
  answers: Answer[];
  marks: Mark[];
}
export type RawRunnerAttempt = Omit<RunnerAttempt, 'id'>;
export interface RunnerLive {
  sitting: Sitting;
  exam: Exam;
  subject: Subject;
  sections: RunnerSection[];
  questions: RunnerQuestion[];
  attempts: RunnerAttempt[];
}
export type RawRunnerLive = Omit<RunnerLive, 'attempts'> & { attempts: RawRunnerAttempt[] };

/** Add the attempt id (the live API returns attempt.id inside the attempt object). */
export function withAttemptIds(raw: RawRunnerLive): RunnerLive {
  return { ...raw, attempts: raw.attempts.map((a) => ({ ...a, id: a.attempt.id })) };
}
