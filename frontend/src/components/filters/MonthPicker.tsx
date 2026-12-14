import React from 'react';
import {
  MONTHS,
  YEARS,
  getWeeksInYear,
  isPeriodActualized,
  isYearFullyActualized,
  normalizeGrain,
} from '../../utils/dateRange';

interface MonthPickerProps {
  label: string;
  value: string;
  grain?: string;
  onChange: (val: string) => void;
  className?: string;
}

export const MonthPicker: React.FC<MonthPickerProps> = ({
  label,
  value,
  grain = 'month',
  onChange,
  className,
}) => {
  const g = normalizeGrain(grain);

  const containerClass =
    className !== undefined
      ? className
      : 'flex-1 bg-surface border border-border rounded-card p-2 shadow-xs';

  const fallbackYear = YEARS.includes(2026) ? 2026 : YEARS[0];
  const parseYear = (str?: string) => {
    if (!str) return fallbackYear;
    let y = parseInt(str, 10);
    if (isNaN(y)) return fallbackYear;
    if (y < 100) y += 2000;
    return YEARS.includes(y) ? y : fallbackYear;
  };

  // 1. Year view: years only
  if (g === 'year') {
    const match = value.match(/\d{4}|\d{2}/);
    const currentYear = parseYear(match ? match[0] : undefined);

    return (
      <div className={containerClass}>
        <span className="block text-[10px] font-medium text-text-secondary uppercase tracking-wider mb-1">
          {label}
        </span>
        <select
          value={currentYear}
          onChange={(e) => onChange(`FY${e.target.value}`)}
          aria-label={`${label} year`}
          className="w-full text-xs font-semibold text-text-primary bg-transparent focus:outline-none cursor-pointer border-b border-border pb-0.5"
        >
          {YEARS.map((y) => {
            const act = isPeriodActualized(`FY${y}`, 'year');
            return (
              <option
                key={y}
                value={y}
                disabled={act.actualized}
                title={act.tooltip}
                className="text-text-primary bg-surface disabled:text-text-secondary/50"
              >
                {y}
              </option>
            );
          })}
        </select>
      </div>
    );
  }

  // 2. Half-year view: H1/H2 + year
  if (g === 'half') {
    const parts = value.trim().split(' ');
    const currentHalf = parts[0]?.toUpperCase().startsWith('H2') ? 'H2' : 'H1';
    const currentYear = parseYear(parts[1]);

    return (
      <div className={containerClass}>
        <span className="block text-[10px] font-medium text-text-secondary uppercase tracking-wider mb-1">
          {label}
        </span>
        <div className="flex gap-1.5">
          <select
            value={currentHalf}
            onChange={(e) => onChange(`${e.target.value} ${currentYear}`)}
            aria-label={`${label} half`}
            className="w-1/2 text-xs font-semibold text-text-primary bg-transparent focus:outline-none cursor-pointer border-b border-border pb-0.5"
          >
            {(['H1', 'H2'] as const).map((h) => {
              const act = isPeriodActualized(`${h} ${currentYear}`, 'half');
              return (
                <option
                  key={h}
                  value={h}
                  disabled={act.actualized}
                  title={act.tooltip}
                  className="text-text-primary bg-surface disabled:text-text-secondary/50"
                >
                  {h}
                </option>
              );
            })}
          </select>
          <select
            value={currentYear}
            onChange={(e) => onChange(`${currentHalf} ${e.target.value}`)}
            aria-label={`${label} year`}
            className="w-1/2 text-xs font-semibold text-text-primary bg-transparent focus:outline-none cursor-pointer border-b border-border pb-0.5"
          >
            {YEARS.map((y) => {
              const act = isYearFullyActualized(y, 'half');
              return (
                <option
                  key={y}
                  value={y}
                  disabled={act.actualized}
                  title={act.tooltip}
                  className="text-text-primary bg-surface disabled:text-text-secondary/50"
                >
                  {y}
                </option>
              );
            })}
          </select>
        </div>
      </div>
    );
  }

  // 3. Quarter view: Q1-Q4 + year
  if (g === 'quarter') {
    const parts = value.trim().split(' ');
    const quarters = ['Q1', 'Q2', 'Q3', 'Q4'];
    const currentQ = quarters.find((q) => q === parts[0]?.toUpperCase()) || 'Q1';
    const currentYear = parseYear(parts[1]);

    return (
      <div className={containerClass}>
        <span className="block text-[10px] font-medium text-text-secondary uppercase tracking-wider mb-1">
          {label}
        </span>
        <div className="flex gap-1.5">
          <select
            value={currentQ}
            onChange={(e) => onChange(`${e.target.value} ${currentYear}`)}
            aria-label={`${label} quarter`}
            className="w-1/2 text-xs font-semibold text-text-primary bg-transparent focus:outline-none cursor-pointer border-b border-border pb-0.5"
          >
            {quarters.map((q) => {
              const act = isPeriodActualized(`${q} ${currentYear}`, 'quarter');
              return (
                <option
                  key={q}
                  value={q}
                  disabled={act.actualized}
                  title={act.tooltip}
                  className="text-text-primary bg-surface disabled:text-text-secondary/50"
                >
                  {q}
                </option>
              );
            })}
          </select>
          <select
            value={currentYear}
            onChange={(e) => onChange(`${currentQ} ${e.target.value}`)}
            aria-label={`${label} year`}
            className="w-1/2 text-xs font-semibold text-text-primary bg-transparent focus:outline-none cursor-pointer border-b border-border pb-0.5"
          >
            {YEARS.map((y) => {
              const act = isYearFullyActualized(y, 'quarter');
              return (
                <option
                  key={y}
                  value={y}
                  disabled={act.actualized}
                  title={act.tooltip}
                  className="text-text-primary bg-surface disabled:text-text-secondary/50"
                >
                  {y}
                </option>
              );
            })}
          </select>
        </div>
      </div>
    );
  }

  // 4. Week view: W01-W53 (filtered to valid periods) + year
  if (g === 'week') {
    const parts = value.trim().split(' ');
    const currentYear = parseYear(parts[1]);

    const maxWeeks = getWeeksInYear(currentYear);
    const weekOptions = Array.from({ length: maxWeeks }, (_, i) => `W${String(i + 1).padStart(2, '0')}`);
    let currentWeek = parts[0]?.toUpperCase() || 'W01';
    if (!weekOptions.includes(currentWeek)) {
      currentWeek = weekOptions[weekOptions.length - 1];
    }

    return (
      <div className={containerClass}>
        <span className="block text-[10px] font-medium text-text-secondary uppercase tracking-wider mb-1">
          {label}
        </span>
        <div className="flex gap-1.5">
          <select
            value={currentWeek}
            onChange={(e) => onChange(`${e.target.value} ${currentYear}`)}
            aria-label={`${label} week`}
            className="w-1/2 text-xs font-semibold text-text-primary bg-transparent focus:outline-none cursor-pointer border-b border-border pb-0.5"
          >
            {weekOptions.map((w) => {
              const act = isPeriodActualized(`${w} ${currentYear}`, 'week');
              return (
                <option
                  key={w}
                  value={w}
                  disabled={act.actualized}
                  title={act.tooltip}
                  className="text-text-primary bg-surface disabled:text-text-secondary/50"
                >
                  {w}
                </option>
              );
            })}
          </select>
          <select
            value={currentYear}
            onChange={(e) => {
              const newYear = parseYear(e.target.value);
              const newMax = getWeeksInYear(newYear);
              const wNum = parseInt(currentWeek.replace('W', ''), 10) || 1;
              const validW = wNum > newMax ? `W${newMax}` : currentWeek;
              onChange(`${validW} ${newYear}`);
            }}
            aria-label={`${label} year`}
            className="w-1/2 text-xs font-semibold text-text-primary bg-transparent focus:outline-none cursor-pointer border-b border-border pb-0.5"
          >
            {YEARS.map((y) => {
              const act = isYearFullyActualized(y, 'week');
              return (
                <option
                  key={y}
                  value={y}
                  disabled={act.actualized}
                  title={act.tooltip}
                  className="text-text-primary bg-surface disabled:text-text-secondary/50"
                >
                  {y}
                </option>
              );
            })}
          </select>
        </div>
      </div>
    );
  }

  // 5. Month view: month + year
  const [currentMonth = 'Jan', currentYearStr] = value.split(' ');
  const currentYear = parseYear(currentYearStr);
  const monthVal = MONTHS.includes(currentMonth) ? currentMonth : 'Jan';

  return (
    <div className={containerClass}>
      <span className="block text-[10px] font-medium text-text-secondary uppercase tracking-wider mb-1">
        {label}
      </span>
      <div className="flex gap-1.5">
        <select
          value={monthVal}
          onChange={(e) => onChange(`${e.target.value} ${currentYear}`)}
          aria-label={`${label} month`}
          className="w-1/2 text-xs font-semibold text-text-primary bg-transparent focus:outline-none cursor-pointer border-b border-border pb-0.5"
        >
          {MONTHS.map((m) => {
            const act = isPeriodActualized(`${m} ${currentYear}`, 'month');
            return (
              <option
                key={m}
                value={m}
                disabled={act.actualized}
                title={act.tooltip}
                className="text-text-primary bg-surface disabled:text-text-secondary/50"
              >
                {m}
              </option>
            );
          })}
        </select>
        <select
          value={currentYear}
          onChange={(e) => onChange(`${monthVal} ${e.target.value}`)}
          aria-label={`${label} year`}
          className="w-1/2 text-xs font-semibold text-text-primary bg-transparent focus:outline-none cursor-pointer border-b border-border pb-0.5"
        >
          {YEARS.map((y) => {
            const act = isYearFullyActualized(y, 'month');
            return (
              <option
                key={y}
                value={y}
                disabled={act.actualized}
                title={act.tooltip}
                className="text-text-primary bg-surface disabled:text-text-secondary/50"
              >
                {y}
              </option>
            );
          })}
        </select>
      </div>
    </div>
  );
};
