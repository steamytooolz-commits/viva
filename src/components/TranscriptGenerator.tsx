'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ScrollText, Sparkles } from 'lucide-react';
import { apiPost, errText } from '@/lib/client';
import { Avatar, Notice } from '@/components/ui';

export function TranscriptGenerator({
  candidates,
  years,
  defaultYear,
  hasApiKey,
}: {
  candidates: { id: string; name: string; provider: string; initial: string; color: string }[];
  years: string[];
  defaultYear: string;
  hasApiKey: boolean;
}) {
  const router = useRouter();
  const [candidateId, setCandidateId] = useState(candidates[0]?.id ?? '');
  const [year, setYear] = useState(years.includes(defaultYear) ? defaultYear : years[0] ?? defaultYear);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const chosen = candidates.find((c) => c.id === candidateId);

  async function generate() {
    if (!candidateId) return;
    setBusy(true);
    setError(null);
    try {
      const res = await apiPost<{ reportId: string }>('/api/reports/transcript', { candidateId, year });
      router.push(`/transcript/${res.reportId}`);
    } catch (e) {
      setError(errText(e));
      setBusy(false);
    }
  }

  return (
    <div className="card card-pad card-accent">
      <div className="mb-1 flex items-center gap-2">
        <ScrollText size={18} className="text-[var(--accent-2)]" />
        <h2 className="display text-[1.15rem] font-bold">Create a transcript</h2>
      </div>
      <p className="muted text-[0.86rem] leading-snug">
        One report card per AI candidate per year: every assessment, kind (year mark or finals), marks, percentage, moderated marks, comments and attendance, plus a narrative written by the Chief Examiner.
      </p>

      {!hasApiKey && (
        <Notice tone="info" className="mt-3">
          No API key is set. The transcript will be generated with a narrative built from the results. Add a key in Settings for an AI-written narrative.
        </Notice>
      )}

      {candidates.length === 0 ? (
        <p className="muted mt-4 text-sm">No candidates yet. Add models in Settings first.</p>
      ) : (
        <>
          <div className="mt-4 space-y-3">
            <div>
              <label className="label mb-1.5 block" htmlFor="tg-candidate">
                Candidate
              </label>
              <select id="tg-candidate" className="select" value={candidateId} onChange={(e) => setCandidateId(e.target.value)}>
                {candidates.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                    {c.provider ? ` — ${c.provider}` : ''}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label mb-1.5 block" htmlFor="tg-year">
                Academic year
              </label>
              <select id="tg-year" className="select" value={year} onChange={(e) => setYear(e.target.value)}>
                {years.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {chosen && (
            <div className="mt-3.5 flex items-center gap-2.5 rounded-xl bg-[var(--surface-2)] p-3">
              <Avatar initial={chosen.initial} color={chosen.color} size={34} />
              <div className="min-w-0">
                <p className="truncate text-[0.9rem] font-semibold">{chosen.name}</p>
                <p className="faint truncate text-[0.76rem]">{chosen.provider}</p>
              </div>
            </div>
          )}

          {error && (
            <Notice tone="bad" className="mt-3">
              {error}
            </Notice>
          )}

          <button type="button" className="btn btn-primary btn-lg btn-block mt-4" onClick={generate} disabled={busy || !candidateId}>
            {busy ? <span className="spinner" /> : <Sparkles size={17} />}
            {busy ? 'Writing the transcript…' : 'Generate transcript'}
          </button>
          {busy && <p className="faint mt-2 text-center text-[0.8rem]">The Chief Examiner is writing the narrative. Keep this page open.</p>}
        </>
      )}
    </div>
  );
}
