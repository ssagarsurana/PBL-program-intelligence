import fs from 'node:fs';
import path from 'node:path';
import cors from 'cors';
import express, { type Express } from 'express';
import { ORIGINAL_DATA_PATHS, SERVER_CONFIG } from './config.js';
import type { SqliteDb } from './db/client.js';
import { createDashboardRouter } from './routes/dashboard.js';
import { createDataQualityRouter } from './routes/dataQuality.js';
import { createGeographyRouter } from './routes/geography.js';
import { createGrantsRouter } from './routes/grants.js';
import { createMetaRouter } from './routes/meta.js';
import { createReviewRouter } from './routes/review.js';

export function createApp(db: SqliteDb): Express {
  const app = express();
  app.use(cors());
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      ai: SERVER_CONFIG.ai,
    });
  });

  app.use('/api/meta', createMetaRouter(db));
  app.use('/api/dashboard', createDashboardRouter(db));
  app.use('/api/geography', createGeographyRouter(db));
  app.use('/api/grants', createGrantsRouter(db));
  app.use('/api/data-quality', createDataQualityRouter(db));
  app.use('/api/review', createReviewRouter(db));

  // Strict allow-listed evidence image serving (prevents path traversal)
  app.get('/api/evidence/files/:fileName', (req, res) => {
    const requested = req.params.fileName;
    if (!requested || requested.includes('..') || requested.includes('/') || requested.includes('\\')) {
      res.status(400).json({ error: 'Invalid file name.' });
      return;
    }

    // Must be indexed in evidence_media table
    const row = db
      .prepare(`SELECT relative_path FROM evidence_media WHERE file_name = ? LIMIT 1`)
      .get(requested) as { relative_path: string } | undefined;

    if (!row) {
      res.status(404).json({ error: 'Evidence asset not found in index.' });
      return;
    }

    const baseDir = path.resolve(ORIGINAL_DATA_PATHS.evidenceBaseDir);
    const resolved = path.resolve(baseDir, row.relative_path);
    if (!resolved.startsWith(baseDir + path.sep) || !fs.existsSync(resolved)) {
      res.status(404).json({ error: 'Evidence asset file unavailable on disk.' });
      return;
    }

    res.sendFile(resolved);
  });

  // Fallback 404 for unknown API routes
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // Serve the built React screens (client/dist) when they exist.
  // Locally you can still use the Vite dev server on :5173; in deployment
  // (e.g. Render) this lets one web service run both the API and the screens.
  const clientDist = path.resolve(SERVER_CONFIG.clientDistDir);
  const clientIndex = path.join(clientDist, 'index.html');
  if (fs.existsSync(clientIndex)) {
    app.use(express.static(clientDist));
    app.use((req, res, next) => {
      if (req.method !== 'GET') return next();
      res.sendFile(clientIndex);
    });
  }

  // Global error handler
  app.use(
    (
      err: Error,
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction
    ) => {
      console.error('Unhandled server error:', err);
      res.status(500).json({ error: 'Internal server error.' });
    }
  );

  return app;
}
