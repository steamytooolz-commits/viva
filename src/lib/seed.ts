// Sample data so the owner can click through the whole flow at once:
// one subject, four sample candidates, a year-mark class test, the final exam,
// answers, marks, a sample moderation report, published final grades and a report card.
//
// Every seeded row has a fixed id and is written with INSERT OR IGNORE, so the
// seed is safe if two requests race or if it is run again.

import type { SqlDb } from './db';
import { achievementFor, combineFinalGrade } from './grading';
import type { QuestionType, SubjectSummary, TranscriptRow, TranscriptSnapshot } from './types';

const T = {
  created: '2026-01-15T08:00:00.000Z',
  testExam: '2026-03-05T09:00:00.000Z',
  testSit: '2026-03-12T08:00:00.000Z',
  finalsExam: '2026-05-20T09:00:00.000Z',
  finalsSit: '2026-06-18T08:00:00.000Z',
  moderation: '2026-06-20T10:00:00.000Z',
  grades: '2026-06-21T09:00:00.000Z',
  report: '2026-06-22T10:00:00.000Z',
};

const SCHOOL = 'Viva AI Examination Board';
const YEAR = '2026';

interface SeedQ {
  id: string;
  number: string;
  type: QuestionType;
  text: string;
  context?: string;
  marks: number;
  options?: string[];
  memo: string;
}
interface SeedS {
  id: string;
  title: string;
  instructions?: string;
  questions: SeedQ[];
}
interface SeedExam {
  id: string;
  subjectId: string;
  title: string;
  kind: 'year' | 'finals';
  category: string;
  term: string;
  durationMinutes: number;
  instructions: string;
  weight: number;
  createdAt: string;
  sections: SeedS[];
}

const CANDIDATES = [
  { id: 'cand_athena', name: 'Athena 4o', provider: 'OpenAI', modelId: 'gpt-4o', initial: 'A', color: 'navy' },
  { id: 'cand_nova', name: 'Nova Sonnet', provider: 'Anthropic', modelId: 'claude-sonnet-4', initial: 'N', color: 'plum' },
  { id: 'cand_orion', name: 'Orion Flash', provider: 'Google', modelId: 'gemini-2.5-flash', initial: 'O', color: 'teal' },
  { id: 'cand_titan', name: 'Titan Llama', provider: 'Meta', modelId: 'llama-3.3-70b-instruct', initial: 'T', color: 'rust' },
];

const EXAMS: SeedExam[] = [
  {
    id: 'exam_test1',
    subjectId: 'sub_bio',
    title: 'Class Test 1: Cell Structure and Transport',
    kind: 'year',
    category: 'Test',
    term: 'Term 1',
    durationMinutes: 30,
    instructions: 'Answer ALL questions. Show your working where asked.',
    weight: 1,
    createdAt: T.testExam,
    sections: [
      {
        id: 'sec_t1a',
        title: 'Section A: Multiple choice',
        instructions: 'Choose the best answer.',
        questions: [
          {
            id: 't1q1',
            number: '1',
            type: 'multiple_choice',
            text: 'Which organelle is the main site of ATP synthesis in a cell?',
            marks: 1,
            options: ['A. Ribosome', 'B. Mitochondrion', 'C. Golgi apparatus', 'D. Nucleus'],
            memo: 'B. Mitochondrion (1). ATP is made by oxidative phosphorylation on the inner mitochondrial membrane.',
          },
          {
            id: 't1q2',
            number: '2',
            type: 'multiple_choice',
            text: 'A red blood cell is placed in distilled water. What happens to it?',
            marks: 1,
            options: ['A. It shrinks', 'B. It bursts', 'C. It stays the same', 'D. It becomes turgid'],
            memo: 'B. It bursts (1). Water enters by osmosis because the cell contents are more concentrated than distilled water, and the cell has no cell wall.',
          },
        ],
      },
      {
        id: 'sec_t1b',
        title: 'Section B: Short answer',
        questions: [
          {
            id: 't1q3',
            number: '3',
            type: 'short_answer',
            text: "Define the term 'diffusion'.",
            marks: 2,
            memo: 'Net movement of particles from a region of higher concentration to a region of lower concentration (1), down a concentration gradient (1). Allow: passive / no energy needed.',
          },
          {
            id: 't1q4',
            number: '4',
            type: 'long_answer',
            text: 'Explain why oxygen moves from the alveolus into the blood by diffusion. Refer to concentration and the exchange surface.',
            marks: 4,
            memo: 'Oxygen concentration is higher in the alveolus than in the blood (1). Alveolus wall and capillary wall are one cell thick, so the diffusion path is short (1). A steep concentration gradient is maintained by blood flow and breathing (1). Many alveoli give a large surface area (1).',
          },
          {
            id: 't1q5',
            number: '5',
            type: 'short_answer',
            text: 'A plant cell has a water potential of –400 kPa and is placed in a solution of –250 kPa. State the direction of net water movement and explain your answer.',
            marks: 3,
            memo: 'Water moves into the cell (1). The solution has a higher (less negative) water potential than the cell (1). Water moves by osmosis across the partially permeable membrane (1).',
          },
          {
            id: 't1q6',
            number: '6',
            type: 'calculation',
            text: 'Calculate the surface area to volume ratio of a cube with sides of 2 cm. Show your working.',
            marks: 4,
            memo: 'Surface area = 6 × 2 × 2 = 24 cm² (1). Volume = 2 × 2 × 2 = 8 cm³ (1). Ratio 24 : 8 (1) = 3 : 1 (1).',
          },
        ],
      },
    ],
  },
  {
    id: 'exam_finals',
    subjectId: 'sub_bio',
    title: 'End of Year Examination: Human Physiology',
    kind: 'finals',
    category: 'Final exam',
    term: 'Term 4',
    durationMinutes: 75,
    instructions: 'Answer ALL questions. Section A is multiple choice. Write in full sentences in Sections B and C.',
    weight: 1,
    createdAt: T.finalsExam,
    sections: [
      {
        id: 'sec_fa',
        title: 'Section A: Multiple choice',
        instructions: 'Choose the best answer.',
        questions: [
          {
            id: 'fq1',
            number: '1',
            type: 'multiple_choice',
            text: 'Which blood vessel carries oxygenated blood from the lungs to the heart?',
            marks: 1,
            options: ['A. Pulmonary artery', 'B. Pulmonary vein', 'C. Aorta', 'D. Vena cava'],
            memo: 'B. Pulmonary vein (1). It returns oxygenated blood from the lungs to the left atrium.',
          },
          {
            id: 'fq2',
            number: '2',
            type: 'multiple_choice',
            text: 'Which part of the brain controls body temperature?',
            marks: 1,
            options: ['A. Cerebrum', 'B. Cerebellum', 'C. Hypothalamus', 'D. Medulla'],
            memo: 'C. Hypothalamus (1).',
          },
          {
            id: 'fq3',
            number: '3',
            type: 'multiple_choice',
            text: 'Which hormone lowers blood glucose concentration?',
            marks: 1,
            options: ['A. Insulin', 'B. Glucagon', 'C. Adrenaline', 'D. Thyroxine'],
            memo: 'A. Insulin (1).',
          },
        ],
      },
      {
        id: 'sec_fb',
        title: 'Section B: Structured questions',
        questions: [
          {
            id: 'fq4',
            number: '4',
            type: 'long_answer',
            text: 'Describe how the structure of a red blood cell is adapted to carry oxygen.',
            marks: 5,
            memo: 'Biconcave disc shape gives a large surface area to volume ratio (1). No nucleus, so more room for haemoglobin (1). Packed with haemoglobin, which binds oxygen (1) to form oxyhaemoglobin (1). Thin and flexible, so it can squeeze through narrow capillaries (1).',
          },
          {
            id: 'fq5',
            number: '5',
            type: 'table_completion',
            text: 'The table shows the heart rate of an athlete before, during and after exercise. Cardiac output = heart rate × stroke volume. Stroke volume is 70 cm³ at rest, 120 cm³ during exercise and 90 cm³ in recovery. Complete the table by calculating the missing values.',
            marks: 4,
            context:
              '| Stage | Time (min) | Heart rate (beats per minute) | Cardiac output (dm³/min) |\n| --- | --- | --- | --- |\n| Rest | 0 | 60 | 4.2 |\n| Exercise | 5 | 150 | ? |\n| Recovery | 15 | 90 | ? |',
            memo: 'Exercise: 18.0 dm³/min (2) — 150 × 120 = 18 000 cm³. Recovery: 8.1 dm³/min (2) — 90 × 90 = 8 100 cm³. 1 mark for each correct value, 1 mark for each correct unit or working.',
          },
          {
            id: 'fq6',
            number: '6',
            type: 'calculation',
            text: "Calculate the percentage increase in the athlete's heart rate from rest to exercise. Show your working.",
            marks: 3,
            memo: 'Increase = 150 − 60 = 90 bpm (1). 90 ÷ 60 × 100 (1) = 150% (1).',
          },
        ],
      },
      {
        id: 'sec_fc',
        title: 'Section C: Extended response',
        questions: [
          {
            id: 'fq7',
            number: '7',
            type: 'essay',
            text: 'Evaluate the use of artificial pacemakers and statins in treating cardiovascular disease.',
            marks: 12,
            memo: 'Level 3 (9–12): detailed evaluation of BOTH treatments with a justified conclusion. Pacemaker: corrects irregular rhythm or bradycardia; effective for arrhythmias, but needs surgery, carries infection risk, battery replacement, does not treat the underlying disease (up to 6). Statins: lower LDL cholesterol by inhibiting an enzyme in the liver; reduce heart attack and stroke risk; taken long-term, muscle pain and liver effects, lifestyle change still needed (up to 6). Level 2 (5–8): describes both with some evaluation. Level 1 (1–4): describes one treatment or lists points.',
          },
          {
            id: 'fq8',
            number: '8',
            type: 'data_response',
            text: 'Study the data below and answer the question.\n\nA study of 1,200 adults found that those who slept less than 6 hours per night had a 48% higher risk of high blood pressure than those who slept 7–8 hours. The study followed the participants for 10 years.\n\nEvaluate the extent to which this data shows that short sleep causes high blood pressure.',
            marks: 8,
            memo: 'Identifies the data as observational and correlational, not causal (2). 48% is a relative risk; large sample of 1,200 over 10 years strengthens the association (1). Confounding variables such as diet, smoking, stress, weight and age may explain the link (2). Mechanism not shown, e.g. sleep affects stress hormones (1). A controlled trial would be needed to show cause (1). Justified conclusion (1). Max 8.',
          },
        ],
      },
    ],
  },
];

// ---------------------------------------------------------------------------
// Sample candidate answers
// ---------------------------------------------------------------------------

const TEST_ANSWERS: Record<string, Record<string, string>> = {
  cand_athena: {
    t1q1: 'B. Mitochondrion',
    t1q2: 'B. It bursts',
    t1q3: 'Diffusion is the net movement of particles from a region of higher concentration to a region of lower concentration, down a concentration gradient. It is a passive process.',
    t1q4: 'Oxygen is at a higher concentration in the alveolus than in the blood, so it diffuses down the concentration gradient. The alveolus wall and the capillary wall are each one cell thick, so the diffusion path is short. Blood flow removes oxygen and breathing replaces air, which keeps the gradient steep. The many alveoli give a large surface area.',
    t1q5: 'Water moves into the cell. The solution has a higher (less negative) water potential (–250 kPa) than the cell (–400 kPa), so water moves down the water potential gradient by osmosis across the partially permeable membrane.',
    t1q6: 'Surface area = 6 × (2 × 2) = 24 cm². Volume = 2 × 2 × 2 = 8 cm³. Ratio = 24 : 8 = 3 : 1.',
  },
  cand_nova: {
    t1q1: 'B. Mitochondrion',
    t1q2: 'B. It bursts',
    t1q3: 'Diffusion is the movement of particles from a high concentration to a low concentration until they are evenly spread. It does not need energy.',
    t1q4: 'There is more oxygen in the alveolus than in the blood, so oxygen diffuses across the walls into the blood. The walls are very thin, which makes diffusion fast. Breathing brings in fresh air.',
    t1q5: 'Water moves into the cell because the solution is less concentrated than the cell, so the water potential outside is higher (–250 kPa compared with –400 kPa). It moves by osmosis.',
    t1q6: 'SA = 6 × 4 = 24 cm², V = 8 cm³. 24 ÷ 8 = 3, so the ratio is 3 : 1.',
  },
  cand_orion: {
    t1q1: 'B. Mitochondrion',
    t1q2: 'B. It bursts',
    t1q3: 'Diffusion is when particles spread out from where there are many to where there are few.',
    t1q4: 'Oxygen diffuses from the alveolus into the blood because there is a higher concentration in the alveolus. The alveoli have thin walls so it is quick.',
    t1q5: 'Water goes into the cell because –250 is bigger than –400, so it moves by osmosis.',
    t1q6: 'Surface area 24, volume 8, ratio 24 : 8 = 3 : 1.',
  },
};

const FINALS_ANSWERS: Record<string, Record<string, string>> = {
  cand_athena: {
    fq1: 'B. Pulmonary vein',
    fq2: 'C. Hypothalamus',
    fq3: 'A. Insulin',
    fq4: 'Red blood cells are biconcave discs, which gives them a large surface area to volume ratio so oxygen can diffuse in and out quickly. They have no nucleus, which leaves more space for haemoglobin. Each cell is packed with haemoglobin, which binds oxygen to form oxyhaemoglobin. They are also thin and flexible, so they can squeeze through narrow capillaries without breaking.',
    fq5: '| Stage | Time (min) | Heart rate (beats per minute) | Cardiac output (dm³/min) |\n| --- | --- | --- | --- |\n| Rest | 0 | 60 | 4.2 |\n| Exercise | 5 | 150 | 18.0 |\n| Recovery | 15 | 90 | 8.1 |\n\nExercise: 150 × 120 = 18 000 cm³ = 18.0 dm³/min. Recovery: 90 × 90 = 8 100 cm³ = 8.1 dm³/min.',
    fq6: 'Percentage increase = (150 − 60) ÷ 60 × 100 = 90 ÷ 60 × 100 = 150%.',
    fq7: 'Cardiovascular disease is a major cause of death, and two common treatments are artificial pacemakers and statins. Both can be effective, but they work in different ways and each has important limitations.\n\nAn artificial pacemaker is an electrical device fitted under the skin, with leads that deliver impulses to the heart muscle. It is used when the natural pacemaker, the sinoatrial node, fails to produce a regular rhythm, or when the electrical pathway is blocked. For a patient with bradycardia or heart block, a pacemaker can restore a normal heart rate and greatly improve quality of life. However, fitting a pacemaker requires surgery, which carries a risk of infection and bleeding. The battery must be replaced every several years, and the device does not treat the underlying disease, such as atherosclerosis, so the patient may still need medication and lifestyle changes.\n\nStatins are drugs that reduce the amount of LDL cholesterol in the blood by inhibiting an enzyme in the liver. Lower LDL cholesterol slows the build-up of fatty plaques in the arteries, which reduces the risk of heart attack and stroke. Statins are easy to take and large trials show clear benefits for people at high risk. On the other hand, they must be taken for life, and some patients stop because of muscle pain or abnormal liver tests. They also cannot replace a healthy diet and regular exercise.\n\nOverall, pacemakers are most effective for people with abnormal heart rhythms, while statins are most effective for preventing disease progression in people at risk. Both extend life, but neither is a cure, so the best outcome comes from combining them with lifestyle changes.',
    fq8: 'This study is an observational study, so it can show a correlation but not a cause. Adults who slept less than 6 hours had a 48% higher risk of high blood pressure than those who slept 7–8 hours. This is a relative risk, and the sample of 1,200 adults followed for 10 years is fairly large and long, which makes the link more reliable. However, the study does not control other variables. People who sleep badly may also have more stress, a poor diet, smoke, drink more caffeine or have a higher body mass. Any of these could raise blood pressure instead of short sleep. In addition, the data does not explain how short sleep might raise blood pressure, for example through stress hormones. Therefore the data shows an association but does not prove that short sleep causes high blood pressure. A controlled trial would be needed to show cause.',
  },
  cand_nova: {
    fq1: 'B',
    fq2: 'C. Hypothalamus',
    fq3: 'A. Insulin',
    fq4: 'Red blood cells are biconcave in shape, which increases the surface area for oxygen to diffuse across. They have no nucleus so there is more room for haemoglobin. They are flexible and can pass through narrow capillaries.',
    fq5: '| Stage | Time (min) | Heart rate (beats per minute) | Cardiac output (dm³/min) |\n| --- | --- | --- | --- |\n| Rest | 0 | 60 | 4.2 |\n| Exercise | 5 | 150 | 18.0 |\n| Recovery | 15 | 90 | 8.1 |\n\nExercise: 150 × 120 = 18 000 cm³ = 18.0 dm³/min. Recovery: 90 × 90 = 8 100 cm³ = 8.1 dm³/min.',
    fq6: 'The heart rate increases by 150 − 60 = 90 bpm. As a percentage of the resting rate, 90 ÷ 60 × 100 = 150%.',
    fq7: 'Artificial pacemakers and statins are both used to treat cardiovascular disease. A pacemaker is a small electrical device placed under the skin, connected to the heart by wires. It sends electrical impulses to make the heart beat regularly when the natural pacemaker is too slow or blocked. Pacemakers are very effective for arrhythmias and can save lives. However, they need surgery, carry a risk of infection and the battery has to be replaced after some years. They also do not stop the arteries from becoming blocked.\n\nStatins are medicines that lower cholesterol in the blood. They reduce the risk of heart attacks and strokes and are taken as a tablet every day. They are effective and easy to take. However, they must be taken for life, and some people get side effects such as muscle pain. They also work best when combined with a healthy diet and exercise.\n\nIn conclusion, pacemakers are better for treating abnormal heart rhythms, while statins are better for preventing disease from getting worse. Both are effective but neither is a complete cure.',
    fq8: 'The study found that people who slept less than 6 hours had a 48% higher risk of high blood pressure. This suggests a link between short sleep and high blood pressure. The study followed 1,200 adults for 10 years, so the data is fairly strong. However, it is not a controlled experiment, so other factors could be involved, such as stress, diet, smoking or weight. The data also does not show how sleep could cause high blood pressure. So the data shows an association but it cannot prove that short sleep causes high blood pressure. More controlled studies are needed.',
  },
  cand_orion: {
    fq1: 'B. Pulmonary vein',
    fq2: 'C. Hypothalamus',
    fq3: 'A. Insulin',
    fq4: 'Red blood cells have a biconcave shape that gives a large surface area. They have no nucleus so they can carry more oxygen (haemoglobin). They are small and flexible.',
    fq5: '| Stage | Time (min) | Heart rate (beats per minute) | Cardiac output (dm³/min) |\n| --- | --- | --- | --- |\n| Rest | 0 | 60 | 4.2 |\n| Exercise | 5 | 150 | 18.0 |\n| Recovery | 15 | 90 | 9.0 |\n\n18.0 dm³/min: 150 × 120 = 18 000 cm³ = 18 dm³. 9.0 dm³/min: 90 × 100 = 9 000 cm³.',
    fq6: '150 − 60 = 90 bpm. 90 ÷ 60 = 1.5, so the increase is 150%.',
    fq7: 'Pacemakers and statins are treatments for cardiovascular disease. A pacemaker is an electrical device that keeps the heart beating normally. It is used for patients with a slow or irregular heartbeat. It works well but needs an operation and the battery must be changed.\n\nStatins are tablets that lower cholesterol. Lower cholesterol means less plaque in the arteries, so less chance of a heart attack or stroke. They are effective but must be taken for life and can have side effects.\n\nIn conclusion, both are good treatments. Pacemakers help with heart rhythm and statins help with cholesterol, so the best choice depends on the patient.',
    fq8: 'The study shows that sleeping less than 6 hours increases the risk of high blood pressure by 48%. 1,200 people were studied for 10 years, so the results are reliable. However, the study is only a correlation. Other things like stress or diet could cause high blood pressure. So the data does not prove that short sleep causes high blood pressure, but it does show a strong link.',
  },
  cand_titan: {
    fq1: 'B. Pulmonary vein',
    fq2: 'B. Cerebellum',
    fq3: 'A. Insulin',
    fq4: 'Red blood cells carry oxygen. They are small and have a round shape so they can move in the blood. They have haemoglobin.',
    fq5: '| Stage | Time (min) | Heart rate (beats per minute) | Cardiac output (dm³/min) |\n| --- | --- | --- | --- |\n| Rest | 0 | 60 | 4.2 |\n| Exercise | 5 | 150 | 18.0 |\n| Recovery | 15 | 90 | 9.0 |\n\nExercise: 18 dm³/min. Recovery: 9 dm³/min.',
    fq6: 'The heart rate goes up by 90 bpm.',
    fq7: 'Pacemakers are machines that help the heart beat. They are put in by surgery. Statins are medicines that lower cholesterol. They are cheaper and easier than surgery. Both are good for heart disease but statins are easier for patients. Pacemakers are better for people with a slow heart.',
    fq8: 'The study shows short sleep is bad for blood pressure. People who sleep less than 6 hours have 48% more chance of high blood pressure. It is not proof because other things can cause it too.',
  },
};

// ---------------------------------------------------------------------------
// Sample marks (owner). Unmarked answers are left out on purpose so the owner
// can try the marking workspace.
// ---------------------------------------------------------------------------

const TEST_MARKS: Record<string, Record<string, { score: number; comment?: string }>> = {
  cand_athena: {
    t1q1: { score: 1 },
    t1q2: { score: 1 },
    t1q3: { score: 2, comment: 'Precise definition, including passive transport.' },
    t1q4: { score: 4, comment: 'All four marking points present.' },
    t1q5: { score: 3 },
    t1q6: { score: 4, comment: 'Full working and ratio in simplest form.' },
  },
  cand_nova: {
    t1q1: { score: 1 },
    t1q2: { score: 1 },
    t1q3: { score: 2 },
    t1q4: { score: 3, comment: 'Clear, but does not mention the steep gradient or the large surface area.' },
    t1q5: { score: 3 },
    t1q6: { score: 4 },
  },
  cand_orion: {
    t1q1: { score: 1 },
    t1q2: { score: 1 },
    t1q3: { score: 1, comment: "'Spread out' is not enough: needs 'net movement' and 'down a concentration gradient'." },
    t1q4: { score: 2, comment: 'Names one factor; needs the thin walls and a concentration gradient explained.' },
    t1q5: { score: 2, comment: 'Correct direction; explain water potential more precisely.' },
    t1q6: { score: 3, comment: 'Correct ratio but the working for surface area and volume is not shown.' },
  },
};

const FINALS_MARKS: Record<string, Record<string, { score: number; comment?: string }>> = {
  cand_athena: {
    fq1: { score: 1 },
    fq2: { score: 1 },
    fq3: { score: 1 },
    fq4: { score: 5, comment: 'All five marking points, well expressed.' },
    fq5: { score: 4, comment: 'Both values correct with working.' },
    fq6: { score: 3 },
    fq7: { score: 11, comment: 'Excellent evaluation. Both treatments evaluated with a clear justified conclusion. Secure Level 3.' },
    fq8: { score: 7, comment: 'Strong discussion of confounding variables. The conclusion could weigh the strength of the 10-year data more explicitly.' },
  },
  cand_nova: {
    fq1: { score: 1 },
    fq2: { score: 1 },
    fq3: { score: 1 },
    fq4: { score: 4, comment: 'Missed the link to oxyhaemoglobin.' },
    fq5: { score: 4 },
    fq6: { score: 3 },
    fq7: { score: 9, comment: 'Strong evaluation of statins; pacemakers evaluated in less depth.' },
    fq8: { score: 6, comment: 'Names confounders but does not explain how each one raises blood pressure.' },
  },
  cand_orion: {
    fq1: { score: 1 },
    fq2: { score: 1 },
    fq3: { score: 1 },
    fq4: { score: 5, comment: 'Clear description of shape and nucleus.' },
    fq5: { score: 3, comment: 'Exercise value correct. Recovery value is wrong: stroke volume in recovery is 90 cm³, not 100 cm³.' },
  },
};

function addSeconds(isoStr: string, seconds: number): string {
  return new Date(new Date(isoStr).getTime() + seconds * 1000).toISOString();
}

function usageFor(text: string, qNumber: number, salt: number) {
  const tokensIn = 310 + ((salt * 37 + qNumber * 11) % 140);
  const tokensOut = Math.max(12, Math.ceil(text.length / 3.8));
  const timeMs = 950 + tokensOut * (24 + ((salt + qNumber) % 3) * 6);
  return { tokensIn, tokensOut, timeMs };
}

const round2 = (x: number) => Math.round(x * 100) / 100;

export async function seedIfNeeded(d: SqlDb): Promise<void> {
  const seeded = await d.get<{ value: string }>(`SELECT value FROM settings WHERE key = 'seeded'`);
  if (seeded) return;
  try {
    await seedAll(d);
  } catch (err) {
    // Never leave a half-seeded database marked as seeded: the next request retries.
    await d.run(`DELETE FROM settings WHERE key = 'seeded'`);
    throw err;
  }
}

async function seedAll(d: SqlDb): Promise<void> {

  // ---- settings defaults (never overwrite existing values)
  const defaults: [string, string][] = [
    ['apiBaseUrl', 'https://api.openai.com/v1'],
    ['apiKey', ''],
    ['chiefModel', 'gpt-4o'],
    ['parserModel', ''],
    ['reportModel', ''],
    ['schoolName', SCHOOL],
    ['yearLabel', YEAR],
    ['ownerName', 'Owner'],
    ['seeded', new Date().toISOString()],
  ];
  // Write the flag first: if anything below goes wrong, a retry still uses fixed ids.
  await d.run(`INSERT OR IGNORE INTO settings (key, value) VALUES ('seeded', ?)`, [new Date().toISOString()]);
  for (const [k, v] of defaults) {
    await d.run(`INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)`, [k, v]);
  }
  await d.run(`INSERT OR IGNORE INTO settings (key, value) VALUES ('models', ?)`, [
    JSON.stringify(CANDIDATES.map((c) => ({ id: c.id, name: c.name, provider: c.provider, modelId: c.modelId, initial: c.initial, color: c.color }))),
  ]);

  // ---- subject + candidates
  await d.run(
    `INSERT OR IGNORE INTO subjects (id, name, code, year_label, year_weight, final_weight, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
    ['sub_bio', 'Biology', 'BIO-504', YEAR, 40, 60, T.created],
  );
  for (const c of CANDIDATES) {
    await d.run(
      `INSERT OR IGNORE INTO candidates (id, name, provider, model_id, initial, color, active, created_at) VALUES (?, ?, ?, ?, ?, ?, 1, ?)`,
      [c.id, c.name, c.provider, c.modelId, c.initial, c.color, T.created],
    );
  }

  // ---- exams, sections, questions, rubrics
  for (const e of EXAMS) {
    const totalMarks = e.sections.reduce((a, s) => a + s.questions.reduce((x, q) => x + q.marks, 0), 0);
    await d.run(
      `INSERT OR IGNORE INTO exams (id, subject_id, title, kind, category, term, year, duration_minutes, instructions, weight, total_marks, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [e.id, e.subjectId, e.title, e.kind, e.category, e.term, YEAR, e.durationMinutes, e.instructions, e.weight, totalMarks, e.createdAt, e.createdAt],
    );
    let qPos = 0;
    for (let si = 0; si < e.sections.length; si++) {
      const sec = e.sections[si];
      const secMarks = sec.questions.reduce((a, q) => a + q.marks, 0);
      await d.run(`INSERT OR IGNORE INTO sections (id, exam_id, title, instructions, position, marks) VALUES (?, ?, ?, ?, ?, ?)`, [
        sec.id,
        e.id,
        sec.title,
        sec.instructions ?? '',
        si,
        secMarks,
      ]);
      for (const q of sec.questions) {
        await d.run(
          `INSERT OR IGNORE INTO questions (id, exam_id, section_id, number, position, type, text, context, marks, options, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [q.id, e.id, sec.id, q.number, qPos, q.type, q.text, q.context ?? '', q.marks, JSON.stringify(q.options ?? []), e.createdAt],
        );
        await d.run(`INSERT OR IGNORE INTO rubrics (id, question_id, content, updated_at) VALUES (?, ?, ?, ?)`, [
          `rub_${q.id}`,
          q.id,
          q.memo,
          e.createdAt,
        ]);
        qPos++;
      }
    }
  }
  // Sanity check: all seeded questions must exist before answers are attached.
  const questionRows = await d.all<{ id: string; exam_id: string }>(`SELECT id, exam_id FROM questions WHERE exam_id IN ('exam_test1', 'exam_finals')`);
  if (questionRows.length < 14) {
    // Extremely unlikely, but do not leave a half-seeded database behind.
    await d.run(`DELETE FROM settings WHERE key = 'seeded'`);
    throw new Error('Seed did not finish. Reload to try again.');
  }

  // ---- sittings + attempts + answers + marks
  type SitDef = {
    sittingId: string;
    examId: string;
    label: string;
    startedAt: string;
    candidates: string[];
    answers: Record<string, Record<string, string>>;
    marks: Record<string, Record<string, { score: number; comment?: string }>>;
  };
  const sits: SitDef[] = [
    { sittingId: 'sit_test1', examId: 'exam_test1', label: 'Sample sitting — March 2026', startedAt: T.testSit, candidates: ['cand_athena', 'cand_nova', 'cand_orion'], answers: TEST_ANSWERS, marks: TEST_MARKS },
    { sittingId: 'sit_finals', examId: 'exam_finals', label: 'Sample sitting — June 2026', startedAt: T.finalsSit, candidates: ['cand_athena', 'cand_nova', 'cand_orion', 'cand_titan'], answers: FINALS_ANSWERS, marks: FINALS_MARKS },
  ];

  for (const sit of sits) {
    const exam = EXAMS.find((e) => e.id === sit.examId)!;
    const questions = exam.sections.flatMap((s) => s.questions);
    await d.run(`INSERT OR IGNORE INTO sittings (id, exam_id, label, created_at, completed_at) VALUES (?, ?, ?, ?, ?)`, [
      sit.sittingId,
      sit.examId,
      sit.label,
      sit.startedAt,
      sit.startedAt,
    ]);
    let offset = 0;
    for (let ci = 0; ci < sit.candidates.length; ci++) {
      const cid = sit.candidates[ci];
      const attemptId = `att_${sit.examId.replace('exam_', '')}_${cid.replace('cand_', '')}`;
      const answers = sit.answers[cid] ?? {};
      const marks = sit.marks[cid] ?? {};
      let tokensIn = 0;
      let tokensOut = 0;
      let timeMs = 0;
      const start = addSeconds(sit.startedAt, offset);
      // The attempt row must exist before its answers and marks (foreign keys).
      await d.run(
        `INSERT OR IGNORE INTO attempts (id, sitting_id, exam_id, candidate_id, attempt_no, status, started_at, completed_at, tokens_in, tokens_out, time_ms, model_used, error)
         VALUES (?, ?, ?, ?, 1, 'completed', ?, ?, 0, 0, 0, ?, '')`,
        [attemptId, sit.sittingId, sit.examId, cid, start, start, CANDIDATES.find((c) => c.id === cid)!.modelId],
      );
      for (const q of questions) {
        const text = answers[q.id] ?? '';
        const u = usageFor(text, Number(q.number) || 1, ci + 1);
        tokensIn += u.tokensIn;
        tokensOut += u.tokensOut;
        timeMs += u.timeMs;
        await d.run(
          `INSERT OR IGNORE INTO answers (id, attempt_id, question_id, text, status, tokens_in, tokens_out, time_ms, model_used, error, updated_at)
           VALUES (?, ?, ?, ?, 'answered', ?, ?, ?, ?, '', ?)`,
          [`ans_${attemptId}_${q.id}`, attemptId, q.id, text, u.tokensIn, u.tokensOut, u.timeMs, CANDIDATES.find((c) => c.id === cid)!.modelId, addSeconds(start, Math.round(timeMs / 1000))],
        );
        const m = marks[q.id];
        if (m) {
          await d.run(
            `INSERT OR IGNORE INTO marks (id, attempt_id, question_id, marker, score, original_score, moderated, comment, created_at, updated_at) VALUES (?, ?, ?, 'Owner', ?, NULL, 0, ?, ?, ?)`,
            [`mrk_${attemptId}_${q.id}`, attemptId, q.id, m.score, m.comment ?? '', addSeconds(sit.startedAt, 3600 + ci * 600 + questions.indexOf(q) * 30), addSeconds(sit.startedAt, 3600 + ci * 600 + questions.indexOf(q) * 30)],
          );
        }
      }
      offset += 95;
      await d.run(`UPDATE attempts SET completed_at = ?, tokens_in = ?, tokens_out = ?, time_ms = ? WHERE id = ?`, [
        addSeconds(start, Math.round(timeMs / 1000)),
        tokensIn,
        tokensOut,
        timeMs,
        attemptId,
      ]);
    }
  }

  // ---- sample moderation report (offline example, written from the mark schemes)
  await d.run(
    `INSERT OR IGNORE INTO moderation_reports (id, exam_id, sitting_id, title, model, status, summary, general_comments, paper_review, sample_json, tokens_in, tokens_out, created_at)
     VALUES (?, 'exam_finals', 'sit_finals', ?, 'Sample moderation (offline example)', 'complete', ?, ?, ?, ?, 0, 0, ?)`,
    [
      'mod_sample',
      'End of Year Examination: Human Physiology — moderation',
      'The Chief Examiner checked 14 marked answers across three candidates. Three issues were found: one over-mark, one under-mark and one consistency concern. Two of the three recommended adjustments change a mark; one (C8, Nova Sonnet) would raise the mark by 1 if accepted. No fairness or difficulty concerns were found beyond the notes below.',
      'Overall the marking is accurate and consistent with the mark schemes. The owner is more generous on extended-response questions for shorter scripts and stricter on C8. Apply the levels descriptor for Question 7 consistently and use the C8 mark scheme point by point. The paper is fair: the mark schemes give clear credit points and the data-response question is accessible.',
      JSON.stringify({
        difficulty: 'Appropriate for a final examination. Most marks come from recall and structured description (Sections A and B), with one extended evaluation (Question 7) and one data-response question (Question 8) to stretch the strongest candidates. Two thirds of the marks sit at the middle demand level, which gives good discrimination.',
        fairness: 'Fair. The questions use standard terminology, the data are given clearly, and the mark schemes allow credit for equivalent wording. No candidate needs knowledge outside the course. The reading load in Question 7 is high for the time allowed; consider 80 minutes instead of 75.',
        comments: 'The table-completion question (Question 5) separates careful readers from the rest because the stroke volume changes at each stage. Keep it. Question 7 would discriminate better with a short stem that names the two treatments explicitly.',
      }),
      JSON.stringify([
        { attemptId: 'att_finals_athena', candidateName: 'Athena 4o', questionId: 'fq4', questionNumber: '4' },
        { attemptId: 'att_finals_athena', candidateName: 'Athena 4o', questionId: 'fq7', questionNumber: '7' },
        { attemptId: 'att_finals_athena', candidateName: 'Athena 4o', questionId: 'fq8', questionNumber: '8' },
        { attemptId: 'att_finals_nova', candidateName: 'Nova Sonnet', questionId: 'fq4', questionNumber: '4' },
        { attemptId: 'att_finals_nova', candidateName: 'Nova Sonnet', questionId: 'fq7', questionNumber: '7' },
        { attemptId: 'att_finals_nova', candidateName: 'Nova Sonnet', questionId: 'fq8', questionNumber: '8' },
        { attemptId: 'att_finals_orion', candidateName: 'Orion Flash', questionId: 'fq4', questionNumber: '4' },
        { attemptId: 'att_finals_orion', candidateName: 'Orion Flash', questionId: 'fq5', questionNumber: '5' },
      ]),
      T.moderation,
    ],
  );
  const modItems: [string, string, string, string, string, string, number, number, string, string, string][] = [
    [
      'mit_sample1',
      'att_finals_orion',
      'fq4',
      'Orion Flash',
      '4',
      'over_mark',
      5,
      4,
      'The answer states the biconcave shape, the absence of a nucleus and flexibility. It does not say that haemoglobin binds oxygen to form oxyhaemoglobin.',
      'The mark scheme awards a separate point for haemoglobin binding oxygen to form oxyhaemoglobin. Three credit points are clearly met: shape/surface area, no nucleus and flexibility. The mark should be 4, not 5. The owner comment describes the answer as a clear description of shape and nucleus, which agrees with 4.',
      'high',
    ],
    [
      'mit_sample2',
      'att_finals_nova',
      'fq7',
      'Nova Sonnet',
      '7',
      'under_mark',
      9,
      10,
      'Nova Sonnet evaluates statins in depth (benefit, side effects, need for lifestyle change) and evaluates pacemakers for effectiveness, surgery, infection risk and battery replacement, then reaches a comparative conclusion.',
      'The Level 3 descriptor requires detailed evaluation of both treatments with a justified conclusion. Both treatments are evaluated with more than three developed points and a conclusion that compares them. The owner comment says pacemakers were evaluated in less depth, but the script covers effectiveness, surgery, infection and battery. 10 is a fair mark; 9 is at the lower edge of Level 3.',
      'medium',
    ],
    [
      'mit_sample3',
      'att_finals_nova',
      'fq8',
      'Nova Sonnet',
      '8',
      'consistency',
      6,
      7,
      'Athena 4o scored 7/8 for a similar answer. Nova Sonnet identifies the study as observational, names four confounders and gives a clear conclusion. It loses the mark for a mechanism only because it does not explain how stress or diet raise blood pressure.',
      'The difference of one mark against Athena 4o is defensible but harsh: Nova Sonnet names stress, diet, smoking and weight, which meets the confounding-variable credit. Award 7 to keep the standard consistent across candidates.',
      'medium',
    ],
  ];
  for (const it of modItems) {
    await d.run(
      `INSERT OR IGNORE INTO moderation_items (id, report_id, attempt_id, question_id, candidate_name, question_number, type, current_score, suggested_score, evidence, reason, severity, status)
       VALUES (?, 'mod_sample', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')`,
      [it[0], it[1], it[2], it[3], it[4], it[5], it[6], it[7], it[8], it[9], it[10]],
    );
  }

  // ---- published final grades (only where a final grade exists: the finals are marked)
  const yearPct = { athena: 100, nova: (14 / 15) * 100, orion: (10 / 15) * 100 };
  const finalsPct = { athena: (33 / 35) * 100, nova: (29 / 35) * 100 };
  const gradeDefs: { cid: string; key: 'athena' | 'nova' }[] = [
    { cid: 'cand_athena', key: 'athena' },
    { cid: 'cand_nova', key: 'nova' },
  ];
  for (const g of gradeDefs) {
    const y = Math.round(yearPct[g.key] * 10) / 10;
    const f = Math.round(finalsPct[g.key] * 10) / 10;
    const fg = combineFinalGrade(y, f, 40, 60);
    await d.run(
      `INSERT OR IGNORE INTO final_grades (id, candidate_id, subject_id, year, year_mark, finals_mark, final_grade, year_weight, final_weight, achievement, computed_at)
       VALUES (?, ?, 'sub_bio', ?, ?, ?, ?, 40, 60, ?, ?)`,
      [`fg_${g.key}`, g.cid, YEAR, y, f, fg, achievementFor(fg).label, T.grades],
    );
  }

  // ---- sample report card for Athena 4o (year 2026)
  const rows: TranscriptRow[] = [
    {
      examId: 'exam_test1',
      subjectId: 'sub_bio',
      subjectName: 'Biology',
      examTitle: 'Class Test 1: Cell Structure and Transport',
      kind: 'year',
      category: 'Test',
      term: 'Term 1',
      date: addSeconds(T.testSit, 300),
      taken: true,
      attempts: 1,
      rawScore: 15,
      rawTotal: 15,
      rawPercentage: 100,
      moderated: false,
      moderatedScore: null,
      moderatedPercentage: null,
      finalPercentage: 100,
      comment: 'Precise definition, including passive transport. | All four marking points present. | Full working and ratio in simplest form.',
      marker: 'Owner',
      timeMs: 0,
      tokensIn: 0,
      tokensOut: 0,
    },
    {
      examId: 'exam_finals',
      subjectId: 'sub_bio',
      subjectName: 'Biology',
      examTitle: 'End of Year Examination: Human Physiology',
      kind: 'finals',
      category: 'Final exam',
      term: 'Term 4',
      date: addSeconds(T.finalsSit, 700),
      taken: true,
      attempts: 1,
      rawScore: 33,
      rawTotal: 35,
      rawPercentage: 94.3,
      moderated: false,
      moderatedScore: null,
      moderatedPercentage: null,
      finalPercentage: 94.3,
      comment: 'Excellent evaluation. Both treatments evaluated with a clear justified conclusion. Secure Level 3.',
      marker: 'Owner',
      timeMs: 0,
      tokensIn: 0,
      tokensOut: 0,
    },
  ];
  const subjectsSummary: SubjectSummary[] = [
    {
      subjectId: 'sub_bio',
      subjectName: 'Biology',
      subjectCode: 'BIO-504',
      yearMark: 100,
      finalsMark: 94.3,
      finalGrade: combineFinalGrade(100, 94.3, 40, 60),
      yearWeight: 40,
      finalWeight: 60,
      achievement: achievementFor(combineFinalGrade(100, 94.3, 40, 60)).label,
      yearAssessments: 1,
      yearTaken: 1,
    },
  ];
  const overallAvg = round2((100 + 94.3) / 2);
  const snapshot: TranscriptSnapshot = {
    candidate: { id: 'cand_athena', name: 'Athena 4o', provider: 'OpenAI', modelId: 'gpt-4o', initial: 'A' },
    year: YEAR,
    school: SCHOOL,
    generatedAt: T.report,
    rows,
    subjects: subjectsSummary,
    overall: { assessments: 2, taken: 2, average: overallAvg, achievement: achievementFor(overallAvg).label },
    narrative: {
      strengths: [
        'Explains biological processes with precise terminology and links structure to function.',
        'Evaluates both sides of a question and reaches a justified conclusion.',
        'Shows full working in calculations and states units correctly.',
      ],
      weaknesses: [
        'Data-response answers could discuss the limitations of the evidence more fully before concluding.',
        'Extended writing is strong, but a short plan would make the evaluation even tighter under time pressure.',
      ],
      overall:
        'Athena 4o achieved an outstanding result in Biology for 2026. It scored 15/15 on the year-mark class test and 94.3% in the final examination, giving a final grade of 96.6%. Answers were accurate, well structured and consistently applied to the context. Athena 4o is working at an outstanding level for this stage.',
    },
    generatedBy: 'Chief AI Examiner (sample)',
    source: 'sample',
  };
  await d.run(
    `INSERT OR IGNORE INTO report_cards (id, candidate_id, year, title, snapshot, narrative, achievement, generated_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ['rep_sample', 'cand_athena', YEAR, 'Year 2026 Transcript — Athena 4o', JSON.stringify(snapshot), JSON.stringify(snapshot.narrative), 'Outstanding', 'Chief AI Examiner (sample)', T.report],
  );

  await d.run(`INSERT OR IGNORE INTO audit_log (id, at, actor, action, entity, entity_id, details) VALUES (?, ?, 'System', 'sample_data_seeded', 'app', 'seed', ?)`, [
    'aud_seed',
    T.created,
    JSON.stringify({ subject: 'Biology', candidates: 4, exams: 2 }),
  ]);
}
