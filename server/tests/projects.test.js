import JSZip from 'jszip';
import mongoose from 'mongoose';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockGetAuth = vi.fn();

vi.mock('@clerk/express', () => ({
  clerkMiddleware: () => (req, res, next) => next(),
  getAuth: mockGetAuth,
}));

const { createApp } = await import('../src/app.js');
const { Graph } = await import('../src/models/Graph.js');
const { Project } = await import('../src/models/Project.js');
const { ProjectFile } = await import('../src/models/ProjectFile.js');
const { StoryboardCache } = await import('../src/models/StoryboardCache.js');

function makeInMemoryStores() {
  const projects = [];
  const files = [];
  const graphs = [];

  vi.spyOn(Project, 'countDocuments').mockImplementation(async ({ ownerId }) => {
    return projects.filter((p) => p.ownerId === ownerId).length;
  });

  vi.spyOn(Project, 'create').mockImplementation(async (doc) => {
    const created = {
      _id: new mongoose.Types.ObjectId(),
      createdAt: new Date('2026-11-29T12:00:00.000Z'),
      ...doc,
    };
    projects.push(created);
    return {
      ...created,
      toObject: () => ({ ...created }),
    };
  });

  vi.spyOn(Project, 'find').mockImplementation(({ ownerId }) => {
    const matched = projects
      .filter((p) => p.ownerId === ownerId)
      .sort((a, b) => b.createdAt - a.createdAt);
    return {
      sort: () => ({
        lean: async () => matched,
      }),
    };
  });

  vi.spyOn(Project, 'findById').mockImplementation((id) => ({
    lean: async () => projects.find((p) => String(p._id) === String(id)) || null,
  }));

  vi.spyOn(Project, 'updateOne').mockImplementation(async ({ _id }, { $set }) => {
    const found = projects.find((p) => String(p._id) === String(_id));
    if (found && $set) Object.assign(found, $set);
    return { modifiedCount: found ? 1 : 0 };
  });

  vi.spyOn(Project, 'findByIdAndUpdate').mockImplementation((id, { $set }) => ({
    lean: async () => {
      const found = projects.find((p) => String(p._id) === String(id));
      if (found && $set) Object.assign(found, $set);
      return found ? { ...found } : null;
    },
  }));

  vi.spyOn(Project, 'deleteOne').mockImplementation(async ({ _id }) => {
    const idx = projects.findIndex((p) => String(p._id) === String(_id));
    if (idx !== -1) projects.splice(idx, 1);
    return { deletedCount: idx !== -1 ? 1 : 0 };
  });

  vi.spyOn(ProjectFile, 'insertMany').mockImplementation(async (docs) => {
    for (const d of docs) {
      files.push({ _id: new mongoose.Types.ObjectId(), ...d });
    }
    return docs;
  });

  vi.spyOn(ProjectFile, 'find').mockImplementation(({ projectId }) => {
    const matched = files
      .filter((f) => String(f.projectId) === String(projectId))
      .sort((a, b) => a.path.localeCompare(b.path));
    return {
      select: (fields = '') => ({
        sort: () => ({
          lean: async () =>
            matched.map((f) =>
              fields.includes('content')
                ? {
                    path: f.path,
                    language: f.language,
                    size: f.size,
                    lineCount: f.lineCount,
                    content: f.content,
                  }
                : {
                    path: f.path,
                    language: f.language,
                    size: f.size,
                    lineCount: f.lineCount,
                  }
            ),
        }),
      }),
    };
  });

  vi.spyOn(ProjectFile, 'findOne').mockImplementation(({ projectId, path }) => ({
    select: () => ({
      lean: async () =>
        files.find(
          (f) => String(f.projectId) === String(projectId) && f.path === path
        ) || null,
    }),
  }));

  vi.spyOn(ProjectFile, 'deleteMany').mockImplementation(async ({ projectId }) => {
    for (let i = files.length - 1; i >= 0; i -= 1) {
      if (String(files[i].projectId) === String(projectId)) {
        files.splice(i, 1);
      }
    }
    return { deletedCount: 1 };
  });

  vi.spyOn(Graph, 'findOneAndUpdate').mockImplementation(
    ({ projectId }, { $set, $inc }) => ({
      lean: async () => {
        let existing = graphs.find(
          (g) => String(g.projectId) === String(projectId)
        );
        if (!existing) {
          existing = {
            _id: new mongoose.Types.ObjectId(),
            projectId,
            version: 0,
          };
          graphs.push(existing);
        }
        if ($set) Object.assign(existing, $set);
        if ($inc?.version) existing.version = (existing.version || 0) + $inc.version;
        return { ...existing };
      },
    })
  );

  vi.spyOn(Graph, 'findOne').mockImplementation(({ projectId }) => ({
    lean: async () =>
      graphs.find((g) => String(g.projectId) === String(projectId)) || null,
  }));

  vi.spyOn(Graph, 'deleteMany').mockImplementation(async ({ projectId }) => {
    for (let i = graphs.length - 1; i >= 0; i -= 1) {
      if (String(graphs[i].projectId) === String(projectId)) {
        graphs.splice(i, 1);
      }
    }
    return { deletedCount: 1 };
  });

  vi.spyOn(StoryboardCache, 'deleteMany').mockResolvedValue({ deletedCount: 0 });

  return { projects, files, graphs };
}

describe('Projects API endpoints and ownership isolation', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    mockGetAuth.mockReset();
  });

  it('rejects unauthenticated requests to /api/projects with JSON 401', async () => {
    mockGetAuth.mockReturnValue({ isAuthenticated: false, userId: null });
    const app = createApp({ clientUrl: 'http://localhost:5173' });

    const res = await request(app).get('/api/projects');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('uploads a ZIP, builds tree, serves file content, enforces owner check, and deletes project', async () => {
    makeInMemoryStores();
    const app = createApp({ clientUrl: 'http://localhost:5173' });

    const zip = new JSZip();
    zip.file('src/App.jsx', 'export default function App() { return <main />; }');
    zip.file('package.json', '{"name":"sample-mern"}');
    zip.file('node_modules/pkg/index.js', 'ignored');
    const zipBuffer = await zip.generateAsync({ type: 'nodebuffer' });

    // User A uploads project
    mockGetAuth.mockReturnValue({ isAuthenticated: true, userId: 'user_A' });
    const createRes = await request(app)
      .post('/api/projects')
      .field('sourceType', 'folder')
      .field('name', 'sample-mern')
      .attach('zip', zipBuffer, 'sample-mern.zip');

    expect(createRes.status).toBe(201);
    expect(createRes.body.project.name).toBe('sample-mern');
    expect(createRes.body.project.sourceType).toBe('folder');
    expect(createRes.body.project.status).toBe('ready');
    expect(createRes.body.project.stats.fileCount).toBe(2);

    const projectId = createRes.body.project._id;

    // User A reads list, tree, and file
    const listRes = await request(app).get('/api/projects');
    expect(listRes.status).toBe(200);
    expect(listRes.body.projects).toHaveLength(1);

    const treeRes = await request(app).get(`/api/projects/${projectId}/tree`);
    expect(treeRes.status).toBe(200);
    expect(treeRes.body.files.map((f) => f.path)).toEqual([
      'package.json',
      'src/App.jsx',
    ]);
    expect(treeRes.body.tree[0]).toMatchObject({ name: 'src', type: 'dir' });

    const fileRes = await request(app)
      .get(`/api/projects/${projectId}/file`)
      .query({ path: 'src/App.jsx' });
    expect(fileRes.status).toBe(200);
    expect(fileRes.body.file.content).toContain('export default function App');

    // Graph was automatically generated after ingestion
    const graphRes = await request(app).get(`/api/projects/${projectId}/graph`);
    expect(graphRes.status).toBe(200);
    expect(graphRes.body.graph.version).toBe(1);
    expect(graphRes.body.graph.nodes.some((n) => n.label === 'App')).toBe(true);

    // Re-analyze increments version
    const reanalyzeRes = await request(app).post(`/api/projects/${projectId}/analyze`);
    expect(reanalyzeRes.status).toBe(200);
    expect(reanalyzeRes.body.graph.version).toBe(2);

    // User B cannot read or delete User A's project
    mockGetAuth.mockReturnValue({ isAuthenticated: true, userId: 'user_B' });
    const bList = await request(app).get('/api/projects');
    expect(bList.status).toBe(200);
    expect(bList.body.projects).toHaveLength(0);

    for (const reqPromise of [
      request(app).get(`/api/projects/${projectId}`),
      request(app).get(`/api/projects/${projectId}/tree`),
      request(app).get(`/api/projects/${projectId}/graph`),
      request(app).post(`/api/projects/${projectId}/analyze`),
      request(app)
        .get(`/api/projects/${projectId}/file`)
        .query({ path: 'src/App.jsx' }),
      request(app).delete(`/api/projects/${projectId}`),
    ]) {
      const forbiddenRes = await reqPromise;
      expect(forbiddenRes.status).toBe(403);
      expect(forbiddenRes.body.error.code).toBe('FORBIDDEN');
    }

    // User A deletes project
    mockGetAuth.mockReturnValue({ isAuthenticated: true, userId: 'user_A' });
    const delRes = await request(app).delete(`/api/projects/${projectId}`);
    expect(delRes.status).toBe(200);
    expect(delRes.body.deleted).toBe(true);
  });

  it('enforces max 5 projects per user', async () => {
    const { projects } = makeInMemoryStores();
    for (let i = 0; i < 5; i += 1) {
      projects.push({
        _id: new mongoose.Types.ObjectId(),
        ownerId: 'user_quota',
        name: `proj-${i}`,
        sourceType: 'zip',
        status: 'ready',
      });
    }

    mockGetAuth.mockReturnValue({ isAuthenticated: true, userId: 'user_quota' });
    const app = createApp({ clientUrl: 'http://localhost:5173' });

    const zip = new JSZip();
    zip.file('index.js', 'console.log(1);');
    const zipBuffer = await zip.generateAsync({ type: 'nodebuffer' });

    const res = await request(app)
      .post('/api/projects')
      .attach('zip', zipBuffer, 'sixth.zip');

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('PROJECT_LIMIT_REACHED');
  });

  it('supports JSON { githubUrl } ingestion on POST /api/projects', async () => {
    makeInMemoryStores();
    const zip = new JSZip();
    zip.file('owner-demo-sha/index.js', 'export const x = 1;');
    const zipBuf = await zip.generateAsync({ type: 'nodebuffer' });

    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async (url) => {
        if (String(url).endsWith('/repos/octocat/demo')) {
          return new Response(
            JSON.stringify({ private: false, size: 10, default_branch: 'main' }),
            { status: 200 }
          );
        }
        return new Response(zipBuf, { status: 200 });
      });

    mockGetAuth.mockReturnValue({ isAuthenticated: true, userId: 'user_gh' });
    const app = createApp({ clientUrl: 'http://localhost:5173' });

    const res = await request(app)
      .post('/api/projects')
      .send({ githubUrl: 'https://github.com/octocat/demo' });

    expect(res.status).toBe(201);
    expect(res.body.project.sourceType).toBe('github');
    expect(res.body.project.name).toBe('octocat/demo');
    expect(fetchSpy).toHaveBeenCalledTimes(2);
  });
});
