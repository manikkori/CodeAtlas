import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Fallback entrypoint when Render runs from repository root instead of server/.
const rootDir = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
process.chdir(path.join(rootDir, 'server'));

await import('../server/src/server.js');
