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
  if (raw === undefined || raw === null) return undefined;
  const list = typeof raw === 'string'
    ? raw.split(',').map((s) => s.trim()).filter(Boolean)
    : Array.isArray(raw)
      ? raw.map(String).filter(Boolean)
      : [];
  return list;
}

function parseActivityOverlay(raw: unknown): DataQueryParams['activityOverlay'] {
  if (!raw) return undefined;
  const parsed = typeof raw === 'string'
    ? (() => { try { return JSON.parse(raw); } catch { return undefined; } })()
    : raw;
  return Array.isArray(parsed) ? parsed : undefined;
}

function extractParams(req: AuthenticatedRequest): DataQueryParams {
  const src = { ...req.query, ...(req.body && typeof req.body === 'object' ? req.body : {}) } as Record<string, any>;
  return {
    productLevel: src.productLevel ? Number(src.productLevel) as any : undefined,
    scope: src.scope as string | undefined,
    apg: src.apg as string | undefined,
    timeGrain: src.timeGrain as string | undefined,
    measure: (src.measure || src.uom) as string | undefined,
    currency: src.currency as string | undefined,
    from: src.from as string | undefined,
    to: src.to as string | undefined,
    planningCycle: src.planningCycle as string | undefined,
    snapshotId: src.snapshotId as string | undefined,
    compareTo: src.compareTo as string | undefined,
    activity: src.activity as string | undefined,
    scenarioId: src.scenarioId as string | undefined,
    itemIds: parseItemIds(src.itemIds),
    excludeCommitted: src.excludeCommitted === true || src.excludeCommitted === 'true' || src.excludeCommitted === '1',
    // TODO: apply salesBasis & packView when backend data supports it
    salesBasis: src.salesBasis as string | undefined,
    packView: src.packView as string | undefined,
    promo: src.promo as string | undefined,
    abcd: src.abcd as string | undefined,
    layerScope: src.layerScope as string | undefined,
    userId: req.user?.id,
    edits: parseEdits(req.query.edits ?? req.body?.edits),
    activityOverlay: parseActivityOverlay(req.body?.activityOverlay ?? req.query.activityOverlay),
    overlayKind: (req.body?.overlayKind ?? req.query.overlayKind) as 'activity' | 'adjustment' | undefined,
    excludeActivityId: (req.body?.excludeActivityId ?? req.query.excludeActivityId) as string | undefined,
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

  async getBuildupComposition(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const data = await chartService.getBuildupComposition(extractParams(req));
      res.json(data);
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Error fetching buildup composition data' });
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

  async getForecastBridge(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const data = await chartService.getForecastBridge(extractParams(req));
      res.json(data);
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Error fetching forecast bridge data' });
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

  async getForecastHealth(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const data = await chartService.getForecastHealth(extractParams(req));
      res.json(data);
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Error fetching forecast health data' });
    }
  }
}

export const chartController = new ChartController();
