import { Router } from 'express';
import { activityController } from '../controllers/activityController';
import { authenticateJwt } from '../middleware/auth';

const router = Router();
router.get('/drivers', authenticateJwt, activityController.drivers.bind(activityController));
router.post('/preview', authenticateJwt, activityController.preview.bind(activityController));
router.get('/', authenticateJwt, activityController.list.bind(activityController));
router.post('/bulk', authenticateJwt, activityController.bulkCreate.bind(activityController));
router.post('/', authenticateJwt, activityController.create.bind(activityController));
router.get('/:id/versions', authenticateJwt, activityController.versions.bind(activityController));
router.post('/:id/duplicate', authenticateJwt, activityController.duplicate.bind(activityController));
router.post('/:id/convert', authenticateJwt, activityController.convert.bind(activityController));
router.put('/:id', authenticateJwt, activityController.update.bind(activityController));
router.patch('/:id', authenticateJwt, activityController.patch.bind(activityController));
router.delete('/:id', authenticateJwt, activityController.delete.bind(activityController));

export default router;

