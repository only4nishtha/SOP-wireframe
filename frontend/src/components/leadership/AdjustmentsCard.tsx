import React, { useEffect, useMemo, useRef, useState } from 'react';
import { FeedbackInlineButton } from '../feedback/FeedbackAnchor';
import { useNavigate } from 'react-router-dom';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  BarChart3,
  ChevronDown,
  ChevronRight,
  Download,
  FileSpreadsheet,
  FileText,
  MessageSquare,
  Presentation,
  Search,
  Table2,
  X,
} from 'lucide-react';
import { LeadershipAdjustment, LeadershipWaterfallResponse, WaterfallStep } from '../../types';
import { labels } from '../../constants/labels';
import { formatCompactNumber } from '../../utils/formatters';
import { WaterfallChart } from '../charts/WaterfallChart';
import {
  BuildupAdjustmentsToggle,
  BuildupChart,
  BuildupDetailControl,
  BuildupSeriesPopover,
  useBuildupVisibility,
} from '../charts/BuildupChart';
import { Modal } from '../layout/Modal';
import { useChartData } from '../../hooks/useChartData';
import { useKpis } from '../../hooks/useKpis';
import { useCycle } from '../../hooks/useCycle';
import { useComments } from '../../hooks/useComments';
import { useDataReviewReadiness } from '../../hooks/useDataReview';
import { getFxRate } from '@shared/measure';
import { useViewStore } from '../../store/viewStore';
import { useUiStore } from '../../store/uiStore';
import { useExportContext } from '../../exports/useExportContext';
import {
  CyclePackFormat,
  exportAdjustmentsTableExcel,
  exportCycleReviewPack,
} from '../../exports/leadershipExport';

type SortKey = 'createdAt' | 'plannerName' | 'name' | 'scope' | 'deltaUnits' | 'status' | 'commentCount';

interface AdjustmentsCardProps {
  adjustments: LeadershipAdjustment[];
  isLoading: boolean;
  isError: boolean;
  waterfall?: LeadershipWaterfallResponse;
  isWaterfallLoading: boolean;
  isWaterfallError: boolean;
  onRetryWaterfall: () => void;
}

export const AdjustmentsCard: React.FC<AdjustmentsCardProps> = ({
  adjustments,
  isLoading,
  isError,
  waterfall,
  isWaterfallLoading,
  isWaterfallError,
  onRetryWaterfall,
}) => {
  const navigate = useNavigate();
  const l = labels.leadership.adjustments;
  const [viewMode, setViewMode] = useState<'table' | 'graph'>('table');
  const [sortKey, setSortKey] = useState<SortKey>('createdAt');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());
  const [isExportMenuOpen, setIsExportMenuOpen] = useState(false);
  const [isPackModalOpen, setIsPackModalOpen] = useState(false);
  const [isExportingPack, setIsExportingPack] = useState(false);
  const [isExportingTable, setIsExportingTable] = useState(false);
  const [isCapturingHiddenCharts, setIsCapturingHiddenCharts] = useState(false);

  const exportMenuRef = useRef<HTMLDivElement>(null);
  const waterfallRef = useRef<HTMLDivElement>(null);
  const buildupRef = useRef<HTMLDivElement>(null);
  const hiddenWaterfallRef = useRef<HTMLDivElement>(null);
  const hiddenBuildupRef = useRef<HTMLDivElement>(null);

  const chartData = useChartData();
  const buildupVisibility = useBuildupVisibility(chartData.buildup.data);
  const { data: kpis = [] } = useKpis();
  const { cycle } = useCycle();
  const { threads } = useComments();
  const { data: readiness } = useDataReviewReadiness();
  const { measure, currency } = useViewStore();
  const { addToast, setCommentsDrawerOpen } = useUiStore();
  const ctx = useExportContext();

  useEffect(() => {
    const onExportEvent = () => setIsPackModalOpen(true);
    window.addEventListener('app:export-leadership', onExportEvent);
    return () => window.removeEventListener('app:export-leadership', onExportEvent);
  }, []);

  useEffect(() => {
    if (!isExportMenuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (!exportMenuRef.current?.contains(e.target as Node)) setIsExportMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsExportMenuOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [isExportMenuOpen]);

  const filteredAdjustments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return adjustments;
    return adjustments.filter((a) => {
      if (a.name.toLowerCase().includes(q)) return true;
      return (a.items || []).some((it) => it.name.toLowerCase().includes(q));
    });
  }, [adjustments, searchQuery]);

  const sortedAdjustments = useMemo(() => {
    const copy = [...filteredAdjustments];
    copy.sort((a, b) => {
      let cmp = 0;
      switch (sortKey) {
        case 'createdAt':
          cmp = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
          break;
        case 'plannerName':
          cmp = a.plannerName.localeCompare(b.plannerName);
          break;
        case 'name':
          cmp = a.name.localeCompare(b.name);
          break;
        case 'scope':
          cmp = a.scope.text.localeCompare(b.scope.text);
          break;
        case 'deltaUnits':
          cmp = a.deltaUnits - b.deltaUnits;
          break;
        case 'status':
          cmp = a.status.localeCompare(b.status);
          break;
        case 'commentCount':
          cmp = a.commentCount - b.commentCount;
          break;
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return copy;
  }, [filteredAdjustments, sortKey, sortDir]);

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'createdAt' ? 'desc' : 'asc');
    }
  };

  const navigateToReview = (id: string, itemId?: string) => {
    const qs = itemId
      ? `review=${encodeURIComponent(id)}&item=${encodeURIComponent(itemId)}`
      : `review=${encodeURIComponent(id)}`;
    navigate(`/summary?${qs}`);
  };

  const handleWaterfallClick = (step: WaterfallStep, index: number) => {
    if (step.type === 'total') return;
    // Steps between MRF (0) and Current (last) correspond to adjustments in list order
    const adjByIdx = adjustments[index - 1];
    const match = adjByIdx && adjByIdx.name === step.name
      ? adjByIdx
      : adjustments.find((a) => a.name === step.name);
    if (match) {
      navigateToReview(match.id);
    }
  };

  const renderSortIcon = (key: SortKey) => {
    if (sortKey !== key) return <ArrowUpDown className="w-3 h-3 opacity-40" />;
    return sortDir === 'asc' ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />;
  };

  const formatDate = (iso: string) => {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: '2-digit' });
  };

  const handleDownloadTableExcel = async () => {
    if (isExportingTable) return;
    setIsExportingTable(true);
    try {
      const fileName = await exportAdjustmentsTableExcel(sortedAdjustments, ctx);
      addToast(labels.exports.toasts.tableSuccess(fileName), 'success');
    } catch {
      addToast(labels.exports.toasts.error, 'error');
    } finally {
      setIsExportingTable(false);
    }
  };

  const handleExportPack = async (format: CyclePackFormat) => {
    if (isExportingPack) return;
    setIsExportMenuOpen(false);
    setIsExportingPack(true);
    try {
      let wfEl = waterfallRef.current;
      let buEl = buildupRef.current;
      if (format !== 'xlsx' && viewMode === 'table') {
        setIsCapturingHiddenCharts(true);
        await new Promise((r) => setTimeout(r, 350));
        wfEl = hiddenWaterfallRef.current;
        buEl = hiddenBuildupRef.current;
      }
      const fileName = await exportCycleReviewPack({
        format,
        ctx,
        cycle,
        kpis,
        measure,
        currency,
        adjustments: sortedAdjustments,
        threads,
        readiness,
        charts: [
          { title: l.waterfallTitle, containerEl: wfEl },
          { title: l.buildupTitle, containerEl: buEl },
        ],
      });
      if (format === 'xlsx') {
        addToast(labels.exports.toasts.tableSuccess(fileName), 'success');
      } else {
        addToast(labels.exports.toasts.reportSuccess(fileName), 'success');
      }
    } catch {
      addToast(labels.exports.toasts.error, 'error');
    } finally {
      setIsCapturingHiddenCharts(false);
      setIsExportingPack(false);
    }
  };

  return (
    <section className="min-w-0 bg-surface border border-border rounded-card shadow-card p-4 sm:p-5 flex flex-col gap-4 flex-1 min-h-0">
      <div className="flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-sm font-semibold text-text-primary">{l.title}</h2>
            <FeedbackInlineButton />
          </div>
          <p className="text-xs text-text-secondary">{l.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {viewMode === 'table' && (
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-text-secondary absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={l.searchPlaceholder}
                aria-label={l.searchPlaceholder}
                className="h-8 pl-8 pr-7 w-48 sm:w-56 rounded-card border border-border bg-surface text-xs text-text-primary placeholder:text-text-secondary focus:outline-none focus:ring-1 focus:ring-primary-600"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-text-secondary hover:text-text-primary cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          )}

          {viewMode === 'table' && (
            <button
              type="button"
              disabled={isExportingTable || isLoading}
              onClick={handleDownloadTableExcel}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-card border border-border bg-surface text-xs font-semibold text-text-primary hover:bg-bg-page transition-colors cursor-pointer disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5 text-text-secondary" />
              <span>{isExportingTable ? labels.exports.chartMenu.exporting : 'Download table (Excel)'}</span>
            </button>
          )}

          <div ref={exportMenuRef} className="relative">
            <button
              type="button"
              disabled={isExportingPack}
              onClick={() => setIsExportMenuOpen((o) => !o)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-card border border-border bg-surface text-xs font-semibold text-text-primary hover:bg-bg-page transition-colors cursor-pointer disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5 text-text-secondary" />
              <span>{isExportingPack ? labels.exports.chartMenu.exporting : 'Export'}</span>
              <ChevronDown className="w-3.5 h-3.5 text-text-secondary" />
            </button>

            {isExportMenuOpen && (
              <div className="absolute right-0 mt-1.5 w-56 bg-surface border border-border rounded-card shadow-lg py-1 z-30">
                <div className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-text-secondary">
                  Cycle review pack
                </div>
                <button
                  type="button"
                  onClick={() => handleExportPack('xlsx')}
                  className="w-full px-3 py-1.5 text-left text-xs text-text-primary hover:bg-bg-page flex items-center gap-2 cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                  Excel (.xlsx)
                </button>
                <button
                  type="button"
                  onClick={() => handleExportPack('pdf')}
                  className="w-full px-3 py-1.5 text-left text-xs text-text-primary hover:bg-bg-page flex items-center gap-2 cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5 text-red-600" />
                  PDF (.pdf)
                </button>
                <button
                  type="button"
                  onClick={() => handleExportPack('pptx')}
                  className="w-full px-3 py-1.5 text-left text-xs text-text-primary hover:bg-bg-page flex items-center gap-2 cursor-pointer"
                >
                  <Presentation className="w-3.5 h-3.5 text-amber-600" />
                  PowerPoint (.pptx)
                </button>
              </div>
            )}
          </div>

          <div
            role="group"
            aria-label={l.title}
            className="inline-flex rounded-card border border-border bg-bg-page p-0.5"
          >
          <button
            type="button"
            onClick={() => setViewMode('table')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold transition-colors ${
              viewMode === 'table'
                ? 'bg-surface text-primary-700 shadow-sm'
                : 'text-text-secondary hover:text-text-primary'
            }`}
          >
            <Table2 className="w-3.5 h-3.5" />
            {l.viewTable}
          </button>
          <button
            type="button"
            onClick={() => setViewMode('graph')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold transition-colors ${
              viewMode === 'graph'
                ? 'bg-surface text-primary-700 shadow-sm'
                : 'text-text-secondary hover:text-text-primary'
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5" />
            {l.viewGraph}
          </button>
          </div>
        </div>
      </div>

      {viewMode === 'table' ? (
        isLoading ? (
          <div className="py-10 text-center text-xs text-text-secondary">{labels.generic.loading}</div>
        ) : isError ? (
          <div className="py-10 text-center text-xs text-negative">{labels.generic.error}</div>
        ) : sortedAdjustments.length === 0 ? (
          <div className="py-10 text-center text-xs text-text-secondary">
            {searchQuery.trim() ? l.emptySearch : l.empty}
          </div>
        ) : (
          <div className="flex-1 min-h-0 overflow-auto">
            <table className="w-full min-w-[760px] table-fixed text-left border-collapse text-xs">
              <thead className="sticky top-0 z-10 bg-surface">
                <tr className="border-b border-border text-[11px] font-semibold text-text-secondary uppercase tracking-wider">
                  <th className="py-2 px-1 w-[32px]" aria-label="Expand" />
                  {(
                    [
                      ['createdAt', l.columns.date, 'w-[82px]'],
                      ['plannerName', l.columns.planner, 'w-[120px]'],
                      ['name', l.columns.name, 'w-[200px]'],
                      ['scope', l.columns.scope, 'w-auto'],
                      ['deltaUnits', l.columns.change, 'w-[132px]'],
                      ['status', l.columns.status, 'w-[84px]'],
                      ['commentCount', l.columns.comments, 'w-[56px]'],
                    ] as Array<[SortKey, string, string]>
                  ).map(([key, label, widthClass]) => (
                    <th key={key} className={`py-2 px-2 whitespace-nowrap ${widthClass}`}>
                      <button
                        type="button"
                        onClick={() => handleSort(key)}
                        title={key === 'commentCount' ? label : undefined}
                        aria-label={key === 'commentCount' ? label : undefined}
                        className="inline-flex items-center gap-1 hover:text-text-primary transition-colors cursor-pointer"
                      >
                        {key === 'commentCount' ? (
                          <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
                        ) : (
                          <span>{label}</span>
                        )}
                        {renderSortIcon(key)}
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {sortedAdjustments.map((adj) => {
                  const isNeg = adj.direction === 'down' || adj.deltaUnits < 0;
                  const isPos = adj.direction === 'up' || adj.deltaUnits > 0;
                  const changeColor = isNeg
                    ? 'text-negative'
                    : isPos
                      ? 'text-positive'
                      : 'text-text-secondary';
                  const sign = adj.deltaUnits > 0 ? '+' : '';
                  const pctSign = adj.deltaPct > 0 ? '+' : '';
                  const items = adj.items || [];
                  const isExpanded = expandedIds.has(adj.id);

                  return (
                    <React.Fragment key={adj.id}>
                      <tr
                        onClick={() => navigateToReview(adj.id)}
                        className="hover:bg-primary-50/50 cursor-pointer transition-colors"
                      >
                        <td className="py-2.5 px-1 text-center">
                          {items.length > 0 && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleExpand(adj.id);
                              }}
                              aria-expanded={isExpanded}
                              aria-label={`${isExpanded ? 'Collapse' : 'Expand'} ${adj.name}`}
                              className="p-1 rounded hover:bg-bg-page text-text-secondary hover:text-text-primary cursor-pointer"
                            >
                              {isExpanded ? (
                                <ChevronDown className="w-3.5 h-3.5" />
                              ) : (
                                <ChevronRight className="w-3.5 h-3.5" />
                              )}
                            </button>
                          )}
                        </td>
                        <td className="py-2.5 px-2 whitespace-nowrap text-text-secondary tabular-nums">
                          {formatDate(adj.createdAt)}
                        </td>
                        <td
                          className="py-2.5 px-2 whitespace-nowrap truncate font-medium text-text-primary"
                          title={adj.plannerName}
                        >
                          {adj.plannerName}
                        </td>
                        <td
                          className="py-2.5 px-2 whitespace-nowrap truncate font-semibold text-primary-700 hover:underline"
                          title={adj.name}
                        >
                          {adj.name}
                        </td>
                        <td className="py-2.5 px-2 text-text-secondary whitespace-nowrap truncate" title={adj.scope.text}>
                          {adj.scope.text}
                        </td>
                        <td className={`py-2.5 px-2 whitespace-nowrap font-semibold tabular-nums ${changeColor}`}>
                          <div>
                            {sign}
                            {formatCompactNumber(adj.deltaUnits, { measure: 'units', withSign: false })} ({pctSign}
                            {adj.deltaPct.toFixed(1)}%)
                          </div>
                          <div className="text-[11px] font-medium opacity-85">
                            {adj.deltaValue > 0 ? '+' : ''}
                            {formatCompactNumber(adj.deltaValue * getFxRate(currency), { measure: 'value', currency, withSign: false })}
                          </div>
                        </td>
                        <td className="py-2.5 px-2 whitespace-nowrap">
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-primary-50 text-primary-700 capitalize">
                            {adj.status}
                          </span>
                        </td>
                        <td className="py-2.5 px-2 whitespace-nowrap text-text-secondary tabular-nums">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setCommentsDrawerOpen(true, { type: 'scenario', id: adj.id });
                            }}
                            title="Add or view comments"
                            aria-label={`Add or view comments for ${adj.name} (${adj.commentCount})`}
                            className="inline-flex items-center gap-1 px-1.5 py-0.5 -mx-1.5 -my-0.5 rounded hover:bg-primary-50 hover:text-primary-700 transition-colors cursor-pointer"
                          >
                            <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>{adj.commentCount}</span>
                          </button>
                        </td>
                      </tr>

                      {isExpanded &&
                        items.map((item) => {
                          const itemNeg = item.direction === 'down' || item.deltaUnits < 0;
                          const itemPos = item.direction === 'up' || item.deltaUnits > 0;
                          const itemColor = itemNeg
                            ? 'text-negative'
                            : itemPos
                              ? 'text-positive'
                              : 'text-text-secondary';
                          const itemSign = item.deltaUnits > 0 ? '+' : '';
                          const itemPctSign = item.deltaPct > 0 ? '+' : '';

                          return (
                            <tr
                              key={`${adj.id}__${item.id}`}
                              onClick={() => navigateToReview(adj.id, item.id)}
                              className="bg-bg-page/70 hover:bg-primary-50/40 cursor-pointer transition-colors"
                            >
                              <td className="py-2 px-1" />
                              <td className="py-2 px-2 pl-5 whitespace-nowrap" colSpan={2}>
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span
                                    className={`inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-semibold border ${
                                      item.kind === 'adjustment'
                                        ? 'bg-amber-50 text-amber-800 border-amber-200'
                                        : 'bg-sky-50 text-sky-800 border-sky-200'
                                    }`}
                                  >
                                    {l.types[item.kind] || item.kind}
                                  </span>
                                  {item.driverLabel && (
                                    <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-medium bg-surface border border-border text-text-secondary truncate max-w-[115px]" title={item.driverLabel}>
                                      {item.driverLabel}
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td
                                className="py-2 px-2 pl-4 whitespace-nowrap truncate font-medium text-primary-700 hover:underline"
                                title={item.name}
                              >
                                {item.name}
                              </td>
                              <td className="py-2 px-2 text-text-secondary whitespace-nowrap truncate" title={item.scope.text}>
                                {item.scope.text}
                              </td>
                              <td className={`py-2 px-2 whitespace-nowrap font-medium tabular-nums ${itemColor}`}>
                                <div>
                                  {itemSign}
                                  {formatCompactNumber(item.deltaUnits, { measure: 'units', withSign: false })} ({itemPctSign}
                                  {item.deltaPct.toFixed(1)}%)
                                </div>
                                <div className="text-[11px] opacity-85">
                                  {item.deltaValue > 0 ? '+' : ''}
                                  {formatCompactNumber(item.deltaValue * getFxRate(currency), { measure: 'value', currency, withSign: false })}
                                </div>
                              </td>
                              <td className="py-2 px-2 whitespace-nowrap text-[11px] text-text-secondary">
                                v{item.version}
                              </td>
                              <td className="py-2 px-2 whitespace-nowrap text-text-secondary tabular-nums">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setCommentsDrawerOpen(true, { type: item.kind, id: item.id });
                                  }}
                                  title="Add or view comments"
                                  aria-label={`Add or view comments for ${item.name} (${item.commentCount})`}
                                  className="inline-flex items-center gap-1 px-1.5 py-0.5 -mx-1.5 -my-0.5 rounded hover:bg-primary-50 hover:text-primary-700 transition-colors cursor-pointer"
                                >
                                  <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
                                  <span>{item.commentCount}</span>
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )
      ) : (
        <div className="flex-1 min-h-0 flex flex-col gap-5 overflow-y-auto pr-1">
          <div className="flex-1 min-h-[280px] flex flex-col">
            <div className="flex items-center justify-between mb-2 shrink-0">
              <h3 className="text-xs font-semibold text-text-secondary uppercase tracking-wider">
                {l.waterfallTitle}
              </h3>
              <span className="text-[11px] text-text-secondary">{l.clickHint}</span>
            </div>
            <div ref={waterfallRef} className="flex-1 min-h-[240px] w-full">
              <WaterfallChart
                data={waterfall?.steps}
                isLoading={isWaterfallLoading}
                isError={isWaterfallError}
                onRetry={onRetryWaterfall}
                onStepClick={handleWaterfallClick}
              />
            </div>
          </div>

          <div className="pt-4 border-t border-border flex-1 min-h-[280px] flex flex-col">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2 shrink-0">
              <h3 className="text-xs font-semibold text-text-secondary uppercase tracking-wider">
                {l.buildupTitle}
              </h3>
              <div className="flex flex-wrap items-center gap-1.5">
                <BuildupDetailControl />
                <BuildupAdjustmentsToggle />
                <BuildupSeriesPopover data={chartData.buildup.data} visibility={buildupVisibility} />
              </div>
            </div>
            <div ref={buildupRef} className="flex-1 min-h-[240px] w-full">
              <BuildupChart
                data={chartData.buildup.data}
                isLoading={chartData.buildup.isLoading}
                isError={chartData.buildup.isError}
                visibility={buildupVisibility}
                onRetry={chartData.buildup.refetch}
              />
            </div>
          </div>
        </div>
      )}

      {isCapturingHiddenCharts && (
        <div
          aria-hidden="true"
          style={{
            position: 'fixed',
            left: -10000,
            top: 0,
            width: 880,
            height: 300,
            pointerEvents: 'none',
            opacity: 0,
          }}
        >
          <div ref={hiddenWaterfallRef} style={{ width: 880, height: 300 }}>
            <WaterfallChart
              data={waterfall?.steps}
              isLoading={isWaterfallLoading}
              isError={isWaterfallError}
              onRetry={onRetryWaterfall}
            />
          </div>
          <div ref={hiddenBuildupRef} style={{ width: 880, height: 300 }}>
            <BuildupChart
              data={chartData.buildup.data}
              isLoading={chartData.buildup.isLoading}
              isError={chartData.buildup.isError}
              visibility={buildupVisibility}
              onRetry={chartData.buildup.refetch}
            />
          </div>
        </div>
      )}

      <Modal
        isOpen={isPackModalOpen}
        onClose={() => !isExportingPack && setIsPackModalOpen(false)}
        title="Cycle review pack"
        maxWidth="max-w-xs"
      >
        <div className="p-4 flex flex-col gap-2">
          <button
            type="button"
            disabled={isExportingPack}
            onClick={() => {
              setIsPackModalOpen(false);
              void handleExportPack('xlsx');
            }}
            className="w-full px-3 py-2 text-left text-xs font-medium text-text-primary hover:bg-bg-page border border-border rounded-card flex items-center gap-2.5 cursor-pointer disabled:opacity-50"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>Excel (.xlsx)</span>
          </button>
          <button
            type="button"
            disabled={isExportingPack}
            onClick={() => {
              setIsPackModalOpen(false);
              void handleExportPack('pdf');
            }}
            className="w-full px-3 py-2 text-left text-xs font-medium text-text-primary hover:bg-bg-page border border-border rounded-card flex items-center gap-2.5 cursor-pointer disabled:opacity-50"
          >
            <FileText className="w-4 h-4 text-red-600 shrink-0" />
            <span>PDF (.pdf)</span>
          </button>
          <button
            type="button"
            disabled={isExportingPack}
            onClick={() => {
              setIsPackModalOpen(false);
              void handleExportPack('pptx');
            }}
            className="w-full px-3 py-2 text-left text-xs font-medium text-text-primary hover:bg-bg-page border border-border rounded-card flex items-center gap-2.5 cursor-pointer disabled:opacity-50"
          >
            <Presentation className="w-4 h-4 text-amber-600 shrink-0" />
            <span>PowerPoint (.pptx)</span>
          </button>
        </div>
      </Modal>
    </section>
  );
};

