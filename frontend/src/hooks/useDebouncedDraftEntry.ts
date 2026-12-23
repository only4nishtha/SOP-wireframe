import { useEffect, useMemo, useRef, useState } from 'react';
import { useViewStore } from '../store/viewStore';
import { DraftEntryOverlay } from '../types';

const DEBOUNCE_MS = 150;

/**
 * Returns a 150ms-debounced DraftEntryOverlay whenever the entry panel is open
 * with at least one non-zero unsaved delta. Immediately clears on Cancel/Save.
 */
export function useDebouncedDraftEntry(): DraftEntryOverlay | undefined {
  const activityMode = useViewStore((s) => s.activityMode);
  const activityDraft = useViewStore((s) => s.activityDraft);
  const activityPreviewFuDeltas = useViewStore((s) => s.activityPreviewFuDeltas);

  const isEntryOpen = activityMode !== 'none' && Boolean(activityDraft?.scope);

  const rawDraftEntry: DraftEntryOverlay | undefined = useMemo(() => {
    if (!isEntryOpen || !activityDraft) return undefined;
    const deltas = activityPreviewFuDeltas || [];
    if (deltas.length === 0) return undefined;
    if (!deltas.some((d) => Number(d.deltaUnits) !== 0)) return undefined;
    return {
      kind: activityDraft.kind === 'adjustment' ? 'adjustment' : 'activity',
      editingActivityId: activityDraft.editingActivityId,
      deltas,
    };
  }, [isEntryOpen, activityDraft?.kind, activityDraft?.editingActivityId, activityPreviewFuDeltas]);

  const [debounced, setDebounced] = useState<DraftEntryOverlay | undefined>(rawDraftEntry);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    // Clear immediately when entry panel closes or Cancel/Save resets activity state
    if (!rawDraftEntry) {
      setDebounced(undefined);
      return;
    }
    timerRef.current = setTimeout(() => {
      setDebounced(rawDraftEntry);
    }, DEBOUNCE_MS);
    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [rawDraftEntry]);

  return debounced;
}
