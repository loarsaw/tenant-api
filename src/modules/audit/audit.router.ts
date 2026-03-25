import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate';
import { ownerOnly } from '../../middleware/authorize';
import { rateLimit } from '../../middleware/rateLimit';
import * as controller from './audit.controller';

const router = Router();

router.get('/',        authenticate, rateLimit, ownerOnly, controller.listAuditLogs);

router.get('/verify',  authenticate, rateLimit, ownerOnly, controller.verifyAuditChain);

export default router;
