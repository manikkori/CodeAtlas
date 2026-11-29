import { getAuth } from '@clerk/express';
import { z } from 'zod';
import { Graph } from '../models/Graph.js';
import { Project } from '../models/Project.js';
import { ProjectFile } from '../models/ProjectFile.js';
import { StoryboardCache } from '../models/StoryboardCache.js';
import { getProjectGraph, runProjectAnalysis } from '../services/analysisService.js';
import { askProjectQuestion } from '../services/askService.js';
import { ingestPublicGitHubRepo } from '../services/githubIngest.js';
import { assertSafeArchivePath } from '../services/projectFilter.js';
import {
  assertProjectQuota,
  buildFileTree,
  getOwnedProject,
  persistIngestedProject,
} from '../services/projectService.js';
import { extractFilesFromZipBuffer } from '../services/zipIngest.js';
import { AppError } from '../utils/AppError.js';

const createGithubProjectSchema = z.object({
  githubUrl: z.string().trim().min(1, 'githubUrl is required.'),
  name: z.string().trim().min(1).max(120).optional(),
});

const uploadMetadataSchema = z.object({
  sourceType: z.enum(['folder', 'zip']).optional().default('zip'),
  name: z.string().trim().min(1).max(120).optional(),
});

const fileQuerySchema = z.object({
  path: z.string().trim().min(1, 'Query parameter "path" is required.'),
});

const askBodySchema = z.object({
  question: z
    .string()
    .trim()
    .min(2, 'Question must be at least 2 characters.')
    .max(500, 'Question cannot exceed 500 characters.'),
});

function getUserId(req) {
  return req.authUserId || getAuth(req)?.userId;
}

function deriveZipProjectName(fileName, explicitName) {
  if (explicitName) {
    return explicitName;
  }
  const base = String(fileName || 'uploaded-project')
    .replace(/^.*[\\/]/, '')
    .replace(/\.zip$/i, '')
    .trim();
  return base || 'Uploaded Project';
}

async function runAutoAnalysis(project) {
  try {
    const { project: analyzedProject } = await runProjectAnalysis(project._id);
    return analyzedProject || { ...project, status: 'ready' };
  } catch (err) {
    console.error('[auto analysis failed]', err);
    return { ...project, status: 'failed' };
  }
}

/**
 * POST /api/projects — ingests a folder/ZIP upload or public GitHub repository.
 */
export async function createProject(req, res) {
  const ownerId = getUserId(req);
  await assertProjectQuota(ownerId);

  if (req.file) {
    const meta = uploadMetadataSchema.parse(req.body || {});
    const extracted = await extractFilesFromZipBuffer(req.file.buffer);
    const projectName = deriveZipProjectName(req.file.originalname, meta.name);

    const created = await persistIngestedProject({
      ownerId,
      name: projectName,
      sourceType: meta.sourceType,
      sourceRef: req.file.originalname || '',
      files: extracted.files,
      stats: extracted.stats,
    });

    const project = await runAutoAnalysis(created);
    return res.status(201).json({ project });
  }

  if (req.is('multipart/form-data')) {
    throw new AppError(
      400,
      'MISSING_ZIP_FILE',
      'Upload a ZIP archive under the "zip" form field.'
    );
  }

  const payload = createGithubProjectSchema.parse(req.body || {});
  const ingested = await ingestPublicGitHubRepo(payload.githubUrl);

  const created = await persistIngestedProject({
    ownerId,
    name: payload.name || ingested.defaultName,
    sourceType: 'github',
    sourceRef: ingested.canonicalUrl,
    files: ingested.files,
    stats: ingested.stats,
  });

  const project = await runAutoAnalysis(created);
  return res.status(201).json({ project });
}

/**
 * GET /api/projects — lists projects owned by the authenticated user.
 */
export async function listProjects(req, res) {
  const ownerId = getUserId(req);
  const projects = await Project.find({ ownerId })
    .sort({ createdAt: -1 })
    .lean();

  res.json({ projects });
}

/**
 * GET /api/projects/:id — returns metadata for a single owned project.
 */
export async function getProject(req, res) {
  const ownerId = getUserId(req);
  const project = await getOwnedProject(req.params.id, ownerId);
  res.json({ project });
}

/**
 * DELETE /api/projects/:id — removes an owned project and all its stored files.
 */
export async function deleteProject(req, res) {
  const ownerId = getUserId(req);
  const project = await getOwnedProject(req.params.id, ownerId);

  await Promise.all([
    ProjectFile.deleteMany({ projectId: project._id }),
    Graph.deleteMany({ projectId: project._id }),
    StoryboardCache.deleteMany({ projectId: project._id }),
  ]);
  await Project.deleteOne({ _id: project._id });

  res.json({ deleted: true, id: String(project._id) });
}

/**
 * POST /api/projects/:id/ask — answers a codebase question with a grounded Storyboard.
 */
export async function askProject(req, res) {
  const ownerId = getUserId(req);
  const project = await getOwnedProject(req.params.id, ownerId);
  const { question } = askBodySchema.parse(req.body || {});

  const result = await askProjectQuestion(project._id, question);
  res.json(result);
}

/**
 * POST /api/projects/:id/analyze — runs static analysis and stores the project Graph.
 */
export async function analyzeProject(req, res) {
  const ownerId = getUserId(req);
  const project = await getOwnedProject(req.params.id, ownerId);

  const result = await runProjectAnalysis(project._id);
  res.json(result);
}

/**
 * GET /api/projects/:id/graph — returns the persisted Graph document for an owned project.
 */
export async function getGraph(req, res) {
  const ownerId = getUserId(req);
  const project = await getOwnedProject(req.params.id, ownerId);

  const graph = await getProjectGraph(project._id);
  res.json({ graph });
}

/**
 * GET /api/projects/:id/tree — returns the file tree without file contents.
 */
export async function getProjectTree(req, res) {
  const ownerId = getUserId(req);
  const project = await getOwnedProject(req.params.id, ownerId);

  const files = await ProjectFile.find({ projectId: project._id })
    .select('path language size lineCount -_id')
    .sort({ path: 1 })
    .lean();

  const tree = buildFileTree(files);

  res.json({
    projectId: String(project._id),
    files,
    tree,
  });
}

/**
 * GET /api/projects/:id/file?path=... — returns a single file's content.
 */
export async function getProjectFile(req, res) {
  const ownerId = getUserId(req);
  const project = await getOwnedProject(req.params.id, ownerId);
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
