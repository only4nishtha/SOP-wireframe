import { Response } from 'express';
import { AuthenticatedRequest } from '../middleware/auth';
import { kpiService } from '../services/kpiService';
import { Uom } from '../types';

export class KpiController {
  async getKpis(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { productLevel, scope, apg, uom, measure, timeGrain, from, to, scenarioId, itemIds, planningCycle, compareTo, activity, salesBasis: _salesBasis, packView: _packView } = req.query;
      const parsedItemIds = typeof itemIds === 'string'
        ? itemIds.split(',').map((s) => s.trim()).filter(Boolean)
        : Array.isArray(itemIds)
          ? itemIds.map(String).filter(Boolean)
          : undefined;
      // TODO: apply salesBasis & packView when backend data supports it
      const kpis = await kpiService.getKpis({
        productLevel: productLevel ? Number(productLevel) : undefined,
        scope: scope as string,
        apg: apg as string,
        uom: uom as Uom,
        measure: (measure || uom) as string,
        timeGrain: timeGrain as string,
        from: from as string,
        to: to as string,
        scenarioId: scenarioId as string,
        itemIds: parsedItemIds && parsedItemIds.length > 0 ? parsedItemIds : undefined,
        planningCycle: planningCycle as string,
        compareTo: compareTo as string,
        activity: activity as string,
        userId: req.user?.id,
      });
      res.json(kpis);
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Error fetching KPIs' });
    }
  }
}

export const kpiController = new KpiController();
