import React from 'react';
import { GitCompare, ArrowLeftRight, Pencil, X } from 'lucide-react';
import { useViewStore } from '../../store/viewStore';
import { useScenarioStore } from '../../store/scenarioStore';
import { useSnapshots } from '../../hooks/useCycle';
import { labels } from '../../constants/labels';
import { getSnapshotById } from '@shared/snapshots';
import { resolveCompareItemLabel } from '../../utils/compareUtils';

export const CompareStrip: React.FC = () => {
  const { compare, setCompare, setCompareOpen, snapshotId } = useViewStore();
  const { scenarios } = useScenarioStore();
  const { data: snapshots = [] } = useSnapshots();

  if (!compare.on || !compare.b) {
    return null;
  }

  const l = labels.header.compare;
  const activeSnap = snapshotId ? getSnapshotById(snapshotId) : undefined;
  const baseToken = compare.a || (activeSnap?.frozen ? activeSnap.id : l.defaultCycle);
  const aName = resolveCompareItemLabel(baseToken, snapshots, scenarios);
  const bName = resolveCompareItemLabel(compare.b, snapshots, scenarios);

  const handleSwap = () => {
    setCompare({ on: true, a: compare.b, b: baseToken });
  };

  const handleEdit = () => {
    setCompareOpen(true);
  };

  const handleClear = () => {
    setCompare({ on: false, a: '', b: '' });
  };

  return (
    <div
      role="region"
      aria-label={l.stripComparing(aName, bName)}
      data-compare-strip="true"
      className="w-full bg-primary-50 border-b border-border px-4 md:px-6 py-1"
    >
      <div className="max-w-[var(--page-max-width)] mx-auto flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-start sm:items-center gap-2 min-w-0 flex-1 text-text-primary">
          <GitCompare className="w-3.5 h-3.5 text-primary-700 shrink-0 mt-0.5 sm:mt-0" aria-hidden="true" />
          <span className="font-medium break-words">
            {l.stripComparing(aName, bName)}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleSwap}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-card bg-surface border border-border text-xs font-medium text-text-primary hover:bg-primary-100 hover:text-primary-700 hover:border-primary-300 transition-colors cursor-pointer"
          >
            <ArrowLeftRight className="w-3 h-3 shrink-0" />
            <span>{l.swap}</span>
          </button>
          <button
            type="button"
            onClick={handleEdit}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-card bg-surface border border-border text-xs font-medium text-text-primary hover:bg-primary-100 hover:text-primary-700 hover:border-primary-300 transition-colors cursor-pointer"
          >
            <Pencil className="w-3 h-3 shrink-0" />
            <span>{l.edit}</span>
          </button>
          <button
            type="button"
            onClick={handleClear}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-card bg-surface border border-border text-xs font-medium text-negative hover:bg-negative/10 hover:border-negative/30 transition-colors cursor-pointer"
          >
            <X className="w-3 h-3 shrink-0" />
            <span>{l.clear}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
