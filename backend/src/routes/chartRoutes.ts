import { Router } from 'express';
import { chartController } from '../controllers/chartController';
import { authenticateJwt } from '../middleware/auth';

const router = Router();
router.get('/forecast-line', authenticateJwt, chartController.getForecastLine.bind(chartController));
router.post('/forecast-line', authenticateJwt, chartController.getForecastLine.bind(chartController));
router.get('/forecast-lines', authenticateJwt, chartController.getForecastLines.bind(chartController));
router.post('/forecast-lines', authenticateJwt, chartController.getForecastLines.bind(chartController));
router.get('/buildup', authenticateJwt, chartController.getBuildup.bind(chartController));
router.post('/buildup', authenticateJwt, chartController.getBuildup.bind(chartController));
router.get('/buildup-composition', authenticateJwt, chartController.getBuildupComposition.bind(chartController));
router.get('/stacked-bar', authenticateJwt, chartController.getStackedBar.bind(chartController));
router.get('/waterfall', authenticateJwt, chartController.getWaterfall.bind(chartController));
router.get('/forecast-bridge', authenticateJwt, chartController.getForecastBridge.bind(chartController));
router.post('/forecast-bridge', authenticateJwt, chartController.getForecastBridge.bind(chartController));
router.get('/treemap', authenticateJwt, chartController.getTreemap.bind(chartController));
router.get('/forecast-health', authenticateJwt, chartController.getForecastHealth.bind(chartController));

export default router;

