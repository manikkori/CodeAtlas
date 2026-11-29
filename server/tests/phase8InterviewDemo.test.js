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
const { runInterviewAgent } = await import('../src/ai/interviewAgent.js');
const { buildFallbackInterview } = await import('../src/ai/interviewFallback.js');
const { validateInterviewSubmission } = await import('../src/ai/interviewSchema.js');
const { analyzeProjectFiles } = await import('../src/analysis/analyzeProject.js');
const { Graph } = await import('../src/models/Graph.js');
const { Project } = await import('../src/models/Project.js');
const { ProjectFile } = await import('../src/models/ProjectFile.js');
const { StoryboardCache } = await import('../src/models/StoryboardCache.js');
const {
  DEMO_PROJECT_NAME,
  DEMO_SHARE_ID,
  ensureDemoProjectSeeded,
} = await import('../src/services/demoSeedService.js');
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

describe('Phase 8: Interview Mode + Demo Seeding', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    mockGetAuth.mockReset();
  });

  it('builds verified deterministic fallback interview questions and 60s pitch', async () => {
    const { graph, nodeMap, fileMap } = await loadSampleMern();
    const interview = buildFallbackInterview({
      projectName: 'Sample MERN',
      graph,
      fileMap,
    });

    expect(interview.source).toBe('fallback');
    expect(interview.pitch60s.length).toBeGreaterThan(40);
    expect(interview.questions.length).toBeGreaterThanOrEqual(4);

    for (const q of interview.questions) {
      expect(['easy', 'medium', 'hard']).toContain(q.difficulty);
      expect(q.codeRefs.length).toBeGreaterThanOrEqual(1);
      for (const ref of q.codeRefs) {
        expect(nodeMap.has(ref.nodeId)).toBe(true);
        const fileDoc = fileMap.get(ref.file);
        expect(fileDoc).toBeDefined();
        expect(ref.startLine).toBeGreaterThanOrEqual(1);
        expect(ref.endLine).toBeLessThanOrEqual(fileDoc.lineCount);
      }
    }
  });

  it('validates codeRefs strictly and repairs broken submit_questions calls', async () => {
    const { files, graph, nodeMap, fileMap } = await loadSampleMern();
    const userNode = graph.nodes.find((n) => n.type === 'model' && n.label === 'User');
    const authMw = graph.nodes.find((n) => n.type === 'middleware');

    const badCheck = validateInterviewSubmission(
      {
        pitch60s: 'Short grounded overview script for project review.',
        questions: [
          {
            category: 'auth',
            difficulty: 'medium',
            question: 'How does authentication work in this project?',
            answerHint: 'Check auth middleware.',
            codeRefs: [
              {
                nodeId: 'missing:node',
                file: 'missing.js',
                startLine: 1,
                endLine: 5,
              },
            ],
          },
        ],
      },
      { nodeMap, fileMap }
    );
    expect(badCheck.ok).toBe(false);
    expect(badCheck.errors.length).toBeGreaterThanOrEqual(2);

    const fakeGroq = {
      chat: {
        completions: {
          create: vi
            .fn()
            .mockResolvedValueOnce({
              usage: { prompt_tokens: 140, completion_tokens: 70, total_tokens: 210 },
              choices: [
                {
                  message: {
                    content: null,
                    tool_calls: [
                      {
                        id: 'tc_bad_q',
                        type: 'function',
                        function: {
                          name: 'submit_questions',
                          arguments: JSON.stringify({
                            pitch60s: 'Sample MERN app connecting React UI to Express and MongoDB.',
                            questions: [
                              {
                                category: 'auth',
                                difficulty: 'medium',
                                question: 'How does auth validate tokens?',
                                answerHint: 'Via middleware.',
                                codeRefs: [
                                  {
                                    nodeId: 'nonexistent',
                                    file: 'nonexistent.js',
                                    startLine: 1,
                                    endLine: 2,
                                  },
                                ],
                              },
                            ],
                          }),
                        },
                      },
                    ],
                  },
                },
              ],
            })
            .mockResolvedValueOnce({
              usage: { prompt_tokens: 160, completion_tokens: 90, total_tokens: 250 },
              choices: [
                {
                  message: {
                    content: null,
                    tool_calls: [
                      {
                        id: 'tc_good_q',
                        type: 'function',
                        function: {
                          name: 'submit_questions',
                          arguments: JSON.stringify({
                            pitch60s:
                              'TaskFlow is a MERN stack app where React pages dispatch REST calls through Express auth middleware and Mongoose models.',
                            questions: [
                              {
                                category: 'auth',
                                difficulty: 'medium',
                                question: 'How does requireAuth verify caller tokens?',
                                answerHint: 'It checks bearer token headers before calling next().',
                                codeRefs: [
                                  {
                                    nodeId: authMw.id,
                                    file: authMw.file,
                                    startLine: authMw.startLine,
                                    endLine: Math.min(authMw.endLine, fileMap.get(authMw.file).lineCount),
                                  },
                                ],
                              },
                              {
                                category: 'data_modeling',
                                difficulty: 'easy',
                                question: 'Which fields are modeled on the User schema?',
                                answerHint: 'Email, passwordHash, and name fields.',
                                codeRefs: [
                                  {
                                    nodeId: userNode.id,
                                    file: userNode.file,
                                    startLine: userNode.startLine,
                                    endLine: Math.min(userNode.endLine, fileMap.get(userNode.file).lineCount),
                                  },
                                ],
                              },
                            ],
                          }),
                        },
                      },
                    ],
                  },
                },
              ],
            }),
        },
      },
    };

    const res = await runInterviewAgent({
      projectId: 'proj_int',
      projectName: 'Sample MERN',
      graph,
      files,
      groqClient: fakeGroq,
    });

    expect(res.interview.source).toBe('ai');
    expect(res.repairRounds).toBe(1);
    expect(res.interview.questions).toHaveLength(2);
    expect(nodeMap.has(res.interview.questions[0].codeRefs[0].nodeId)).toBe(true);
  });

  it('enforces owner auth and caches POST /api/projects/:id/interview per graph version', async () => {
    const { files, graph } = await loadSampleMern();
    const projectId = new mongoose.Types.ObjectId();

    const projectDoc = {
      _id: projectId,
      ownerId: 'user_owner',
      name: 'Sample MERN',
    };

    const cacheStore = [];

    vi.spyOn(Project, 'findOne').mockImplementation((q) => ({
      lean: async () =>
        String(q?._id) === String(projectId) &&
        (!q.ownerId || q.ownerId === projectDoc.ownerId)
          ? projectDoc
          : null,
    }));
    vi.spyOn(Project, 'findById').mockImplementation((id) => ({
      select: () => ({
        lean: async () => (String(id) === String(projectId) ? projectDoc : null),
      }),
      lean: async () => (String(id) === String(projectId) ? projectDoc : null),
    }));
    vi.spyOn(Graph, 'findOne').mockReturnValue({
      lean: async () => ({ projectId, version: 1, ...graph }),
    });
    vi.spyOn(ProjectFile, 'find').mockReturnValue({
      select: () => ({
        sort: () => ({
          lean: async () => files,
        }),
      }),
    });
    vi.spyOn(StoryboardCache, 'findOne').mockImplementation((q) => ({
      lean: async () =>
        cacheStore.find(
          (item) =>
            item.graphVersion === q.graphVersion &&
            item.normalizedQuestion === q.normalizedQuestion
        ) || null,
    }));
    vi.spyOn(StoryboardCache, 'findOneAndUpdate').mockImplementation(async (f, u) => {
      const entry = { ...u.$set };
      cacheStore.push(entry);
      return entry;
    });

    const app = createApp({ enableRateLimit: false });

    // Non-owner rejected (403)
    mockGetAuth.mockReturnValue({ isAuthenticated: true, userId: 'other_user' });
    const forbiddenRes = await request(app).post(`/api/projects/${projectId}/interview`).send({});
    expect(forbiddenRes.status).toBe(403);

    // Owner generates and caches interview pack
    mockGetAuth.mockReturnValue({ isAuthenticated: true, userId: 'user_owner' });
    const firstRes = await request(app).post(`/api/projects/${projectId}/interview`).send({});
    expect(firstRes.status).toBe(200);
    expect(firstRes.body.interview.questions.length).toBeGreaterThanOrEqual(4);
    expect(firstRes.body.cached).toBe(false);

    const secondRes = await request(app).post(`/api/projects/${projectId}/interview`).send({});
    expect(secondRes.status).toBe(200);
    expect(secondRes.body.cached).toBe(true);
  });

  it('seeds the public sample-mern-demo project idempotently and exposes it to logged-out visitors', async () => {
    const demoId = new mongoose.Types.ObjectId();
    let storedProject = null;
    let storedFiles = [];
    let storedGraph = null;
    const storedCache = [];

    vi.spyOn(Project, 'findOne').mockImplementation((query) => {
      let match = null;
      if (query?.shareId === DEMO_SHARE_ID && storedProject) {
        if (!query.isPublic || storedProject.isPublic) {
          match = { ...storedProject };
        }
      }
      return {
        lean: async () => match,
        then: (resolve) => resolve(match ? { ...match, toObject: () => ({ ...match }) } : null),
      };
    });

    vi.spyOn(Project, 'create').mockImplementation(async (doc) => {
      storedProject = { _id: demoId, createdAt: new Date(), ...doc };
      return { ...storedProject, toObject: () => ({ ...storedProject }) };
    });

    vi.spyOn(ProjectFile, 'exists').mockImplementation(async () =>
      storedFiles.length > 0 ? { _id: 'f1' } : null
    );
    vi.spyOn(ProjectFile, 'deleteMany').mockImplementation(async () => {
      storedFiles = [];
    });
    vi.spyOn(ProjectFile, 'insertMany').mockImplementation(async (docs) => {
      storedFiles = docs;
    });
    vi.spyOn(ProjectFile, 'find').mockReturnValue({
      select: () => ({
        sort: () => ({
          lean: async () => storedFiles,
        }),
      }),
    });

    vi.spyOn(Graph, 'exists').mockImplementation(async () => (storedGraph ? { _id: 'g1' } : null));
    vi.spyOn(Graph, 'findOneAndUpdate').mockImplementation((_f, u) => {
      storedGraph = { ...u.$set };
      return { lean: async () => ({ ...storedGraph }) };
    });
    vi.spyOn(Graph, 'findOne').mockImplementation(() => ({
      lean: async () => (storedGraph ? { ...storedGraph } : null),
    }));

    vi.spyOn(StoryboardCache, 'findOneAndUpdate').mockImplementation(async (_f, u) => {
      const idx = storedCache.findIndex(
        (c) => c.normalizedQuestion === u.$set.normalizedQuestion
      );
      if (idx >= 0) storedCache[idx] = { ...u.$set };
      else storedCache.push({ ...u.$set });
    });
    vi.spyOn(StoryboardCache, 'find').mockReturnValue({
      sort: () => ({
        limit: () => ({
          select: () => ({
            lean: async () => [...storedCache],
          }),
        }),
      }),
    });

    const first = await ensureDemoProjectSeeded();
    expect(first.seeded).toBe(true);
    expect(first.project.shareId).toBe(DEMO_SHARE_ID);
    expect(first.project.name).toBe(DEMO_PROJECT_NAME);
    expect(storedFiles.length).toBeGreaterThanOrEqual(10);
    expect(storedGraph.flows.length).toBeGreaterThanOrEqual(1);

    // Second run is an instant idempotent no-op
    const second = await ensureDemoProjectSeeded();
    expect(second.seeded).toBe(false);

    // Logged-out visitor opens /api/share/sample-mern-demo cleanly
    const app = createApp({ enableRateLimit: false });
    mockGetAuth.mockReturnValue({ isAuthenticated: false, userId: null });
    const res = await request(app).get(`/api/share/${DEMO_SHARE_ID}`);
    expect(res.status).toBe(200);
    expect(res.body.project.name).toBe(DEMO_PROJECT_NAME);
    expect(res.body.project.showCodeInShare).toBe(true);
    expect(res.body.graph.flows.length).toBeGreaterThanOrEqual(1);
    expect(res.body.tour.steps.length).toBeGreaterThanOrEqual(6);
    expect(res.body.storyboards.length).toBeGreaterThanOrEqual(2);
    expect(res.body.files.length).toBe(storedFiles.length);
  });
});
