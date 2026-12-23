import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronDown, ExternalLink, Lock } from 'lucide-react';
import { KpiCard, KPI_CARD_H } from './KpiCard';
import { SelectionDetailsModal } from './SelectionDetailsModal';
import { KpiItem, HierarchyNode } from '../../types';
import { labels } from '../../constants/labels';
import { useViewStore } from '../../store/viewStore';
import { useFilterStore } from '../../store/filterStore';
import { useSnapshots } from '../../hooks/useCycle';
import { useSnapshotController } from '../../hooks/useSnapshotController';
import { buildSnapshotPickerOptions } from '../../utils/snapshotUtils';
import { countDescendants } from '../../utils/countDescendants';
import { formatAppliedRange } from '../../utils/dateRange';
import { metaService } from '../../services/metaService';
import { HierarchyNetwork } from '../hierarchy/HierarchyNetwork';
import { PresetsMenu } from '../presets/PresetsMenu';

/** Responsive grid for KPI number cards.
 *  ≥1280px viewport (≥1080px container): fixed grid, all N columns equal width, fills full row.
 *  <1280px : horizontal-scroll row, each card min 160px.
 */
const KpiGrid: React.FC<{ kpis: KpiItem[] }> = ({ kpis }) => {
  const ref = useRef<HTMLDivElement>(null);
  const [wide, setWide] = useState(
    typeof window !== 'undefined' && window.innerWidth >= 1240,
  );

  useEffect(() => {
    const el = ref.current?.parentElement ?? window as unknown as Element;
    const obs = new ResizeObserver(([entry]) => {
      const w = entry?.contentRect?.width;
      setWide(w ? w >= 1160 : window.innerWidth >= 1240);
    });
    obs.observe(el as Element);
    return () => obs.disconnect();
  }, []);

  const isOppRisk = (kpi: KpiItem) =>
    kpi.key === 'opportunity_risk' ||
    (kpi.opportunityValue !== undefined && kpi.riskValue !== undefined);

  const wideColumns = kpis
    .map((k) => (isOppRisk(k) ? 'minmax(0, 1.6fr)' : 'minmax(0, 1fr)'))
    .join(' ');

  const narrowColumns = kpis
    .map((k) => (isOppRisk(k) ? 'minmax(240px, 1.6fr)' : 'minmax(175px, 1fr)'))
    .join(' ');

  const gridStyle: React.CSSProperties = wide
    ? {
      display: 'grid',
      gridTemplateColumns: wideColumns || 'minmax(0, 1fr)',
      gap: '8px',
      width: '100%',
    }
    : {
      display: 'grid',
      gridTemplateColumns: narrowColumns || 'minmax(150px, 1fr)',
      gap: '8px',
      overflowX: 'auto',
      width: '100%',
      paddingBottom: '4px',
    };

  return (
    <div ref={ref} className="no-scrollbar scroll-smooth min-w-0" style={gridStyle}>
      {kpis.map((kpi) => (
        <KpiCard key={kpi.key} kpi={kpi} />
      ))}
    </div>
  );
};

export interface SelectionKpiRowProps {
  hierarchyNodes?: HierarchyNode[];
  isReviewMode?: boolean;
}

export interface KpiNumbersRowProps {
  kpis?: KpiItem[];
  isLoading?: boolean;
  isError?: boolean;
  error?: Error | null;
  onRetry?: () => void;
}

export interface KpiCardRowProps extends KpiNumbersRowProps {
  hierarchyNodes?: HierarchyNode[];
  isReviewMode?: boolean;
}

type ModalType = 'product' | 'customer' | 'time' | null;

export const SelectionKpiRow: React.FC<SelectionKpiRowProps> = ({
  hierarchyNodes: propNodes,
  isReviewMode = false,
}) => {
  const [modalType, setModalType] = useState<ModalType>(null);

  const { scope, apg, timeGrain, activityMode } = useViewStore();
  const { appliedFilters } = useFilterStore();
  const { data: snapshots = [] } = useSnapshots();
  const { snapshotId, activeSnapshot, selectSnapshot } = useSnapshotController();
  const snapshotOptions = useMemo(() => buildSnapshotPickerOptions(snapshots), [snapshots]);
  const selectedSnapshotOption = useMemo(
    () => snapshotOptions.find((o) => o.value === (snapshotId || '')) || snapshotOptions[0],
    [snapshotOptions, snapshotId]
  );

  const hierarchyQuery = useQuery({
    queryKey: ['hierarchy'],
    queryFn: () => metaService.getHierarchy(),
    enabled: !propNodes || propNodes.length === 0,
  });

  const nodes = propNodes && propNodes.length > 0 ? propNodes : hierarchyQuery.data || [];

  // Helper 1: Product selection info
  const productDesc = countDescendants(scope, nodes);

  // Helper 2: Customer selection info
  let customerText = 'All 4 APGs';
  if (apg && apg.length > 0 && apg.length < 4) {
    customerText = apg.length <= 2 ? apg.join(', ') : `${apg.slice(0, 2).join(', ')} +${apg.length - 2} more`;
  }

  // Helper 3: Time selection info
  const start = appliedFilters.startDate || '';
  const end = appliedFilters.endDate || start || '';
  const { timeCardText: timeText } = formatAppliedRange(start, end, timeGrain);

  // Helper 4: Cycle selection info (snapshot picker)
  const isCyclePickerDisabled = isReviewMode || activityMode === 'edit';

  // Modal content builders: plugged with HierarchyNetwork
  const renderModalBody = () => {
    if (modalType === 'product') {
      return (
        <HierarchyNetwork
          mode="product"
          nodes={nodes}
          selectedIds={scope}
        />
      );
    }

    if (modalType === 'time') {
      return (
        <HierarchyNetwork
          mode="time"
          visibleRange={{
            from: start,
            to: end,
            grain: timeGrain,
          }}
        />
      );
    }

    if (modalType === 'customer') {
      return (
        <HierarchyNetwork
          mode="customer"
          selectedApgs={apg}
        />
      );
    }

    return null;
  };

  return (
    <>
      {/* ─── Row A: Selection (Presets pill + 4 compact cards ~56px on mobile, ~64px desktop) ─── */}
      <div className="flex items-stretch gap-2">
        <PresetsMenu hierarchyNodes={nodes} />
        <div className="flex-1 min-w-0 flex md:grid md:grid-cols-4 gap-2 overflow-x-auto md:overflow-visible no-scrollbar pb-1 md:pb-0">
          {/* 1. Product card */}
          <div className="h-14 md:h-16 min-w-[10.75rem] md:min-w-0 flex-1 shrink-0 md:shrink bg-surface border border-border rounded-card px-3 py-1.5 md:py-2 flex flex-col justify-between shadow-card hover:shadow-md transition-shadow overflow-hidden">
            <div className="flex items-center justify-between">
              <span className="text-[10px] uppercase tracking-wider font-semibold text-text-secondary truncate">
                Product
              </span>
              <button
                type="button"
                onClick={() => setModalType('product')}
                title="See the product hierarchy"
                className="text-text-disabled hover:text-primary-600 transition-colors p-0.5 rounded cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="flex items-center gap-1.5 text-xs font-medium text-text-primary truncate">
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: productDesc.levelColor }}
              />
              <span className="truncate" title={productDesc.summary}>
                {productDesc.summary}
              </span>
            </div>
          </div>

          {/* 2. Customer card */}
          <div className="h-14 md:h-16 min-w-[10.75rem] md:min-w-0 flex-1 shrink-0 md:shrink bg-surface border border-border rounded-card px-3 py-1.5 md:py-2 flex flex-col justify-between shadow-card hover:shadow-md transition-shadow overflow-hidden">
            <div className="flex items-center justify-between">
              <span className="text-[10px] uppercase tracking-wider font-semibold text-text-secondary truncate">
                Customer
              </span>
              <button
                type="button"
                onClick={() => setModalType('customer')}
                title="See the customer hierarchy"
                className="text-text-disabled hover:text-primary-600 transition-colors p-0.5 rounded cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="flex items-center gap-1.5 text-xs font-medium text-text-primary truncate">
              <span className="truncate" title={customerText}>
                {customerText}
              </span>
            </div>
          </div>

          {/* 3. Time card */}
          <div className="h-14 md:h-16 min-w-[10.75rem] md:min-w-0 flex-1 shrink-0 md:shrink bg-surface border border-border rounded-card px-3 py-1.5 md:py-2 flex flex-col justify-between shadow-card hover:shadow-md transition-shadow overflow-hidden">
            <div className="flex items-center justify-between">
              <span className="text-[10px] uppercase tracking-wider font-semibold text-text-secondary truncate">
                Time
              </span>
              <button
                type="button"
                onClick={() => setModalType('time')}
                title="See the time periods"
                className="text-text-disabled hover:text-primary-600 transition-colors p-0.5 rounded cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="flex items-center gap-1.5 text-xs font-medium text-text-primary truncate">
              <span className="truncate" title={timeText}>
                {timeText}
              </span>
            </div>
          </div>

          {/* 4. Cycle card (snapshot picker) */}
          <div className="h-14 md:h-16 min-w-[12.15rem] md:min-w-0 flex-1 shrink-0 md:shrink bg-surface border border-border rounded-card px-3 py-1.5 md:py-2 flex flex-col justify-between shadow-card hover:shadow-md transition-shadow overflow-hidden">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[10px] uppercase tracking-wider font-semibold text-text-secondary truncate">
                {labels.snapshot.cycleCardLabel}
              </span>
              {activeSnapshot?.frozen && (
                <Lock className="w-3 h-3 text-warning shrink-0" aria-hidden="true" />
              )}
            </div>
            <div className="relative flex items-center min-w-0">
              <select
                value={snapshotId || ''}
                onChange={(e) => selectSnapshot(e.target.value || null)}
                disabled={isCyclePickerDisabled}
                aria-label={labels.snapshot.pickerAriaLabel}
                title={selectedSnapshotOption?.label}
                className="w-full appearance-none bg-transparent text-xs font-medium text-text-primary pr-4 truncate focus:outline-none cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {snapshotOptions.map((opt) => (
                  <option
                    key={opt.value || '__current__'}
                    value={opt.value}
                    className="bg-surface text-text-primary"
                  >
                    {opt.label}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-text-secondary absolute right-0 pointer-events-none shrink-0" />
            </div>
          </div>
        </div>
      </div>

      {/* ─── SelectionDetailsModal (Swappable slot modal) ─── */}
      <SelectionDetailsModal
        isOpen={modalType !== null}
        onClose={() => setModalType(null)}
        title={
          modalType === 'product'
            ? 'Product hierarchy'
            : modalType === 'customer'
              ? 'Customer hierarchy'
              : modalType === 'time'
                ? 'Time periods'
                : ''
        }
        subtitle={
          modalType === 'product'
            ? productDesc.summary
            : modalType === 'customer'
              ? customerText
              : modalType === 'time'
                ? timeText
                : undefined
        }
      >
        {renderModalBody()}
      </SelectionDetailsModal>
    </>
  );
};

export const KpiNumbersRow: React.FC<KpiNumbersRowProps> = ({
  kpis = [],
  isLoading = false,
  isError = false,
  error,
  onRetry,
}) => {
  const hasDraftOutsideView = kpis.some((k) => k.draftOutsideView);
  return (
    <div className="w-full select-none space-y-1.5">
      {hasDraftOutsideView && (
        <div
          role="status"
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-card border border-warning/40 bg-warning-bg text-warning text-[11px] font-medium"
        >
          <span className="w-1.5 h-1.5 rounded-full bg-warning shrink-0" />
          <span>{labels.kpi.draftOutsideView}</span>
        </div>
      )}
      {/* ─── Row B: Numbers (8 cards, scrolls horizontally) ─── */}
      {isLoading ? (
        /* Skeleton: same responsive grid as the live row */
        <div
          className="w-full pb-1 no-scrollbar"
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(3, minmax(0, 1fr)) minmax(0, 1.6fr) repeat(4, minmax(0, 1fr))',
            gap: '8px',
          }}
        >
          {Array.from({ length: 8 }).map((_, i) => (
            <div
              key={i}
              className="bg-surface border border-border rounded-card px-2.5 py-1.5 flex flex-col justify-between animate-pulse"
              style={{ height: `${KPI_CARD_H}px`, boxSizing: 'border-box' }}
            >
              <div className="h-2.5 bg-primary-100 rounded w-2/3" />
              <div className="h-5 bg-primary-100 rounded w-4/5 mx-auto" />
              <div className="h-2 bg-primary-50 rounded w-1/2 mx-auto" />
            </div>
          ))}
        </div>
      ) : isError ? (
        <div className="w-full h-16 bg-surface border border-negative/30 rounded-card flex items-center gap-3 px-4 text-xs text-negative">
          <span>{labels.generic.error}</span>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="ml-1 px-2 py-0.5 rounded border border-negative text-negative hover:bg-negative/10 transition-colors text-xs font-medium"
            >
              Retry
            </button>
          )}
          {(error as any)?.statusCode && (
            <details className="ml-auto text-text-disabled">
              <summary className="cursor-pointer">Details</summary>
              <span>HTTP {(error as any).statusCode}</span>
            </details>
          )}
        </div>
      ) : !kpis || kpis.length === 0 ? (
        <div className="w-full h-16 bg-surface border border-border rounded-card flex items-center justify-center text-xs text-text-secondary">
          {labels.generic.noData}
        </div>
      ) : (
        /*
         * ≥1200px: grid fills full width, all columns equal.
         * <1200px: auto-flow column with min 160px per card → horizontal scroll.
         */
        <KpiGrid kpis={kpis} />
      )}
    </div>
  );
};

export const KpiCardRow: React.FC<KpiCardRowProps> = ({
  hierarchyNodes,
  ...numberProps
}) => {
  return (
    <div className="w-full space-y-2 select-none">
      <SelectionKpiRow hierarchyNodes={hierarchyNodes} />
      <KpiNumbersRow {...numberProps} />
    </div>
  );
};
