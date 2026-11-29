import { buildFlows } from './buildFlows.js';
import { extractApiCalls } from './extractApiCalls.js';
import { extractExpress } from './extractExpress.js';
import { extractImports } from './extractImports.js';
import { extractMongoose } from './extractMongoose.js';
import { extractReact } from './extractReact.js';
import { parseProjectFiles } from './parser.js';

/**
 * Runs the full static analysis pipeline over an array of ProjectFile objects.
 * Never executes uploaded code.
 */
export function analyzeProjectFiles(files = []) {
  const startedAt = Date.now();
  const allFilePaths = files.map((f) => f.path);

  const { parsedFiles, warnings } = parseProjectFiles(files);

  const importsResult = extractImports(parsedFiles, allFilePaths);
  const expressResult = extractExpress(parsedFiles, importsResult.symbolTable);
  const mongooseResult = extractMongoose(
    parsedFiles,
    importsResult.symbolTable,
    expressResult.nodes
  );
  const reactResult = extractReact(parsedFiles, importsResult.symbolTable);
  const routeNodes = expressResult.nodes.filter((n) => n.type === 'route');
  const apiResult = extractApiCalls(
    parsedFiles,
    importsResult.symbolTable,
    reactResult.nodes,
    routeNodes
  );

  const nodesMap = new Map();
  for (const list of [
    importsResult.nodes,
    expressResult.nodes,
    mongooseResult.nodes,
    reactResult.nodes,
    apiResult.nodes,
  ]) {
    for (const node of list) {
      if (!nodesMap.has(node.id)) {
        nodesMap.set(node.id, node);
      }
    }
  }

  const edgesMap = new Map();
  for (const list of [
    importsResult.edges,
    expressResult.edges,
    mongooseResult.edges,
    reactResult.edges,
    apiResult.edges,
  ]) {
    for (const edge of list) {
      if (!edgesMap.has(edge.id)) {
        edgesMap.set(edge.id, edge);
      }
    }
  }

  const nodes = Array.from(nodesMap.values());
  const edges = Array.from(edgesMap.values());
  const flows = buildFlows({ nodes, edges });

  const countByType = (type) => nodes.filter((n) => n.type === type).length;

  const stats = {
    filesAnalyzed: parsedFiles.length,
    totalFiles: files.length,
    components: countByType('component') + countByType('page'),
    pages: countByType('page'),
    apiCalls: countByType('api_call'),
    routes: countByType('route'),
    middlewares: countByType('middleware'),
    controllers: countByType('controller'),
    models: countByType('model'),
    collections: countByType('collection'),
    flows: flows.length,
    warnings: warnings.length,
    durationMs: Date.now() - startedAt,
  };

  return {
    nodes,
    edges,
    flows,
    stats,
    warnings,
  };
}
