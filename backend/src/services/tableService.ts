import { tableRepository } from '../repositories/tableRepository';
import { TableResponse, DraftEditOverlay, ActivityLeafDeltaDto } from '../types';

export class TableService {
  async getTable(params: {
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
    promo?: string;
    abcd?: string;
    layerScope?: string;
    itemIds?: string[];
    excludeCommitted?: boolean;
    userId?: string;
    edits?: DraftEditOverlay[] | Record<string, DraftEditOverlay>;
    activityOverlay?: ActivityLeafDeltaDto[];
    overlayKind?: 'activity' | 'adjustment';
    excludeActivityId?: string;
    filters?: any;
  }): Promise<TableResponse> {
    return tableRepository.getTable(params);
  }

  async desegregate(scope?: string, params: { timeGrain?: string; measure?: string; currency?: string; from?: string; to?: string; planningCycle?: string; snapshotId?: string; activity?: string } = {}): Promise<TableResponse> {
    return tableRepository.desegregate(scope, params);
  }
}

export const tableService = new TableService();
