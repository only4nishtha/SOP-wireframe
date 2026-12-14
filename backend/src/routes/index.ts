import { Router, Request, Response } from 'express';
import authRoutes from './authRoutes';
import layoutRoutes from './layoutRoutes';
import metaRoutes from './metaRoutes';
import kpiRoutes from './kpiRoutes';
import chartRoutes from './chartRoutes';
import scenarioRoutes from './scenarioRoutes';
import activityRoutes from './activityRoutes';
import presetRoutes from './presetRoutes';
import tableRoutes from './tableRoutes';
import dataReviewRoutes from './dataReviewRoutes';
import masterDataRoutes from './masterDataRoutes';
import cycleRoutes from './cycleRoutes';
import demoRoutes from './demoRoutes';
import leadershipRoutes from './leadershipRoutes';
import commentRoutes from './commentRoutes';

const router = Router();

router.use('/auth', authRoutes);
router.use('/layout', layoutRoutes);
router.use('/meta', metaRoutes);
router.use('/kpis', kpiRoutes);
router.use('/charts', chartRoutes);
router.use('/scenarios', scenarioRoutes);
router.use('/activities', activityRoutes);
router.use('/presets', presetRoutes);
router.use('/table', tableRoutes);
router.use('/data-review', dataReviewRoutes);
router.use('/master-data', masterDataRoutes);
router.use('/cycle', cycleRoutes);
router.use('/demo', demoRoutes);
router.use('/leadership', leadershipRoutes);
router.use('/comments', commentRoutes);

// Convenience health route at /api/health (also served from app-level)
router.get('/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

export default router;

