import { kpiRepository } from '../repositories/kpiRepository';
import { KpiItem, Uom, ActivityLeafDeltaDto } from '../types';

export class KpiService {
  async getKpis(params: {
    productLevel?: number;
    scope?: string;
    apg?: string;
    uom?: Uom;
    measure?: string;
    currency?: string;
    timeGrain?: string;
    from?: string;
    to?: string;
    scenarioId?: string;
    itemIds?: string[];
    excludeCommitted?: boolean;
    planningCycle?: string;
    snapshotId?: string;
    compareTo?: string;
    activity?: string;
    promo?: string;
    abcd?: string;
    layerScope?: string;
    userId?: string;
    activityOverlay?: ActivityLeafDeltaDto[];
    overlayKind?: 'activity' | 'adjustment';
    excludeActivityId?: string;
  }): Promise<KpiItem[]> {
    return kpiRepository.getKpis(params);
  }
}

export const kpiService = new KpiService();
