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
const { runTourStoryboardAgent } = await import('../src/ai/askAgent.js');
const { buildFallbackTourStoryboard } = await import('../src/ai/fallbackStoryboard.js');
const { analyzeProjectFiles } = await import('../src/analysis/analyzeProject.js');
const { Graph } = await import('../src/models/Graph.js');
const { Project } = await import('../src/models/Project.js');
const { ProjectFile } = await import('../src/models/ProjectFile.js');
const { StoryboardCache } = await import('../src/models/StoryboardCache.js');
const {
  buildArchitectureMarkdown,
  buildMermaidErDiagram,
} = await import('../src/services/architectureMarkdown.js');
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

describe('Phase 7: Guided Tour, Share, Embed Framing, and ARCHITECTURE.md Export', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    mockGetAuth.mockReset();
  });

  it('builds a valid 6-8 step deterministic tour storyboard on sample-mern', async () => {
    const { graph, nodeMap, fileMap } = await loadSampleMern();
    const tour = buildFallbackTourStoryboard({
      projectName: 'Sample MERN',
      graph,
      fileMap,
    });

    expect(tour.source).toBe('fallback');
    expect(tour.steps.length).toBeGreaterThanOrEqual(6);
    expect(tour.steps.length).toBeLessThanOrEqual(8);

    for (const step of tour.steps) {
      expect(nodeMap.has(step.nodeId)).toBe(true);
      const fileDoc = fileMap.get(step.file);
      expect(fileDoc).toBeDefined();
      expect(step.startLine).toBeGreaterThanOrEqual(1);
      expect(step.endLine).toBeLessThanOrEqual(fileDoc.lineCount);
    }
  });

  it('runs Tour agent loop reusing Phase 5 validation + repair and caches per graph version', async () => {
    const { files, graph, nodeMap, fileMap } = await loadSampleMern();
    const userNode = graph.nodes.find((n) => n.type === 'model' && n.label === 'User');
    const loginRoute = graph.nodes.find((n) => n.type === 'route' && n.label.includes('/login'));

    const fakeGroq = {
      chat: {
        completions: {
          create: vi
            .fn()
            .mockResolvedValueOnce({
              usage: { prompt_tokens: 150, completion_tokens: 60, total_tokens: 210 },
              choices: [
                {
                  message: {
                    content: null,
                    tool_calls: [
                      {
                        id: 'tc_bad',
                        type: 'function',
                        function: {
                          name: 'submit_storyboard',
                          arguments: JSON.stringify({
                            title: 'Broken Tour',
                            summary: 'Broken ref test',
                            steps: [
                              {
                                nodeId: 'bad:node:id',
                                direction: 'request',
                                title: 'Bad stop',
                                narration: 'Invalid ref.',
                                file: 'nope.js',
                                startLine: 1,
                                endLine: 2,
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
              usage: { prompt_tokens: 180, completion_tokens: 90, total_tokens: 270 },
              choices: [
                {
                  message: {
                    content: null,
                    tool_calls: [
                      {
                        id: 'tc_good',
                        type: 'function',
                        function: {
                          name: 'submit_storyboard',
                          arguments: JSON.stringify({
                            title: 'Sample MERN Project Trailer',
                            summary: 'Covers overview, login route, and User schema.',
                            steps: [
                              {
                                nodeId: loginRoute.id,
                                direction: 'request',
                                title: 'Auth Entry Route',
                                narration: 'Login requests arrive at POST /api/auth/login.',
                                file: loginRoute.file,
                                startLine: loginRoute.startLine,
                                endLine: Math.min(loginRoute.endLine, fileMap.get(loginRoute.file).lineCount),
                              },
                              {
                                nodeId: userNode.id,
                                direction: 'response',
                                title: 'User Mongoose Model',
                                narration: 'User schema validates credentials and account data.',
                                file: userNode.file,
                                startLine: userNode.startLine,
                                endLine: Math.min(userNode.endLine, fileMap.get(userNode.file).lineCount),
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

    const res = await runTourStoryboardAgent({
      projectId: 'proj_tour',
      projectName: 'Sample MERN',
      graph,
      files,
      groqClient: fakeGroq,
    });

    expect(res.storyboard.source).toBe('ai');
    expect(res.repairRounds).toBe(1);
    expect(res.storyboard.steps).toHaveLength(2);
    expect(nodeMap.has(res.storyboard.steps[0].nodeId)).toBe(true);
  });

  it('generates valid GitHub Mermaid ER diagram and complete ARCHITECTURE.md sections', async () => {
    const { graph } = await loadSampleMern();
    const mermaid = buildMermaidErDiagram(graph);
    expect(mermaid).toContain('erDiagram');
    expect(mermaid).toContain('User {');
    expect(mermaid).toContain('Task {');
    expect(mermaid).toContain('Task }o--|| User : "owner"');

    const md = buildArchitectureMarkdown({
      project: { name: 'Sample MERN', sourceType: 'github' },
      graph: { ...graph, version: 2, analyzedAt: new Date('2026-01-01T00:00:00Z') },
    });

    expect(md).toContain('# Sample MERN — Architecture Overview');
    expect(md).toContain('## Statistics');
    expect(md).toContain('## Data Model (ER Diagram)');
    expect(md).toContain('```mermaid');
    expect(md).toContain('## API Endpoints');
    expect(md).toContain('`/api/tasks`');
    expect(md).toContain('| Protected |');
    expect(md).toContain('## Request & Response Flows');
  });

  it('enforces Share privacy, immediate 404 when sharing toggled off, Tour/Export endpoints, and embed-only framing headers', async () => {
    const { files, graph } = await loadSampleMern();
    const projectId = new mongoose.Types.ObjectId();

    const projectDoc = {
      _id: projectId,
      ownerId: 'user_owner',
      name: 'MERN Showcase',
      sourceType: 'zip',
      status: 'ready',
      stats: { fileCount: files.length, totalSize: 2048, totalLines: 241 },
      isPublic: false,
      showCodeInShare: false,
      shareId: undefined,
      createdAt: new Date(),
    };

    const cachedAskStory = {
      projectId,
      graphVersion: 1,
      normalizedQuestion: 'how does login work?',
      question: 'How does login work?',
      kind: 'ask',
      storyboard: {
        title: 'Login Flow',
        summary: 'Traces login handler.',
        source: 'ai',
        steps: [
          {
            nodeId: graph.nodes[0].id,
            direction: 'request',
            title: 'Step 1',
            narration: 'Sample narration.',
            file: graph.nodes[0].file,
            startLine: 1,
            endLine: 1,
          },
        ],
      },
      createdAt: new Date(),
    };

    const storyboardStore = [cachedAskStory];

    vi.spyOn(Project, 'findOne').mockImplementation((query) => {
      let match = null;
      if (query?._id && String(query._id) === String(projectId)) {
        if (!query.ownerId || query.ownerId === projectDoc.ownerId) {
          match = { ...projectDoc };
        }
      } else if (
        query?.shareId &&
        projectDoc.shareId === query.shareId &&
        (!query.isPublic || projectDoc.isPublic === true)
      ) {
        match = { ...projectDoc };
      }
      return { lean: async () => match };
    });

    vi.spyOn(Project, 'findById').mockImplementation((id) => ({
      select: () => ({
        lean: async () => (String(id) === String(projectId) ? { ...projectDoc } : null),
      }),
      lean: async () => (String(id) === String(projectId) ? { ...projectDoc } : null),
    }));

    vi.spyOn(Project, 'findByIdAndUpdate').mockImplementation((id, update) => {
      if (String(id) === String(projectId) && update?.$set) {
        Object.assign(projectDoc, update.$set);
      }
      return {
        lean: async () => (String(id) === String(projectId) ? { ...projectDoc } : null),
      };
    });

    vi.spyOn(Graph, 'findOne').mockReturnValue({
      lean: async () => ({
        projectId,
        version: 1,
        ...graph,
        analyzedAt: new Date(),
      }),
    });

    vi.spyOn(ProjectFile, 'find').mockImplementation(() => ({
      select: () => ({
        sort: () => ({
          lean: async () => files,
        }),
      }),
    }));

    vi.spyOn(ProjectFile, 'findOne').mockImplementation((query) => ({
      select: () => ({
        lean: async () => files.find((f) => f.path === query.path) || null,
      }),
    }));

    vi.spyOn(StoryboardCache, 'findOne').mockImplementation((query) => ({
      lean: async () =>
        storyboardStore.find(
          (item) =>
            item.graphVersion === query.graphVersion &&
            item.normalizedQuestion === query.normalizedQuestion
        ) || null,
    }));

    vi.spyOn(StoryboardCache, 'find').mockImplementation(() => ({
      sort: () => ({
        limit: () => ({
          select: () => ({
            lean: async () => [...storyboardStore],
          }),
        }),
      }),
    }));

    vi.spyOn(StoryboardCache, 'findOneAndUpdate').mockImplementation(
      async (filter, update) => {
        const idx = storyboardStore.findIndex(
          (item) =>
            item.graphVersion === filter.graphVersion &&
            item.normalizedQuestion === filter.normalizedQuestion
        );
        const entry = { ...update.$set };
        if (idx >= 0) storyboardStore[idx] = entry;
        else storyboardStore.push(entry);
        return entry;
      }
    );

    const app = createApp({ enableRateLimit: false });

    // Check framing headers: normal routes deny framing, /embed/* allows framing
    const healthRes = await request(app).get('/api/health');
    expect(healthRes.headers['x-frame-options']).toBe('DENY');
    expect(healthRes.headers['content-security-policy']).toContain("frame-ancestors 'none'");

    const embedFrameCheck = await request(app).get('/embed/testshare');
    expect(embedFrameCheck.headers['x-frame-options']).toBeUndefined();
    expect(embedFrameCheck.headers['content-security-policy']).toBe('frame-ancestors *');

    // Other user blocked by owner check (403)
    mockGetAuth.mockReturnValue({ isAuthenticated: true, userId: 'user_other' });
    const otherShareRes = await request(app)
      .patch(`/api/projects/${projectId}/share`)
      .send({ isPublic: true });
    expect(otherShareRes.status).toBe(403);

    // Owner generates Guided Tour + caches it
    mockGetAuth.mockReturnValue({ isAuthenticated: true, userId: 'user_owner' });
    const tourRes = await request(app).post(`/api/projects/${projectId}/tour`).send({});
    expect(tourRes.status).toBe(200);
    expect(tourRes.body.storyboard.steps.length).toBeGreaterThanOrEqual(6);

    const tourCachedRes = await request(app).post(`/api/projects/${projectId}/tour`).send({});
    expect(tourCachedRes.status).toBe(200);
    expect(tourCachedRes.body.cached).toBe(true);

    // Owner downloads ARCHITECTURE.md
    const exportRes = await request(app)
      .post(`/api/projects/${projectId}/export/architecture`)
      .send({ includeAiSummary: false });
    expect(exportRes.status).toBe(200);
    expect(exportRes.body.filename).toBe('ARCHITECTURE.md');
    expect(exportRes.body.markdown).toContain('```mermaid');

    // Owner turns public sharing ON (showCodeInShare stays false)
    const shareEnableRes = await request(app)
      .patch(`/api/projects/${projectId}/share`)
      .send({ isPublic: true });
    expect(shareEnableRes.status).toBe(200);
    const shareId = shareEnableRes.body.share.shareId;
    expect(shareId).toMatch(/^[A-Za-z0-9_-]{21}$/);

    // Logged-out visitor fetches shared view cleanly (no Clerk userId)
    mockGetAuth.mockReturnValue({ isAuthenticated: false, userId: null });
    const publicShareRes = await request(app).get(`/api/share/${shareId}`);
    expect(publicShareRes.status).toBe(200);
    expect(publicShareRes.body.project.name).toBe('MERN Showcase');
    expect(publicShareRes.body.project.ownerId).toBeUndefined();
    expect(publicShareRes.body.project.showCodeInShare).toBe(false);
    expect(publicShareRes.body.files).toEqual([]);
    expect(publicShareRes.body.tour.steps.length).toBeGreaterThanOrEqual(6);
    expect(publicShareRes.body.storyboards).toHaveLength(1);

    // Public code access blocked while showCodeInShare === false
    const blockedFileRes = await request(app)
      .get(`/api/share/${shareId}/file`)
      .query({ path: files[0].path });
    expect(blockedFileRes.status).toBe(403);

    // Owner enables showCodeInShare -> file reads succeed publicly
    mockGetAuth.mockReturnValue({ isAuthenticated: true, userId: 'user_owner' });
    await request(app)
      .patch(`/api/projects/${projectId}/share`)
      .send({ showCodeInShare: true });

    mockGetAuth.mockReturnValue({ isAuthenticated: false, userId: null });
    const shareWithCode = await request(app).get(`/api/share/${shareId}`);
    expect(shareWithCode.status).toBe(200);
    expect(shareWithCode.body.files.length).toBe(files.length);

    const fileRes = await request(app)
      .get(`/api/share/${shareId}/file`)
      .query({ path: 'server/src/models/User.js' });
    expect(fileRes.status).toBe(200);
    expect(fileRes.body.file.content).toContain('mongoose');

    // Owner disables public sharing -> IMMEDIATELY returns 404
    mockGetAuth.mockReturnValue({ isAuthenticated: true, userId: 'user_owner' });
    await request(app)
      .patch(`/api/projects/${projectId}/share`)
      .send({ isPublic: false });

    mockGetAuth.mockReturnValue({ isAuthenticated: false, userId: null });
    const revokedRes = await request(app).get(`/api/share/${shareId}`);
    expect(revokedRes.status).toBe(404);
    const revokedFileRes = await request(app)
      .get(`/api/share/${shareId}/file`)
      .query({ path: 'server/src/models/User.js' });
    expect(revokedFileRes.status).toBe(404);
  });
});
