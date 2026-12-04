import { Router, Request, Response } from 'express';
import { dataReviewRepository } from '../repositories/dataReviewRepository';
import { userRepository } from '../repositories/userRepository';
import { cycleRepository } from '../repositories/cycleRepository';
import { activityRepository } from '../repositories/activityRepository';
import { commentRepository } from '../repositories/commentRepository';
import { scenarioRepository } from '../repositories/scenarioRepository';
import { presetRepository } from '../repositories/presetRepository';

const router = Router();

function requireDemoMode(res: Response): boolean {
  const demoMode = process.env.DEMO_MODE !== 'false' && process.env.DEMO_MODE !== '0';
  if (!demoMode) {
    res.status(403).json({ error: 'Demo endpoint disabled when DEMO_MODE is off' });
    return false;
  }
  return true;
}

// DEMO ONLY: completes all data readiness checks and signs off; only active when DEMO_MODE is enabled.
router.post('/complete-signoff', async (_req: Request, res: Response) => {
  if (!requireDemoMode(res)) return;

  try {
    const planner = await userRepository.findByRole('demand_planner');
    const readiness = dataReviewRepository.completeAndSignoffForDemo(planner?.name || 'Demand Planner');
    res.json(readiness);
  } catch (err: any) {
    res.status(err.statusCode || 500).json({ error: err.message || 'Demo signoff failed' });
  }
});

// DEMO ONLY: resets all in-memory demo repositories to clean seeded state; only active when DEMO_MODE is enabled.
router.post('/reset', async (_req: Request, res: Response) => {
  if (!requireDemoMode(res)) return;

  try {
    const cycle = cycleRepository.reset();
    dataReviewRepository.reset();
    activityRepository.reset();
    commentRepository.reset();
    scenarioRepository.reset();
    presetRepository.reset();
    res.json({ reset: true, cycle });
  } catch (err: any) {
    res.status(err.statusCode || 500).json({ error: err.message || 'Demo reset failed' });
  }
});

export default router;
