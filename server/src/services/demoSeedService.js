import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildFallbackStoryboard,
  buildFallbackTourStoryboard,
} from '../ai/fallbackStoryboard.js';
import { buildFallbackInterview } from '../ai/interviewFallback.js';
import { retrieveGraphContext } from '../ai/retrieval.js';
import { analyzeProjectFiles } from '../analysis/analyzeProject.js';
import { Graph } from '../models/Graph.js';
import { Project } from '../models/Project.js';
import { ProjectFile } from '../models/ProjectFile.js';
import { StoryboardCache } from '../models/StoryboardCache.js';
import { INTERVIEW_CACHE_KEY } from './interviewService.js';
import { countLines, detectLanguage } from './projectFilter.js';
import { TOUR_CACHE_KEY } from './tourService.js';

export const DEMO_SHARE_ID = 'sample-mern-demo';
export const DEMO_OWNER_ID = 'system_demo';
export const DEMO_PROJECT_NAME = 'TaskFlow MERN Demo';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_FIXTURE_ROOT = path.resolve(__dirname, '../../fixtures/sample-mern');

async function loadFixtureFiles(dir, prefix = '') {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const results = [];

  for (const entry of entries) {
    const absPath = path.join(dir, entry.name);
    const relPath = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      results.push(...(await loadFixtureFiles(absPath, relPath)));
    } else {
      const content = await fs.readFile(absPath, 'utf8');
      results.push({
        path: relPath,
        language: detectLanguage(relPath),
        size: Buffer.byteLength(content, 'utf8'),
        lineCount: countLines(content),
        content,
      });
    }
  }

  return results.sort((a, b) => a.path.localeCompare(b.path));
}

function buildDemoStats(files) {
  const languages = {};
  let totalSize = 0;
  let totalLines = 0;
  for (const f of files) {
    totalSize += f.size;
    totalLines += f.lineCount;
    languages[f.language] = (languages[f.language] || 0) + 1;
  }
  return {
    fileCount: files.length,
    totalSize,
    totalLines,
    skippedCount: 0,
    languages,
  };
}

/**
 * Idempotently seeds the public sample-mern demo project into MongoDB so first-time visitors
 * can explore maps, flows, tours, and code without uploading.
 */
export async function ensureDemoProjectSeeded({
  fixtureRoot = DEFAULT_FIXTURE_ROOT,
} = {}) {
  let project = await Project.findOne({ shareId: DEMO_SHARE_ID });

  if (project) {
    const [hasGraph, hasFiles] = await Promise.all([
      Graph.exists({ projectId: project._id }),
      ProjectFile.exists({ projectId: project._id }),
    ]);

    if (hasGraph && hasFiles) {
      if (!project.isPublic || !project.showCodeInShare) {
        await Project.updateOne(
          { _id: project._id },
          { $set: { isPublic: true, showCodeInShare: true } }
        );
      }
      return { project: project.toObject(), seeded: false };
    }
  }

  const files = await loadFixtureFiles(fixtureRoot);
  const stats = buildDemoStats(files);

  if (!project) {
    project = await Project.create({
      ownerId: DEMO_OWNER_ID,
      name: DEMO_PROJECT_NAME,
      sourceType: 'github',
      sourceRef: 'codeatlas/sample-mern-demo',
      status: 'ready',
      stats,
      isPublic: true,
      showCodeInShare: true,
      shareId: DEMO_SHARE_ID,
    });
  } else {
    project.stats = stats;
    project.status = 'ready';
    project.isPublic = true;
    project.showCodeInShare = true;
    await project.save();
  }

  await ProjectFile.deleteMany({ projectId: project._id });
  await ProjectFile.insertMany(
    files.map((f) => ({
      projectId: project._id,
      path: f.path,
      language: f.language,
      size: f.size,
      lineCount: f.lineCount,
      content: f.content,
    }))
  );

  const analysis = analyzeProjectFiles(files);
  const graph = await Graph.findOneAndUpdate(
    { projectId: project._id },
    {
      $set: {
        projectId: project._id,
        version: 1,
        nodes: analysis.nodes,
        edges: analysis.edges,
        flows: analysis.flows,
        stats: analysis.stats,
        warnings: analysis.warnings,
        analyzedAt: new Date(),
      },
    },
    { upsert: true, returnDocument: 'after' }
  ).lean();

  const fileMap = new Map(files.map((f) => [f.path, f]));
  const graphVersion = Number(graph?.version) || 1;

  const tour = buildFallbackTourStoryboard({
    projectName: DEMO_PROJECT_NAME,
    graph,
    fileMap,
  });

  const interview = buildFallbackInterview({
    projectName: DEMO_PROJECT_NAME,
    graph,
    fileMap,
  });

  const demoQuestions = [
    'How does login work?',
    'How are protected task routes authenticated?',
  ];

  const seedEntries = [
    {
      normalizedQuestion: TOUR_CACHE_KEY,
      question: TOUR_CACHE_KEY,
      kind: 'tour',
      storyboard: tour,
    },
    {
      normalizedQuestion: INTERVIEW_CACHE_KEY,
      question: INTERVIEW_CACHE_KEY,
      kind: 'interview',
      storyboard: interview,
    },
    ...demoQuestions.map((q) => {
      const retrieval = retrieveGraphContext(q, graph);
      return {
        normalizedQuestion: q.toLowerCase(),
        question: q,
        kind: 'ask',
        storyboard: buildFallbackStoryboard({
          question: q,
          graph,
          fileMap,
          retrieval,
        }),
      };
    }),
  ];

  for (const entry of seedEntries) {
    await StoryboardCache.findOneAndUpdate(
      {
        projectId: project._id,
        graphVersion,
        normalizedQuestion: entry.normalizedQuestion,
      },
      {
        $set: {
          projectId: project._id,
          graphVersion,
          normalizedQuestion: entry.normalizedQuestion,
          question: entry.question,
          kind: entry.kind,
          storyboard: entry.storyboard,
          toolTrace: [],
          usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
          createdAt: new Date(),
        },
      },
      { upsert: true }
    );
  }

  return { project: project.toObject(), seeded: true };
}
