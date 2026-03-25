import { Router } from 'express';
import { internalAuth } from '../../middleware/internalAuth';
import { getAllMetrics, getTenantMetrics } from './metrics.controller';

const router = Router();

router.get('/',           internalAuth, getAllMetrics);
router.get('/:tenantId',  internalAuth, getTenantMetrics);

export default router;
