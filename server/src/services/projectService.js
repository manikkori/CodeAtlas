import mongoose from 'mongoose';
import { Project } from '../models/Project.js';
import { ProjectFile } from '../models/ProjectFile.js';
import { AppError } from '../utils/AppError.js';
import { MAX_PROJECTS_PER_USER } from './projectFilter.js';

const FILE_INSERT_BATCH_SIZE = 250;

/**
 * Ensures the user has not exceeded the maximum allowed project count.
 */
export async function assertProjectQuota(ownerId) {
  const count = await Project.countDocuments({ ownerId });
  if (count >= MAX_PROJECTS_PER_USER) {
    throw new AppError(
      409,
      'PROJECT_LIMIT_REACHED',
      `Project limit reached (${MAX_PROJECTS_PER_USER} max). Delete an existing project before creating a new one.`
    );
  }
}

/**
 * Persists a Project and its extracted ProjectFile documents in MongoDB.
 */
export async function persistIngestedProject({
  ownerId,
  name,
  sourceType,
  sourceRef,
  files,
  stats,
}) {
  await assertProjectQuota(ownerId);

  const project = await Project.create({
    ownerId,
    name: String(name || 'Untitled Project').trim().slice(0, 120) || 'Untitled Project',
    sourceType,
    sourceRef: sourceRef || '',
    status: 'queued',
    stats,
  });

  try {
    const fileDocs = files.map((file) => ({
      projectId: project._id,
      path: file.path,
      language: file.language,
      size: file.size,
      lineCount: file.lineCount,
      content: file.content,
    }));

    for (let i = 0; i < fileDocs.length; i += FILE_INSERT_BATCH_SIZE) {
      const batch = fileDocs.slice(i, i + FILE_INSERT_BATCH_SIZE);
      await ProjectFile.insertMany(batch, { ordered: true });
    }
  } catch (err) {
    await ProjectFile.deleteMany({ projectId: project._id }).catch(() => {});
    await Project.deleteOne({ _id: project._id }).catch(() => {});
    throw err;
  }

  return project.toObject();
}

/**
 * Loads a project and verifies ownership.
 */
export async function getOwnedProject(projectId, ownerId) {
  if (!mongoose.isValidObjectId(projectId)) {
    throw new AppError(404, 'PROJECT_NOT_FOUND', 'Project not found.');
  }

  const project = await Project.findById(projectId).lean();
  if (!project) {
    throw new AppError(404, 'PROJECT_NOT_FOUND', 'Project not found.');
  }

  if (project.ownerId !== ownerId) {
    throw new AppError(
      403,
      'FORBIDDEN',
      'You do not have permission to access this project.'
    );
  }

  return project;
}

/**
 * Builds a nested directory/file tree sorted with folders first, then alphabetically.
 */
export function buildFileTree(files) {
  const root = { childrenMap: new Map() };

  for (const file of files) {
    const parts = file.path.split('/').filter(Boolean);
    let current = root;

    for (let i = 0; i < parts.length; i += 1) {
      const part = parts[i];
      const isLeaf = i === parts.length - 1;
      const currentPath = parts.slice(0, i + 1).join('/');

      if (!current.childrenMap.has(part)) {
        current.childrenMap.set(
          part,
          isLeaf
            ? {
                name: part,
                path: currentPath,
                type: 'file',
                language: file.language,
                size: file.size,
                lineCount: file.lineCount,
              }
            : {
                name: part,
                path: currentPath,
                type: 'dir',
                childrenMap: new Map(),
              }
        );
      }

      current = current.childrenMap.get(part);
    }
  }

  function finalize(nodeMap) {
    const entries = Array.from(nodeMap.values()).map((node) => {
      if (node.type === 'dir') {
        const children = finalize(node.childrenMap);
        return {
          name: node.name,
          path: node.path,
          type: 'dir',
          children,
        };
      }
      return node;
    });

    entries.sort((a, b) => {
      if (a.type !== b.type) {
        return a.type === 'dir' ? -1 : 1;
      }
      return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
    });

    return entries;
  }

  return finalize(root.childrenMap);
}
