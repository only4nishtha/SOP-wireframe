import { request } from './apiClient';
import {
  ForecastLineResponse,
  ForecastLinesResponse,
  StackedBarResponse,
  WaterfallResponse,
  ForecastBridgeResponse,
  TreemapResponse,
  BuildupResponse,
  BuildupCompositionResponse,
  ForecastHealthResponse,
  SalesBasis,
  PackView,
  ActivityLeafDeltaDto,
} from '../types';

export interface DataParams {
  productLevel?: number;
  scope?: string;
  apg?: string;
  timeGrain?: string;
  measure?: string;
  currency?: string;
  from?: string;
  to?: string;
  planningCycle?: string;
  snapshotId?: string;
  compareTo?: string;
  activity?: string;
  scenarioId?: string;
  itemIds?: string;
  excludeCommitted?: boolean;
  salesBasis?: SalesBasis;
  packView?: PackView;
  promo?: string;
  abcd?: string;
  layerScope?: string;
  activityOverlay?: ActivityLeafDeltaDto[];
  overlayKind?: 'activity' | 'adjustment';
  excludeActivityId?: string;
}

function toQs(params: DataParams): string {
  const p = new URLSearchParams();
  if (params.productLevel !== undefined) p.set('productLevel', String(params.productLevel));
  if (params.scope) p.set('scope', params.scope);
  if (params.apg) p.set('apg', params.apg);
  if (params.timeGrain) p.set('timeGrain', params.timeGrain);
  if (params.measure) p.set('measure', params.measure);
  if (params.currency) p.set('currency', params.currency);
  if (params.from) p.set('from', params.from);
  if (params.to) p.set('to', params.to);
  if (params.planningCycle) p.set('planningCycle', params.planningCycle);
  if (params.snapshotId) p.set('snapshotId', params.snapshotId);
  if (params.compareTo) p.set('compareTo', params.compareTo);
  if (params.activity) p.set('activity', params.activity);
  if (params.scenarioId) p.set('scenarioId', params.scenarioId);
  if (params.itemIds !== undefined) p.set('itemIds', params.itemIds);
  if (params.excludeCommitted) p.set('excludeCommitted', 'true');
  if (params.salesBasis) p.set('salesBasis', params.salesBasis);
  if (params.packView) p.set('packView', params.packView);
  if (params.promo && params.promo !== 'all') p.set('promo', params.promo);
  if (params.abcd && params.abcd !== 'all') p.set('abcd', params.abcd);
  if (params.layerScope && params.layerScope !== 'all') p.set('layerScope', params.layerScope);
  const s = p.toString();
  return s ? `?${s}` : '';
}

function fetchChart<T>(path: string, params: DataParams): Promise<T> {
  if (params.activityOverlay && params.activityOverlay.length > 0) {
    return request<T>(`${path}${toQs(params)}`, {
      method: 'POST',
      body: JSON.stringify({
        activityOverlay: params.activityOverlay,
        overlayKind: params.overlayKind,
        excludeActivityId: params.excludeActivityId,
      }),
    });
  }
  return request<T>(`${path}${toQs(params)}`);
}

export const chartService = {
  async getForecastLine(params: DataParams = {}): Promise<ForecastLineResponse> {
    return fetchChart<ForecastLineResponse>('/charts/forecast-line', params);
  },

  async getForecastLines(params: DataParams = {}): Promise<ForecastLinesResponse> {
    return fetchChart<ForecastLinesResponse>('/charts/forecast-lines', params);
  },

  async getStackedBar(params: DataParams = {}): Promise<StackedBarResponse> {
    return request<StackedBarResponse>(`/charts/stacked-bar${toQs(params)}`);
  },

  async getWaterfall(params: DataParams = {}): Promise<WaterfallResponse> {
    return request<WaterfallResponse>(`/charts/waterfall${toQs(params)}`);
  },

  async getForecastBridge(params: DataParams = {}): Promise<ForecastBridgeResponse> {
    return fetchChart<ForecastBridgeResponse>('/charts/forecast-bridge', params);
  },

  async getTreemap(params: DataParams = {}): Promise<TreemapResponse> {
    return request<TreemapResponse>(`/charts/treemap${toQs(params)}`);
  },

  async getBuildup(params: DataParams = {}): Promise<BuildupResponse> {
    return fetchChart<BuildupResponse>('/charts/buildup', params);
  },

  async getBuildupComposition(params: DataParams = {}): Promise<BuildupCompositionResponse> {
    return request<BuildupCompositionResponse>(`/charts/buildup-composition${toQs(params)}`);
  },

  async getForecastHealth(params: DataParams = {}): Promise<ForecastHealthResponse> {
    return request<ForecastHealthResponse>(`/charts/forecast-health${toQs(params)}`);
  },
};
