import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate';
import { ownerOnly, anyRole } from '../../middleware/authorize';
import { rateLimit } from '../../middleware/rateLimit';
import * as controller from './apiKeys.controller';

const router = Router();

router.get('/',          authenticate, rateLimit, anyRole,   controller.listKeys);
router.post('/',         authenticate, rateLimit, ownerOnly, controller.createKey);
router.post('/rotate',   authenticate, rateLimit, ownerOnly, controller.rotateKey);
router.delete('/:keyId', authenticate, rateLimit, ownerOnly, controller.revokeKey);

export default router;
