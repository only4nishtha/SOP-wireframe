import {
  BuildupResponse,
  BuildupCompositionResponse,
  ForecastBridgePeriodData,
  ForecastBridgeView,
  ForecastHealthResponse,
  ForecastLinePoint,
  ForecastLinesResponse,
  StackedBarItem,
  TreemapNode,
  WaterfallStep,
} from '../types';
import { CompareState } from '../store/viewStore';
import { labels } from '../constants/labels';
import {
  ExportContextBlock,
  buildExportFileName,
  contextToRows,
  formatContextLine,
  triggerDataUrlDownload,
} from './exportContext';

export interface CapturedChartImage {
  dataUrl: string;
  width: number;
  height: number;
}

export interface ChartSheetModel {
  headers: string[];
  rows: Array<Array<string | number | null>>;
  percentCols?: number[];
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

export async function captureChartPng(
  containerEl: HTMLElement | null,
  title: string,
  ctx: ExportContextBlock
): Promise<CapturedChartImage> {
  if (!containerEl) {
    throw new Error('Chart container not found');
  }

  const svgEl = containerEl.querySelector('svg.recharts-surface') || containerEl.querySelector('svg');
  const canvasEl = containerEl.querySelector('canvas');

  let srcWidth = containerEl.clientWidth || 800;
  let srcHeight = containerEl.clientHeight || 400;
  let chartImage: HTMLImageElement | null = null;
  let chartCanvas: HTMLCanvasElement | null = null;

  if (svgEl) {
    const rect = svgEl.getBoundingClientRect();
    srcWidth = Math.max(300, Math.round(rect.width || srcWidth));
    srcHeight = Math.max(200, Math.round(rect.height || srcHeight));

    const clone = svgEl.cloneNode(true) as SVGSVGElement;
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    clone.setAttribute('width', String(srcWidth));
    clone.setAttribute('height', String(srcHeight));
    if (!clone.getAttribute('viewBox')) {
      clone.setAttribute('viewBox', `0 0 ${srcWidth} ${srcHeight}`);
    }

    const xml = new XMLSerializer().serializeToString(clone);
    const svgBlob = new Blob([xml], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);
    try {
      chartImage = await loadImage(url);
    } finally {
      URL.revokeObjectURL(url);
    }
  } else if (canvasEl) {
    srcWidth = canvasEl.width || srcWidth;
    srcHeight = canvasEl.height || srcHeight;
    chartCanvas = canvasEl;
  } else {
    throw new Error('No chart graphic found');
  }

  const scale = 2;
  const padX = 24;
  const headerH = 54;
  const padBottom = 16;
  const totalW = srcWidth + padX * 2;
  const totalH = srcHeight + headerH + padBottom;

  const out = document.createElement('canvas');
  out.width = totalW * scale;
  out.height = totalH * scale;
  const c2d = out.getContext('2d');
  if (!c2d) throw new Error('Canvas 2D context unavailable');

  c2d.scale(scale, scale);
  c2d.fillStyle = '#FFFFFF';
  c2d.fillRect(0, 0, totalW, totalH);

  // Title
  c2d.fillStyle = '#1A1C2E';
  c2d.font = '600 15px Inter, system-ui, -apple-system, sans-serif';
  c2d.fillText(title, padX, 24);

  // Context line
  c2d.fillStyle = '#5A6078';
  c2d.font = '400 11px Inter, system-ui, -apple-system, sans-serif';
  c2d.fillText(formatContextLine(ctx), padX, 42, totalW - padX * 2);

  // Divider
  c2d.strokeStyle = '#E0E3EC';
  c2d.lineWidth = 1;
  c2d.beginPath();
  c2d.moveTo(padX, headerH - 4);
  c2d.lineTo(totalW - padX, headerH - 4);
  c2d.stroke();

  if (chartImage) {
    c2d.drawImage(chartImage, padX, headerH, srcWidth, srcHeight);
  } else if (chartCanvas) {
    c2d.drawImage(chartCanvas, padX, headerH, srcWidth, srcHeight);
  }

  return {
    dataUrl: out.toDataURL('image/png'),
    width: totalW,
    height: totalH,
  };
}

export async function downloadChartPng(
  containerEl: HTMLElement | null,
  area: string,
  title: string,
  ctx: ExportContextBlock
): Promise<string> {
  const { dataUrl } = await captureChartPng(containerEl, title, ctx);
  const fileName = buildExportFileName(area, ctx.rawCycle, 'png', new Date(), ctx.measureSlug);
  triggerDataUrlDownload(dataUrl, fileName);
  return fileName;
}

export function buildForecastTrendExportData(opts: {
  points?: ForecastLinePoint[];
  forecastLines?: ForecastLinesResponse;
  compare: CompareState;
  isSeriesVisible: (id: string, defaultVisible: boolean) => boolean;
}): ChartSheetModel {
  const { points = [], forecastLines, compare, isSeriesVisible } = opts;
  const isComparing = compare.on && Boolean(compare.b);

  if (isComparing) {
    const aName = points[0]?.aName || 'Cycle A';
    const bName = points[0]?.bName || compare.b || 'Cycle B';
    const headers = ['Period', aName, bName, 'Delta'];
    const rows = points.map((p) => [
      p.time,
      p.seriesA ?? p.forecast ?? null,
      p.seriesB ?? null,
      p.delta ?? (p.seriesA !== undefined && p.seriesB != null ? p.seriesA - p.seriesB : null),
    ]);
    return { headers, rows };
  }

  const apiSeries = (forecastLines?.series || []).filter((s) =>
    isSeriesVisible(s.id, s.defaultVisible)
  );
  const showBand = isSeriesVisible('band', true) && points.length > 0;
  const xLabels = forecastLines?.x?.length ? forecastLines.x : points.map((p) => p.time);

  const headers = ['Period'];
  if (showBand) {
    headers.push('Worst case', 'Best case');
  }
  for (const s of apiSeries) {
    headers.push(s.label);
  }

  const pointMap = new Map(points.map((p) => [p.time, p]));
  const rows = xLabels.map((t, idx) => {
    const row: Array<string | number | null> = [t];
    if (showBand) {
      const pt = pointMap.get(t);
      row.push(pt?.worstCase ?? null, pt?.bestCase ?? null);
    }
    for (const s of apiSeries) {
      row.push(s.values[idx] ?? null);
    }
    return row;
  });

  return { headers, rows };
}

const DEFAULT_BUILDUP_LINES = new Set(['actualsPY1', 'af']);

export function buildBuildupExportData(opts: {
  data?: BuildupResponse;
  bars?: Array<{ id: string; label: string; values: number[] }>;
  isVisible: (key: string, defaultVisible: boolean) => boolean;
}): ChartSheetModel {
  const { data, bars, isVisible } = opts;
  if (!data) return { headers: ['Period'], rows: [] };

  const sourceBars = bars ?? data.bars ?? [];
  const visibleBars = sourceBars.filter((b) => isVisible(`bar:${b.id}`, true));
  const visibleLines = (data.lines || []).filter((l) =>
    isVisible(`line:${l.id}`, DEFAULT_BUILDUP_LINES.has(l.id))
  );

  const headers = [
    'Period',
    ...visibleBars.map((b) => b.label),
    ...visibleLines.map((l) => l.label),
  ];

  const rows = (data.x || []).map((period, idx) => [
    period,
    ...visibleBars.map((b) => b.values[idx] ?? null),
    ...visibleLines.map((l) => l.values[idx] ?? null),
  ]);

  return { headers, rows };
}

export function buildBuildupCompositionExportData(
  data?: BuildupCompositionResponse
): ChartSheetModel {
  if (!data || data.x.length === 0) return { headers: ['Period'], rows: [] };
  const prevLabel = data.compareSnapshotId || 'Previous';
  const currLabel = data.currentSnapshotId || 'Current';
  const headers = [
    'Period',
    ...data.layers.flatMap((l) => [
      `${l.label} (${prevLabel})`,
      `${l.label} (${currLabel})`,
      `${l.label} (Diff)`,
    ]),
    `Total header forecast (${prevLabel})`,
    `Total header forecast (${currLabel})`,
    '% Change',
  ];
  const rows = data.x.map((period, idx) => [
    period,
    ...data.layers.flatMap((l) => {
      const prev = l.prevValues[idx] ?? 0;
      const curr = l.currValues[idx] ?? 0;
      return [prev, curr, curr - prev];
    }),
    data.prevTotals[idx] ?? 0,
    data.currTotals[idx] ?? 0,
    data.pctChanges[idx] !== null && data.pctChanges[idx] !== undefined
      ? `${data.pctChanges[idx]}%`
      : '',
  ]);
  return { headers, rows };
}

export function buildStackedBarExportData(opts: {
  items?: StackedBarItem[];
  compare: CompareState;
  cycleA?: string;
}): ChartSheetModel {
  const { items = [], compare, cycleA } = opts;
  const isComparing = compare.on && Boolean(compare.b);

  if (isComparing) {
    const aName = cycleA || 'Cycle A';
    const bName = compare.b || 'Cycle B';
    const headers = ['Category', aName, bName, 'Delta'];
    const rows = items.map((it) => [
      it.category,
      it.seriesA ?? it.total ?? null,
      it.seriesB ?? null,
      it.delta ?? (it.seriesA !== undefined && it.seriesB !== undefined ? it.seriesA - it.seriesB : null),
    ]);
    return { headers, rows };
  }

  const apgKeys = Array.from(
    new Set(items.flatMap((it) => Object.keys(it.segments || {})))
  );
  const headers = ['Category', ...apgKeys, 'Total'];
  const rows = items.map((it) => [
    it.category,
    ...apgKeys.map((k) => it.segments?.[k] ?? 0),
    it.total,
  ]);
  return { headers, rows };
}

export function buildWaterfallExportData(steps?: WaterfallStep[]): ChartSheetModel {
  const headers = ['Step', 'Value', 'Type'];
  const rows = (steps || []).map((s) => [s.name, s.value, s.type]);
  return { headers, rows };
}

export function buildForecastBridgeExportData(
  data: ForecastBridgePeriodData | undefined,
  view: ForecastBridgeView
): ChartSheetModel {
  const cl = labels.charts;
  if (!data || !data.hasPeriods) {
    return { headers: ['Step', 'Value'], rows: [] };
  }
  const forecastYear = data.forecastYear ?? 2026;
  if (view === 'drivers') {
    const headers = ['Layer', 'Level', cl.bridgeValueCol, cl.bridgeShareCol];
    const rows: Array<Array<string | number | null>> = data.drivers.map((d) => [
      labels.demandLayers.layers[d.id] ?? d.label,
      `L${d.level}`,
      d.value,
      d.sharePct / 100,
    ]);
    rows.push([cl.bridgeThisYearForecast, 'Total', data.thisYearTotal, 1]);
    return { headers, rows, percentCols: [3] };
  }
  const diffVsLy = data.thisYearTotal - data.lastYearActuals;
  const pctVsLy =
    data.lastYearActuals !== 0
      ? (diffVsLy / Math.abs(data.lastYearActuals))
      : null;
  const headers = [
    'Step',
    'Type',
    cl.bridgeValueCol,
    cl.bridgeShareCol,
    cl.bridgeVsLastYearCol,
    cl.bridgeVsLastYearPctCol,
  ];
  const rows: Array<Array<string | number | null>> = data.steps.map((s, idx) => {
    const isRef = Boolean(s.isReference || idx === 0);
    const isClosing = idx === data.steps.length - 1;
    const name = isRef
      ? cl.bridgeLastYearActuals
      : isClosing
        ? cl.bridgeTotalHeaderForecastYear(forecastYear)
        : s.layerId
          ? (labels.demandLayers.layers[s.layerId] ?? s.name)
          : s.name;
    const stepType = isRef ? 'reference' : isClosing ? 'total' : s.layerId === 'ml_baseline' ? 'baseline' : s.type;
    const share = isRef ? null : data.thisYearTotal !== 0 ? s.value / data.thisYearTotal : 0;
    return [
      name,
      stepType,
      s.value,
      share,
      isClosing ? diffVsLy : null,
      isClosing ? pctVsLy : null,
    ];
  });
  return { headers, rows, percentCols: [3, 5] };
}

export function buildTreemapExportData(items?: TreemapNode[]): ChartSheetModel {
  const total = (items || []).reduce((acc, it) => acc + (it.value ?? 0), 0);
  const headers = ['Item', 'Value', 'Share %', 'Change %'];
  const rows: Array<Array<string | number | null>> = (items || []).map((it) => {
    const val = it.value ?? 0;
    return [
      it.name,
      val,
      total > 0 ? val / total : 0,
      it.pctChange !== undefined ? it.pctChange / 100 : null,
    ];
  });
  return { headers, rows, percentCols: [2, 3] };
}

export function buildForecastHealthExportData(
  data: ForecastHealthResponse | undefined
): ChartSheetModel {
  const cl = labels.charts;
  const ytdYear = data?.ytdYear ?? 2026;
  const headers = [
    'Period',
    cl.healthSeries.accuracy(ytdYear),
    cl.healthSeries.prevAccuracy(ytdYear - 1),
    cl.healthSeries.bias,
    cl.healthSeries.actuals,
    cl.healthSeries.lag1Forecast,
    'Gap (Forecast - Actual)',
  ];
  const rows: Array<Array<string | number | null>> = (data?.points ?? []).map((p) => [
    p.period,
    p.accuracy !== null ? +(p.accuracy / 100).toFixed(4) : null,
    p.prevYearAccuracy !== null ? +(p.prevYearAccuracy / 100).toFixed(4) : null,
    p.bias !== null ? +(p.bias / 100).toFixed(4) : null,
    p.actual,
    p.forecast,
    p.gap,
  ]);
  return { headers, rows, percentCols: [1, 2, 3] };
}

export async function exportChartToExcel(
  area: string,
  model: ChartSheetModel,
  ctx: ExportContextBlock
): Promise<string> {
  const XLSX = await import('xlsx');
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([model.headers, ...model.rows]);

  const pctSet = new Set(model.percentCols || []);
  for (let r = 0; r < model.rows.length; r++) {
    for (let c = 1; c < model.headers.length; c++) {
      const val = model.rows[r][c];
      if (typeof val !== 'number') continue;
      const addr = XLSX.utils.encode_cell({ r: r + 1, c });
      if (ws[addr]) {
        ws[addr].t = 'n';
        ws[addr].z = pctSet.has(c) ? '0.0%' : '#,##0';
      }
    }
  }

  ws['!cols'] = model.headers.map((h, i) => ({ wch: i === 0 ? 24 : Math.max(14, h.length + 3) }));
  (ws as any)['!views'] = [{ state: 'frozen', xSplit: 1, ySplit: 1 }];

  XLSX.utils.book_append_sheet(wb, ws, labels.exports.context.dataSheetName);

  const ctxWs = XLSX.utils.aoa_to_sheet([['Field', 'Value'], ...contextToRows(ctx)]);
  ctxWs['!cols'] = [{ wch: 22 }, { wch: 48 }];
  XLSX.utils.book_append_sheet(wb, ctxWs, labels.exports.context.sheetName);

  const fileName = buildExportFileName(area, ctx.rawCycle, 'xlsx', new Date(), ctx.measureSlug);
  XLSX.writeFile(wb, fileName);
  return fileName;
}
