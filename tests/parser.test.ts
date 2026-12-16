import { describe, expect, it } from 'vitest';
import {
  classifyQuestion,
  extractMarks,
  normalizeParsedExam,
  parseDurationMinutes,
  parseExamText,
  splitInlineOptions,
} from '@/lib/parser';

const PAPER = `
END OF TERM EXAMINATION — BIOLOGY
Time allowed: 1 hour 30 minutes
Total marks: 31
Instructions: Answer ALL questions. Write your answers in the spaces provided.

SECTION A: MULTIPLE CHOICE [4 marks]

1. Which organelle is the main site of ATP synthesis in a cell? [1]
A. Ribosome
B. Mitochondrion
C. Golgi apparatus
D. Nucleus

2. Which of the following are products of photosynthesis? [1]
A. Glucose and oxygen   B. Carbon dioxide and water   C. ATP and water   D. Nitrogen and oxygen

3. A cell is placed in a hypertonic solution. What happens to the cell? [1]
A) It swells and bursts
B) It stays the same
C) It shrinks (crenates)
D) It divides

4. Which process moves water across a semi-permeable membrane? [1]
A. Osmosis
B. Diffusion
C. Active transport
D. Respiration

SECTION B: SHORT ANSWER AND CALCULATION

5. Define the term "osmosis". [2]

6. A student counts 48 cells in 3 fields of view, each with an area of 0.2 mm².
(a) Calculate the average number of cells per mm². [2]
(b) Suggest one source of error in this method. [1]

7. Study the table below and answer the questions that follow.

| Solution | Solute concentration (mol/dm³) | Mass of potato before (g) | Mass of potato after (g) |
| --- | --- | --- | --- |
| A | 0.0 | 2.50 | 3.10 |
| B | 0.2 | 2.48 | 2.60 |
| C | 0.4 | 2.52 | 2.50 |
| D | 0.6 | 2.50 | 2.30 |

(a) Calculate the percentage change in mass for the potato in solution A. Show your working. [3]
(b) Using the data in the table, estimate the solute concentration of the potato cells. Explain your answer. [3]

SECTION C: EXTENDED RESPONSE

8. "Enzymes are specific in their action." Discuss this statement with reference to the lock-and-key model and the effect of temperature and pH on enzyme activity. [10]

9. Describe how the structure of the villi in the small intestine is adapted for absorption. [6]
`;

describe('parseExamText', () => {
  const exam = parseExamText(PAPER);

  it('reads the header: title, duration, instructions and total marks', () => {
    expect(exam.title).toContain('BIOLOGY');
    expect(exam.durationMinutes).toBe(90);
    expect(exam.instructions).toMatch(/Answer ALL questions/);
    expect(exam.totalMarks).toBe(31);
    expect(exam.warnings).toEqual([]);
  });

  it('finds the three sections', () => {
    expect(exam.sections).toHaveLength(3);
    expect(exam.sections[0].title).toBe('Section A: MULTIPLE CHOICE');
    expect(exam.sections[1].title).toBe('Section B: SHORT ANSWER AND CALCULATION');
    expect(exam.sections[2].title).toBe('Section C: EXTENDED RESPONSE');
  });

  it('reads multiple-choice questions with line and inline options', () => {
    const qs = exam.sections[0].questions;
    expect(qs.map((q) => q.number)).toEqual(['1', '2', '3', '4']);
    expect(qs.every((q) => q.type === 'multiple_choice')).toBe(true);
    expect(qs.every((q) => q.marks === 1)).toBe(true);
    expect(qs[0].options).toEqual(['A. Ribosome', 'B. Mitochondrion', 'C. Golgi apparatus', 'D. Nucleus']);
    expect(qs[1].options).toEqual([
      'A. Glucose and oxygen',
      'B. Carbon dioxide and water',
      'C. ATP and water',
      'D. Nitrogen and oxygen',
    ]);
    expect(qs[1].text).toBe('Which of the following are products of photosynthesis?');
    expect(qs[2].options[2]).toBe('C. It shrinks (crenates)');
  });

  it('splits sub-parts (a), (b) into numbered questions with the stem as context', () => {
    const qs = exam.sections[1].questions;
    expect(qs.map((q) => q.number)).toEqual(['5', '6(a)', '6(b)', '7(a)', '7(b)']);
    const a = qs.find((q) => q.number === '6(a)')!;
    const b = qs.find((q) => q.number === '6(b)')!;
    expect(a.context).toMatch(/counts 48 cells/);
    expect(a.text).toBe('Calculate the average number of cells per mm².');
    expect(a.marks).toBe(2);
    expect(b.marks).toBe(1);
    expect(a.type).toBe('calculation');
  });

  it('keeps markdown tables inside the question text and classifies data response', () => {
    const a = exam.sections[1].questions.find((q) => q.number === '7(a)')!;
    const b = exam.sections[1].questions.find((q) => q.number === '7(b)')!;
    expect(a.context).toMatch(/Study the table below/);
    expect(a.context).toMatch(/\| Solution \|/);
    expect(a.type).toBe('calculation');
    expect(b.type).toBe('data_response');
    expect(b.marks).toBe(3);
  });

  it('classifies essay and long-answer questions', () => {
    const qs = exam.sections[2].questions;
    expect(qs.map((q) => q.number)).toEqual(['8', '9']);
    expect(qs[0].type).toBe('essay');
    expect(qs[0].marks).toBe(10);
    expect(qs[1].type).toBe('long_answer');
    expect(qs[1].marks).toBe(6);
  });
});

describe('sub-part marks', () => {
  it('uses the parts own marks and ignores the parent total', () => {
    const exam = parseExamText(`1. Read the passage and answer the questions. [6]\n(a) Name two features [2]\n(b) Explain their use [4]`);
    const qs = exam.sections[0].questions;
    expect(qs.map((q) => [q.number, q.marks])).toEqual([
      ['1(a)', 2],
      ['1(b)', 4],
    ]);
    expect(qs[0].context).toBe('Read the passage and answer the questions.');
    expect(exam.totalMarks).toBe(6);
  });

  it('splits a parent total across unmarked parts', () => {
    const exam = parseExamText(`1. Answer both parts. [6]\n(a) Define X.\n(b) Define Y.\n(c) Define Z.`);
    const qs = exam.sections[0].questions;
    expect(qs.map((q) => q.marks)).toEqual([2, 2, 2]);
    expect(qs.every((q) => q.marksEstimated)).toBe(true);
  });

  it('handles odd totals without losing marks', () => {
    const exam = parseExamText(`1. Answer all parts. [5]\n(a) One\n(b) Two\n(c) Three`);
    const marks = exam.sections[0].questions.map((q) => q.marks);
    expect(marks.reduce((a, b) => a + b, 0)).toBe(5);
    expect(marks).toEqual([1.5, 1.5, 2]);
  });

  it('gives a single unmarked part the parent marks', () => {
    const exam = parseExamText(`2. Explain the process. [4]\n(a) In detail.`);
    expect(exam.sections[0].questions[0].marks).toBe(4);
    expect(exam.sections[0].questions[0].number).toBe('2(a)');
  });
});

describe('marks and warnings', () => {
  it('extracts marks in several formats', () => {
    expect(extractMarks('Define osmosis. [2]')).toEqual({ text: 'Define osmosis.', marks: 2 });
    expect(extractMarks('Explain why. (4 marks)')).toEqual({ text: 'Explain why.', marks: 4 });
    expect(extractMarks('Calculate the rate. – 3 marks')).toEqual({ text: 'Calculate the rate.', marks: 3 });
    expect(extractMarks('What is 6 x 7?')).toEqual({ text: 'What is 6 x 7?' });
    expect(extractMarks('Complete the table [Total: 12 marks]')).toEqual({ text: 'Complete the table', marks: 12 });
  });

  it('estimates marks when none are given and flags it', () => {
    const exam = parseExamText(`1. Define osmosis.\n2. Which is a noble gas?\nA. Oxygen\nB. Helium\nC. Iron\nD. Sodium`);
    const [q1, q2] = exam.sections[0].questions;
    expect(q1.type).toBe('short_answer');
    expect(q1.marksEstimated).toBe(true);
    expect(q1.marks).toBe(2);
    expect(q2.type).toBe('multiple_choice');
    expect(q2.marks).toBe(1);
  });

  it('warns when the stated total does not match the questions', () => {
    const exam = parseExamText(`Total marks: 50\n1. Define osmosis. [2]\n2. Define diffusion. [3]`);
    expect(exam.totalMarks).toBe(5);
    expect(exam.warnings.join(' ')).toMatch(/states 50 marks.*add up to 5/);
  });

  it('parses durations', () => {
    expect(parseDurationMinutes('Time allowed: 2 hours')).toBe(120);
    expect(parseDurationMinutes('Duration: 45 minutes')).toBe(45);
    expect(parseDurationMinutes('1 hour 30 minutes')).toBe(90);
    expect(parseDurationMinutes('no time given')).toBeNull();
  });

  it('never throws on plain prose and returns one question', () => {
    const exam = parseExamText('Write an essay on the causes of the First World War.');
    expect(exam.sections[0].questions).toHaveLength(1);
    expect(exam.sections[0].questions[0].type).toBe('essay');
    expect(exam.sections[0].questions[0].text).toMatch(/First World War/);
    expect(exam.warnings.length).toBeGreaterThan(0);
  });

  it('handles empty input without throwing', () => {
    const exam = parseExamText('   \n  ');
    expect(exam.sections).toHaveLength(1);
    expect(exam.sections[0].questions).toHaveLength(0);
    expect(exam.totalMarks).toBe(0);
  });
});

describe('classifyQuestion and helpers', () => {
  it('classifies by cues', () => {
    expect(classifyQuestion('Complete the table below.', [], 4)).toBe('table_completion');
    expect(classifyQuestion('Calculate the mean rate of reaction.', [], 3)).toBe('calculation');
    expect(classifyQuestion('Study the extract below and answer the questions.', [], 8)).toBe('data_response');
    expect(classifyQuestion('To what extent was the treaty fair?', [], 15)).toBe('essay');
    expect(classifyQuestion('Explain how the heart pumps blood.', [], 6)).toBe('long_answer');
    expect(classifyQuestion('Name the gas released.', [], 1)).toBe('short_answer');
  });

  it('splits inline options', () => {
    expect(splitInlineOptions('Pick one A. one B. two C. three')).toEqual({
      stem: 'Pick one',
      options: ['A. one', 'B. two', 'C. three'],
    });
    expect(splitInlineOptions('No options here at all.')).toBeNull();
  });
});

describe('normalizeParsedExam (AI output)', () => {
  it('accepts loosely shaped JSON and repairs weak questions', () => {
    const out = normalizeParsedExam({
      title: 'AI Paper',
      duration: '90 minutes',
      sections: [
        {
          name: 'Section A',
          questions: [
            { number: '1', question: 'Pick the correct one', type: 'multiple_choice', options: ['Alpha', 'Beta'], mark: '2' },
            { label: '2', stem: 'Describe how light intensity affects the rate of photosynthesis.', type: 'nonsense', marks: null, markScheme: 'Light + CO2 -> glucose' },
          ],
        },
      ],
    })!;
    expect(out).not.toBeNull();
    expect(out.title).toBe('AI Paper');
    expect(out.durationMinutes).toBe(90);
    expect(out.sections[0].title).toBe('Section A');
    const [q1, q2] = out.sections[0].questions;
    expect(q1.type).toBe('multiple_choice');
    expect(q1.options).toEqual(['A. Alpha', 'B. Beta']);
    expect(q1.marks).toBe(2);
    expect(q2.type).toBe('long_answer');
    expect(q2.marksEstimated).toBe(true);
    expect(q2.memo).toBe('Light + CO2 -> glucose');
    expect(out.totalMarks).toBe(q1.marks + q2.marks);
  });

  it('downgrades multiple choice without options and rejects empty payloads', () => {
    const out = normalizeParsedExam({
      questions: [{ text: 'Which one?', type: 'multiple_choice', options: [], marks: 1 }, { text: 'Calculate 2+2', type: 'calculation', marks: 2 }],
    })!;
    expect(out.sections[0].questions[0].type).toBe('short_answer');
    expect(out.sections[0].questions[1].type).toBe('calculation');
    expect(normalizeParsedExam({ sections: [] })).toBeNull();
    expect(normalizeParsedExam('nope')).toBeNull();
    expect(normalizeParsedExam({ sections: [{ questions: [{ marks: 3 }] }] })).toBeNull();
  });
});
