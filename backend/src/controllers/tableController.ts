import { Response } from 'express';
import { AuthenticatedRequest } from '../middleware/auth';
import { tableService } from '../services/tableService';

export class TableController {
  async getTable(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const src = req.method === 'POST' && req.body && typeof req.body === 'object' ? { ...req.query, ...req.body } : req.query;
      const productLevel = src.productLevel ? Number(src.productLevel) : undefined;
      const scope = src.scope as string | undefined;
      const apg = src.apg as string | undefined;
      const timeGrain = src.timeGrain as string | undefined;
      const measure = (src.measure || src.uom) as string | undefined;
      const currency = src.currency as string | undefined;
      const from = src.from as string | undefined;
      const to = src.to as string | undefined;
      const planningCycle = src.planningCycle as string | undefined;
      const snapshotId = src.snapshotId as string | undefined;
      const compareTo = src.compareTo as string | undefined;
      const activity = src.activity as string | undefined;
      const scenarioId = src.scenarioId as string | undefined;
      const promo = src.promo as string | undefined;
      const abcd = src.abcd as string | undefined;
      const layerScope = src.layerScope as string | undefined;
      const excludeCommitted = src.excludeCommitted === 'true' || src.excludeCommitted === '1' || src.excludeCommitted === true;
      const rawItemIds = src.itemIds;
      const itemIds = typeof rawItemIds === 'string'
        ? rawItemIds.split(',').map((s) => s.trim()).filter(Boolean)
        : Array.isArray(rawItemIds)
          ? rawItemIds.map(String).filter(Boolean)
          : undefined;
      // TODO: apply salesBasis & packView when backend data supports it
      const _salesBasis = src.salesBasis as string | undefined;
      const _packView = src.packView as string | undefined;
      void _salesBasis;
      void _packView;
      let edits: any;
      if (typeof src.edits === 'string') {
        try { edits = JSON.parse(src.edits); } catch { edits = undefined; }
      } else if (src.edits) {
        edits = src.edits;
      }
      const activityOverlay = Array.isArray(src.activityOverlay) ? src.activityOverlay : undefined;
      const overlayKind = src.overlayKind as 'activity' | 'adjustment' | undefined;
      const excludeActivityId = src.excludeActivityId as string | undefined;
      const data = await tableService.getTable({ productLevel, scope, apg, timeGrain, measure, currency, from, to, planningCycle, snapshotId, compareTo, activity, scenarioId, promo, abcd, layerScope, itemIds: itemIds !== undefined ? itemIds : undefined, excludeCommitted, userId: req.user?.id, edits, activityOverlay, overlayKind, excludeActivityId, filters: src });
      res.json(data);
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Error fetching table data' });
    }
  }

  async desegregate(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const scope = req.body?.scope || (req.query.scope as string);
      const data = await tableService.desegregate(scope, {
        timeGrain: req.query.timeGrain as string,
        measure: (req.query.measure || req.query.uom) as string,
        currency: req.query.currency as string,
        from: req.query.from as string,
        to: req.query.to as string,
        planningCycle: req.query.planningCycle as string,
        snapshotId: req.query.snapshotId as string,
        activity: req.query.activity as string,
      });
      res.json(data);
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Error running desegregation' });
    }
  }
}

export const tableController = new TableController();
