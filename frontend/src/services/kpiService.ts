import { request } from './apiClient';
import { KpiItem } from '../types';
import { DataParams } from './chartService';

export const kpiService = {
  async getKpis(params: DataParams & {
    uom?: string;
    measure?: string;
    currency?: string;
    timeGrain?: string;
    from?: string;
    to?: string;
    scenarioId?: string;
  } = {}): Promise<KpiItem[]> {
    const p = new URLSearchParams();
    if (params.productLevel !== undefined) p.set('productLevel', String(params.productLevel));
    if (params.scope) p.set('scope', params.scope);
    if (params.apg) p.set('apg', params.apg);
    if (params.uom) p.set('uom', params.uom);
    if (params.measure) p.set('measure', params.measure);
    if (params.currency) p.set('currency', params.currency);
    if (params.timeGrain) p.set('timeGrain', params.timeGrain);
    if (params.from) p.set('from', params.from);
    if (params.to) p.set('to', params.to);
    if (params.scenarioId) p.set('scenarioId', params.scenarioId);
    if (params.itemIds !== undefined) p.set('itemIds', params.itemIds);
    if (params.excludeCommitted) p.set('excludeCommitted', 'true');
    if (params.planningCycle) p.set('planningCycle', params.planningCycle);
    if (params.snapshotId) p.set('snapshotId', params.snapshotId);
    if (params.compareTo) p.set('compareTo', params.compareTo);
    if (params.activity) p.set('activity', params.activity);
    if (params.salesBasis) p.set('salesBasis', params.salesBasis);
    if (params.packView) p.set('packView', params.packView);
    if (params.promo && params.promo !== 'all') p.set('promo', params.promo);
    if (params.abcd && params.abcd !== 'all') p.set('abcd', params.abcd);
    if (params.layerScope && params.layerScope !== 'all') p.set('layerScope', params.layerScope);
    const qs = p.toString() ? `?${p.toString()}` : '';
    if (params.activityOverlay && params.activityOverlay.length > 0) {
      return request<KpiItem[]>(`/kpis${qs}`, {
        method: 'POST',
        body: JSON.stringify({
          activityOverlay: params.activityOverlay,
          overlayKind: params.overlayKind,
          excludeActivityId: params.excludeActivityId,
        }),
      });
    }
    return request<KpiItem[]>(`/kpis${qs}`);
  },
};
