import { Router } from 'express';
import type { SqliteDb } from '../db/client.js';
import { getDataQualityReport } from '../services/dataQualityService.js';

export function createDataQualityRouter(db: SqliteDb): Router {
  const router = Router();

  router.get('/', (_req, res) => {
    res.json(getDataQualityReport(db));
  });

  return router;
}
