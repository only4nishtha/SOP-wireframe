import { request } from './apiClient';
import { TableResponse } from '../types';
import { DataParams } from './chartService';

export const tableService = {
  async getTable(params: DataParams = {}): Promise<TableResponse> {
    if (params.activityOverlay && params.activityOverlay.length > 0) {
      return request<TableResponse>('/table', {
        method: 'POST',
        body: JSON.stringify({
          ...params,
          promo: params.promo && params.promo !== 'all' ? params.promo : undefined,
          abcd: params.abcd && params.abcd !== 'all' ? params.abcd : undefined,
          layerScope: params.layerScope && params.layerScope !== 'all' ? params.layerScope : undefined,
        }),
      });
    }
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
    if (params.excludeActivityId) p.set('excludeActivityId', params.excludeActivityId);
    const qs = p.toString() ? `?${p.toString()}` : '';
    return request<TableResponse>(`/table${qs}`);
  },

  async desegregate(scope?: string, params: DataParams = {}): Promise<TableResponse> {
    return request<TableResponse>('/table/desegregate', {
      method: 'POST',
      body: JSON.stringify({ scope, ...params }),
    });
  },
};
