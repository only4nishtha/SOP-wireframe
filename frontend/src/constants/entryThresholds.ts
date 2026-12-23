export {
  ENTRY_CHANGE_RAG_THRESHOLDS,
  type EntryChangeRag,
  getEntryChangeRag,
} from '@shared/activityDisaggregation';
import {
  ENTRY_CHANGE_RAG_THRESHOLDS,
  EntryCellMathResult,
} from '@shared/activityDisaggregation';

export function formatEntryRagTooltip(
  pctChange: number | null,
  prefix?: string
): string {
  const { amberPct, redPct } = ENTRY_CHANGE_RAG_THRESHOLDS;
  const pctText =
    pctChange === null || !Number.isFinite(pctChange)
      ? 'N/A (base is 0)'
      : `${pctChange > 0 ? '+' : ''}${pctChange.toFixed(1)}%`;
  const body = `Change vs current: ${pctText} (Thresholds: >${amberPct}% amber, >${redPct}% red)`;
  return prefix ? `${prefix} · ${body}` : body;
}

export function formatEntryMathTooltip(
  math: EntryCellMathResult,
  prefix?: string
): string {
  const { amberPct, redPct } = ENTRY_CHANGE_RAG_THRESHOLDS;
  const { baseText, deltaText, newValueText, deltaPctText } = math.display;
  const pctPart =
    math.deltaPct === null
      ? 'N/A (base is 0)'
      : deltaPctText;
  const ragPart =
    math.rag === 'red'
      ? ` · Red (>${redPct}%)`
      : math.rag === 'amber'
        ? ` · Amber (>${amberPct}%)`
        : '';
  const body = `Base ${baseText} + Change ${deltaText} = New ${newValueText} (${pctPart})${ragPart}`;
  return prefix ? `${prefix} · ${body}` : body;
}
