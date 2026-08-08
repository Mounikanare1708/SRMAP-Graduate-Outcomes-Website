import { Router } from 'express';
import { publicController } from '../controllers/publicController';

const router = Router();

// Public portal routes: No authentication required
router.get('/placement-stats', publicController.getPlacementStats);
router.get('/research-output', publicController.getResearchOutput);
router.get('/success-stories', publicController.getSuccessStories);
router.get('/outcomes', publicController.getOutcomesSummary);

export default router;
