import { createGroqClient, getGroqModel } from '../ai/groqClient.js';
import { runTourStoryboardAgent } from '../ai/askAgent.js';
import { Graph } from '../models/Graph.js';
import { Project } from '../models/Project.js';
import { ProjectFile } from '../models/ProjectFile.js';
import { StoryboardCache } from '../models/StoryboardCache.js';
import { runProjectAnalysis } from './analysisService.js';

export const TOUR_CACHE_KEY = '__tour__';

/**
 * Fetches an already-cached Guided Tour storyboard for the given graph version, if any.
 */
export async function getCachedProjectTour(projectId, graphVersion) {
  const cached = await StoryboardCache.findOne({
    projectId,
    graphVersion,
    normalizedQuestion: TOUR_CACHE_KEY,
  }).lean();

  if (!cached?.storyboard) return null;

  return {
    storyboard: cached.storyboard,
    cached: true,
    toolTrace: cached.toolTrace || [],
    meta: {
      graphVersion,
      iterations: 0,
      repairRounds: 0,
      usage: cached.usage || { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
    },
  };
}

/**
 * Generates (or returns cached) a 6-8 step Guided Tour trailer storyboard per graph version.
 */
export async function generateProjectTour(
  projectId,
  { forceRefresh = false, groqClient } = {}
) {
  let graph = await Graph.findOne({ projectId }).lean();
  if (!graph) {
    const analyzed = await runProjectAnalysis(projectId);
    graph = analyzed.graph;
  }

  const graphVersion = Number(graph.version) || 1;
  const hasLiveGroq = Boolean(groqClient || process.env.GROQ_API_KEY?.trim());

  if (!forceRefresh) {
    const cached = await getCachedProjectTour(projectId, graphVersion);
    if (cached && (cached.storyboard?.source === 'ai' || !hasLiveGroq)) {
      console.info('[ai:tour]', {
        projectId: String(projectId),
        model: getGroqModel(),
        source: cached.storyboard.source,
        cached: true,
        iterations: 0,
      });
      return cached;
    }
  }

  const [project, files] = await Promise.all([
    Project.findById(projectId).select('name').lean(),
    ProjectFile.find({ projectId })
      .select('path lineCount content -_id')
      .sort({ path: 1 })
      .lean(),
  ]);

  const result = await runTourStoryboardAgent({
    projectId,
    projectName: project?.name || 'Project',
    graph,
    files,
    ...(groqClient !== undefined ? { groqClient } : {}),
  });

  // Cache per graph version so ProjectPage and public /s/:shareId can play it instantaneously.
  await StoryboardCache.findOneAndUpdate(
    { projectId, graphVersion, normalizedQuestion: TOUR_CACHE_KEY },
    {
      $set: {
        projectId,
        graphVersion,
        normalizedQuestion: TOUR_CACHE_KEY,
        question: TOUR_CACHE_KEY,
        kind: 'tour',
        storyboard: result.storyboard,
        toolTrace: result.toolTrace,
        usage: result.usage,
        createdAt: new Date(),
      },
    },
    { upsert: true }
  );

  return {
    storyboard: result.storyboard,
    cached: false,
    toolTrace: result.toolTrace,
    meta: {
      graphVersion,
      iterations: result.iterations,
      repairRounds: result.repairRounds,
      usage: result.usage,
    },
  };
}
