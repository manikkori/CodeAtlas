import { INTERVIEW_CATEGORIES, validateInterviewSubmission } from './interviewSchema.js';
import { scoreNodesBM25 } from './retrieval.js';
import { validateStoryboardSubmission } from './storyboardSchema.js';

const MAX_READ_CODE_LINES = 120;

const RETRIEVAL_TOOLS = [
  {
    type: 'function',
    function: {
      name: 'search_nodes',
      description:
        'Search analyzed graph nodes by keyword (component names, routes, files, models, controllers).',
      parameters: {
        type: 'object',
        properties: {
          query: {
            type: 'string',
            description: 'Search keywords, e.g. "login authController" or "/api/tasks"',
          },
        },
        required: ['query'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'get_node',
      description: 'Fetch full metadata for a single node by its exact nodeId.',
      parameters: {
        type: 'object',
        properties: {
          id: {
            type: 'string',
            description: 'Exact nodeId from the graph, e.g. "route:server/src/routes/authRoutes.js:POST_/api/auth/login_7"',
          },
        },
        required: ['id'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'get_neighbors',
      description:
        'Fetch incoming and outgoing graph edges and connected nodes for a nodeId.',
      parameters: {
        type: 'object',
        properties: {
          id: {
            type: 'string',
            description: 'Exact nodeId to expand.',
          },
          edgeTypes: {
            type: 'array',
            items: { type: 'string' },
            description:
              'Optional filter of edge types: imports, renders, calls_api, mounted_at, handled_by, applies_middleware, uses_model, queries.',
          },
        },
        required: ['id'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'read_code',
      description:
        'Read source code lines from a file in the project (capped at 120 lines per call).',
      parameters: {
        type: 'object',
        properties: {
          file: {
            type: 'string',
            description: 'Exact relative project file path.',
          },
          startLine: {
            type: 'integer',
            description: '1-based start line number.',
          },
          endLine: {
            type: 'integer',
            description: '1-based inclusive end line number (max 120 lines from startLine).',
          },
        },
        required: ['file', 'startLine'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'list_flows',
      description:
        'List all deterministic request/response flows discovered during static analysis.',
      parameters: {
        type: 'object',
        properties: {},
      },
    },
  },
];

export const STORYBOARD_TOOLS = [
  ...RETRIEVAL_TOOLS,
  {
    type: 'function',
    function: {
      name: 'submit_storyboard',
      description:
        'TERMINAL TOOL: Submit the final grounded walkthrough storyboard. Every nodeId, file, and line range MUST exist in the analyzed project.',
      parameters: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          summary: { type: 'string' },
          steps: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                nodeId: { type: 'string' },
                direction: { type: 'string', enum: ['request', 'response'] },
                title: { type: 'string' },
                narration: { type: 'string' },
                file: { type: 'string' },
                startLine: { type: 'integer' },
                endLine: { type: 'integer' },
              },
              required: [
                'nodeId',
                'direction',
                'title',
                'narration',
                'file',
                'startLine',
                'endLine',
              ],
            },
          },
        },
        required: ['title', 'summary', 'steps'],
      },
    },
  },
];

export const INTERVIEW_TOOLS = [
  ...RETRIEVAL_TOOLS,
  {
    type: 'function',
    function: {
      name: 'submit_questions',
      description:
        'TERMINAL TOOL: Submit the 60-second project pitch and 10 grounded technical interview questions with verified codeRefs.',
      parameters: {
        type: 'object',
        properties: {
          pitch60s: { type: 'string' },
          questions: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                id: { type: 'string' },
                category: { type: 'string', enum: INTERVIEW_CATEGORIES },
                difficulty: { type: 'string', enum: ['easy', 'medium', 'hard'] },
                question: { type: 'string' },
                answerHint: { type: 'string' },
                codeRefs: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      nodeId: { type: 'string' },
                      file: { type: 'string' },
                      startLine: { type: 'integer' },
                      endLine: { type: 'integer' },
                    },
                    required: ['nodeId', 'file', 'startLine', 'endLine'],
                  },
                },
              },
              required: ['category', 'difficulty', 'question', 'answerHint', 'codeRefs'],
            },
          },
        },
        required: ['pitch60s', 'questions'],
      },
    },
  },
];

function summarizeToolAction(toolName, args) {
  switch (toolName) {
    case 'search_nodes':
      return `Searching graph for "${args?.query || ''}"`;
    case 'get_node':
      return `Inspecting node ${args?.id || ''}`;
    case 'get_neighbors':
      return `Traversing neighbors of ${args?.id || ''}`;
    case 'read_code': {
      const base = String(args?.file || '').split('/').pop() || args?.file || 'file';
      return `Reading ${base}`;
    }
    case 'list_flows':
      return 'Listing deterministic flows';
    case 'submit_storyboard':
      return 'Validating storyboard';
    case 'submit_questions':
      return 'Validating interview questions';
    default:
      return `Running ${toolName}`;
  }
}

/**
 * Creates stateful tool execution handlers grounded in the project's graph and files.
 */
export function createStoryboardToolExecutor({ graph, nodeMap, fileMap }) {
  const nodes = graph?.nodes || [];
  const edges = graph?.edges || [];
  const flows = graph?.flows || [];

  function runTool(toolName, rawArgs) {
    const args = rawArgs && typeof rawArgs === 'object' ? rawArgs : {};
    const statusLabel = summarizeToolAction(toolName, args);

    if (toolName === 'search_nodes') {
      const query = String(args.query || '').trim();
      const hits = scoreNodesBM25(query, nodes)
        .filter((h) => h.score > 0 || !query)
        .slice(0, 12)
        .map(({ node, score }) => ({
          id: node.id,
          type: node.type,
          label: node.label,
          file: node.file,
          startLine: node.startLine,
          endLine: node.endLine,
          score: Number(score.toFixed(2)),
        }));
      return { statusLabel, result: { ok: true, matches: hits } };
    }

    if (toolName === 'get_node') {
      const node = nodeMap.get(String(args.id || ''));
      if (!node) {
        return {
          statusLabel,
          result: { ok: false, error: `Node "${args.id}" not found.` },
        };
      }
      return { statusLabel, result: { ok: true, node } };
    }

    if (toolName === 'get_neighbors') {
      const id = String(args.id || '');
      if (!nodeMap.has(id)) {
        return {
          statusLabel,
          result: { ok: false, error: `Node "${id}" not found.` },
        };
      }
      const allowedTypes =
        Array.isArray(args.edgeTypes) && args.edgeTypes.length > 0
          ? new Set(args.edgeTypes)
          : null;

      const incoming = [];
      const outgoing = [];

      for (const edge of edges) {
        if (allowedTypes && !allowedTypes.has(edge.type)) continue;
        if (edge.to === id && nodeMap.has(edge.from)) {
          const n = nodeMap.get(edge.from);
          incoming.push({
            edgeId: edge.id,
            edgeType: edge.type,
            node: {
              id: n.id,
              type: n.type,
              label: n.label,
              file: n.file,
              startLine: n.startLine,
              endLine: n.endLine,
            },
          });
        }
        if (edge.from === id && nodeMap.has(edge.to)) {
          const n = nodeMap.get(edge.to);
          outgoing.push({
            edgeId: edge.id,
            edgeType: edge.type,
            node: {
              id: n.id,
              type: n.type,
              label: n.label,
              file: n.file,
              startLine: n.startLine,
              endLine: n.endLine,
            },
          });
        }
      }

      return {
        statusLabel,
        result: {
          ok: true,
          incoming: incoming.slice(0, 20),
          outgoing: outgoing.slice(0, 20),
        },
      };
    }

    if (toolName === 'read_code') {
      const filePath = String(args.file || '').trim();
      const fileDoc = fileMap.get(filePath);
      if (!fileDoc) {
        return {
          statusLabel,
          result: { ok: false, error: `File "${filePath}" not found in project.` },
        };
      }

      const lines = String(fileDoc.content || '').split(/\r\n|\r|\n/);
      const totalLines = lines.length;
      const start = Math.max(1, Math.min(Number(args.startLine) || 1, totalLines));
      const requestedEnd = Number(args.endLine) || start + MAX_READ_CODE_LINES - 1;
      const end = Math.max(
        start,
        Math.min(totalLines, requestedEnd, start + MAX_READ_CODE_LINES - 1)
      );

      const snippet = lines
        .slice(start - 1, end)
        .map((line, idx) => `${start + idx}: ${line}`)
        .join('\n');

      return {
        statusLabel,
        result: {
          ok: true,
          file: filePath,
          startLine: start,
          endLine: end,
          totalLines,
          code: snippet,
        },
      };
    }

    if (toolName === 'list_flows') {
      const summaries = flows.map((f) => ({
        id: f.id,
        title: f.title,
        entryNodeId: f.entryNodeId,
        stepCount: f.steps?.length || 0,
        nodeIds: (f.steps || []).map((s) => s.nodeId),
      }));
      return { statusLabel, result: { ok: true, flows: summaries } };
    }

    if (toolName === 'submit_storyboard') {
      const validation = validateStoryboardSubmission(args, { nodeMap, fileMap });
      return {
        statusLabel,
        isTerminal: true,
        validation,
        result: validation.ok
          ? { ok: true }
          : { ok: false, errors: validation.errors },
      };
    }

    if (toolName === 'submit_questions') {
      const interviewValidation = validateInterviewSubmission(args, { nodeMap, fileMap });
      return {
        statusLabel,
        isTerminal: true,
        interviewValidation,
        result: interviewValidation.ok
          ? { ok: true }
          : { ok: false, errors: interviewValidation.errors },
      };
    }

    return {
      statusLabel,
      result: { ok: false, error: `Unknown tool "${toolName}".` },
    };
  }

  return { runTool };
}
