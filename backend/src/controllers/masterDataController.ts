import { Response } from 'express';
import { AuthenticatedRequest } from '../middleware/auth';
import { masterDataRepository } from '../repositories/masterDataRepository';
import { MasterDataTabId } from '../shared/masterData';

function getUserName(req: AuthenticatedRequest): string {
  return req.user?.name || 'Demand Planner';
}

export const masterDataController = {
  list(req: AuthenticatedRequest, res: Response): void {
    const tab = req.query.tab as MasterDataTabId | undefined;
    res.json(masterDataRepository.list(tab));
  },

  create(req: AuthenticatedRequest, res: Response): void {
    try {
      const created = masterDataRepository.create(req.body, getUserName(req));
      res.status(201).json(created);
    } catch (err: any) {
      res.status(400).json({ error: err.message || 'Invalid master data record' });
    }
  },

  update(req: AuthenticatedRequest, res: Response): void {
    try {
      const updated = masterDataRepository.update(req.params.id, req.body, getUserName(req));
      res.json(updated);
    } catch (err: any) {
      const status = err.message?.includes('not found') ? 404 : 400;
      res.status(status).json({ error: err.message || 'Failed to update master data record' });
    }
  },

  advanceStatus(req: AuthenticatedRequest, res: Response): void {
    try {
      const updated = masterDataRepository.advanceStatus(
        req.params.id,
        getUserName(req),
        req.body?.note
      );
      res.json(updated);
    } catch (err: any) {
      const status = err.message?.includes('not found') ? 404 : 400;
      res.status(status).json({ error: err.message || 'Failed to advance status' });
    }
  },

  sendBackToDraft(req: AuthenticatedRequest, res: Response): void {
    try {
      const updated = masterDataRepository.sendBackToDraft(
        req.params.id,
        getUserName(req),
        req.body?.note
      );
      res.json(updated);
    } catch (err: any) {
      const status = err.message?.includes('not found') ? 404 : 400;
      res.status(status).json({ error: err.message || 'Failed to send record back to Draft' });
    }
  },

  remove(req: AuthenticatedRequest, res: Response): void {
    try {
      const ok = masterDataRepository.remove(req.params.id);
      if (!ok) {
        res.status(404).json({ error: 'Master data record not found' });
        return;
      }
      res.json({ success: true });
    } catch (err: any) {
      res.status(400).json({ error: err.message || 'Failed to delete master data record' });
    }
  },
};
