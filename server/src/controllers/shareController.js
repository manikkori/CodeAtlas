import { getAuth } from '@clerk/express';
import { nanoid } from 'nanoid';
import { z } from 'zod';
import { buildFallbackTourStoryboard } from '../ai/fallbackStoryboard.js';
import { Graph } from '../models/Graph.js';
import { Project } from '../models/Project.js';
import { ProjectFile } from '../models/ProjectFile.js';
import { StoryboardCache } from '../models/StoryboardCache.js';
import { exportArchitectureMarkdown } from '../services/architectureMarkdown.js';
import {
  DEMO_SHARE_ID,
  ensureDemoProjectSeeded,
} from '../services/demoSeedService.js';
import {
  generateProjectInterview,
  getCachedProjectInterview,
  INTERVIEW_CACHE_KEY,
} from '../services/interviewService.js';
import { assertSafeArchivePath } from '../services/projectFilter.js';
import { buildFileTree, getOwnedProject } from '../services/projectService.js';
import {
  generateProjectTour,
  getCachedProjectTour,
  TOUR_CACHE_KEY,
} from '../services/tourService.js';
import { AppError } from '../utils/AppError.js';

const SHARE_ID_RE = /^[A-Za-z0-9_-]{8,64}$/;

const updateShareSchema = z.object({
  isPublic: z.boolean().optional(),
  showCodeInShare: z.boolean().optional(),
  regenerateShareId: z.boolean().optional(),
});

const tourBodySchema = z.object({
  refresh: z.boolean().optional().default(false),
});

const exportArchitectureBodySchema = z.object({
  includeAiSummary: z.boolean().optional().default(false),
});

const fileQuerySchema = z.object({
  path: z.string().trim().min(1, 'Query parameter "path" is required.'),
});

function getUserId(req) {
  return req.authUserId || getAuth(req)?.userId;
}

function serializeShareInfo(project) {
  return {
    isPublic: Boolean(project.isPublic),
    showCodeInShare: Boolean(project.showCodeInShare),
    shareId: project.shareId || '',
  };
}

/**
 * GET /api/projects/:id/tour — returns cached Guided Tour for current graph version if available.
 */
export async function getProjectTour(req, res) {
  const ownerId = getUserId(req);
  const project = await getOwnedProject(req.params.id, ownerId);

  const graph = await Graph.findOne({ projectId: project._id }).lean();
  if (!graph) {
    return res.json({ tour: null });
  }

  const cached = await getCachedProjectTour(project._id, Number(graph.version) || 1);
  return res.json({ tour: cached || null });
}

/**
 * POST /api/projects/:id/tour — generates (or returns cached) 6-8 step Guided Tour storyboard.
 */
export async function createProjectTour(req, res) {
  const ownerId = getUserId(req);
  const project = await getOwnedProject(req.params.id, ownerId);
  const { refresh } = tourBodySchema.parse(req.body || {});

  const result = await generateProjectTour(project._id, {
    forceRefresh: refresh,
  });
  res.json(result);
}

/**
 * GET /api/projects/:id/interview — returns cached Interview prep pack for current graph version.
 */
export async function getProjectInterview(req, res) {
  const ownerId = getUserId(req);
  const project = await getOwnedProject(req.params.id, ownerId);

  const graph = await Graph.findOne({ projectId: project._id }).lean();
  if (!graph) {
    return res.json({ interview: null });
  }

  const cached = await getCachedProjectInterview(project._id, Number(graph.version) || 1);
  return res.json({ interview: cached || null });
}

/**
 * POST /api/projects/:id/interview — generates (or returns cached) 10 interview questions + 60s pitch.
 */
export async function createProjectInterview(req, res) {
  const ownerId = getUserId(req);
  const project = await getOwnedProject(req.params.id, ownerId);
  const { refresh } = tourBodySchema.parse(req.body || {});

  const result = await generateProjectInterview(project._id, {
    forceRefresh: refresh,
  });
  res.json(result);
}

/**
 * PATCH /api/projects/:id/share — owner toggle for public sharing, code visibility, and shareId rotation.
 */
export async function updateProjectShare(req, res) {
  const ownerId = getUserId(req);
  const project = await getOwnedProject(req.params.id, ownerId);
  const payload = updateShareSchema.parse(req.body || {});

  const updates = {};
  if (typeof payload.isPublic === 'boolean') {
    updates.isPublic = payload.isPublic;
  }
  if (typeof payload.showCodeInShare === 'boolean') {
    updates.showCodeInShare = payload.showCodeInShare;
  }

  const nextPublic =
    updates.isPublic !== undefined ? updates.isPublic : Boolean(project.isPublic);

  if (payload.regenerateShareId || (nextPublic && !project.shareId)) {
    updates.shareId = nanoid(21);
  }

  const updated = await Project.findByIdAndUpdate(
    project._id,
    { $set: updates },
    { returnDocument: 'after' }
  ).lean();

  res.json({
    share: serializeShareInfo(updated),
    project: updated,
  });
}

/**
 * POST /api/projects/:id/export/architecture — builds downloadable ARCHITECTURE.md.
 */
export async function exportProjectArchitecture(req, res) {
  const ownerId = getUserId(req);
  const project = await getOwnedProject(req.params.id, ownerId);
  const { includeAiSummary } = exportArchitectureBodySchema.parse(req.body || {});

  const result = await exportArchitectureMarkdown(project._id, {
    includeAiSummary,
  });
  res.json(result);
}

async function resolvePublicProject(rawShareId) {
  const shareId = String(rawShareId || '').trim();
  if (!SHARE_ID_RE.test(shareId)) {
    throw new AppError(
      404,
      'SHARE_NOT_FOUND',
      'Shared project was not found or public sharing is turned off.'
    );
  }

  let project = await Project.findOne({ shareId, isPublic: true }).lean();
  if (!project && shareId === DEMO_SHARE_ID && process.env.NODE_ENV !== 'test') {
    await ensureDemoProjectSeeded().catch(() => {});
    project = await Project.findOne({ shareId, isPublic: true }).lean();
  }
  if (!project) {
    throw new AppError(
      404,
      'SHARE_NOT_FOUND',
      'Shared project was not found or public sharing is turned off.'
    );
  }

  return project;
}

/**
 * GET /api/share/:shareId — public unauthenticated read-only endpoint for shared projects.
 * Exposes code tree/file list only if showCodeInShare is enabled by the owner.
 */
export async function getSharedProject(req, res) {
  const project = await resolvePublicProject(req.params.shareId);
  const codeVisible = Boolean(project.showCodeInShare);

  const [graph, fileMetaList] = await Promise.all([
    Graph.findOne({ projectId: project._id }).lean(),
    ProjectFile.find({ projectId: project._id })
      .select('path language size lineCount -_id')
      .sort({ path: 1 })
      .lean(),
  ]);

  const graphVersion = Number(graph?.version) || 1;
  const cachedStories = await StoryboardCache.find({
    projectId: project._id,
    graphVersion,
  })
    .sort({ createdAt: -1 })
    .limit(25)
    .select('normalizedQuestion question kind storyboard createdAt -_id')
    .lean();

  const cachedTour = cachedStories.find(
    (entry) =>
      entry.kind === 'tour' || entry.normalizedQuestion === TOUR_CACHE_KEY
  );

  const savedStoryboards = cachedStories
    .filter(
      (entry) =>
        entry.kind !== 'tour' &&
        entry.kind !== 'interview' &&
        entry.normalizedQuestion !== TOUR_CACHE_KEY &&
        entry.normalizedQuestion !== INTERVIEW_CACHE_KEY
    )
    .map((entry) => ({
      question: entry.question,
      createdAt: entry.createdAt,
      storyboard: entry.storyboard,
    }));

  let tour = cachedTour?.storyboard || null;
  if (!tour && graph) {
    const fileMap = new Map(fileMetaList.map((f) => [f.path, f]));
    tour = buildFallbackTourStoryboard({
      projectName: project.name,
      graph,
      fileMap,
    });
  }

  const publicFiles = codeVisible ? fileMetaList : [];
  const publicTree = codeVisible ? buildFileTree(fileMetaList) : [];

  res.json({
    project: {
      id: String(project._id),
      name: project.name,
      sourceType: project.sourceType,
      status: project.status,
      stats: project.stats,
      shareId: project.shareId,
      showCodeInShare: codeVisible,
      createdAt: project.createdAt,
    },
    graph: graph
      ? {
          version: graph.version,
          nodes: graph.nodes,
          edges: graph.edges,
          flows: graph.flows,
          stats: graph.stats,
          warnings: graph.warnings,
          analyzedAt: graph.analyzedAt,
        }
      : null,
    tour,
    storyboards: savedStoryboards,
    files: publicFiles,
    tree: publicTree,
  });
}

/**
 * GET /api/share/:shareId/file?path=... — public source file read, gated by showCodeInShare.
 */
export async function getSharedProjectFile(req, res) {
  const project = await resolvePublicProject(req.params.shareId);

  if (!project.showCodeInShare) {
    throw new AppError(
      403,
      'CODE_SHARING_DISABLED',
      'Source code viewing is disabled for this shared project.'
    );
  }

  const { path: rawPath } = fileQuerySchema.parse(req.query || {});
  const safePath = assertSafeArchivePath(rawPath);
  if (!safePath) {
    throw new AppError(400, 'INVALID_PATH', 'A valid file path is required.');
  }

  const file = await ProjectFile.findOne({
    projectId: project._id,
    path: safePath,
  })
    .select('path language size lineCount content -_id')
    .lean();

  if (!file) {
    throw new AppError(404, 'FILE_NOT_FOUND', `File not found: ${safePath}`);
  }

  res.json({ file });
}
