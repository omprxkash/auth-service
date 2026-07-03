import { Router } from 'express';
import { authenticate } from '../middleware/authenticate';
import { authorize } from '../middleware/authorize';
import { getAllUsers } from '../controllers/user.controller';

const router = Router();

router.get('/users', authenticate, authorize('ADMIN'), getAllUsers);

export default router;
