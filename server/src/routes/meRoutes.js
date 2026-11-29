import { Router } from 'express';
import { getMe } from '../controllers/meController.js';
import { requireApiAuth } from '../middleware/requireApiAuth.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();

router.get('/', requireApiAuth, asyncHandler(getMe));

export default router;
