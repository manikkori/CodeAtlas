import { createStoryboardToolExecutor, STORYBOARD_TOOLS } from './agentTools.js';
import { buildFallbackStoryboard } from './fallbackStoryboard.js';
import {
  callGroqWithBackoff,
  createGroqClient,
  getGroqModel,
} from './groqClient.js';
import { retrieveGraphContext } from './retrieval.js';

const MAX_ITERATIONS = 8;
const MAX_PLAINTEXT_NUDGES = 2;
const MAX_REPAIR_ROUNDS = 2;

const SYSTEM_PROMPT = `You are CodeAtlas's static architecture explainer.
Answer the user's question ONLY using facts from the provided project graph context and tools (search_nodes, get_node, get_neighbors, read_code, list_flows).
NEVER invent or guess a nodeId, file path, or line range. Every step you submit MUST reference an exact nodeId from the graph, an exact file path from the project, and valid 1-based startLine..endLine bounds inside that file.
Read the relevant source code lines with read_code before writing step narrations so your explanation cites real handlers, models, validations, and components.
Order steps cleanly through the architecture (request steps first, followed by response steps where appropriate).
Finish by calling submit_storyboard with your final title, summary, and verified steps.`;

function safeJsonParse(raw) {
  if (raw && typeof raw === 'object') return { ok: true, value: raw };
  try {
    return { ok: true, value: JSON.parse(String(raw || '{}')) };
  } catch (err) {
    return { ok: false, error: err?.message || 'Malformed JSON arguments' };
  }
}

/**
 * Runs the single tool-calling Groq agent loop with repair rounds and deterministic fallback.
 */
export async function runAskStoryboardAgent({
  projectId,
  question,
  graph,
  files,
  groqClient = createGroqClient(),
  model = getGroqModel(),
}) {
  const nodeMap = new Map((graph?.nodes || []).map((n) => [n.id, n]));
  const fileMap = new Map((files || []).map((f) => [f.path, f]));

  const retrieval = retrieveGraphContext(question, graph);

  // If GROQ_API_KEY is not configured, return verified deterministic fallback cleanly
  if (!groqClient) {
    const fallback = buildFallbackStoryboard({
      question,
      graph,
      fileMap,
      retrieval,
    });
    return {
      storyboard: fallback,
      toolTrace: [],
      iterations: 0,
      repairRounds: 0,
      usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
    };
  }

  const { runTool } = createStoryboardToolExecutor({ graph, nodeMap, fileMap });

  const messages = [
    { role: 'system', content: SYSTEM_PROMPT },
    {
      role: 'user',
      content: JSON.stringify({
        question,
        contextTokenBudget: retrieval.estimatedTokens,
        graphContext: retrieval.contextPayload,
      }),
    },
  ];

  const toolTrace = [];
  const usage = { promptTokens: 0, completionTokens: 0, totalTokens: 0 };
  let iterations = 0;
  let plainTextNudges = 0;
  let repairRounds = 0;

  while (iterations < MAX_ITERATIONS) {
    iterations += 1;

    const completion = await callGroqWithBackoff({
      client: groqClient,
      params: {
        model,
        messages,
        tools: STORYBOARD_TOOLS,
        tool_choice: 'auto',
        reasoning_effort: 'medium',
      },
    });

    if (completion?.usage) {
      usage.promptTokens += Number(completion.usage.prompt_tokens) || 0;
      usage.completionTokens += Number(completion.usage.completion_tokens) || 0;
      usage.totalTokens += Number(completion.usage.total_tokens) || 0;
    }

    const message = completion?.choices?.[0]?.message;
    if (!message) {
      break;
    }

    const toolCalls = Array.isArray(message.tool_calls) ? message.tool_calls : [];

    // Handle plain-text reply without tool call (max 2 corrective nudges)
    if (toolCalls.length === 0) {
      if (plainTextNudges >= MAX_PLAINTEXT_NUDGES) {
        break;
      }
      plainTextNudges += 1;
      messages.push({ role: 'assistant', content: message.content || '' });
      messages.push({
        role: 'user',
        content:
          'Call submit_storyboard now using only verified nodeId, file, and line ranges from the graph and read_code.',
      });
      continue;
    }

    messages.push({
      role: 'assistant',
      content: message.content || null,
      tool_calls: toolCalls,
    });

    let acceptedStoryboard = null;
    let fatalAbort = false;

    // Process tool calls sequentially (never assume parallel calls)
    for (const toolCall of toolCalls) {
      const toolName = toolCall?.function?.name || '';
      const parsedArgs = safeJsonParse(toolCall?.function?.arguments);

      if (!parsedArgs.ok) {
        if (toolName === 'submit_storyboard') {
          repairRounds += 1;
          toolTrace.push({
            tool: toolName,
            label: 'Repairing storyboard JSON',
            ok: false,
          });
          messages.push({
            role: 'tool',
            tool_call_id: toolCall.id,
            content: JSON.stringify({
              ok: false,
              errors: [`Invalid JSON arguments: ${parsedArgs.error}`],
            }),
          });
          if (repairRounds > MAX_REPAIR_ROUNDS) {
            fatalAbort = true;
            break;
          }
          continue;
        }

        toolTrace.push({ tool: toolName, label: `Invalid args for ${toolName}`, ok: false });
        messages.push({
          role: 'tool',
          tool_call_id: toolCall.id,
          content: JSON.stringify({
            ok: false,
            error: `Invalid JSON arguments: ${parsedArgs.error}`,
          }),
        });
        continue;
      }

      const execution = runTool(toolName, parsedArgs.value);
      toolTrace.push({
        tool: toolName,
        label: execution.statusLabel,
        ok: execution.result?.ok !== false,
      });

      messages.push({
        role: 'tool',
        tool_call_id: toolCall.id,
        content: JSON.stringify(execution.result),
      });

      if (execution.isTerminal) {
        if (execution.validation?.ok) {
          acceptedStoryboard = {
            ...execution.validation.storyboard,
            source: 'ai',
          };
          break;
        }
        repairRounds += 1;
        if (repairRounds > MAX_REPAIR_ROUNDS) {
          fatalAbort = true;
          break;
        }
      }
    }

    if (acceptedStoryboard) {
      console.info('[ai:ask]', {
        projectId: String(projectId),
        model,
        source: 'ai',
        iterations,
        repairRounds,
        ...usage,
      });
      return {
        storyboard: acceptedStoryboard,
        toolTrace,
        iterations,
        repairRounds,
        usage,
      };
    }

    if (fatalAbort) {
      break;
    }
  }

  // Deterministic fallback if loop ends without a valid storyboard
  const fallback = buildFallbackStoryboard({
    question,
    graph,
    fileMap,
    retrieval,
  });

  console.info('[ai:ask]', {
    projectId: String(projectId),
    model,
    source: 'fallback',
    iterations,
    repairRounds,
    ...usage,
  });

  return {
    storyboard: fallback,
    toolTrace,
    iterations,
    repairRounds,
    usage,
  };
}
