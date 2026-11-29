import { describe, expect, it } from 'vitest';
import { analyzeProjectFiles } from '../src/analysis/analyzeProject.js';
import { buildFlows } from '../src/analysis/buildFlows.js';
import { extractApiCalls, isRoutePathMatch, normalizeApiUrl } from '../src/analysis/extractApiCalls.js';
import { extractExpress } from '../src/analysis/extractExpress.js';
import { extractImports, resolveModulePath } from '../src/analysis/extractImports.js';
import { extractMongoose } from '../src/analysis/extractMongoose.js';
import { extractReact } from '../src/analysis/extractReact.js';
import { parseProjectFiles } from '../src/analysis/parser.js';

function makeFile(path, content) {
  const language = path.endsWith('.ts') || path.endsWith('.tsx') ? 'typescript' : 'javascript';
  return {
    path,
    language,
    size: Buffer.byteLength(content, 'utf8'),
    lineCount: content.split('\n').length,
    content,
  };
}

describe('parser and individual pure analysis extractors', () => {
  it('parses .ts/.tsx files and skips unparseable files with warnings', () => {
    const files = [
      makeFile('src/good.tsx', 'type Props = { title: string }; export const Card = ({ title }: Props) => <h1>{title}</h1>;'),
      makeFile('src/broken.js', 'const x = ;;; {{{ @@@'),
      makeFile('README.md', '# ignored'),
    ];

    const { parsedFiles, warnings } = parseProjectFiles(files);
    expect(parsedFiles.map((f) => f.path)).toEqual(['src/good.tsx']);
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toMatchObject({
      code: 'PARSE_ERROR',
      file: 'src/broken.js',
    });
  });

  it('extractImports resolves ESM, CommonJS require, missing extensions, and index files', () => {
    const files = [
      makeFile('src/index.js', "import { helper } from './utils'; const cfg = require('./config'); console.log(helper, cfg);"),
      makeFile('src/utils/index.js', 'export const helper = () => 1;'),
      makeFile('src/config.ts', 'const port: number = 5000; export default port;'),
    ];

    const { parsedFiles } = parseProjectFiles(files);
    const res = extractImports(parsedFiles, files.map((f) => f.path));

    expect(resolveModulePath('src/index.js', './utils', new Set(files.map((f) => f.path)))).toBe('src/utils/index.js');
    expect(res.edges).toHaveLength(2);
    expect(res.edges.every((e) => e.type === 'imports')).toBe(true);
    expect(res.nodes[0].meta.complexity).toBeGreaterThanOrEqual(1);
  });

  it('extractExpress resolves cross-file mounts, router.route chains, middlewares, and controllers', () => {
    const files = [
      makeFile(
        'server/app.js',
        "const express = require('express'); const itemRoutes = require('./routes/items'); const app = express(); app.use('/api/items', itemRoutes);"
      ),
      makeFile(
        'server/routes/items.js',
        "const express = require('express'); const { protect } = require('../mw/auth'); const { list, create } = require('../ctrl/items'); const router = express.Router(); router.route('/').get(list).post(protect, create); module.exports = router;"
      ),
      makeFile('server/mw/auth.js', 'exports.protect = (req, res, next) => next();'),
      makeFile('server/ctrl/items.js', 'exports.list = (req, res) => res.json([]); exports.create = (req, res) => res.status(201).json({});'),
    ];

    const { parsedFiles } = parseProjectFiles(files);
    const imp = extractImports(parsedFiles, files.map((f) => f.path));
    const exp = extractExpress(parsedFiles, imp.symbolTable);

    const routes = exp.nodes.filter((n) => n.type === 'route');
    expect(routes.map((r) => r.label).sort()).toEqual(['GET /api/items', 'POST /api/items']);
    expect(exp.nodes.filter((n) => n.type === 'middleware').map((m) => m.label)).toEqual(['protect']);
    expect(exp.nodes.filter((n) => n.type === 'controller').map((c) => c.label).sort()).toEqual(['create', 'list']);
    expect(exp.edges.some((e) => e.type === 'mounted_at')).toBe(true);
    expect(exp.edges.some((e) => e.type === 'handled_by')).toBe(true);
    expect(exp.edges.some((e) => e.type === 'applies_middleware')).toBe(true);
  });

  it('extractMongoose extracts schema fields/refs, collections, and controller uses_model edges', () => {
    const files = [
      makeFile(
        'server/models/Order.js',
        "import mongoose, { Schema } from 'mongoose'; const orderSchema = new Schema({ user: { type: Schema.Types.ObjectId, ref: 'User' }, total: Number }); export const Order = mongoose.model('Order', orderSchema);"
      ),
      makeFile(
        'server/controllers/orderCtrl.js',
        "import { Order } from '../models/Order.js'; export async function getOrders(req, res) { const list = await Order.find({}); return res.json(list); }"
      ),
    ];

    const { parsedFiles } = parseProjectFiles(files);
    const imp = extractImports(parsedFiles, files.map((f) => f.path));
    const ctrlNodes = [
      {
        id: 'controller:server/controllers/orderCtrl.js:getOrders',
        type: 'controller',
        label: 'getOrders',
        file: 'server/controllers/orderCtrl.js',
        startLine: 1,
        endLine: 1,
        meta: {},
      },
    ];
    const mg = extractMongoose(parsedFiles, imp.symbolTable, ctrlNodes);

    const modelNode = mg.nodes.find((n) => n.type === 'model');
    const collNode = mg.nodes.find((n) => n.type === 'collection');
    expect(modelNode.label).toBe('Order');
    expect(modelNode.meta.refs).toEqual([{ field: 'user', targetModel: 'User' }]);
    expect(collNode.label).toBe('orders');
    expect(mg.edges.some((e) => e.type === 'queries' && e.from === modelNode.id && e.to === collNode.id)).toBe(true);
    expect(mg.edges.some((e) => e.type === 'uses_model' && e.meta.operation === 'find')).toBe(true);
  });

  it('extractReact extracts components, createBrowserRouter pages, and JSX renders edges', () => {
    const files = [
      makeFile('client/Btn.jsx', 'export function Btn() { return <button>Go</button>; }'),
      makeFile('client/Home.jsx', "import { Btn } from './Btn'; export function Home() { return <div><Btn /></div>; }"),
      makeFile(
        'client/router.jsx',
        "import { createBrowserRouter } from 'react-router'; import { Home } from './Home'; export const router = createBrowserRouter([{ path: '/', element: <Home /> }]);"
      ),
    ];

    const { parsedFiles } = parseProjectFiles(files);
    const imp = extractImports(parsedFiles, files.map((f) => f.path));
    const reactRes = extractReact(parsedFiles, imp.symbolTable);

    const homePage = reactRes.nodes.find((n) => n.label === 'Home');
    const btnComp = reactRes.nodes.find((n) => n.label === 'Btn');
    expect(homePage.type).toBe('page');
    expect(homePage.meta.routePath).toBe('/');
    expect(btnComp.type).toBe('component');
    expect(reactRes.edges.some((e) => e.type === 'renders' && e.from === homePage.id && e.to === btnComp.id)).toBe(true);
  });

  it('extractApiCalls normalizes template literals/env prefixes, matches param routes, and marks unmatched calls', () => {
    expect(normalizeApiUrl('http://localhost:5000/api/items/:param?active=true')).toBe('/api/items/:param');
    expect(isRoutePathMatch('/api/items/:param', '/api/items/:id')).toBe(true);

    const files = [
      makeFile(
        'client/Page.jsx',
        "import axios from 'axios'; export function Page() { const id = '1'; axios({ method: 'DELETE', url: `${import.meta.env.VITE_API_URL}/api/items/${id}` }); fetch('/api/missing'); return <div />; }"
      ),
    ];
    const { parsedFiles } = parseProjectFiles(files);
    const imp = extractImports(parsedFiles, files.map((f) => f.path));
    const reactRes = extractReact(parsedFiles, imp.symbolTable);
    const fakeRoutes = [
      {
        id: 'route:server/items.js:DELETE_5',
        type: 'route',
        label: 'DELETE /api/items/:id',
        file: 'server/items.js',
        startLine: 5,
        endLine: 5,
        meta: { method: 'DELETE', path: '/api/items/:id' },
      },
    ];

    const apiRes = extractApiCalls(parsedFiles, imp.symbolTable, reactRes.nodes, fakeRoutes);
    const deleteCall = apiRes.nodes.find((n) => n.label === 'DELETE /api/items/:param');
    const missingCall = apiRes.nodes.find((n) => n.label === 'GET /api/missing');

    expect(deleteCall.meta.unmatched).toBe(false);
    expect(missingCall.meta.unmatched).toBe(true);
    expect(apiRes.edges.some((e) => e.from === deleteCall.id && e.to === fakeRoutes[0].id)).toBe(true);
  });

  it('buildFlows generates request and mirrored response steps', () => {
    const flows = buildFlows({
      nodes: [
        { id: 'page:a:P', type: 'page', label: 'P', file: 'a', startLine: 1, endLine: 1, meta: {} },
        { id: 'api_call:a:2', type: 'api_call', label: 'GET /api/x', file: 'a', startLine: 2, endLine: 2, meta: { method: 'GET', normalizedPath: '/api/x' } },
        { id: 'route:b:3', type: 'route', label: 'GET /api/x', file: 'b', startLine: 3, endLine: 3, meta: { method: 'GET', path: '/api/x' } },
        { id: 'controller:c:4', type: 'controller', label: 'getX', file: 'c', startLine: 4, endLine: 4, meta: {} },
      ],
      edges: [
        { id: 'e1', from: 'page:a:P', to: 'api_call:a:2', type: 'calls_api', meta: { role: 'trigger' } },
        { id: 'e2', from: 'api_call:a:2', to: 'route:b:3', type: 'calls_api', meta: {} },
        { id: 'e3', from: 'route:b:3', to: 'controller:c:4', type: 'handled_by', meta: {} },
      ],
    });

    expect(flows).toHaveLength(1);
    expect(flows[0].title).toBe('GET /api/x');
    expect(flows[0].steps.map((s) => s.direction)).toEqual([
      'request',
      'request',
      'request',
      'request',
      'response',
      'response',
      'response',
    ]);
  });

  it('analyzes a 200-file synthetic MERN repository well under 30 seconds', () => {
    const files = [];
    for (let i = 0; i < 100; i += 1) {
      files.push(
        makeFile(
          `server/src/ctrl${i}.js`,
          `export function handler${i}(req, res) { return res.json({ id: ${i} }); }`
        )
      );
      files.push(
        makeFile(
          `client/src/Comp${i}.jsx`,
          `import axios from 'axios'; export function Comp${i}() { axios.get('/api/item-${i}'); return <div>${i}</div>; }`
        )
      );
    }

    const result = analyzeProjectFiles(files);
    expect(result.stats.filesAnalyzed).toBe(200);
    expect(result.stats.durationMs).toBeLessThan(10000);
  });
});
