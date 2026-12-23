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
  DraftEntryOverlay,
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
  draftEntry?: DraftEntryOverlay;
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

export const chartService = {
  async getForecastLine(params: DataParams = {}): Promise<ForecastLineResponse> {
    return request<ForecastLineResponse>(`/charts/forecast-line${toQs(params)}`);
  },

  async getForecastLines(params: DataParams = {}): Promise<ForecastLinesResponse> {
    if (params.draftEntry) {
      return request<ForecastLinesResponse>(`/charts/forecast-lines${toQs(params)}`, {
        method: 'POST',
        body: JSON.stringify({ draftEntry: params.draftEntry }),
      });
    }
    return request<ForecastLinesResponse>(`/charts/forecast-lines${toQs(params)}`);
  },

  async getStackedBar(params: DataParams = {}): Promise<StackedBarResponse> {
    return request<StackedBarResponse>(`/charts/stacked-bar${toQs(params)}`);
  },

  async getWaterfall(params: DataParams = {}): Promise<WaterfallResponse> {
    return request<WaterfallResponse>(`/charts/waterfall${toQs(params)}`);
  },

  async getForecastBridge(params: DataParams = {}): Promise<ForecastBridgeResponse> {
    return request<ForecastBridgeResponse>(`/charts/forecast-bridge${toQs(params)}`);
  },

  async getTreemap(params: DataParams = {}): Promise<TreemapResponse> {
    return request<TreemapResponse>(`/charts/treemap${toQs(params)}`);
  },

  async getBuildup(params: DataParams = {}): Promise<BuildupResponse> {
    if (params.draftEntry) {
      return request<BuildupResponse>(`/charts/buildup${toQs(params)}`, {
        method: 'POST',
        body: JSON.stringify({ draftEntry: params.draftEntry }),
      });
    }
    return request<BuildupResponse>(`/charts/buildup${toQs(params)}`);
  },

  async getBuildupComposition(params: DataParams = {}): Promise<BuildupCompositionResponse> {
    return request<BuildupCompositionResponse>(`/charts/buildup-composition${toQs(params)}`);
  },

  async getForecastHealth(params: DataParams = {}): Promise<ForecastHealthResponse> {
    return request<ForecastHealthResponse>(`/charts/forecast-health${toQs(params)}`);
  },
};
