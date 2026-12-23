import React, { useState, useRef, useLayoutEffect } from 'react';
import { createPortal } from 'react-dom';
import { KpiItem } from '../../types';
import { formatCompactNumber } from '../../utils/formatters';
import { getSignColor } from '../../utils/signColor';
import { TrendingUp, TrendingDown, Minus, Info } from 'lucide-react';
import { labels } from '../../constants/labels';
import { useViewStore } from '../../store/viewStore';
import { useFilterStore } from '../../store/filterStore';
import { useScenarioStore } from '../../store/scenarioStore';
import { useSnapshots } from '../../hooks/useCycle';
import { resolveCompareItemLabel } from '../../utils/compareUtils';
import { formatAppliedRange } from '../../utils/dateRange';

interface KpiCardProps {
  kpi: KpiItem;
}

const TOOLTIP_MAP: Record<string, string> = {
  total_forecast: labels.kpi.tooltips.totalForecast,
  actuals_ytd: labels.kpi.tooltips.actualsYtd,
  forecast_ytg: labels.kpi.tooltips.forecastYtg,
  vs_last_cycle: labels.kpi.tooltips.vsLastCycle,
  gap_to_target: labels.kpi.tooltips.gapToTarget,
  baseline: labels.kpi.tooltips.baseline,
  risk: labels.kpi.tooltips.risk,
  opportunity: labels.kpi.tooltips.opportunity,
  opportunity_risk: labels.kpi.tooltips.opportunityRisk,
  growth_prev: labels.kpi.tooltips.growthPrev,
};

const LABEL_MAP: Record<string, string> = {
  total_forecast: labels.kpi.totalForecast,
  actuals_ytd: labels.kpi.actualsYtd,
  forecast_ytg: labels.kpi.forecastYtg,
  vs_last_cycle: labels.kpi.vsLastCycle,
  gap_to_target: labels.kpi.gapToTarget,
  baseline: labels.kpi.baseline,
  opportunity_risk: labels.kpi.opportunityRisk,
};

/*
 * ONE source of truth for card dimensions and font sizes.
 * Change KPI_CARD_H here to resize all cards (and skeleton) at once.
 * ~1.35x the 56px blue header bar height = 76px.
 */
export const KPI_CARD_H = 76;

const TOKEN = {
  // Cards get their width from the grid; only height is fixed here.
  cardStyle: {
    minHeight: 'var(--kpi-card-height)',
    boxSizing: 'border-box' as const,
    minWidth: 0,        // allow grid cell to shrink below content width
  },
  cardBase:
    'bg-surface border border-border rounded-card px-2 py-1.5 flex flex-col shadow-card select-none hover:shadow-md transition-shadow',

  // font-size tokens
  valSize:   'clamp(14px, 1.25vw, 20px)',
  lblSize:   'clamp(10px, 0.72vw, 12px)',
  subSize:   'clamp(9px, 0.65vw, 11px)',
};

// ─── Shared title block ───────────────────────────────────────────────────────
// Fixed single-line height so values align across all cards.
const TitleBlock: React.FC<{ label: string; tooltip: React.ReactNode }> = ({ label, tooltip }) => (
  <div className="flex items-center justify-between gap-1 shrink-0 min-w-0" style={{ height: '1.25em' }}>
    <span
      className="font-medium text-text-secondary leading-tight truncate min-w-0"
      style={{ fontSize: TOKEN.lblSize }}
      title={label}
    >
      {label}
    </span>
    {tooltip}
  </div>
);

const TooltipIcon: React.FC<{ text: string }> = ({ text }) => {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number; ready: boolean }>({
    top: 0,
    left: 0,
    ready: false,
  });
  const iconRef = useRef<HTMLSpanElement>(null);
  const tipRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (!open || !iconRef.current || !tipRef.current) return;
    const anchor = iconRef.current.getBoundingClientRect();
    const tip = tipRef.current.getBoundingClientRect();
    const pad = 8;
    const gap = 6;

    let left = anchor.right - tip.width;
    if (left < pad) left = pad;
    if (left + tip.width > window.innerWidth - pad) {
      left = Math.max(pad, window.innerWidth - tip.width - pad);
    }

    let top = anchor.bottom + gap;
    if (top + tip.height > window.innerHeight - pad && anchor.top - gap - tip.height >= pad) {
      top = anchor.top - gap - tip.height;
    }

    setPos({ top, left, ready: true });
  }, [open, text]);

  return (
    <span
      ref={iconRef}
      className="inline-flex items-center shrink-0"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => {
        setOpen(false);
        setPos((p) => ({ ...p, ready: false }));
      }}
      onFocus={() => setOpen(true)}
      onBlur={() => {
        setOpen(false);
        setPos((p) => ({ ...p, ready: false }));
      }}
      tabIndex={0}
    >
      <Info className="w-3 h-3 text-text-disabled hover:text-text-secondary cursor-pointer" />
      {open &&
        createPortal(
          <div
            ref={tipRef}
            role="tooltip"
            className="fixed z-[9999] pointer-events-none max-w-[280px] bg-text-primary text-white text-[11px] font-normal py-1.5 px-2.5 rounded-card shadow-lg leading-snug whitespace-pre-line"
            style={{
              top: `${pos.top}px`,
              left: `${pos.left}px`,
              visibility: pos.ready ? 'visible' : 'hidden',
            }}
          >
            {text}
          </div>,
          document.body,
        )}
    </span>
  );
};

export const KpiCard: React.FC<KpiCardProps> = ({ kpi }) => {
  const { measure, currency, compare, timeGrain } = useViewStore();
  const { appliedFilters } = useFilterStore();
  const { scenarios } = useScenarioStore();
  const { data: snapshots = [] } = useSnapshots();
  const { totalText } = formatAppliedRange(appliedFilters.startDate, appliedFilters.endDate, timeGrain);
  const isValue = measure === 'value';
  const measureUnitWord = measure === 'cases' ? 'cases' : measure === 'tons' ? 'tons' : measure === 'value' ? 'value' : 'units';
  const measureCaption = measure === 'value'
    ? `${labels.header.selects.measurePopover.currencyOptions[currency]?.symbol || '₹'} (${currency})`
    : labels.header.selects.measurePopover.volumeOptions[measure as 'cases' | 'units' | 'tons'] || 'Units';

  // ─── Merged Opportunity & Risk KPI card ──────────────────────────────────
  if (kpi.key === 'opportunity_risk' || (kpi.opportunityValue !== undefined && kpi.riskValue !== undefined)) {
    const oppValue  = kpi.opportunityValue ?? 0;
    const riskValue = kpi.riskValue ?? 0;

    const formattedOpp = formatCompactNumber(oppValue, {
      format: isValue ? 'currency' : 'number',
      isNeutral: false,
      measure,
      currency,
    });
    const formattedRisk = formatCompactNumber(riskValue, {
      format: isValue ? 'currency' : 'number',
      isNeutral: false,
      measure,
      currency,
    });

    const oppDisplay  = oppValue  > 0 && !formattedOpp.startsWith('+')  ? `+${formattedOpp}`  : formattedOpp;
    const riskDisplay = riskValue < 0 && !formattedRisk.startsWith('-') ? `-${formattedRisk}` : formattedRisk;

    const baseTooltip = TOOLTIP_MAP.opportunity_risk || labels.kpi.tooltips.opportunityRisk || kpi.label;
    const tooltipText = `${baseTooltip
      .replace(/\bunits\b/gi, measureUnitWord)
      .replace(/\bvolume\b/gi, measure === 'value' ? 'value' : measure === 'units' ? 'volume' : measureUnitWord)}\n${totalText}`;

    return (
      <div className={TOKEN.cardBase} style={TOKEN.cardStyle}>
        {/* Title — fixed single-line height */}
        <TitleBlock label={kpi.label} tooltip={<TooltipIcon text={tooltipText} />} />

        {/* Two equal halves with thin vertical divider + shared unit caption, vertically centered */}
        <div className="flex-1 flex flex-col items-center justify-center min-h-0 gap-0.5">
          <div className="grid grid-cols-2 w-full items-center min-w-0">
            {/* Opportunity half */}
            <div className="flex items-center justify-center min-w-0 pr-1.5 border-r border-border">
              <div
                className="flex items-center justify-center gap-0.5 font-bold tracking-tight tabular-nums text-positive max-w-full"
                style={{ fontSize: TOKEN.valSize, lineHeight: 1.1 }}
                title={oppDisplay}
              >
                <TrendingUp className="w-3.5 h-3.5 shrink-0" aria-label="positive" />
                <span className="truncate">{oppDisplay}</span>
              </div>
            </div>

            {/* Risk half */}
            <div className="flex items-center justify-center min-w-0 pl-1.5">
              <div
                className="flex items-center justify-center gap-0.5 font-bold tracking-tight tabular-nums text-negative max-w-full"
                style={{ fontSize: TOKEN.valSize, lineHeight: 1.1 }}
                title={riskDisplay}
              >
                <TrendingDown className="w-3.5 h-3.5 shrink-0" aria-label="negative" />
                <span className="truncate">{riskDisplay}</span>
              </div>
            </div>
          </div>

          <div
            className="text-text-secondary text-center truncate w-full"
            style={{ fontSize: TOKEN.subSize, lineHeight: 1.15 }}
          >
            {measureCaption}
          </div>
          {(Boolean(kpi.draftOpportunityDelta) || Boolean(kpi.draftRiskDelta)) && (
            <div className="flex items-center justify-center gap-1 flex-wrap max-w-full">
              {Boolean(kpi.draftOpportunityDelta) && (() => {
                const raw = kpi.draftOpportunityDelta!;
                const fmt = formatCompactNumber(raw, {
                  format: isValue ? 'currency' : 'number',
                  isNeutral: false,
                  measure,
                  currency,
                });
                const disp = raw > 0 && !fmt.startsWith('+') ? `+${fmt}` : fmt;
                return (
                  <span
                    className="inline-flex items-center px-1.5 py-0 rounded-full text-[9px] font-semibold tabular-nums border border-warning/40 bg-warning-bg text-warning truncate max-w-full"
                    title={labels.kpi.withDraftDelta(disp)}
                  >
                    {labels.kpi.withDraftDelta(disp)}
                  </span>
                );
              })()}
              {Boolean(kpi.draftRiskDelta) && (() => {
                const raw = kpi.draftRiskDelta!;
                const fmt = formatCompactNumber(raw, {
                  format: isValue ? 'currency' : 'number',
                  isNeutral: false,
                  measure,
                  currency,
                });
                const disp = raw < 0 && !fmt.startsWith('-') ? `-${fmt}` : fmt;
                return (
                  <span
                    className="inline-flex items-center px-1.5 py-0 rounded-full text-[9px] font-semibold tabular-nums border border-warning/40 bg-warning-bg text-warning truncate max-w-full"
                    title={labels.kpi.withDraftDelta(disp)}
                  >
                    {labels.kpi.withDraftDelta(disp)}
                  </span>
                );
              })()}
            </div>
          )}
        </div>
      </div>
    );
  }

  // ─── Standard single-value KPI card ──────────────────────────────────────
  const isNeutral = Boolean(
    kpi.isNeutral ||
    kpi.key === 'total_forecast' ||
    kpi.key === 'actuals_ytd' ||
    kpi.key === 'forecast_ytg' ||
    kpi.key === 'baseline' ||
    kpi.value === null
  );

  const formattedValue = kpi.value === null
    ? labels.kpi.noData
    : formatCompactNumber(kpi.value, {
        format: kpi.format === 'percent' ? 'percent' : (isValue ? 'currency' : 'number'),
        isNeutral,
        measure,
        currency,
      });

  const isGrowthCard =
    kpi.key === 'growth_prev' ||
    kpi.format === 'percent' ||
    kpi.key.startsWith('growth_') ||
    kpi.key.endsWith('_growth');

  const signStyle  = getSignColor(kpi.value, isNeutral);
  const baseTooltip = TOOLTIP_MAP[kpi.key] || kpi.label;
  let tooltipText = baseTooltip
    .replace(/\bunits\b/gi, measureUnitWord)
    .replace(/\bvolume\b/gi, measure === 'value' ? 'value' : measure === 'units' ? 'volume' : measureUnitWord);

  if (kpi.roValue !== undefined && kpi.roValue !== null) {
    const roSign = kpi.roValue >= 0 ? '+' : '';
    tooltipText += ` · incl. R&O: ${roSign}${kpi.roValue}%`;
  }
  if (!isGrowthCard) {
    tooltipText += `\n${totalText}`;
  }

  const showIcon = !isNeutral && kpi.value !== null && kpi.value !== 0;
  const TrendIcon =
    isNeutral || kpi.value === null || kpi.value === 0
      ? Minus
      : kpi.value > 0
        ? TrendingUp
        : TrendingDown;

  const hasSubMetric = kpi.subValue !== undefined || kpi.subLabel !== undefined;
  let bottomCaption = measureCaption;
  let subColorClass = 'text-text-secondary';
  if (kpi.key === 'growth_prev') {
    bottomCaption = kpi.value === null ? labels.kpi.noData : (kpi.subLabel || kpi.label.replace(/^Growth\s+/i, ''));
  } else if (hasSubMetric) {
    if (kpi.subValue === null || kpi.subValue === undefined) {
      bottomCaption = labels.kpi.noData;
    } else {
      const subSign = kpi.subValue >= 0 ? '+' : '';
      const suffix = kpi.subLabel ? ` ${kpi.subLabel}` : '';
      bottomCaption = `${subSign}${kpi.subValue.toFixed(1)}%${suffix}`;
      subColorClass = kpi.subValue > 0 ? 'text-positive font-semibold' : kpi.subValue < 0 ? 'text-negative font-semibold' : 'text-text-secondary';
    }
  }

  const COMPARE_TOTAL_KEYS = new Set(['total_forecast', 'actuals_ytd', 'forecast_ytg']);
  const isCompareCard = compare.on && Boolean(compare.b) && COMPARE_TOTAL_KEYS.has(kpi.key);
  const hasCompareDelta = isCompareCard && kpi.delta !== undefined && kpi.delta !== null;
  const showCompareDelta = isCompareCard && hasCompareDelta;
  const formattedDelta = hasCompareDelta
    ? formatCompactNumber(kpi.delta!, {
        format: kpi.format === 'percent' ? 'percent' : (isValue ? 'currency' : 'number'),
        isNeutral: false,
        measure,
        currency,
      })
    : '';
  const pctSign   = (kpi.pctChange ?? 0) >= 0 ? '+' : '';
  const compareBLabel = isCompareCard
    ? resolveCompareItemLabel(compare.b, snapshots, scenarios)
    : compare.b;
  const formattedDeltaText = showCompareDelta
    ? labels.kpi.vsCompareDelta(compareBLabel, formattedDelta, `${pctSign}${(kpi.pctChange ?? 0).toFixed(1)}%`)
    : '';

  const displayLabel =
    kpi.key === 'growth_prev'
      ? labels.kpi.growthPrevByGrain[timeGrain] || labels.kpi.growthPrev
      : LABEL_MAP[kpi.key] || kpi.label;

  return (
    <div className={TOKEN.cardBase} style={TOKEN.cardStyle}>
      {/* Title — fixed single-line height */}
      <TitleBlock label={displayLabel} tooltip={<TooltipIcon text={tooltipText} />} />

      {/* Value + caption close together, vertically centered in remaining space */}
      <div className="flex-1 flex flex-col items-center justify-center min-h-0 gap-0.5">
        <div
          className={`flex items-center justify-center gap-1 font-bold tracking-tight tabular-nums max-w-full ${signStyle.text}`}
          style={{ fontSize: TOKEN.valSize, lineHeight: 1.1 }}
          title={formattedValue}
        >
          {showIcon && (
            <TrendIcon
              className="w-3.5 h-3.5 shrink-0"
              aria-label={kpi.value! > 0 ? 'positive' : 'negative'}
            />
          )}
          <span className="truncate">{formattedValue}</span>
        </div>

        {showCompareDelta ? (
          <div
            className={`font-semibold text-center leading-tight line-clamp-2 break-words tabular-nums w-full ${
              kpi.delta! >= 0 ? 'text-positive' : 'text-negative'
            }`}
            style={{ fontSize: TOKEN.subSize }}
            title={formattedDeltaText}
          >
            {formattedDeltaText}
          </div>
        ) : (
          <div
            className={`${subColorClass} text-center truncate tabular-nums w-full`}
            style={{ fontSize: TOKEN.subSize, lineHeight: 1.15 }}
            title={bottomCaption}
          >
            {bottomCaption}
          </div>
        )}
        {(kpi.key === 'total_forecast' || kpi.key === 'gap_to_target') &&
          kpi.draftDelta !== undefined &&
          kpi.draftDelta !== null &&
          kpi.draftDelta !== 0 && (() => {
            const raw = kpi.draftDelta!;
            const fmt = formatCompactNumber(raw, {
              format: isValue ? 'currency' : 'number',
              isNeutral: false,
              measure,
              currency,
            });
            const disp = raw > 0 && !fmt.startsWith('+') ? `+${fmt}` : fmt;
            return (
              <span
                className="inline-flex items-center px-1.5 py-0 rounded-full text-[9px] font-semibold tabular-nums border border-warning/40 bg-warning-bg text-warning truncate max-w-full"
                title={labels.kpi.withDraftDelta(disp)}
              >
                {labels.kpi.withDraftDelta(disp)}
              </span>
            );
          })()}
      </div>
    </div>
  );
};
