import React, { useEffect, useRef, useState } from 'react';
import { RefreshCw, Trash2 } from 'lucide-react';
import { Scenario } from '../../types';
import { STATUS_PILL_CLASS, StatusBadge } from './StatusBadge';
import { formatRelativeTime } from '../../utils/relativeTime';
import { labels } from '../../constants/labels';

export interface OutdatedScenarioItem {
  activityId: string;
  name: string;
  fromVersion: number;
  toVersion: number;
}

interface ScenarioCardProps {
  scenario: Scenario;
  isActive?: boolean;
  outdatedItems?: OutdatedScenarioItem[];
  isUpdating?: boolean;
  readOnly?: boolean;
  readOnlyTooltip?: string;
  onSelect: (scenario: Scenario) => void;
  onUpdateItems?: (scenario: Scenario) => Promise<void> | void;
  onDelete: (scenario: Scenario) => void;
}

export const ScenarioCard: React.FC<ScenarioCardProps> = ({
  scenario,
  isActive = false,
  outdatedItems = [],
  isUpdating = false,
  readOnly = false,
  readOnlyTooltip,
  onSelect,
  onUpdateItems,
  onDelete,
}) => {
  const { card, actions } = labels.scenarioDrawer;
  const [showUpdatePopover, setShowUpdatePopover] = useState(false);
  const popoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!showUpdatePopover) return;
    const handleOutside = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setShowUpdatePopover(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [showUpdatePopover]);

  const hasUpdates = outdatedItems.length > 0;

  return (
    <div
      onClick={() => onSelect(scenario)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect(scenario);
        }
      }}
      className={`relative p-2.5 bg-surface border rounded-card shadow-card transition-all cursor-pointer ${
        isActive
          ? 'border-2 border-primary-700 bg-primary-50'
          : 'border-border hover:border-border-strong hover:shadow-md'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5 mb-1 flex-wrap">
            <h4 className="text-xs font-semibold text-text-primary truncate" title={scenario.name}>
              {scenario.name}
            </h4>
            <StatusBadge status={scenario.status} />
            {hasUpdates && (
              <div
                ref={popoverRef}
                className="relative inline-flex"
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  onClick={() => setShowUpdatePopover((v) => !v)}
                  aria-expanded={showUpdatePopover}
                  aria-haspopup="dialog"
                  className={`${STATUS_PILL_CLASS} bg-warning-bg text-warning border border-warning/30 hover:opacity-85 transition-opacity cursor-pointer`}
                >
                  Update available
                </button>

                {showUpdatePopover && (
                  <div
                    role="dialog"
                    aria-label="Available item updates"
                    className="absolute left-0 top-full mt-1.5 w-64 bg-surface border border-border rounded-card shadow-xl p-3 z-40 space-y-2.5 cursor-default"
                  >
                    <div className="text-[11px] font-semibold text-text-primary">
                      Newer versions available
                    </div>
                    <ul className="space-y-1 max-h-36 overflow-y-auto">
                      {outdatedItems.map((item) => (
                        <li
                          key={item.activityId}
                          className="flex items-center justify-between gap-2 text-[11px] text-text-secondary"
                        >
                          <span className="truncate text-text-primary font-medium" title={item.name}>
                            {item.name}
                          </span>
                          <span className="shrink-0 font-mono text-[10px] text-warning font-semibold">
                            v{item.fromVersion} → v{item.toVersion}
                          </span>
                        </li>
                      ))}
                    </ul>

                    {scenario.status === 'committed' && (
                      <p className="text-[10px] leading-snug text-warning bg-warning-bg/70 border border-warning/30 rounded px-2 py-1">
                        Updating will uncommit this scenario until re-committed.
                      </p>
                    )}

                    <button
                      type="button"
                      disabled={isUpdating || readOnly}
                      title={readOnly ? readOnlyTooltip : undefined}
                      onClick={async () => {
                        if (readOnly) return;
                        if (onUpdateItems) {
                          await onUpdateItems(scenario);
                        }
                        setShowUpdatePopover(false);
                      }}
                      className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold rounded-card bg-primary-700 text-white hover:bg-primary-800 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" />
                      {isUpdating ? 'Updating…' : 'Update scenario'}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
          <div className="text-[11px] text-text-secondary">
            {scenario.items?.length || 0} {(scenario.items?.length || 0) === 1 ? 'item' : 'items'} ·{' '}
            {card.modifiedAgo(formatRelativeTime(scenario.lastModified))}
          </div>
        </div>

        {/* Actions */}
        <div
          className="flex items-center gap-1.5 shrink-0 pt-0.5"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            disabled={readOnly}
            onClick={() => !readOnly && onDelete(scenario)}
            title={readOnly ? readOnlyTooltip : actions.delete}
            aria-label={`${actions.delete}: ${scenario.name}`}
            className="w-7 h-7 flex items-center justify-center rounded-card border border-border hover:border-negative hover:bg-negative-bg text-text-secondary hover:text-negative transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
