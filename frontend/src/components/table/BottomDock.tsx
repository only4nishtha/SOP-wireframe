import React from 'react';
import { PlanningTable } from './PlanningTable';
import { ModeHint } from './ModeHint';
import { TableFloatingButtons } from './TableFloatingButtons';
import { TableRowsMenu } from './TableRowsMenu';
import { TableViewMenu } from './TableViewMenu';
import { TableExportButton } from './TableExportButton';
import { TableResponse, ProductLevel, ProductLevelNum, ActivityValidationIssue } from '../../types';
import { DEFAULT_DOCK_HEIGHT, useTableStore } from '../../store/tableStore';
import { DockResizeHandle } from './DockResizeHandle';
import { useUiStore } from '../../store/uiStore';
import { useViewStore } from '../../store/viewStore';
import { useCycle } from '../../hooks/useCycle';
import { labels } from '../../constants/labels';
import { useActivities } from '../../hooks/useActivities';
import { useActivityPreview } from '../../hooks/useActivityPreview';
import { ActivityWarningsDialog } from '../activities/ActivityWarningsDialog';
import { computeTableScale } from '../../utils/tableScale';
import { getSnapshotById } from '@shared/snapshots';
import { convertFromBaseUnits } from '@shared/measure';

interface BottomDockProps {
  tableData?: TableResponse;
  level: ProductLevel;
  productLevelNum?: ProductLevelNum;
  isLoading?: boolean;
  isReviewMode?: boolean;
}

/**
 * BottomDock – fixed panel that slides up from the bottom containing
 * the PlanningTable plus the mode chip and floating action buttons.
 */
export const BottomDock: React.FC<BottomDockProps> = ({
  tableData,
  level,
  productLevelNum,
  isLoading = false,
  isReviewMode = false,
}) => {
  const {
    mode,
    draftEdits,
    isDesegregated,
    setMode,
    setCellEdit,
    revertCellEdit,
    saveEdits,
    discardEdits,
    hasUnsavedEdits,
    dockHeight,
    setDockHeight,
  } = useTableStore();

  const computeMaxDockHeight = React.useCallback(() => {
    const headerH = document.querySelector('header')?.getBoundingClientRect().height ?? 56;
    return Math.max(140, Math.floor((window.innerHeight - headerH) * 0.85));
  }, []);

  const [maxDockHeight, setMaxDockHeight] = React.useState<number>(() =>
    typeof window !== 'undefined' ? computeMaxDockHeight() : 600
  );

  React.useEffect(() => {
    const onResize = () => {
      const nextMax = computeMaxDockHeight();
      setMaxDockHeight(nextMax);
      if (dockHeight > nextMax) {
        setDockHeight(nextMax);
      } else if (dockHeight < 140) {
        setDockHeight(140);
      }
    };
    onResize();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [computeMaxDockHeight, dockHeight, setDockHeight]);

  const effectiveHeight = Math.min(maxDockHeight, Math.max(140, dockHeight));

  const { timeGrain, compare, productLevel, measure, currency, activityMode, activityDraft, updateActivityDraft, resetActivity, tableVisible, setTableVisible, snapshotId } = useViewStore();
  const { cycle } = useCycle();
  const activeSnapshot = snapshotId ? getSnapshotById(snapshotId) : undefined;
  const isSnapshotReadOnly = Boolean(activeSnapshot?.frozen);
  const isCycleFrozen = cycle?.status === 'frozen' || cycle?.status === 'locked' || isSnapshotReadOnly;
  const canEdit = !isReviewMode && !isCycleFrozen && !compare.on && (timeGrain === 'month' || timeGrain === 'week');
  const { disabledReasons } = labels.table;
  const disabledReason = isReviewMode
    ? disabledReasons.reviewMode
    : isSnapshotReadOnly
      ? disabledReasons.snapshotReadOnly
      : isCycleFrozen
        ? disabledReasons.cycleFrozen
        : compare.on
          ? disabledReasons.compareMode
          : disabledReasons.timeGrain;

  const { setDiscardConfirmModalOpen, addToast } = useUiStore();
  const { createActivity, isCreating, updateActivity, isUpdating, convertAssumption } = useActivities();
  const isSavingActivity = isCreating || isUpdating;
  const {
    isEditActivity,
    previewData,
    isPreviewing,
    previewError,
    activityTableData,
    overriddenCells,
  } = useActivityPreview(tableData);

  const [saveError, setSaveError] = React.useState<string | null>(null);
  const [pendingWarnings, setPendingWarnings] = React.useState<ActivityValidationIssue[]>([]);
  const [isWarningsOpen, setIsWarningsOpen] = React.useState(false);

  const hasDraft = Object.keys(draftEdits).length > 0;

  React.useEffect(() => {
    if (isReviewMode && mode === 'edit') {
      setMode('view');
    } else if (!isReviewMode && isEditActivity && mode === 'view') {
      setMode('edit');
    }
  }, [isReviewMode, isEditActivity, mode, setMode]);

  React.useEffect(() => {
    if (!isEditActivity && mode === 'edit' && !canEdit) {
      setMode('view');
    }
  }, [isEditActivity, mode, canEdit, setMode]);

  const effectiveTableData = isEditActivity ? (activityTableData || tableData) : tableData;
  const isComparing = compare.on && Boolean(compare.b);
  const tableScale = React.useMemo(
    () => computeTableScale(effectiveTableData?.rows || [], effectiveTableData?.period || [], isComparing),
    [effectiveTableData?.rows, effectiveTableData?.period, isComparing]
  );

  if (!isEditActivity) return null;

  const handleToggleEdit = () => {
    if (!canEdit) return;
    if (mode === 'edit') {
      if (hasDraft || hasUnsavedEdits()) {
        setDiscardConfirmModalOpen(true);
      } else {
        setMode('view');
      }
    } else {
      setMode('edit');
    }
  };

  const handleToggleDelta = () => {
    setMode(mode === 'delta' ? 'view' : 'delta');
  };

  const handleHideTable = () => {
    if (mode === 'edit' && (hasDraft || hasUnsavedEdits())) {
      setDiscardConfirmModalOpen(true);
      return;
    }
    if (hasDraft) {
      discardEdits();
    }
    setTableVisible(false);
  };

  const handleCloseOrSave = () => {
    if (mode === 'edit') {
      saveEdits();
      addToast(labels.toasts.editSaved, 'success');
    } else {
      handleHideTable();
    }
  };

  const activityMonths = effectiveTableData?.period || [];
  const hardError = previewData?.errors?.[0]?.message || previewError || saveError;

  const handleCancelActivity = () => {
    setSaveError(null);
    setPendingWarnings([]);
    setIsWarningsOpen(false);
    resetActivity();
    setMode('view');
    setTableVisible(false);
  };

  const handleSaveActivity = async (acknowledgeWarnings = false) => {
    if (!activityDraft?.scope) return;
    setSaveError(null);
    const payload = {
      kind: activityDraft.kind,
      name: activityDraft.name,
      driverIds: activityDraft.driverIds,
      notes: activityDraft.notes,
      scope: activityDraft.scope,
      inputLevel: activityDraft.inputLevel || activityDraft.scope.productLevel,
      uplift: activityDraft.uplift,
      overrides: activityDraft.overrides,
      measure,
      acknowledgeWarnings,
      note: '',
      ...(activityDraft.likelihood !== undefined ? { likelihood: activityDraft.likelihood } : {}),
    };
    try {
      if (activityDraft.convertingFromAssumptionId) {
        const res = await convertAssumption({ id: activityDraft.convertingFromAssumptionId, payload });
        addToast(labels.activity.convert.confirmTitle(res.adjustment.name), 'success');
      } else if (activityDraft.editingActivityId) {
        const saved = await updateActivity({ id: activityDraft.editingActivityId, payload });
        addToast(labels.activity.toasts.updated(saved.version), 'success');
      } else {
        await createActivity(payload);
        addToast(labels.activity.toasts.created, 'success');
      }
      setIsWarningsOpen(false);
      setPendingWarnings([]);
      resetActivity();
      setMode('view');
      setTableVisible(false);
    } catch (err: any) {
      const data = err?.data;
      if (data?.requiresAcknowledgement && Array.isArray(data.warnings) && data.warnings.length > 0) {
        setPendingWarnings(data.warnings);
        setIsWarningsOpen(true);
      } else {
        setSaveError(err?.message || labels.activity.toasts.createError);
      }
    }
  };

  return (
    <div
      style={{ height: `${effectiveHeight}px` }}
      className="fixed bottom-14 md:bottom-0 left-0 md:left-[72px] right-0 z-30 bg-surface border-t border-border-strong shadow-dock flex flex-col animate-in slide-in-from-bottom duration-200"
    >
      <DockResizeHandle
        height={effectiveHeight}
        minHeight={140}
        maxHeight={maxDockHeight}
        defaultHeight={DEFAULT_DOCK_HEIGHT}
        onChange={setDockHeight}
      />
      {/* Top control bar */}
      <div className="flex items-center justify-between px-4 py-2 bg-primary-50 border-b border-border shrink-0">
        <div className="flex-1 mr-4">
          <ModeHint mode={mode} isDesegregated={isDesegregated} scale={tableScale} measure={measure} currency={currency} />
        </div>
        <div className="shrink-0 flex items-center gap-3">
          {hasDraft && (
            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-300 shadow-sm animate-in fade-in">
              Previewing unsaved edits
            </span>
          )}
          <TableRowsMenu rowLabels={effectiveTableData?.rowLabels} />
          <TableViewMenu />
          <TableExportButton tableData={effectiveTableData} />
          <TableFloatingButtons
            mode={mode}
            onToggleEdit={handleToggleEdit}
            onToggleDelta={handleToggleDelta}
            onCloseOrSave={handleCloseOrSave}
            onHideTable={handleHideTable}
            canEdit={isReviewMode ? false : (isEditActivity ? true : canEdit)}
            disabledTooltip={disabledReason}
          />
        </div>
      </div>

      {/* Activity uplift bar */}
      {isEditActivity && activityDraft && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 bg-bg-subtle border-b border-border shrink-0">
          <div className="flex items-center gap-3 flex-wrap">
            <span className="text-xs font-semibold text-primary-900">
              {activityDraft.editingActivityId
                ? labels.activity.editBar.editingBanner(
                    activityDraft.name,
                    activityDraft.baseVersion ?? activityDraft.editingVersion ?? 1,
                    (activityDraft.editingVersion ?? 1) + 1
                  )
                : labels.activity.editBar.title(activityDraft.name)}
            </span>
            <div className="inline-flex rounded-card border border-border overflow-hidden bg-surface">
              {(['pct', 'abs'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    import('../../store/entryDeltaStore').then(({ useEntryDeltaStore }) => {
                      useEntryDeltaStore.getState().setMode(m);
                    });
                    updateActivityDraft({
                      uplift: { ...activityDraft.uplift, mode: m },
                    });
                  }}
                  className={`px-2.5 py-0.5 text-xs font-semibold transition-colors ${activityDraft.uplift.mode === m
                      ? 'bg-primary-700 text-white'
                      : 'text-text-secondary hover:bg-bg-subtle'
                    }`}
                >
                  {m === 'pct' ? labels.activity.editBar.modeChangePct : labels.activity.editBar.modeChangeAbs}
                </button>
              ))}
            </div>
            <span className="text-xs text-text-secondary">{labels.activity.editBar.upliftHint}</span>
            <div className="flex items-center gap-1.5 flex-wrap">
              {activityMonths.map((mo) => (
                <label key={mo} className="inline-flex items-center gap-1 text-[11px] text-text-secondary bg-surface border border-border rounded px-1.5 py-0.5">
                  <span>{mo}</span>
                  <input
                    type="number"
                    value={activityDraft.uplift.byPeriod[mo] ?? ''}
                    placeholder="0"
                    onChange={(e) => {
                      const raw = e.target.value;
                      const nextByPeriod = { ...activityDraft.uplift.byPeriod };
                      if (raw === '') {
                        delete nextByPeriod[mo];
                      } else {
                        nextByPeriod[mo] = Number(raw);
                      }
                      updateActivityDraft({
                        uplift: { ...activityDraft.uplift, byPeriod: nextByPeriod },
                      });
                    }}
                    className="w-14 text-xs text-right font-medium text-text-primary bg-transparent focus:outline-none"
                  />
                </label>
              ))}
            </div>
          </div>
          <div className="flex items-center gap-2 text-xs">
            {activityDraft.overrides.length > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-primary-100 text-primary-900 font-semibold">
                {labels.activity.editBar.overriddenCount(activityDraft.overrides.length)}
              </span>
            )}
            {isPreviewing && (
              <span className="text-text-secondary italic">{labels.activity.editBar.previewing}</span>
            )}
          </div>
        </div>
      )}

      {/* Table body */}
      <div className="flex-1 min-h-0 overflow-hidden bg-surface flex flex-col">
        <PlanningTable
          rows={effectiveTableData?.rows || []}
          period={effectiveTableData?.period || []}
          currentMonthIndex={effectiveTableData?.currentMonthIndex ?? 0}
          level={effectiveTableData?.level || level}
          productLevelNum={effectiveTableData?.productLevelNum ?? productLevelNum}
          rowLabels={effectiveTableData?.rowLabels}
          mode={mode}
          scale={tableScale}
          draftEdits={isEditActivity ? {} : draftEdits}
          overriddenCells={isEditActivity ? overriddenCells : undefined}
          onCellEdit={(row, defType, month, deltaBase) => {
            if (isEditActivity && activityDraft) {
              if (defType !== 'actualFcst') return;
              const upc = row.unitsPerCase || 12;
              const prc = row.price || 100;
              const kg = (row as any).kgPerUnit || 0.5;
              const deltaMeas = convertFromBaseUnits(deltaBase, measure, { unitsPerCase: upc, kgPerUnit: kg, price: prc, currency });
              const curDiff = row.diffs?.actualFcst?.[month] ?? 0;
              const nextVal = curDiff + deltaMeas;
              const nextOverrides = activityDraft.overrides.filter(
                (o) => !(o.level === productLevel && o.nodeId === row.id && o.period === month)
              );
              nextOverrides.push({
                level: productLevel,
                nodeId: row.id,
                period: month,
                value: nextVal,
              });
              updateActivityDraft({ overrides: nextOverrides });
              return;
            }
            const fu = row.forecastUnit || row.product || row.forecastGroup || row.brand || row.id;
            const apg = row.apg || 'All';
            setCellEdit(
              {
                forecastUnit: fu,
                apg,
                period: month,
                defType,
                rowMeta: {
                  fuId: row.id,
                  forecastUnit: fu,
                  forecastGroup: row.forecastGroup,
                  brand: row.brand,
                  sop: row.sop,
                  category: row.category,
                  unitsPerCase: row.unitsPerCase || 12,
                  price: row.price || 100,
                },
              },
              deltaBase
            );
          }}
          onCellRevert={(row, defType, month) => {
            if (isEditActivity && activityDraft) {
              const nextOverrides = activityDraft.overrides.filter(
                (o) => !(o.level === productLevel && o.nodeId === row.id && o.period === month)
              );
              updateActivityDraft({ overrides: nextOverrides });
              return;
            }
            const fu = row.forecastUnit || row.product || row.forecastGroup || row.brand || row.id;
            const apg = row.apg || 'All';
            revertCellEdit({ forecastUnit: fu, apg, period: month, defType });
          }}
          isLoading={isLoading}
        />
      </div>

      {/* Activity footer bar */}
      {isEditActivity && (
        <div className="flex items-center justify-between gap-3 px-4 py-2.5 bg-bg-subtle border-t border-border shrink-0">
          <div className="flex-1 min-w-0">
            {hardError && (
              <p className="text-xs font-medium text-negative truncate">{hardError}</p>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCancelActivity}
              disabled={isSavingActivity}
              className="px-3.5 py-1.5 text-xs font-medium text-text-secondary bg-surface border border-border rounded-card hover:bg-bg-subtle disabled:opacity-50"
            >
              {labels.activity.editBar.footerCancel}
            </button>
            <button
              type="button"
              onClick={() => void handleSaveActivity(false)}
              disabled={isSavingActivity || Boolean(previewData?.errors?.length)}
              className="px-4 py-1.5 text-xs font-semibold text-white bg-primary-700 rounded-card hover:bg-primary-900 disabled:opacity-50"
            >
              {isSavingActivity ? labels.activity.editBar.saving : labels.activity.editBar.footerSave}
            </button>
          </div>
        </div>
      )}

      <ActivityWarningsDialog
        isOpen={isWarningsOpen}
        warnings={pendingWarnings}
        isSaving={isSavingActivity}
        onCancel={() => setIsWarningsOpen(false)}
        onAcknowledge={() => void handleSaveActivity(true)}
      />
    </div>
  );
};
