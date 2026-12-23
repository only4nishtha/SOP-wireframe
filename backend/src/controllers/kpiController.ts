import { Response } from 'express';
import { AuthenticatedRequest } from '../middleware/auth';
import { kpiService } from '../services/kpiService';
import { DraftEntryOverlay, Uom } from '../types';

function parseDraftEntry(raw: unknown): DraftEntryOverlay | undefined {
  if (!raw) return undefined;
  if (typeof raw === 'string') {
    try { return JSON.parse(raw); } catch { return undefined; }
  }
  return raw as DraftEntryOverlay;
}

export class KpiController {
  async getKpis(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const src = req.method === 'POST' && req.body && Object.keys(req.body).length > 0 ? { ...req.query, ...req.body } : req.query;
      const { productLevel, scope, apg, uom, measure, currency, timeGrain, from, to, scenarioId, itemIds, excludeCommitted, planningCycle, snapshotId, compareTo, activity, promo, abcd, layerScope, draftEntry, salesBasis: _salesBasis, packView: _packView } = src;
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
        currency: currency as string | undefined,
        timeGrain: timeGrain as string,
        from: from as string,
        to: to as string,
        scenarioId: scenarioId as string,
        itemIds: parsedItemIds !== undefined ? parsedItemIds : undefined,
        excludeCommitted: excludeCommitted === 'true' || excludeCommitted === '1' || excludeCommitted === true,
        planningCycle: planningCycle as string,
        snapshotId: snapshotId as string,
        compareTo: compareTo as string,
        activity: activity as string,
        promo: promo as string,
        abcd: abcd as string,
        layerScope: layerScope as string,
        draftEntry: parseDraftEntry(draftEntry),
        userId: req.user?.id,
      });
      res.json(kpis);
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Error fetching KPIs' });
    }
  }
}

export const kpiController = new KpiController();
