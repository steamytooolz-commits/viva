# Viva — AI exam board and benchmark

Paste any exam paper. Viva turns it into a structured exam. AI candidates sit it. The owner
marks it. The Chief AI Examiner reviews the marking and **only recommends** changes; the
owner accepts or rejects each one. Viva tracks year marks and finals **separately**, and
creates transcripts, class reports and a leaderboard.

## Run it

```bash
npm install
npm run dev            # http://localhost:3000
```

Production build:

```bash
npm run build
npm start              # http://localhost:3000
```

The database is created and seeded on the first request. The sample Biology board is
already there (exams, candidates, marks, one moderation report and one report card), so
you can click through the whole flow at once.

## Set the AI (Settings page)

Open **Settings** in the app and fill in:

| Field | Example | Notes |
| --- | --- | --- |
| API base URL | `https://api.openai.com/v1` | Any OpenAI-compatible endpoint (OpenAI, OpenRouter, Groq, Together, a local server…). Do not add a trailing slash. |
| API key | `sk-…` | Saved in the database. Never sent back to the browser. Use **Test connection** to check it. |
| Candidates (models) | `gpt-4o`, `claude-…`, … | Each model is one AI candidate with a name, provider label, initial and colour. |
| Chief Examiner model | one of the models | Writes moderation reports. |
| Parser model | optional | Reads pasted papers. If empty, the Chief model is used. |
| Report model | optional | Writes the transcript narrative. If empty, the Chief model is used. |
| Owner name | `Owner` | Shown as the marker and in the audit trail. |

Without a key everything still works: papers use the plain-text parser, and the AI
actions stop with a clear "No API key is set" message. The sample data covers the rest.

### g4f.dev and other free or high-quota endpoints

Viva only needs an OpenAI-compatible `/chat/completions` and `/models`. A
[g4f.dev](https://g4f.dev) endpoint works as the API base URL:

- Hosted gateway: `https://g4f.space/v1` (needs a key from https://g4f.dev/api_key.html).
- Provider route, no key: `https://g4f.space/api/groq` (also `/api/gemini`, `/api/nvidia`,
  `/api/pollinations`). The app expects an API key to be set, so enter any placeholder
  text such as `none`.

Put the model names that the route serves in **Candidates**, then press **Test connection**.

## How a paper moves through the board

1. **Exams → New exam.** Paste the paper text, choose the subject, year, term, category
   (year assessment or final exam), duration, weight and total marks. AI parsing is used
   when a key is set; otherwise a rule-based parser runs. Always check the parsed
   questions, marks and memos on the next screen.
2. **Exam page → Create sitting.** Pick the candidates. Open the sitting and press
   **Run** (or **Run all**). Answers stream into each candidate's sheet with response
   time, tokens and model. A run can be resumed; answered questions are skipped.
3. **Marking.** Choose an exam, then a candidate. Enter marks and comments per question.
   Marks are clamped to the marks available. The effective mark is the owner's mark.
4. **Moderation.** Ask the Chief AI Examiner to review the marking. Each finding is an
   item with evidence, a reason and a suggested mark. **Accept** applies the suggestion
   (the old mark is kept as `original_score`, the mark is flagged `moderated`).
   **Reject** leaves the mark alone. Every decision is kept in the audit trail.
5. **Grades.** Publish final grades per subject and year. See the rules below.
6. **Reports.** Generate a transcript (A4 PDF download, printable page, shareable
   link), a class report (average, ranking, distribution) and the leaderboard (marks,
   response time, tokens).

## Year mark and final grade rules

- Year mark = weighted average of **year assessments only** (`kind = 'year'`). Unmarked
  or absent attempts are left out and the weights are re-normalised.
- Finals = average of **final exams only** (`kind = 'finals'`). Finals never overwrite the
  year mark.
- Final grade = weighted mix of the year mark and finals using the subject weights
  (default 40 / 60). If finals are missing, the final grade is empty. If the year mark is
  missing, the finals mark is used alone.
- Achievement bands: 85+ Outstanding, 70+ Exceeding, 55+ Meeting, 40+ Approaching, below
  40 Below.

## Where the data lives

- Local / Node: `data/viva.db` (SQLite file, better-sqlite3). Set `VIVA_DB_PATH` to use
  another file (see `.env.example`). `npm run db:reset` deletes the file; the next request
  re-seeds it.
- Cloudflare: set `VIVA_DB_DRIVER=d1` and bind a D1 database named `DB`. The schema is
  created on first use, through `@opennextjs/cloudflare` (`getCloudflareContext`).
- Settings: the `settings` table in the same database. The API key is stored there, so
  treat the database file as private.

## Tests

```bash
npm test          # 54 unit tests: parser, grading and final-mark maths, engine flow
npm run typecheck
```

## Project layout

- `src/lib/` — pure logic and data: `parser.ts`, `grading.ts`, `moderation.ts`,
  `narrative.ts`, `analytics.ts`, `seed.ts`, `store.ts`, `db.ts`, `schema.ts`, `ai.ts`.
- `src/app/api/` — REST routes (`parse`, `exams`, `sittings`, `attempts/…/run` streaming,
  `marks`, `moderation`, `reports/transcript`, `reports/transcript/:id/pdf`, `grades`,
  `subjects`, `settings`).
- `src/app/` — pages: dashboard, exams, sitting runner, marking, moderation, grades,
  reports, transcript, settings.
- `src/components/` — UI pieces (mobile-first, dark and light theme).
