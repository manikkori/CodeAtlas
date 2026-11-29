import { runAskStoryboardAgent } from '../ai/askAgent.js';
import { getGroqModel } from '../ai/groqClient.js';
import { Graph } from '../models/Graph.js';
import { ProjectFile } from '../models/ProjectFile.js';
import { StoryboardCache } from '../models/StoryboardCache.js';
import { runProjectAnalysis } from './analysisService.js';

export function normalizeQuestion(question) {
  const normalized = String(question || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
  return normalized === '__tour__' || normalized === '__interview__'
    ? `ask:${normalized}`
    : normalized;
}

/**
 * Answers a user's question about an analyzed project with a verified Storyboard.
 */
export async function askProjectQuestion(
  projectId,
  question,
  { groqClient } = {}
) {
  const normalizedQuestion = normalizeQuestion(question);

  let graph = await Graph.findOne({ projectId }).lean();
  if (!graph) {
    const analyzed = await runProjectAnalysis(projectId);
    graph = analyzed.graph;
  }

  const graphVersion = Number(graph.version) || 1;

  const cached = await StoryboardCache.findOne({
    projectId,
    graphVersion,
    normalizedQuestion,
  }).lean();

  if (cached?.storyboard) {
    console.info('[ai:ask]', {
      projectId: String(projectId),
      model: getGroqModel(),
      source: cached.storyboard.source,
      cached: true,
      iterations: 0,
    });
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

  const files = await ProjectFile.find({ projectId })
    .select('path lineCount content -_id')
    .sort({ path: 1 })
    .lean();

  const result = await runAskStoryboardAgent({
    projectId,
    question: question.trim(),
    graph,
    files,
    ...(groqClient !== undefined ? { groqClient } : {}),
  });

  if (result.storyboard?.source === 'ai') {
    await StoryboardCache.findOneAndUpdate(
      { projectId, graphVersion, normalizedQuestion },
      {
        $set: {
          projectId,
          graphVersion,
          normalizedQuestion,
          question: question.trim(),
          kind: 'ask',
          storyboard: result.storyboard,
          toolTrace: result.toolTrace,
          usage: result.usage,
          createdAt: new Date(),
        },
      },
      { upsert: true }
    );
  }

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
