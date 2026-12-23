export const ENTRY_CHANGE_RAG_THRESHOLDS = {
  amberPct: 10,
  redPct: 15,
} as const;

export type EntryChangeRag = 'none' | 'amber' | 'red';

export function getEntryChangeRag(pctChange: number | null): EntryChangeRag {
  if (pctChange === null || !Number.isFinite(pctChange)) return 'none';
  const abs = Math.abs(pctChange);
  if (abs > ENTRY_CHANGE_RAG_THRESHOLDS.redPct) return 'red';
  if (abs > ENTRY_CHANGE_RAG_THRESHOLDS.amberPct) return 'amber';
  return 'none';
}

export function formatEntryRagTooltip(pctChange: number | null): string {
  const { amberPct, redPct } = ENTRY_CHANGE_RAG_THRESHOLDS;
  const pctText =
    pctChange === null || !Number.isFinite(pctChange)
      ? 'N/A (base is 0)'
      : `${pctChange > 0 ? '+' : ''}${pctChange.toFixed(1)}%`;
  return `Change vs forecast: ${pctText} (Thresholds: >${amberPct}% amber, >${redPct}% red)`;
}
