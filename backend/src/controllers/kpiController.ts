import { Response } from 'express';
import { AuthenticatedRequest } from '../middleware/auth';
import { kpiService } from '../services/kpiService';
import { Uom } from '../types';

export class KpiController {
  async getKpis(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const src = { ...req.query, ...(req.body && typeof req.body === 'object' ? req.body : {}) } as Record<string, any>;
      const { productLevel, scope, apg, uom, measure, currency, timeGrain, from, to, scenarioId, itemIds, excludeCommitted, planningCycle, snapshotId, compareTo, activity, promo, abcd, layerScope, activityOverlay, overlayKind, excludeActivityId } = src;
      const parsedItemIds = typeof itemIds === 'string'
        ? itemIds.split(',').map((s) => s.trim()).filter(Boolean)
        : Array.isArray(itemIds)
          ? itemIds.map(String).filter(Boolean)
          : undefined;
      const parsedOverlay = Array.isArray(activityOverlay) ? activityOverlay : undefined;
      // TODO: apply salesBasis & packView when backend data supports it
      const kpis = await kpiService.getKpis({
        productLevel: productLevel ? Number(productLevel) : undefined,
        scope: scope as string,
        apg: apg as string,
        uom: uom as Uom,
        measure: (measure || uom) as string,
        currency: currency as string | undefined,
        timeGrain: timeGrain as string,
        from: from as string,
        to: to as string,
        scenarioId: scenarioId as string,
        itemIds: parsedItemIds !== undefined ? parsedItemIds : undefined,
        excludeCommitted: excludeCommitted === true || excludeCommitted === 'true' || excludeCommitted === '1',
        planningCycle: planningCycle as string,
        snapshotId: snapshotId as string,
        compareTo: compareTo as string,
        activity: activity as string,
        promo: promo as string,
        abcd: abcd as string,
        layerScope: layerScope as string,
        userId: req.user?.id,
        activityOverlay: parsedOverlay,
        overlayKind: overlayKind as 'activity' | 'adjustment' | undefined,
        excludeActivityId: excludeActivityId as string | undefined,
      });
      res.json(kpis);
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Error fetching KPIs' });
    }
  }
}

export const kpiController = new KpiController();
