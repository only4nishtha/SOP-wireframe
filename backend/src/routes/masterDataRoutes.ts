import { Router } from 'express';
import { masterDataController } from '../controllers/masterDataController';
import { authenticateJwt, requireRole } from '../middleware/auth';

const router = Router();
const plannerOnly = [authenticateJwt, requireRole(['demand_planner'])];

router.get('/', ...plannerOnly, (req, res) => masterDataController.list(req, res));
router.post('/', ...plannerOnly, (req, res) => masterDataController.create(req, res));
router.put('/:id', ...plannerOnly, (req, res) => masterDataController.update(req, res));
router.post('/:id/advance', ...plannerOnly, (req, res) => masterDataController.advanceStatus(req, res));
router.post('/:id/send-back', ...plannerOnly, (req, res) => masterDataController.sendBackToDraft(req, res));
router.delete('/:id', ...plannerOnly, (req, res) => masterDataController.remove(req, res));

export default router;
