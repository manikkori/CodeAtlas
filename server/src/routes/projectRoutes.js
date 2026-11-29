import { Router } from 'express';
import multer from 'multer';
import {
  createProject,
  deleteProject,
  getProject,
  getProjectFile,
  getProjectTree,
  listProjects,
} from '../controllers/projectController.js';
import { requireApiAuth } from '../middleware/requireApiAuth.js';
import { MAX_ZIP_BYTES } from '../services/projectFilter.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_ZIP_BYTES,
    files: 1,
  },
});

function maybeUploadZip(req, res, next) {
  if (req.is('multipart/form-data')) {
    return upload.single('zip')(req, res, next);
  }
  return next();
}

router.use(requireApiAuth);

router.get('/', asyncHandler(listProjects));
router.post('/', maybeUploadZip, asyncHandler(createProject));
router.get('/:id', asyncHandler(getProject));
router.delete('/:id', asyncHandler(deleteProject));
router.get('/:id/tree', asyncHandler(getProjectTree));
router.get('/:id/file', asyncHandler(getProjectFile));

export default router;
