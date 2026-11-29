import { getAuth } from '@clerk/express';
import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import multer from 'multer';
import {
  analyzeProject,
  askProject,
  createProject,
  deleteProject,
  getGraph,
  getProject,
  getProjectFile,
  getProjectTree,
  listProjects,
} from '../controllers/projectController.js';
import {
  createProjectInterview,
  createProjectTour,
  exportProjectArchitecture,
  getProjectInterview,
  getProjectTour,
  updateProjectShare,
} from '../controllers/shareController.js';
import { requireApiAuth } from '../middleware/requireApiAuth.js';
import { MAX_ZIP_BYTES } from '../services/projectFilter.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();

const askRateLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  limit: 20,
  keyGenerator: (req) =>
    req.authUserId || getAuth(req)?.userId || 'unauthenticated',
  skip: () =>
    process.env.NODE_ENV === 'test' && process.env.TEST_ASK_RATE_LIMIT !== '1',
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler(req, res) {
    res.status(429).json({
      error: {
        code: 'ASK_RATE_LIMIT',
        message:
          'You have reached the limit of 20 AI questions per hour. Please try again later.',
      },
    });
  },
});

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
router.post('/:id/analyze', asyncHandler(analyzeProject));
router.get('/:id/graph', asyncHandler(getGraph));
router.post('/:id/ask', askRateLimiter, asyncHandler(askProject));
router.get('/:id/tour', asyncHandler(getProjectTour));
router.post('/:id/tour', askRateLimiter, asyncHandler(createProjectTour));
router.get('/:id/interview', asyncHandler(getProjectInterview));
router.post('/:id/interview', askRateLimiter, asyncHandler(createProjectInterview));
router.patch('/:id/share', asyncHandler(updateProjectShare));
router.post('/:id/export/architecture', asyncHandler(exportProjectArchitecture));

export default router;
