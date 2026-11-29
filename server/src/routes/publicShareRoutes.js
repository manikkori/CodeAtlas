import { Router } from 'express';
import {
  getSharedProject,
  getSharedProjectFile,
} from '../controllers/shareController.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();

router.get('/:shareId', asyncHandler(getSharedProject));
router.get('/:shareId/file', asyncHandler(getSharedProjectFile));

export default router;
