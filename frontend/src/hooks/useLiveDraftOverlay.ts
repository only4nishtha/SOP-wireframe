import { useEffect, useMemo, useState } from 'react';
import { useViewStore } from '../store/viewStore';
import { buildLeafDeltasPayload, useEntryDeltaStore } from '../store/entryDeltaStore';
import { DraftOverlayPayload, fingerprintOverlay } from '../utils/draftScope';

export function useLiveDraftOverlay(): {
  overlay: DraftOverlayPayload | undefined;
  overlayKey: string;
} {
  const activityMode = useViewStore((s) => s.activityMode);
  const activityDraft = useViewStore((s) => s.activityDraft);
  const sessionKey = useEntryDeltaStore((s) => s.sessionKey);
  const leaves = useEntryDeltaStore((s) => s.leaves);
  const months = useEntryDeltaStore((s) => s.months);
  const isActualByMonth = useEntryDeltaStore((s) => s.isActualByMonth);
  const deltaByCell = useEntryDeltaStore((s) => s.deltaByCell);

  const isOpen = activityMode === 'edit' && Boolean(activityDraft?.scope);

  const raw = useMemo((): { overlay: DraftOverlayPayload | undefined; overlayKey: string } => {
    if (!isOpen || !activityDraft || !sessionKey || leaves.length === 0) {
      return { overlay: undefined, overlayKey: '' };
    }
    const leafDeltas = buildLeafDeltasPayload({
      sessionKey,
      mode: 'pct',
      sameInAllPeriods: false,
      leaves,
      months,
      weeks: [],
      baseByCell: {},
      isActualByMonth,
      deltaByCell,
      overriddenCells: {},
      defaultRoType: 'opportunity',
      defaultLikelihood: null,
      roTypeByCell: {},
      likelihoodByCell: {},
      initialRoTypeByCell: {},
      initialLikelihoodByCell: {},
      initialDeltaByCell: {},
    });
    if (leafDeltas.length === 0) {
      return { overlay: undefined, overlayKey: '' };
    }
    const overlay: DraftOverlayPayload = {
      activityOverlay: leafDeltas,
      overlayKind: activityDraft.kind,
      ...(activityDraft.editingActivityId
        ? { excludeActivityId: activityDraft.editingActivityId }
        : {}),
    };
    return { overlay, overlayKey: fingerprintOverlay(overlay) };
  }, [isOpen, activityDraft, sessionKey, leaves, months, isActualByMonth, deltaByCell]);

  const [debounced, setDebounced] = useState(raw);

  useEffect(() => {
    if (!isOpen || !raw.overlay) {
      setDebounced({ overlay: undefined, overlayKey: '' });
      return;
    }
    const t = setTimeout(() => {
      setDebounced(raw);
    }, 150);
    return () => clearTimeout(t);
  }, [isOpen, raw]);

  return isOpen ? debounced : { overlay: undefined, overlayKey: '' };
}
