import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate';
import { ownerOnly, anyRole } from '../../middleware/authorize';
import { rateLimit } from '../../middleware/rateLimit';
import * as controller from './users.controller';

const router = Router();

router.get('/',               authenticate, rateLimit, anyRole,   controller.listUsers);
router.get('/:userId',        authenticate, rateLimit, anyRole,   controller.getUser);
router.post('/invite',        authenticate, rateLimit, ownerOnly, controller.inviteUser);
router.patch('/:userId/role', authenticate, rateLimit, ownerOnly, controller.changeRole);
router.delete('/:userId',     authenticate, rateLimit, ownerOnly, controller.deactivateUser);

export default router;
