import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockGetAuth = vi.fn();

vi.mock('@clerk/express', () => ({
  clerkMiddleware: () => (req, res, next) => next(),
  getAuth: mockGetAuth,
}));

const { createApp } = await import('../src/app.js');
const { createStoryboardToolExecutor } = await import('../src/ai/agentTools.js');
const { runAskStoryboardAgent } = await import('../src/ai/askAgent.js');
const { callGroqWithBackoff } = await import('../src/ai/groqClient.js');
const { HARD_CONTEXT_TOKEN_BUDGET, retrieveGraphContext } = await import('../src/ai/retrieval.js');
const { validateStoryboardSubmission } = await import('../src/ai/storyboardSchema.js');
const { analyzeProjectFiles } = await import('../src/analysis/analyzeProject.js');
const { Graph } = await import('../src/models/Graph.js');
const { Project } = await import('../src/models/Project.js');
const { ProjectFile } = await import('../src/models/ProjectFile.js');
const { StoryboardCache } = await import('../src/models/StoryboardCache.js');
const { askProjectQuestion } = await import('../src/services/askService.js');
const { countLines, detectLanguage } = await import('../src/services/projectFilter.js');

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FIXTURE_ROOT = path.resolve(__dirname, '../fixtures/sample-mern');

async function loadSampleMern() {
  async function walk(dir, prefix = '') {
    const out = [];
    for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
      const abs = path.join(dir, entry.name);
      const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        out.push(...(await walk(abs, rel)));
      } else {
        const content = await fs.readFile(abs, 'utf8');
        out.push({
          path: rel,
          language: detectLanguage(rel),
          size: Buffer.byteLength(content, 'utf8'),
          lineCount: countLines(content),
          content,
        });
      }
    }
    return out;
  }

  const files = await walk(FIXTURE_ROOT);
  const graph = analyzeProjectFiles(files);
  const nodeMap = new Map(graph.nodes.map((n) => [n.id, n]));
  const fileMap = new Map(files.map((f) => [f.path, f]));
  return { files, graph, nodeMap, fileMap };
}

function assertAllReferencesValid(storyboard, { nodeMap, fileMap }) {
  expect(storyboard.steps.length).toBeGreaterThanOrEqual(1);
  for (const step of storyboard.steps) {
    expect(nodeMap.has(step.nodeId)).toBe(true);
    const fileDoc = fileMap.get(step.file);
    expect(fileDoc).toBeDefined();
    expect(step.startLine).toBeGreaterThanOrEqual(1);
    expect(step.endLine).toBeGreaterThanOrEqual(step.startLine);
    expect(step.endLine).toBeLessThanOrEqual(fileDoc.lineCount);
  }
}

describe('Phase 5 AI retrieval, tool execution, validation, repair, backoff, and fallback', () => {
  it('retrieves relevant nodes & flows inside hard ~6k token budget', async () => {
    const { graph } = await loadSampleMern();
    const res = retrieveGraphContext('how does login work with User model?', graph);

    expect(res.estimatedTokens).toBeLessThanOrEqual(HARD_CONTEXT_TOKEN_BUDGET);
    expect(res.candidateNodes.some((n) => n.label === 'login')).toBe(true);
    expect(res.candidateNodes.some((n) => n.label === 'User')).toBe(true);
    expect(res.candidateFlows[0]?.title).toBe('POST /api/auth/login');
  });

  it('caps read_code at 120 lines and validates storyboard references strictly', async () => {
    const longContent = Array.from({ length: 200 }, (_, i) => `const line${i + 1} = ${i + 1};`).join('\n');
    const files = [{ path: 'src/long.js', lineCount: 200, content: longContent }];
    const nodes = [
      {
        id: 'file:src/long.js:1',
        type: 'file',
        label: 'long.js',
        file: 'src/long.js',
        startLine: 1,
        endLine: 200,
        meta: {},
      },
    ];
    const nodeMap = new Map(nodes.map((n) => [n.id, n]));
    const fileMap = new Map(files.map((f) => [f.path, f]));
    const { runTool } = createStoryboardToolExecutor({
      graph: { nodes, edges: [], flows: [] },
      nodeMap,
      fileMap,
    });

    const readRes = runTool('read_code', {
      file: 'src/long.js',
      startLine: 10,
      endLine: 200,
    });
    expect(readRes.result.ok).toBe(true);
    expect(readRes.result.startLine).toBe(10);
    expect(readRes.result.endLine).toBe(129); // capped at 120 lines

    const invalid = validateStoryboardSubmission(
      {
        title: 'Bad',
        summary: 'Bad refs',
        steps: [
          {
            nodeId: 'missing:node',
            direction: 'request',
            title: 'Bad step',
            narration: 'Does not exist',
            file: 'src/missing.js',
            startLine: 1,
            endLine: 5,
          },
        ],
      },
      { nodeMap, fileMap }
    );
    expect(invalid.ok).toBe(false);
    expect(invalid.errors.length).toBeGreaterThanOrEqual(2);
  });

  it('executes tools sequentially and repairs a deliberately broken submit_storyboard output', async () => {
    const { files, graph, nodeMap, fileMap } = await loadSampleMern();
    const loginNode = graph.nodes.find((n) => n.label === 'login');
    const userNode = graph.nodes.find((n) => n.label === 'User');

    let turn = 0;
    const mockGroq = {
      chat: {
        completions: {
          create: vi.fn(async (params) => {
            // Confirm response_format is never mixed with tools and tool_choice is not "required"
            expect(params.response_format).toBeUndefined();
            expect(params.tool_choice).toBe('auto');
            expect(params.reasoning_effort).toBe('medium');

            turn += 1;
            if (turn === 1) {
              // Plain-text reply first -> tests corrective nudge
              return {
                usage: { prompt_tokens: 100, completion_tokens: 20, total_tokens: 120 },
                choices: [{ message: { role: 'assistant', content: 'Here is how login works...' } }],
              };
            }
            if (turn === 2) {
              // Call search_nodes and read_code sequentially
              return {
                usage: { prompt_tokens: 120, completion_tokens: 30, total_tokens: 150 },
                choices: [
                  {
                    message: {
                      role: 'assistant',
                      content: null,
                      tool_calls: [
                        {
                          id: 'tc_1',
                          type: 'function',
                          function: { name: 'search_nodes', arguments: '{"query":"login"}' },
                        },
                        {
                          id: 'tc_2',
                          type: 'function',
                          function: {
                            name: 'read_code',
                            arguments: JSON.stringify({
                              file: loginNode.file,
                              startLine: loginNode.startLine,
                              endLine: loginNode.endLine,
                            }),
                          },
                        },
                      ],
                    },
                  },
                ],
              };
            }
            if (turn === 3) {
              // Deliberately broken submit_storyboard (invalid nodeId + line out of bounds)
              return {
                usage: { prompt_tokens: 150, completion_tokens: 50, total_tokens: 200 },
                choices: [
                  {
                    message: {
                      role: 'assistant',
                      content: null,
                      tool_calls: [
                        {
                          id: 'tc_bad',
                          type: 'function',
                          function: {
                            name: 'submit_storyboard',
                            arguments: JSON.stringify({
                              title: 'Login Flow',
                              summary: 'Auth flow',
                              steps: [
                                {
                                  nodeId: 'controller:fake.js:login',
                                  direction: 'request',
                                  title: 'Controller login',
                                  narration: 'Logs user in',
                                  file: loginNode.file,
                                  startLine: 1,
                                  endLine: 9999,
                                },
                              ],
                            }),
                          },
                        },
                      ],
                    },
                  },
                ],
              };
            }
            // Repair round succeeds with valid references
            const toolResultMsg = params.messages[params.messages.length - 1];
            expect(toolResultMsg.role).toBe('tool');
            expect(JSON.parse(toolResultMsg.content).ok).toBe(false);

            return {
              usage: { prompt_tokens: 160, completion_tokens: 60, total_tokens: 220 },
              choices: [
                {
                  message: {
                    role: 'assistant',
                    content: null,
                    tool_calls: [
                      {
                        id: 'tc_good',
                        type: 'function',
                        function: {
                          name: 'submit_storyboard',
                          arguments: JSON.stringify({
                            title: 'How Login Works',
                            summary: 'Validates user credentials against MongoDB.',
                            steps: [
                              {
                                nodeId: loginNode.id,
                                direction: 'request',
                                title: 'Controller login',
                                narration: 'Queries User.findOne by email.',
                                file: loginNode.file,
                                startLine: loginNode.startLine,
                                endLine: loginNode.endLine,
                              },
                              {
                                nodeId: userNode.id,
                                direction: 'response',
                                title: 'User model returns document',
                                narration: 'Returns user record to controller.',
                                file: userNode.file,
                                startLine: userNode.startLine,
                                endLine: userNode.endLine,
                              },
                            ],
                          }),
                        },
                      },
                    ],
                  },
                },
              ],
            };
          }),
        },
      },
    };

    const result = await runAskStoryboardAgent({
      projectId: 'proj_1',
      question: 'How does login work?',
      graph,
      files,
      groqClient: mockGroq,
    });

    expect(result.storyboard.source).toBe('ai');
    expect(result.repairRounds).toBe(1);
    expect(result.iterations).toBe(4);
    expect(result.usage.totalTokens).toBe(690);
    assertAllReferencesValid(result.storyboard, { nodeMap, fileMap });
  });

  it('falls back cleanly when repair rounds exceed max 2 rounds', async () => {
    const { files, graph, nodeMap, fileMap } = await loadSampleMern();

    const alwaysBrokenGroq = {
      chat: {
        completions: {
          create: vi.fn(async () => ({
            usage: { prompt_tokens: 50, completion_tokens: 20, total_tokens: 70 },
            choices: [
              {
                message: {
                  role: 'assistant',
                  content: null,
                  tool_calls: [
                    {
                      id: 'tc_broken',
                      type: 'function',
                      function: {
                        name: 'submit_storyboard',
                        arguments: JSON.stringify({
                          title: 'Broken',
                          summary: 'Broken',
                          steps: [
                            {
                              nodeId: 'nonexistent:id',
                              direction: 'request',
                              title: 'Broken',
                              narration: 'Broken',
                              file: 'nonexistent.js',
                              startLine: 1,
                              endLine: 1,
                            },
                          ],
                        }),
                      },
                    },
                  ],
                },
              },
            ],
          })),
        },
      },
    };

    const result = await runAskStoryboardAgent({
      projectId: 'proj_1',
      question: 'How does login work?',
      graph,
      files,
      groqClient: alwaysBrokenGroq,
    });

    expect(result.storyboard.source).toBe('fallback');
    expect(result.repairRounds).toBe(3);
    assertAllReferencesValid(result.storyboard, { nodeMap, fileMap });
  });

  it('retries Groq 429/5xx with exponential backoff and throws friendly AppError on exhaustion', async () => {
    let calls = 0;
    const flakyClient = {
      chat: {
        completions: {
          create: async () => {
            calls += 1;
            if (calls < 3) {
              const err = new Error('Rate limit');
              err.status = 429;
              throw err;
            }
            return { choices: [{ message: { content: 'ok' } }] };
          },
        },
      },
    };

    const res = await callGroqWithBackoff({
      client: flakyClient,
      params: {},
      sleepFn: async () => {},
    });
    expect(calls).toBe(3);
    expect(res.choices[0].message.content).toBe('ok');

    const alwaysDownClient = {
      chat: {
        completions: {
          create: async () => {
            const err = new Error('Server down');
            err.status = 503;
            throw err;
          },
        },
      },
    };

    await expect(
      callGroqWithBackoff({
        client: alwaysDownClient,
        params: {},
        maxRetries: 2,
        sleepFn: async () => {},
      })
    ).rejects.toMatchObject({
      statusCode: 503,
      code: 'AI_UPSTREAM_ERROR',
    });
  });

  it('returns valid playable storyboards with zero invalid references across 10 varied fixture questions', async () => {
    const { files, graph, nodeMap, fileMap } = await loadSampleMern();

    const questions = [
      'How does login work?',
      'How does user registration persist a new User?',
      'How are tasks fetched on the TasksPage?',
      'How does creating a new task work end to end?',
      'What protects the task routes from unauthenticated requests?',
      'How does updating a task work with route params?',
      'How does deleting a task work from frontend fetch to MongoDB?',
      'How is the Task model linked to the User model?',
      'How does the React router connect pages and forms?',
      'How does the axios client prefix API requests?',
    ];

    for (const question of questions) {
      const result = await runAskStoryboardAgent({
        projectId: 'fixture_1',
        question,
        graph,
        files,
        groqClient: null, // deterministic verified path
      });
      assertAllReferencesValid(result.storyboard, { nodeMap, fileMap });
    }
  });
});

describe('POST /api/projects/:id/ask endpoint caching and auth', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    mockGetAuth.mockReset();
  });

  it('caches AI storyboards by (projectId, graphVersion, normalizedQuestion) and enforces owner access', async () => {
    const { files, graph } = await loadSampleMern();
    const projectId = new mongoose.Types.ObjectId();
    let currentVersion = 1;
    const cacheDocs = [];

    mockGetAuth.mockReturnValue({ isAuthenticated: true, userId: 'owner_1' });

    vi.spyOn(Project, 'findById').mockImplementation((id) => ({
      lean: async () =>
        String(id) === String(projectId)
          ? { _id: projectId, ownerId: 'owner_1', name: 'sample-mern' }
          : null,
    }));

    vi.spyOn(Graph, 'findOne').mockImplementation(() => ({
      lean: async () => ({ ...graph, projectId, version: currentVersion }),
    }));

    vi.spyOn(ProjectFile, 'find').mockImplementation(() => ({
      select: () => ({
        sort: () => ({
          lean: async () => files,
        }),
      }),
    }));

    vi.spyOn(StoryboardCache, 'findOne').mockImplementation(
      ({ projectId: pId, graphVersion, normalizedQuestion }) => ({
        lean: async () =>
          cacheDocs.find(
            (c) =>
              String(c.projectId) === String(pId) &&
              c.graphVersion === graphVersion &&
              c.normalizedQuestion === normalizedQuestion
          ) || null,
      })
    );

    vi.spyOn(StoryboardCache, 'findOneAndUpdate').mockImplementation(
      async (filter, update) => {
        cacheDocs.push({ ...filter, ...update.$set });
        return update.$set;
      }
    );

    const loginNode = graph.nodes.find((n) => n.label === 'login');
    const groqCreateSpy = vi.fn(async () => ({
      usage: { prompt_tokens: 90, completion_tokens: 40, total_tokens: 130 },
      choices: [
        {
          message: {
            role: 'assistant',
            content: null,
            tool_calls: [
              {
                id: 'tc_cache',
                type: 'function',
                function: {
                  name: 'submit_storyboard',
                  arguments: JSON.stringify({
                    title: 'Login Walkthrough',
                    summary: 'Controller login verifies email.',
                    steps: [
                      {
                        nodeId: loginNode.id,
                        direction: 'request',
                        title: 'Controller login',
                        narration: 'Finds user by email.',
                        file: loginNode.file,
                        startLine: loginNode.startLine,
                        endLine: loginNode.endLine,
                      },
                    ],
                  }),
                },
              },
            ],
          },
        },
      ],
    }));

    const first = await askProjectQuestion(projectId, '  How does   login work?  ', {
      groqClient: { chat: { completions: { create: groqCreateSpy } } },
    });
    expect(first.cached).toBe(false);
    expect(first.storyboard.source).toBe('ai');
    expect(groqCreateSpy).toHaveBeenCalledTimes(1);

    // Same normalized question + same graph version hits cache without calling Groq again
    const second = await askProjectQuestion(projectId, 'how does login work?', {
      groqClient: { chat: { completions: { create: groqCreateSpy } } },
    });
    expect(second.cached).toBe(true);
    expect(groqCreateSpy).toHaveBeenCalledTimes(1);

    // Bumping graphVersion invalidates cache
    currentVersion = 2;
    const third = await askProjectQuestion(projectId, 'how does login work?', {
      groqClient: { chat: { completions: { create: groqCreateSpy } } },
    });
    expect(third.cached).toBe(false);
    expect(groqCreateSpy).toHaveBeenCalledTimes(2);

    // HTTP endpoint: owner receives 200 (cached for v2), non-owner receives 403
    const app = createApp({ clientUrl: 'http://localhost:5173' });
    const okRes = await request(app)
      .post(`/api/projects/${projectId}/ask`)
      .send({ question: 'How does login work?' });
    expect(okRes.status).toBe(200);
    expect(okRes.body.cached).toBe(true);

    mockGetAuth.mockReturnValue({ isAuthenticated: true, userId: 'other_user' });
    const forbiddenRes = await request(app)
      .post(`/api/projects/${projectId}/ask`)
      .send({ question: 'How does login work?' });
    expect(forbiddenRes.status).toBe(403);
  });
});
