import {
  callGroqWithBackoff,
  createGroqClient,
  getGroqModel,
} from '../ai/groqClient.js';
import { Graph } from '../models/Graph.js';
import { Project } from '../models/Project.js';
import { runProjectAnalysis } from './analysisService.js';

const AUTH_MIDDLEWARE_RE =
  /auth|protect|verify|requireauth|isauthenticated|jwt|token|guard|session/i;
const MUTATION_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

function escapeMdCell(value) {
  return String(value ?? '')
    .replace(/\|/g, '\\|')
    .replace(/\r?\n/g, ' ')
    .trim();
}

function sanitizeMermaidId(name) {
  const cleaned = String(name || 'Entity')
    .replace(/[^A-Za-z0-9_]/g, '_')
    .replace(/^_+/, '');
  if (!cleaned) return 'Entity';
  return /^[A-Za-z]/.test(cleaned) ? cleaned : `M_${cleaned}`;
}

function sanitizeMermaidType(rawType) {
  let typeStr = String(rawType || 'Mixed').trim();
  typeStr = typeStr.replace(/mongoose\.Schema\.Types\./gi, '');
  typeStr = typeStr.replace(/Schema\.Types\./gi, '');
  if (typeStr.startsWith('[') && typeStr.endsWith(']')) {
    typeStr = `${typeStr.slice(1, -1)}_Array`;
  }
  const cleaned = typeStr
    .replace(/[<>\[\]{}():,.\s]+/g, '_')
    .replace(/[^A-Za-z0-9_-]/g, '')
    .replace(/^_+|_+$/g, '');
  return cleaned || 'Mixed';
}

function sanitizeMermaidAttrName(name) {
  const cleaned = String(name || 'field')
    .replace(/[^A-Za-z0-9_]/g, '_')
    .replace(/^_+|_+$/g, '');
  return cleaned || 'field';
}

/**
 * Extracts API endpoint summaries from a project graph for documentation & verification.
 */
export function summarizeEndpointsFromGraph(graph) {
  const nodes = graph?.nodes || [];
  const edges = graph?.edges || [];
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));

  const outgoing = new Map();
  const incoming = new Map();
  for (const edge of edges) {
    if (!outgoing.has(edge.from)) outgoing.set(edge.from, []);
    outgoing.get(edge.from).push(edge);
    if (!incoming.has(edge.to)) incoming.set(edge.to, []);
    incoming.get(edge.to).push(edge);
  }

  const routes = nodes.filter((n) => n.type === 'route');
  const endpoints = [];

  for (const route of routes) {
    const method = String(route.meta?.method || 'GET').toUpperCase();
    const path = route.meta?.path || route.label || '/';

    const mwEdges = (outgoing.get(route.id) || [])
      .filter((e) => e.type === 'applies_middleware')
      .sort((a, b) => (a.meta?.order ?? 0) - (b.meta?.order ?? 0));

    const middlewares = mwEdges
      .map((e) => nodeMap.get(e.to)?.label)
      .filter(Boolean);

    const isProtected = middlewares.some((name) => AUTH_MIDDLEWARE_RE.test(name));
    const isUnprotectedMutation = MUTATION_METHODS.has(method) && !isProtected;

    const ctrlEdge = (outgoing.get(route.id) || []).find(
      (e) => e.type === 'handled_by'
    );
    const controller = ctrlEdge ? nodeMap.get(ctrlEdge.to)?.label || '' : '';

    const callersSet = new Set();
    const apiEdges = (incoming.get(route.id) || []).filter(
      (e) => e.type === 'calls_api'
    );
    for (const apiEdge of apiEdges) {
      const apiNode = nodeMap.get(apiEdge.from);
      if (!apiNode) continue;
      for (const trig of incoming.get(apiNode.id) || []) {
        if (trig.type === 'calls_api') {
          const caller = nodeMap.get(trig.from);
          if (caller?.label) callersSet.add(caller.label);
        }
      }
    }

    endpoints.push({
      method,
      path,
      isProtected,
      isUnprotectedMutation,
      middlewares,
      controller,
      callers: Array.from(callersSet),
      source: `${route.file}:${route.startLine}`,
    });
  }

  endpoints.sort(
    (a, b) => a.path.localeCompare(b.path) || a.method.localeCompare(b.method)
  );
  return endpoints;
}

/**
 * Generates GitHub-compatible Mermaid ER diagram text from Mongoose models and refs.
 */
export function buildMermaidErDiagram(graph) {
  const nodes = graph?.nodes || [];
  const models = nodes
    .filter((n) => n.type === 'model')
    .sort((a, b) => a.label.localeCompare(b.label));

  if (models.length === 0) {
    return '';
  }

  const modelNameLookup = new Map();
  for (const m of models) {
    modelNameLookup.set(m.label, m.label);
    if (m.meta?.modelName) {
      modelNameLookup.set(m.meta.modelName, m.label);
    }
  }

  const lines = ['erDiagram'];

  for (const model of models) {
    const entityId = sanitizeMermaidId(model.label);
    const fields = model.meta?.fields || [];
    if (fields.length === 0) {
      lines.push(`    ${entityId}`);
      continue;
    }

    lines.push(`    ${entityId} {`);
    for (const field of fields) {
      const attrType = sanitizeMermaidType(field.type);
      const attrName = sanitizeMermaidAttrName(field.name);
      const keyTag = field.ref ? ' FK' : field.unique ? ' UK' : '';
      lines.push(`        ${attrType} ${attrName}${keyTag}`);
    }
    lines.push('    }');
  }

  const seenRefs = new Set();
  for (const model of models) {
    const fromId = sanitizeMermaidId(model.label);
    for (const ref of model.meta?.refs || []) {
      const resolvedTarget = modelNameLookup.get(ref.targetModel) || ref.targetModel;
      if (!resolvedTarget) continue;
      const toId = sanitizeMermaidId(resolvedTarget);
      const relLabel = String(ref.field || 'ref').replace(/"/g, "'");
      const key = `${fromId}->${toId}:${relLabel}`;
      if (seenRefs.has(key)) continue;
      seenRefs.add(key);
      lines.push(`    ${fromId} }o--|| ${toId} : "${relLabel}"`);
    }
  }

  return lines.join('\n');
}

function buildDeterministicSummary({ project, graph, endpoints }) {
  const stats = graph?.stats || {};
  const modelNames = (graph?.nodes || [])
    .filter((n) => n.type === 'model')
    .map((n) => n.label);
  const protectedCount = endpoints.filter((e) => e.isProtected).length;

  const modelPart =
    modelNames.length > 0
      ? `Core data models include ${modelNames.join(', ')}.`
      : 'No Mongoose schemas were detected in the analyzed files.';

  return `${project?.name || 'This project'} contains ${stats.totalFiles ?? 0} files across ${
    stats.components ?? 0
  } UI components/pages, ${endpoints.length} API routes (${protectedCount} protected), ${
    stats.controllers ?? 0
  } controllers, and ${stats.flows ?? 0} traced request/response flows. ${modelPart}`;
}

async function generateOptionalGroqSummary({ project, graph, endpoints, groqClient }) {
  const client = groqClient !== undefined ? groqClient : createGroqClient();
  if (!client) {
    return { summary: buildDeterministicSummary({ project, graph, endpoints }), aiUsed: false };
  }

  const models = (graph?.nodes || [])
    .filter((n) => n.type === 'model')
    .map((m) => ({
      name: m.label,
      fields: (m.meta?.fields || []).map((f) => f.name),
      refs: m.meta?.refs || [],
    }));

  const flows = (graph?.flows || []).slice(0, 12).map((f) => f.title);

  try {
    const completion = await callGroqWithBackoff({
      client,
      maxRetries: 1,
      params: {
        model: getGroqModel(),
        messages: [
          {
            role: 'system',
            content:
              'Write a clear 1-2 paragraph Markdown architectural overview strictly from the provided verified metadata. Never invent files, routes, libraries, or features not present in the input.',
          },
          {
            role: 'user',
            content: JSON.stringify({
              projectName: project?.name,
              sourceType: project?.sourceType,
              stats: graph?.stats || {},
              endpoints: endpoints.slice(0, 25).map((e) => ({
                method: e.method,
                path: e.path,
                protected: e.isProtected,
                callers: e.callers,
              })),
              models,
              flows,
            }),
          },
        ],
      },
    });

    const content = completion?.choices?.[0]?.message?.content?.trim();
    if (content) {
      return { summary: content, aiUsed: true };
    }
  } catch (err) {
    console.warn('[export:architecture] Groq summary fallback:', err?.message || err);
  }

  return { summary: buildDeterministicSummary({ project, graph, endpoints }), aiUsed: false };
}

/**
 * Renders complete GitHub-flavored ARCHITECTURE.md from a project and its static analysis graph.
 */
export function buildArchitectureMarkdown({ project, graph, summaryText }) {
  const endpoints = summarizeEndpointsFromGraph(graph);
  const stats = graph?.stats || {};
  const flows = graph?.flows || [];
  const nodeMap = new Map((graph?.nodes || []).map((n) => [n.id, n]));
  const mermaidEr = buildMermaidErDiagram(graph);
  const summary = summaryText || buildDeterministicSummary({ project, graph, endpoints });
  const analyzedAt = graph?.analyzedAt
    ? new Date(graph.analyzedAt).toISOString()
    : new Date().toISOString();

  const sections = [];

  sections.push(`# ${escapeMdCell(project?.name || 'Project')} — Architecture Overview`);
  sections.push(
    `> Generated by CodeAtlas | Source: \`${project?.sourceType || 'repo'}\` | Graph v${
      graph?.version || 1
    } | Analyzed: \`${analyzedAt}\``
  );
  sections.push('## Summary\n\n' + summary);

  // Statistics table
  sections.push(
    [
      '## Statistics',
      '',
      '| Metric | Count |',
      '| --- | ---: |',
      `| Total files | ${stats.totalFiles ?? 0} |`,
      `| Files analyzed (JS/TS) | ${stats.filesAnalyzed ?? 0} |`,
      `| Pages | ${stats.pages ?? 0} |`,
      `| Components (incl. pages) | ${stats.components ?? 0} |`,
      `| Frontend API calls | ${stats.apiCalls ?? 0} |`,
      `| Backend routes | ${stats.routes ?? 0} |`,
      `| Middleware | ${stats.middlewares ?? 0} |`,
      `| Controllers | ${stats.controllers ?? 0} |`,
      `| Mongoose models | ${stats.models ?? 0} |`,
      `| End-to-end flows | ${stats.flows ?? 0} |`,
    ].join('\n')
  );

  // ER diagram as Mermaid text
  if (mermaidEr) {
    sections.push(['## Data Model (ER Diagram)', '', '```mermaid', mermaidEr, '```'].join('\n'));
  } else {
    sections.push('## Data Model (ER Diagram)\n\n_No Mongoose schemas were detected in this codebase._');
  }

  // API endpoints Markdown table
  if (endpoints.length > 0) {
    const rows = endpoints.map((ep) => {
      const authLabel = ep.isProtected
        ? 'Protected'
        : ep.isUnprotectedMutation
          ? 'Unprotected mutation'
          : 'Public';
      const mwLabel = ep.middlewares.length ? ep.middlewares.join(', ') : '-';
      const callerLabel = ep.callers.length ? ep.callers.join(', ') : '-';
      const handlerLabel = ep.controller || '-';
      return `| \`${escapeMdCell(ep.method)}\` | \`${escapeMdCell(ep.path)}\` | ${authLabel} | ${escapeMdCell(
        mwLabel
      )} | \`${escapeMdCell(handlerLabel)}\` | ${escapeMdCell(callerLabel)} | \`${escapeMdCell(ep.source)}\` |`;
    });

    sections.push(
      [
        '## API Endpoints',
        '',
        '| Method | Path | Auth | Middleware | Handler | Frontend Callers | Source |',
        '| --- | --- | --- | --- | --- | --- | --- |',
        ...rows,
      ].join('\n')
    );
  } else {
    sections.push('## API Endpoints\n\n_No Express route definitions were detected._');
  }

  // Execution flows
  if (flows.length > 0) {
    const flowBlocks = flows.map((flow, idx) => {
      const stepLines = (flow.steps || []).map((step, sIdx) => {
        const node = nodeMap.get(step.nodeId);
        const dir = step.direction === 'response' ? 'RESPONSE' : 'REQUEST';
        const label = node ? `${node.type}:${node.label}` : step.nodeId;
        const loc = node ? ` (\`${node.file}:${node.startLine}\`)` : '';
        return `${sIdx + 1}. **[${dir}]** \`${label}\`${loc}`;
      });
      return [`### ${idx + 1}. ${escapeMdCell(flow.title)}`, '', ...stepLines].join('\n');
    });

    sections.push(['## Request & Response Flows', '', ...flowBlocks].join('\n\n'));
  } else {
    sections.push('## Request & Response Flows\n\n_No end-to-end matched flows were generated._');
  }

  if (Array.isArray(graph?.warnings) && graph.warnings.length > 0) {
    const warnLines = graph.warnings
      .slice(0, 20)
      .map((w) => `- \`${escapeMdCell(w.file || 'unknown')}\`: ${escapeMdCell(w.message || '')}`);
    sections.push(['## Analysis Warnings', '', ...warnLines].join('\n'));
  }

  return `${sections.join('\n\n')}\n`;
}

/**
 * Generates downloadable ARCHITECTURE.md for a project, optionally with a Groq-written summary.
 */
export async function exportArchitectureMarkdown(
  projectId,
  { includeAiSummary = false, groqClient } = {}
) {
  const project = await Project.findById(projectId).lean();
  let graph = await Graph.findOne({ projectId }).lean();
  if (!graph) {
    const analyzed = await runProjectAnalysis(projectId);
    graph = analyzed.graph;
  }

  const endpoints = summarizeEndpointsFromGraph(graph);

  let summaryText = buildDeterministicSummary({ project, graph, endpoints });
  let aiSummaryIncluded = false;

  if (includeAiSummary) {
    const aiRes = await generateOptionalGroqSummary({
      project,
      graph,
      endpoints,
      groqClient,
    });
    summaryText = aiRes.summary;
    aiSummaryIncluded = aiRes.aiUsed;
  }

  const markdown = buildArchitectureMarkdown({ project, graph, summaryText });
  return {
    markdown,
    filename: 'ARCHITECTURE.md',
    aiSummaryIncluded,
  };
}
