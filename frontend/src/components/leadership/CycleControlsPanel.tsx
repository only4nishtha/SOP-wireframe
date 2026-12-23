import React, { useState } from 'react';
import { FeedbackInlineButton } from '../feedback/FeedbackAnchor';
import {
  Bell,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Lock,
  Play,
  RotateCw,
  Snowflake,
  Unlock,
  XCircle,
} from 'lucide-react';
import { useCycle } from '../../hooks/useCycle';
import { useDataReviewReadiness } from '../../hooks/useDataReview';
import { useUiStore } from '../../store/uiStore';
import { CycleActionName, CycleActionStatus } from '../../types';
import { labels } from '../../constants/labels';
import { DATA_REVIEW_TOTAL_STEPS } from '../../constants/dataReviewSections';
import { formatAuditAction, formatAuditUser } from '../../utils/auditLog';
import { Modal } from '../layout/Modal';

type ConfirmAction = 'freeze' | 'unfreeze' | 'lock' | null;

const ACTION_KEYS: CycleActionName[] = ['integrations', 'cashup', 'snapshot'];

const ACTION_STATUS_STYLE: Record<CycleActionStatus, string> = {
  not_run: 'bg-bg-page text-text-secondary border-border',
  running: 'bg-warning-bg text-warning border-warning/30',
  done: 'bg-positive-bg text-positive border-positive/30',
  failed: 'bg-negative-bg text-negative border-negative/30',
};

export const CycleControlsPanel: React.FC = () => {
  const {
    cycle,
    isLoading,
    freeze,
    isFreezing,
    unfreeze,
    isUnfreezing,
    lock,
    isLocking,
    runAction,
    runningAction,
    demoCompleteSignoff,
    isDemoSignoffPending,
  } = useCycle();
  const { data: readiness } = useDataReviewReadiness();
  const addToast = useUiStore((s) => s.addToast);
  const l = labels.leadership.cycleControls;

  const [confirmAction, setConfirmAction] = useState<ConfirmAction>(null);
  const [note, setNote] = useState('');
  const [isAuditOpen, setIsAuditOpen] = useState(true);
  const [isOverridesOpen, setIsOverridesOpen] = useState(false);

  const status = cycle?.status ?? 'open';
  const overrides = readiness?.overrides ?? [];
  const ol = labels.readinessOverride;
  const steps = readiness?.steps ?? [];
  const totalSteps = steps.length || DATA_REVIEW_TOTAL_STEPS;
  const completedSteps = steps.filter((s) => s.status === 'complete').length;
  const isReadinessComplete = totalSteps > 0 && completedSteps === totalSteps;

  const isMutating = isFreezing || isUnfreezing || isLocking;

  const handleConfirm = async () => {
    if (!confirmAction) return;
    const trimmed = note.trim() || undefined;
    try {
      if (confirmAction === 'freeze') {
        await freeze(trimmed);
        addToast(l.toasts.frozen, 'success');
      } else if (confirmAction === 'unfreeze') {
        await unfreeze(trimmed);
        addToast(l.toasts.unfrozen, 'success');
      } else if (confirmAction === 'lock') {
        await lock(trimmed);
        addToast(l.toasts.locked, 'success');
      }
      setConfirmAction(null);
      setNote('');
    } catch (err: any) {
      addToast(err?.message || l.toasts.actionError, 'error');
    }
  };

  const handleDemoSignoff = async () => {
    try {
      await demoCompleteSignoff();
      addToast(l.demoSignoffSuccess, 'success');
    } catch (err: any) {
      addToast(err?.message || l.demoSignoffError, 'error');
    }
  };

  const handleRunAction = async (name: CycleActionName) => {
    try {
      await runAction(name);
      addToast(l.toasts.actionDone(l.actions[name]), 'success');
    } catch (err: any) {
      addToast(err?.message || l.toasts.actionError, 'error');
    }
  };

  const formatTs = (ts: string) => {
    const d = new Date(ts);
    if (Number.isNaN(d.getTime())) return ts;
    return d.toLocaleString('en-GB', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const renderActionBadge = (actionStatus: CycleActionStatus) => {
    const Icon =
      actionStatus === 'done'
        ? CheckCircle2
        : actionStatus === 'failed'
          ? XCircle
          : Clock;
    return (
      <span
        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border ${ACTION_STATUS_STYLE[actionStatus]}`}
      >
        <Icon className="w-3 h-3" />
        {l.actionStatus[actionStatus]}
      </span>
    );
  };

  const confirmConfig =
    confirmAction === 'freeze'
      ? { title: l.confirm.freezeTitle, body: l.confirm.freezeBody, cta: l.confirm.confirmFreeze, danger: false }
      : confirmAction === 'unfreeze'
        ? { title: l.confirm.unfreezeTitle, body: l.confirm.unfreezeBody, cta: l.confirm.confirmUnfreeze, danger: false }
        : { title: l.confirm.lockTitle, body: l.confirm.lockBody, cta: l.confirm.confirmLock, danger: true };

  return (
    <aside className="bg-surface border border-border rounded-card shadow-card p-4 sm:p-5 flex flex-col gap-4 flex-1 min-h-0">
      <div className="flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <h2 className="text-sm font-semibold text-text-primary">{l.title}</h2>
          <FeedbackInlineButton />
        </div>
        {overrides.length > 0 && (
          <button
            type="button"
            onClick={() => setIsOverridesOpen(true)}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-warning-bg text-warning border border-warning/30 hover:opacity-80 transition-opacity cursor-pointer"
          >
            {ol.leadershipChip(overrides.length)}
          </button>
        )}
      </div>

      {isLoading ? (
        <div className="text-xs text-text-secondary py-4">{labels.generic.loading}</div>
      ) : (
        <>
          {/* Open state */}
          {status === 'open' && (
            <div className="space-y-3">
              <button
                type="button"
                disabled={!isReadinessComplete || isMutating}
                onClick={() => setConfirmAction('freeze')}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-card text-xs font-semibold bg-primary-700 text-white hover:bg-primary-900 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                <Snowflake className="w-4 h-4" />
                {l.freezeButton}
              </button>

              {!isReadinessComplete && (
                <div className="space-y-1.5 rounded-card bg-warning-bg/60 border border-warning/30 p-3">
                  <p className="text-xs text-warning font-medium">
                    {l.readinessHelper(completedSteps, totalSteps)}
                  </p>
                  <button
                    type="button"
                    disabled={isDemoSignoffPending}
                    onClick={handleDemoSignoff}
                    className="text-[11px] font-semibold text-primary-700 hover:underline disabled:opacity-50 cursor-pointer"
                  >
                    {isDemoSignoffPending ? l.demoSignoffPending : l.demoSignoffLink}
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Frozen state */}
          {status === 'frozen' && (
            <div className="flex flex-col sm:flex-row xl:flex-col gap-2">
              <button
                type="button"
                disabled={isMutating}
                onClick={() => setConfirmAction('unfreeze')}
                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2 rounded-card text-xs font-semibold border border-border-strong bg-surface text-text-primary hover:bg-bg-page disabled:opacity-50 transition-colors"
              >
                <Unlock className="w-4 h-4" />
                {l.unfreezeButton}
              </button>
              <button
                type="button"
                disabled={isMutating}
                onClick={() => setConfirmAction('lock')}
                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2 rounded-card text-xs font-semibold bg-negative text-white hover:opacity-90 disabled:opacity-50 transition-colors"
              >
                <Lock className="w-4 h-4" />
                {l.lockButton}
              </button>
            </div>
          )}

          {/* Locked state */}
          {status === 'locked' && (
            <div className="space-y-4">
              <p className="text-xs text-text-secondary bg-bg-page border border-border rounded-card p-2.5">
                {l.lockedNoReopen}
              </p>

              <div className="space-y-2">
                <h3 className="text-xs font-semibold text-text-secondary uppercase tracking-wider">
                  {l.actionsTitle}
                </h3>
                <div className="space-y-2">
                  {ACTION_KEYS.map((key) => {
                    const actionState = cycle?.actions?.[key];
                    const effectiveStatus: CycleActionStatus =
                      runningAction === key ? 'running' : actionState?.status ?? 'not_run';
                    const isRunning = effectiveStatus === 'running';

                    return (
                      <div
                        key={key}
                        className="flex items-center justify-between gap-2 p-2.5 rounded-card border border-border bg-bg-page/50"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="text-xs font-medium text-text-primary truncate">
                            {l.actions[key]}
                          </div>
                          {renderActionBadge(effectiveStatus)}
                        </div>
                        <button
                          type="button"
                          disabled={isRunning}
                          onClick={() => handleRunAction(key)}
                          className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded text-xs font-semibold border border-border-strong bg-surface text-primary-700 hover:bg-primary-50 disabled:opacity-50 transition-colors"
                        >
                          {effectiveStatus === 'failed' ? (
                            <>
                              <RotateCw className="w-3.5 h-3.5" />
                              {l.actionRetry}
                            </>
                          ) : (
                            <>
                              <Play className="w-3.5 h-3.5" />
                              {l.actionRun}
                            </>
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              <button
                type="button"
                disabled
                className="w-full inline-flex items-center justify-between gap-2 px-3 py-2 rounded-card text-xs font-semibold border border-border bg-bg-page text-text-disabled cursor-not-allowed"
              >
                <span className="inline-flex items-center gap-2 truncate">
                  <Bell className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{l.notifyButton}</span>
                </span>
                <span className="shrink-0 px-1.5 py-0.5 rounded bg-surface border border-border text-[10px] font-semibold">
                  {l.comingSoon}
                </span>
              </button>
            </div>
          )}

          {/* Collapsible Audit log */}
          <div className="pt-3 border-t border-border flex-1 min-h-0 flex flex-col">
            <button
              type="button"
              onClick={() => setIsAuditOpen((v) => !v)}
              className="w-full shrink-0 flex items-center justify-between text-xs font-semibold text-text-primary hover:text-primary-700 transition-colors cursor-pointer"
            >
              <span>
                {l.auditLogTitle} ({cycle?.auditLog?.length ?? 0})
              </span>
              {isAuditOpen ? (
                <ChevronDown className="w-4 h-4 text-text-secondary" />
              ) : (
                <ChevronRight className="w-4 h-4 text-text-secondary" />
              )}
            </button>

            {isAuditOpen && (
              <div className="mt-2.5 space-y-2 flex-1 min-h-0 overflow-y-auto pr-1">
                {!cycle?.auditLog || cycle.auditLog.length === 0 ? (
                  <p className="text-xs text-text-secondary">{l.auditLogEmpty}</p>
                ) : (
                  [...cycle.auditLog].reverse().map((entry, idx) => (
                    <div
                      key={`${entry.ts}-${idx}`}
                      className="p-2 rounded border border-border bg-bg-page/60 text-xs space-y-0.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-text-primary">
                          {formatAuditAction(entry.action)}
                        </span>
                        <span className="text-[11px] text-text-secondary tabular-nums">
                          {formatTs(entry.ts)}
                        </span>
                      </div>
                      <div className="text-[11px] text-text-secondary">
                        {l.auditWho}: {formatAuditUser(entry.userId)}
                      </div>
                      {entry.note && (
                        <div className="text-[11px] text-text-primary italic">
                          {l.auditNote}: {entry.note}
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        </>
      )}

      {/* Confirm Dialog with optional note */}
      <Modal
        isOpen={confirmAction !== null}
        onClose={() => {
          setConfirmAction(null);
          setNote('');
        }}
        title={confirmConfig.title}
        maxWidth="max-w-md"
      >
        <div className="space-y-4">
          <p className="text-xs text-text-secondary">{confirmConfig.body}</p>
          <div>
            <label className="block text-xs font-semibold text-text-secondary mb-1">
              {l.confirm.noteLabel}
            </label>
            <textarea
              rows={3}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={l.confirm.notePlaceholder}
              className="w-full px-3 py-2 text-xs bg-surface border border-border rounded-card text-text-primary focus:outline-none focus:ring-2 focus:ring-primary-500"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-border">
            <button
              type="button"
              onClick={() => {
                setConfirmAction(null);
                setNote('');
              }}
              className="px-4 py-1.5 text-xs font-medium text-text-primary border border-border-strong rounded hover:bg-bg-page transition-colors"
            >
              {l.confirm.cancel}
            </button>
            <button
              type="button"
              disabled={isMutating}
              onClick={handleConfirm}
              className={`px-4 py-1.5 text-xs font-semibold text-white rounded transition-colors disabled:opacity-50 ${
                confirmConfig.danger
                  ? 'bg-negative hover:opacity-90'
                  : 'bg-primary-700 hover:bg-primary-900'
              }`}
            >
              {confirmConfig.cta}
            </button>
          </div>
        </div>
      </Modal>

      <Modal
        isOpen={isOverridesOpen}
        onClose={() => setIsOverridesOpen(false)}
        title={ol.leadershipModalTitle}
        maxWidth="max-w-lg"
      >
        {overrides.length === 0 ? (
          <p className="text-xs text-text-secondary">{ol.leadershipEmpty}</p>
        ) : (
          <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
            {overrides.map((ov) => (
              <div
                key={ov.checkId}
                className="rounded-card border border-border bg-bg-page/60 p-3 space-y-1 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-text-primary">
                    {ol.checkNames[ov.checkId] || ov.checkId}
                  </span>
                  <span className="text-[11px] text-text-secondary">
                    {ov.byUserId} · {formatTs(ov.at)}
                  </span>
                </div>
                <p className="text-text-secondary">{ov.reason}</p>
              </div>
            ))}
          </div>
        )}
      </Modal>
    </aside>
  );
};

