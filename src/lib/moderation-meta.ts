// Labels and tones for moderation finding types (used on the server and in the browser).

export const ITEM_TYPE_META: Record<string, { label: string; tone: string }> = {
  over_mark: { label: 'Over-marking', tone: 'badge-bad' },
  under_mark: { label: 'Under-marking', tone: 'badge-warn' },
  consistency: { label: 'Consistency', tone: 'badge-violet' },
  evidence: { label: 'Evidence', tone: 'badge-info' },
  fairness: { label: 'Fairness', tone: 'badge-info' },
  difficulty: { label: 'Difficulty', tone: 'badge-muted' },
};

export function itemTypeMeta(type: string): { label: string; tone: string } {
  return ITEM_TYPE_META[type] ?? { label: type.replace(/_/g, ' '), tone: 'badge-muted' };
}
