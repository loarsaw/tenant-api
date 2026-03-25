import { Router } from 'express';
import { internalAuth } from '../../middleware/internalAuth';
import { getHealth } from './health.controller';

const router = Router();

router.get('/', internalAuth, getHealth);

export default router;
