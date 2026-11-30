import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { ensureDemoSeeded, getDb } from './server/db/database';
import { authRouter } from './server/routes/authRoutes';
import { commerceRouter } from './server/routes/commerceRoutes';
import { intelligenceRouter } from './server/routes/intelligenceRoutes';

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '2mb' }));

  const db = getDb();
  ensureDemoSeeded(db);

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'VyaparVani Operating System',
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api', authRouter);
  app.use('/api', commerceRouter);
  app.use('/api', intelligenceRouter);

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found' });
  });

  return app;
}

async function startServer() {
  const app = createApp();
  const port = Number(process.env.PORT || 3000);
  const distIndex = path.resolve(process.cwd(), 'dist', 'index.html');
  const isProd =
    process.env.NODE_ENV === 'production' ||
    (process.env.npm_lifecycle_event === 'start' && fs.existsSync(distIndex));

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output missing. Run npm run build.');
      }
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`VyaparVani OS listening on http://localhost:${port}`);
  });
}

// Start server only when executed directly (allows tests to import createApp)
const isDirectRun =
  process.argv[1] &&
  (process.argv[1].endsWith('server.ts') || process.argv[1].endsWith('server.js'));

if (isDirectRun) {
  startServer().catch((err) => {
    console.error('Failed to start VyaparVani server:', err);
    process.exit(1);
  });
}
