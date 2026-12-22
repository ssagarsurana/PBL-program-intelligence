import { Router } from 'express';
import type { SqliteDb } from '../db/client.js';
import { getFilterMetadata } from '../services/metaService.js';

export function createMetaRouter(db: SqliteDb): Router {
  const router = Router();

  router.get('/filters', (_req, res) => {
    res.json(getFilterMetadata(db));
  });

  return router;
}
