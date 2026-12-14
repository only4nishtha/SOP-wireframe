import { tableRepository } from '../repositories/tableRepository';
import { TableResponse, DraftEditOverlay } from '../types';

export class TableService {
  async getTable(params: {
    productLevel?: number;
    scope?: string;
    apg?: string;
    timeGrain?: string;
    measure?: string;
    from?: string;
    to?: string;
    planningCycle?: string;
    compareTo?: string;
    activity?: string;
    scenarioId?: string;
    itemIds?: string[];
    userId?: string;
    edits?: DraftEditOverlay[] | Record<string, DraftEditOverlay>;
    filters?: any;
  }): Promise<TableResponse> {
    return tableRepository.getTable(params);
  }

  async desegregate(scope?: string, params: { timeGrain?: string; measure?: string; from?: string; to?: string; planningCycle?: string; activity?: string } = {}): Promise<TableResponse> {
    return tableRepository.desegregate(scope, params);
  }
}

export const tableService = new TableService();
