import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { analyzeProjectFiles } from '../src/analysis/analyzeProject.js';
import { detectLanguage, countLines } from '../src/services/projectFilter.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FIXTURE_ROOT = path.resolve(__dirname, '../fixtures/sample-mern');

async function loadFixtureFiles(dir, prefix = '') {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const results = [];

  for (const entry of entries) {
    const absPath = path.join(dir, entry.name);
    const relPath = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      results.push(...(await loadFixtureFiles(absPath, relPath)));
    } else {
      const content = await fs.readFile(absPath, 'utf8');
      results.push({
        path: relPath,
        language: detectLanguage(relPath),
        size: Buffer.byteLength(content, 'utf8'),
        lineCount: countLines(content),
        content,
      });
    }
  }

  return results;
}

describe('sample-mern fixture end-to-end static analysis', () => {
  it('extracts expected MERN nodes, edges, matched frontend->backend calls, and >= 6 step login flow', async () => {
    const files = await loadFixtureFiles(FIXTURE_ROOT);
    const graph = analyzeProjectFiles(files);

    expect(graph.warnings).toEqual([]);

    const byType = (type) => graph.nodes.filter((n) => n.type === type);

    // Pages & components
    expect(byType('page').map((n) => n.label).sort()).toEqual([
      'LoginPage',
      'RegisterPage',
      'TasksPage',
    ]);
    expect(byType('component').map((n) => n.label)).toContain('LoginForm');

    // Routes (including mounted prefixes + router.route().get().post())
    const routeLabels = byType('route').map((n) => n.label);
    expect(routeLabels).toEqual(
      expect.arrayContaining([
        'POST /api/auth/register',
        'POST /api/auth/login',
        'GET /api/tasks',
        'POST /api/tasks',
        'PUT /api/tasks/:id',
        'DELETE /api/tasks/:id',
      ])
    );

    // Middleware, controllers, models, collections
    expect(byType('middleware').map((n) => n.label)).toContain('requireAuth');
    expect(byType('controller').map((n) => n.label)).toEqual(
      expect.arrayContaining([
        'register',
        'login',
        'listTasks',
        'createTask',
        'updateTask',
        'deleteTask',
      ])
    );
    expect(byType('model').map((n) => n.label).sort()).toEqual(['Task', 'User']);
    expect(byType('collection').map((n) => n.label).sort()).toEqual([
      'tasks',
      'users',
    ]);

    // All frontend API calls matched to backend routes
    const apiCalls = byType('api_call');
    expect(apiCalls).toHaveLength(6);
    expect(apiCalls.every((c) => c.meta.unmatched === false)).toBe(true);

    // Key edges exist
    const edgeTypes = new Set(graph.edges.map((e) => e.type));
    expect(edgeTypes).toEqual(
      new Set([
        'imports',
        'renders',
        'calls_api',
        'mounted_at',
        'handled_by',
        'applies_middleware',
        'uses_model',
        'queries',
      ])
    );

    // Deterministic flows and >= 6 step login flow
    expect(graph.flows.length).toBeGreaterThanOrEqual(6);
    const loginFlow = graph.flows.find((f) => f.title === 'POST /api/auth/login');
    expect(loginFlow).toBeDefined();
    expect(loginFlow.steps.length).toBeGreaterThanOrEqual(6);
    expect(loginFlow.steps.some((s) => s.direction === 'request')).toBe(true);
    expect(loginFlow.steps.some((s) => s.direction === 'response')).toBe(true);
    expect(
      loginFlow.steps.every((s) =>
        graph.nodes.some((n) => n.id === s.nodeId)
      )
    ).toBe(true);

    // Protected task flow includes requireAuth middleware
    const createTaskFlow = graph.flows.find((f) => f.title === 'POST /api/tasks');
    expect(createTaskFlow).toBeDefined();
    expect(
      createTaskFlow.steps.some((s) => s.nodeId.includes('requireAuth'))
    ).toBe(true);
  });
});
