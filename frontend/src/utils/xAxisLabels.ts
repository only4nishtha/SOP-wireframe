let cachedCtx: CanvasRenderingContext2D | null | undefined;

const TICK_FONT = '500 11px Inter, system-ui, sans-serif';

export function measureLabelWidth(text: string, font: string = TICK_FONT): number {
  if (typeof document === 'undefined') return text.length * 6.5;
  if (cachedCtx === undefined) {
    cachedCtx = document.createElement('canvas').getContext('2d');
  }
  if (!cachedCtx) return text.length * 6.5;
  cachedCtx.font = font;
  return cachedCtx.measureText(text).width;
}

export interface FormattedTimeLabel {
  line1: string;
  line2?: string;
  fullLabel: string;
}

/**
 * Format time-axis labels into compact 2-line labels:
 * - Month ("Jan 26") -> "Jan" / "2026"
 * - Quarter ("Q1 26") -> "Q1" / "2026"
 * - Half ("H1 26") -> "H1" / "2026"
 * - Week ("W14 26") -> "W14" / "2026"
 * - Year ("FY26") -> "2026" (single line)
 * Year line is shown only on the first label and when the year changes.
 */
export function formatTimeAxisLabels(
  labels: string[],
  options?: { hideYear?: boolean }
): {
  map: Map<string, FormattedTimeLabel>;
  hasTwoLines: boolean;
} {
  const map = new Map<string, FormattedTimeLabel>();
  let prevYear: string | null = null;
  let hasTwoLines = false;
  const hideYear = Boolean(options?.hideYear);

  for (let i = 0; i < labels.length; i++) {
    const raw = String(labels[i] ?? '').trim();
    const fyMatch = raw.match(/^FY'?(\d{2,4})$/i);
    if (fyMatch) {
      const yr = fyMatch[1].length === 2 ? `20${fyMatch[1]}` : fyMatch[1];
      prevYear = yr;
      map.set(raw, { line1: yr, fullLabel: raw });
      continue;
    }

    const periodMatch = raw.match(
      /^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec|Q[1-4]|H[1-2]|W\d{1,2})\s+'?(\d{2,4})$/i
    );
    if (periodMatch) {
      const periodPart = periodMatch[1];
      const yrRaw = periodMatch[2];
      const yr = yrRaw.length === 2 ? `20${yrRaw}` : yrRaw;
      const showYear = !hideYear && (i === 0 || yr !== prevYear);
      prevYear = yr;
      if (showYear) hasTwoLines = true;
      map.set(raw, {
        line1: periodPart,
        line2: showYear ? yr : undefined,
        fullLabel: hideYear ? periodPart : raw,
      });
      continue;
    }

    map.set(raw, { line1: raw, fullLabel: raw });
  }

  return { map, hasTwoLines };
}

/**
 * Compute horizontal scroll requirement for time-series charts so every period
 * gets at least `minSlotWidth` (~44px) and never drops or overlaps labels.
 */
export function computeTimeAxisScroll(
  count: number,
  containerWidth: number,
  minSlotWidth = 44,
  reservedYAxisWidth = 52
): { needsScroll: boolean; minPlotWidth: number } {
  if (count <= 1) return { needsScroll: false, minPlotWidth: 0 };
  const availableWidth = containerWidth > 0 ? Math.max(1, containerWidth - reservedYAxisWidth) : 0;
  const needsScroll =
    containerWidth > 0
      ? availableWidth / count < minSlotWidth
      : count > 20;
  const minPlotWidth = needsScroll ? Math.ceil(count * minSlotWidth + reservedYAxisWidth) : 0;
  return { needsScroll, minPlotWidth };
}

/**
 * Compute an auto-thinned Recharts `interval` (0 = show every tick,
 * 1 = every 2nd, 2 = every 3rd, etc.) so horizontal month labels never overlap.
 */
export function computeAutoThinInterval(
  labels: string[],
  containerWidth: number,
  reservedWidth = 65,
  gap = 12
): number {
  if (labels.length <= 1 || containerWidth <= 0) return 0;
  const plotWidth = Math.max(80, containerWidth - reservedWidth);
  const slotWidth = plotWidth / labels.length;
  const maxLabelWidth = labels.reduce(
    (max, lbl) => Math.max(max, measureLabelWidth(lbl)),
    0
  );
  const neededWidth = maxLabelWidth + gap;
  if (neededWidth <= slotWidth) return 0;
  return Math.max(0, Math.ceil(neededWidth / slotWidth) - 1);
}

export function wrapLabelToTwoLines(label: string, maxWidth: number): string[] | null {
  if (measureLabelWidth(label) <= maxWidth) return [label];

  const words = label.trim().split(/\s+/);
  if (words.length < 2) return null;

  let bestLines: [string, string] | null = null;
  let bestMaxWidth = Infinity;

  for (let i = 1; i < words.length; i++) {
    const l1 = words.slice(0, i).join(' ');
    const l2 = words.slice(i).join(' ');
    const w = Math.max(measureLabelWidth(l1), measureLabelWidth(l2));
    if (w < bestMaxWidth) {
      bestMaxWidth = w;
      bestLines = [l1, l2];
    }
  }

  return bestLines && bestMaxWidth <= maxWidth ? bestLines : null;
}

export interface XAxisLayout {
  needsScroll: boolean;
  minPlotWidth: number;
  rotate: boolean;
  xAxisHeight: number;
  bottomMargin: number;
  wrappedMap: Map<string, string[]>;
}

function truncateToWidth(text: string, maxWidth: number): string {
  if (measureLabelWidth(text) <= maxWidth) return text;
  const ellipsis = '…';
  if (measureLabelWidth(ellipsis) >= maxWidth) return ellipsis;
  let lo = 0;
  let hi = text.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (measureLabelWidth(text.slice(0, mid) + ellipsis) <= maxWidth) {
      lo = mid;
    } else {
      hi = mid - 1;
    }
  }
  return text.slice(0, lo).trimEnd() + ellipsis;
}

function hardBreakWord(word: string, maxWidth: number): string[] {
  let lo = 1;
  let hi = word.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (measureLabelWidth(word.slice(0, mid)) <= maxWidth) {
      lo = mid;
    } else {
      hi = mid - 1;
    }
  }
  const line1 = word.slice(0, lo);
  const rest = word.slice(lo);
  if (!rest) return [line1];
  return [line1, truncateToWidth(rest, maxWidth)];
}

export function wrapAndTruncateToTwoLines(label: string, maxWidth: number): string[] {
  const trimmed = label.trim();
  if (!trimmed) return [''];
  if (measureLabelWidth(trimmed) <= maxWidth) return [trimmed];

  const words = trimmed.split(/\s+/);
  if (words.length === 1 || measureLabelWidth(words[0]) > maxWidth) {
    const [line1, remainder] = hardBreakWord(trimmed, maxWidth);
    return remainder ? [line1, remainder] : [line1];
  }

  let idx = 1;
  let line1 = words[0];
  while (idx < words.length && measureLabelWidth(`${line1} ${words[idx]}`) <= maxWidth) {
    line1 = `${line1} ${words[idx]}`;
    idx++;
  }

  if (idx >= words.length) return [line1];
  const rest = words.slice(idx).join(' ');
  return [line1, truncateToWidth(rest, maxWidth)];
}

export function computeDashboardXAxisLayout(
  labels: string[],
  containerWidth: number,
  containerHeight: number,
  minCategoryWidth = 64
): XAxisLayout {
  const count = Math.max(1, labels.length);
  const reservedWidth = 80;
  const needsScroll = containerWidth > 0
    ? labels.length * minCategoryWidth + reservedWidth > containerWidth
    : labels.length > 20;
  const minPlotWidth = needsScroll ? labels.length * minCategoryWidth + reservedWidth : 0;
  const effectiveWidth = Math.max(containerWidth || count * minCategoryWidth + reservedWidth, minPlotWidth);
  const slotWidth = Math.max(1, effectiveWidth - reservedWidth) / count;
  const maxLineWidth = Math.max(16, slotWidth - 14);

  const wrappedMap = new Map<string, string[]>();
  for (const lbl of labels) {
    wrappedMap.set(lbl, wrapAndTruncateToTwoLines(lbl, maxLineWidth));
  }

  const bottomMargin = 4;
  const maxLabelArea = containerHeight > 0 ? Math.floor(containerHeight * 0.25) : 42;
  const xAxisHeight = Math.max(24, Math.min(38, maxLabelArea - bottomMargin));

  return {
    needsScroll,
    minPlotWidth,
    rotate: false,
    xAxisHeight,
    bottomMargin,
    wrappedMap,
  };
}

export function computeXAxisLayout(
  labels: string[],
  containerWidth: number,
  minCategoryWidth = 64
): XAxisLayout {
  const count = Math.max(1, labels.length);
  const needsScroll = labels.length > 20;
  const minPlotWidth = needsScroll ? labels.length * minCategoryWidth : 0;
  const effectiveWidth = Math.max(containerWidth || count * minCategoryWidth, minPlotWidth);
  const slotWidth = Math.max(1, effectiveWidth - 65) / count;
  const maxLineWidth = Math.max(16, slotWidth - 8);

  const wrappedMap = new Map<string, string[]>();
  let rotate = false;
  let hasTwoLines = false;

  for (const lbl of labels) {
    const wrapped = wrapLabelToTwoLines(lbl, maxLineWidth);
    if (!wrapped) {
      rotate = true;
      break;
    }
    if (wrapped.length === 2) hasTwoLines = true;
    wrappedMap.set(lbl, wrapped);
  }

  if (rotate) {
    const longestWidth = labels.reduce((max, l) => Math.max(max, measureLabelWidth(l)), 0);
    const rad = (35 * Math.PI) / 180;
    const rotatedHeight = Math.ceil(longestWidth * Math.sin(rad) + 13 * Math.cos(rad)) + 6;
    return {
      needsScroll,
      minPlotWidth,
      rotate: true,
      xAxisHeight: Math.max(36, rotatedHeight),
      bottomMargin: Math.max(10, Math.ceil(rotatedHeight * 0.2)),
      wrappedMap,
    };
  }

  return {
    needsScroll,
    minPlotWidth,
    rotate: false,
    xAxisHeight: hasTwoLines ? 36 : 24,
    bottomMargin: 8,
    wrappedMap,
  };
}

/**
 * Wraps a label onto up to `maxLines` horizontal lines within `maxWidth`,
 * breaking long words if needed and appending an ellipsis after `maxLines`.
 */
export function wrapAndTruncateToLines(
  label: string,
  maxWidth: number,
  maxLines = 3
): string[] {
  const trimmed = label.trim();
  if (!trimmed) return [''];
  if (measureLabelWidth(trimmed) <= maxWidth) return [trimmed];

  const lines: string[] = [];
  const tokens = trimmed.split(/\s+/);
  let i = 0;

  while (i < tokens.length && lines.length < maxLines) {
    const isLastLine = lines.length === maxLines - 1;
    if (isLastLine) {
      lines.push(truncateToWidth(tokens.slice(i).join(' '), maxWidth));
      i = tokens.length;
      break;
    }

    const word = tokens[i];
    if (measureLabelWidth(word) > maxWidth) {
      let lo = 1;
      let hi = word.length;
      while (lo < hi) {
        const mid = Math.ceil((lo + hi) / 2);
        if (measureLabelWidth(word.slice(0, mid)) <= maxWidth) lo = mid;
        else hi = mid - 1;
      }
      lines.push(word.slice(0, lo));
      tokens[i] = word.slice(lo);
      if (!tokens[i]) i++;
      continue;
    }

    let current = word;
    i++;
    while (i < tokens.length && measureLabelWidth(`${current} ${tokens[i]}`) <= maxWidth) {
      current = `${current} ${tokens[i]}`;
      i++;
    }
    lines.push(current);
  }

  return lines.length > 0 ? lines : [truncateToWidth(trimmed, maxWidth)];
}

/**
 * Computes horizontal-only, up-to-3-line wrapped X-axis layout for fullscreen bar charts,
 * enabling horizontal scrolling whenever categories exceed the container width.
 */
export function computeFullscreenBarXAxisLayout(
  labels: string[],
  containerWidth: number,
  minCategoryWidth: number
): XAxisLayout {
  const count = Math.max(1, labels.length);
  const needsScroll = containerWidth > 0
    ? labels.length * minCategoryWidth > containerWidth
    : labels.length * minCategoryWidth > 900;
  const minPlotWidth = needsScroll ? labels.length * minCategoryWidth : 0;
  const effectiveWidth = Math.max(containerWidth || count * minCategoryWidth, minPlotWidth);
  const slotWidth = Math.max(1, effectiveWidth - 65) / count;
  const maxLineWidth = Math.max(24, slotWidth - 8);

  const wrappedMap = new Map<string, string[]>();
  let maxLines = 1;
  for (const lbl of labels) {
    const wrapped = wrapAndTruncateToLines(lbl, maxLineWidth, 3);
    if (wrapped.length > maxLines) maxLines = wrapped.length;
    wrappedMap.set(lbl, wrapped);
  }

  return {
    needsScroll,
    minPlotWidth,
    rotate: false,
    xAxisHeight: 10 + maxLines * 13,
    bottomMargin: 4,
    wrappedMap,
  };
}

