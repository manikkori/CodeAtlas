import { analyzeProjectFiles } from '../analysis/analyzeProject.js';
import { Graph } from '../models/Graph.js';
import { Project } from '../models/Project.js';
import { ProjectFile } from '../models/ProjectFile.js';
import { AppError } from '../utils/AppError.js';

/**
 * Executes static analysis on a stored project and persists its Graph document.
 */
export async function runProjectAnalysis(projectId) {
  await Project.updateOne({ _id: projectId }, { $set: { status: 'analyzing' } });

  try {
    const files = await ProjectFile.find({ projectId })
      .select('path language size lineCount content -_id')
      .sort({ path: 1 })
      .lean();

    const result = analyzeProjectFiles(files);

    const graph = await Graph.findOneAndUpdate(
      { projectId },
      {
        $set: {
          projectId,
          nodes: result.nodes,
          edges: result.edges,
          flows: result.flows,
          stats: result.stats,
          warnings: result.warnings,
          analyzedAt: new Date(),
        },
        $inc: { version: 1 },
      },
      {
        upsert: true,
        returnDocument: 'after',
      }
    ).lean();

    const updatedProject = await Project.findByIdAndUpdate(
      projectId,
      { $set: { status: 'ready' } },
      { returnDocument: 'after' }
    ).lean();

    return { project: updatedProject, graph };
  } catch (err) {
    await Project.updateOne({ _id: projectId }, { $set: { status: 'failed' } }).catch(
      () => {}
    );
    throw err;
  }
}

/**
 * Fetches the stored Graph document for a project.
 */
export async function getProjectGraph(projectId) {
  const graph = await Graph.findOne({ projectId }).lean();
  if (!graph) {
    throw new AppError(
      404,
      'GRAPH_NOT_FOUND',
      'Analysis graph has not been generated for this project yet.'
    );
  }
  return graph;
}
