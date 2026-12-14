import { Response } from 'express';
import { AuthenticatedRequest } from '../middleware/auth';
import { chartService } from '../services/chartService';
import { DataQueryParams } from '../types';

function parseEdits(raw: unknown): DataQueryParams['edits'] {
  if (!raw) return undefined;
  if (typeof raw === 'string') {
    try { return JSON.parse(raw); } catch { return undefined; }
  }
  return raw as DataQueryParams['edits'];
}

function parseItemIds(raw: unknown): string[] | undefined {
  if (!raw) return undefined;
  const list = typeof raw === 'string'
    ? raw.split(',').map((s) => s.trim()).filter(Boolean)
    : Array.isArray(raw)
      ? raw.map(String).filter(Boolean)
      : [];
  return list.length > 0 ? list : undefined;
}

function extractParams(req: AuthenticatedRequest): DataQueryParams {
  return {
    productLevel: req.query.productLevel ? Number(req.query.productLevel) as any : undefined,
    scope: req.query.scope as string | undefined,
    apg: req.query.apg as string | undefined,
    timeGrain: req.query.timeGrain as string | undefined,
    measure: (req.query.measure || req.query.uom) as string | undefined,
    from: req.query.from as string | undefined,
    to: req.query.to as string | undefined,
    planningCycle: req.query.planningCycle as string | undefined,
    compareTo: req.query.compareTo as string | undefined,
    activity: req.query.activity as string | undefined,
    scenarioId: req.query.scenarioId as string | undefined,
    itemIds: parseItemIds(req.query.itemIds),
    // TODO: apply salesBasis & packView when backend data supports it
    salesBasis: req.query.salesBasis as string | undefined,
    packView: req.query.packView as string | undefined,
    userId: req.user?.id,
    edits: parseEdits(req.query.edits ?? req.body?.edits),
  };
}

export class ChartController {
  async getForecastLine(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const data = await chartService.getForecastLine(extractParams(req));
      res.json(data);
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Error fetching forecast line data' });
    }
  }

  async getForecastLines(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const data = await chartService.getForecastLines(extractParams(req));
      res.json(data);
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Error fetching forecast lines data' });
    }
  }

  async getBuildup(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const data = await chartService.getBuildup(extractParams(req));
      res.json(data);
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Error fetching buildup data' });
    }
  }

  async getStackedBar(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const data = await chartService.getStackedBar(extractParams(req));
      res.json(data);
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Error fetching stacked bar data' });
    }
  }

  async getWaterfall(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const data = await chartService.getWaterfall(extractParams(req));
      res.json(data);
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Error fetching waterfall data' });
    }
  }

  async getTreemap(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const data = await chartService.getTreemap(extractParams(req));
      res.json(data);
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Error fetching treemap data' });
    }
  }
}

export const chartController = new ChartController();
