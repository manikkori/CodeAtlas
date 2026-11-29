import { getGroqModel } from '../ai/groqClient.js';
import { runInterviewAgent } from '../ai/interviewAgent.js';
import { Graph } from '../models/Graph.js';
import { Project } from '../models/Project.js';
import { ProjectFile } from '../models/ProjectFile.js';
import { StoryboardCache } from '../models/StoryboardCache.js';
import { runProjectAnalysis } from './analysisService.js';

export const INTERVIEW_CACHE_KEY = '__interview__';

/**
 * Fetches cached interview prep pack for a project graph version if available.
 */
export async function getCachedProjectInterview(projectId, graphVersion) {
  const cached = await StoryboardCache.findOne({
    projectId,
    graphVersion,
    normalizedQuestion: INTERVIEW_CACHE_KEY,
  }).lean();

  if (!cached?.storyboard) return null;

  return {
    interview: cached.storyboard,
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
 * Generates (or returns cached) 10 code-grounded interview questions and a 60s pitch script.
 */
export async function generateProjectInterview(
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
    const cached = await getCachedProjectInterview(projectId, graphVersion);
    if (cached && (cached.interview?.source === 'ai' || !hasLiveGroq)) {
      console.info('[ai:interview]', {
        projectId: String(projectId),
        model: getGroqModel(),
        source: cached.interview.source,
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

  const result = await runInterviewAgent({
    projectId,
    projectName: project?.name || 'Project',
    graph,
    files,
    ...(groqClient !== undefined ? { groqClient } : {}),
  });

  await StoryboardCache.findOneAndUpdate(
    { projectId, graphVersion, normalizedQuestion: INTERVIEW_CACHE_KEY },
    {
      $set: {
        projectId,
        graphVersion,
        normalizedQuestion: INTERVIEW_CACHE_KEY,
        question: INTERVIEW_CACHE_KEY,
        kind: 'interview',
        storyboard: result.interview,
        toolTrace: result.toolTrace,
        usage: result.usage,
        createdAt: new Date(),
      },
    },
    { upsert: true }
  );

  return {
    interview: result.interview,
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
