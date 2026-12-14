import { Response } from 'express';
import { AuthenticatedRequest } from '../middleware/auth';
import { tableService } from '../services/tableService';

export class TableController {
  async getTable(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const productLevel = req.query.productLevel ? Number(req.query.productLevel) : undefined;
      const scope = req.query.scope as string | undefined;
      const apg = req.query.apg as string | undefined;
      const timeGrain = req.query.timeGrain as string | undefined;
      const measure = (req.query.measure || req.query.uom) as string | undefined;
      const from = req.query.from as string | undefined;
      const to = req.query.to as string | undefined;
      const planningCycle = req.query.planningCycle as string | undefined;
      const compareTo = req.query.compareTo as string | undefined;
      const activity = req.query.activity as string | undefined;
      const scenarioId = req.query.scenarioId as string | undefined;
      const rawItemIds = req.query.itemIds;
      const itemIds = typeof rawItemIds === 'string'
        ? rawItemIds.split(',').map((s) => s.trim()).filter(Boolean)
        : Array.isArray(rawItemIds)
          ? rawItemIds.map(String).filter(Boolean)
          : undefined;
      // TODO: apply salesBasis & packView when backend data supports it
      const _salesBasis = req.query.salesBasis as string | undefined;
      const _packView = req.query.packView as string | undefined;
      void _salesBasis;
      void _packView;
      let edits: any;
      if (typeof req.query.edits === 'string') {
        try { edits = JSON.parse(req.query.edits); } catch { edits = undefined; }
      } else if (req.body?.edits) {
        edits = req.body.edits;
      }
      const data = await tableService.getTable({ productLevel, scope, apg, timeGrain, measure, from, to, planningCycle, compareTo, activity, scenarioId, itemIds: itemIds && itemIds.length > 0 ? itemIds : undefined, userId: req.user?.id, edits, filters: req.query });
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
        from: req.query.from as string,
        to: req.query.to as string,
        planningCycle: req.query.planningCycle as string,
        activity: req.query.activity as string,
      });
      res.json(data);
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Error running desegregation' });
    }
  }
}

export const tableController = new TableController();
