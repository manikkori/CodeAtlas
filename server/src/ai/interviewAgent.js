import { createStoryboardToolExecutor, INTERVIEW_TOOLS } from './agentTools.js';
import {
  callGroqWithBackoff,
  createGroqClient,
  getGroqModel,
} from './groqClient.js';
import { buildFallbackInterview } from './interviewFallback.js';
import { retrieveGraphContext } from './retrieval.js';

const MAX_ITERATIONS = 8;
const MAX_PLAINTEXT_NUDGES = 2;
const MAX_REPAIR_ROUNDS = 2;

const INTERVIEW_SYSTEM_PROMPT = `You are a senior full-stack technical interviewer preparing code-grounded interview practice for CodeAtlas.
Analyze the provided project graph and tools (search_nodes, get_node, get_neighbors, read_code, list_flows) and produce:
1. "pitch60s": a clear, accurate "Explain this project in 60 seconds" script (~120-160 words) grounded strictly in real modules, endpoints, auth middleware, and Mongoose models.
2. "questions": 10 interview questions balanced across categories ("auth", "security", "data_modeling", "error_handling", "scalability"), with realistic difficulty ("easy", "medium", "hard"), concrete answerHint, and verified codeRefs.

STRICT RULES:
- Use read_code and graph tools to verify exact line numbers before citing any file or symbol.
- NEVER invent a nodeId, file path, or line range. Every codeRef MUST reference an existing graph nodeId, project file, and valid 1-based startLine..endLine bounds.
- Finish by calling the submit_questions terminal tool.`;

function safeJsonParse(raw) {
  if (raw && typeof raw === 'object') return { ok: true, value: raw };
  try {
    return { ok: true, value: JSON.parse(String(raw || '{}')) };
  } catch (err) {
    return { ok: false, error: err?.message || 'Malformed JSON arguments' };
  }
}

/**
 * Runs the Groq tool-calling loop with validation + repair rounds to generate Interview prep questions.
 */
export async function runInterviewAgent({
  projectId,
  projectName = 'Project',
  graph,
  files,
  groqClient = createGroqClient(),
  model = getGroqModel(),
}) {
  const nodeMap = new Map((graph?.nodes || []).map((n) => [n.id, n]));
  const fileMap = new Map((files || []).map((f) => [f.path, f]));

  if (!groqClient) {
    const fallback = buildFallbackInterview({ projectName, graph, fileMap });
    return {
      interview: fallback,
      toolTrace: [],
      iterations: 0,
      repairRounds: 0,
      usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
    };
  }

  const retrieval = retrieveGraphContext(
    'auth login register jwt middleware security validation mongoose schema ref model error handling controller pagination index scalability',
    graph
  );

  const { runTool } = createStoryboardToolExecutor({ graph, nodeMap, fileMap });

  const messages = [
    { role: 'system', content: INTERVIEW_SYSTEM_PROMPT },
    {
      role: 'user',
      content: JSON.stringify({
        projectName,
        goal: 'Generate pitch60s + 10 verified interview questions across auth, security, data_modeling, error_handling, scalability.',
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
        tools: INTERVIEW_TOOLS,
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
    if (!message) break;

    const toolCalls = Array.isArray(message.tool_calls) ? message.tool_calls : [];

    if (toolCalls.length === 0) {
      if (plainTextNudges >= MAX_PLAINTEXT_NUDGES) break;
      plainTextNudges += 1;
      messages.push({ role: 'assistant', content: message.content || '' });
      messages.push({
        role: 'user',
        content:
          'Call submit_questions now with pitch60s and verified questions + codeRefs from the graph and read_code.',
      });
      continue;
    }

    messages.push({
      role: 'assistant',
      content: message.content || null,
      tool_calls: toolCalls,
    });

    let acceptedInterview = null;
    let fatalAbort = false;

    for (const toolCall of toolCalls) {
      const toolName = toolCall?.function?.name || '';
      const parsedArgs = safeJsonParse(toolCall?.function?.arguments);

      if (!parsedArgs.ok) {
        if (toolName === 'submit_questions') {
          repairRounds += 1;
          toolTrace.push({
            tool: toolName,
            label: 'Repairing interview JSON',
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

      if (execution.isTerminal && execution.interviewValidation) {
        if (execution.interviewValidation.ok) {
          acceptedInterview = {
            ...execution.interviewValidation.interview,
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

    if (acceptedInterview) {
      console.info('[ai:interview]', {
        projectId: String(projectId),
        model,
        source: 'ai',
        iterations,
        repairRounds,
        ...usage,
      });
      return {
        interview: acceptedInterview,
        toolTrace,
        iterations,
        repairRounds,
        usage,
      };
    }

    if (fatalAbort) break;
  }

  const fallback = buildFallbackInterview({ projectName, graph, fileMap });
  console.info('[ai:interview]', {
    projectId: String(projectId),
    model,
    source: 'fallback',
    iterations,
    repairRounds,
    ...usage,
  });

  return {
    interview: fallback,
    toolTrace,
    iterations,
    repairRounds,
    usage,
  };
}
