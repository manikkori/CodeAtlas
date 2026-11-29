import 'dotenv/config';
import mongoose from 'mongoose';
import { createApp } from './app.js';
import { connectDatabase } from './config/db.js';
import { ensureDemoProjectSeeded } from './services/demoSeedService.js';
import { parseAllowedOrigins } from './utils/env.js';

const PORT = Number(process.env.PORT) || 5000;

async function startServer() {
  const missingVars = ['MONGODB_URI', 'CLERK_SECRET_KEY', 'CLERK_PUBLISHABLE_KEY'].filter(
    (name) => !process.env[name]
  );

  if (missingVars.length > 0) {
    console.error(
      `Missing required environment variables: ${missingVars.join(', ')}`
    );
    process.exit(1);
  }

  const allowedOrigins = parseAllowedOrigins(process.env.CLIENT_URL);
  if (allowedOrigins.length === 0) {
    console.warn(
      'CLIENT_URL is empty in production; all cross-origin browser requests will be blocked.'
    );
  }

  await connectDatabase(process.env.MONGODB_URI);
  console.log('Connected to MongoDB');

  try {
    const { seeded } = await ensureDemoProjectSeeded();
    if (seeded) {
      console.log('Seeded public sample-mern demo project (/s/sample-mern-demo)');
    }
  } catch (err) {
    console.warn('Demo project seeding skipped:', err?.message || err);
  }

  const app = createApp();
  const server = app.listen(PORT, () => {
    console.log(`CodeAtlas API listening on port ${PORT}`);
  });

  async function shutdown(signal) {
    console.log(`${signal} received, shutting down gracefully`);
    server.close(async () => {
      await mongoose.connection.close();
      process.exit(0);
    });
  }

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
