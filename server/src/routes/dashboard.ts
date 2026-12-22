import { Router } from 'express';
import { z } from 'zod';
import type { SqliteDb } from '../db/client.js';
import {
  getDashboardOverview,
  getMonthlyTrends,
} from '../services/analyticsService.js';

const commonFilterSchema = z.object({
  district: z.string().min(1).optional(),
  block: z.string().min(1).optional(),
  grade: z.enum(['all', '6', '7', '8']).default('all'),
  subjectTaught: z
    .enum(['all', 'Math and Science', 'Science', 'Math', 'Not applicable'])
    .default('all'),
  sessionSubject: z.enum(['all', 'science', 'math']).default('all'),
});

const overviewQuerySchema = commonFilterSchema.extend({
  month: z.string().regex(/^\d{4}-\d{2}$/).default('2025-09'),
});

export function createDashboardRouter(db: SqliteDb): Router {
  const router = Router();

  router.get('/overview', (req, res) => {
    const parsed = overviewQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid query parameters', details: parsed.error.flatten() });
      return;
    }
    res.json(getDashboardOverview(db, parsed.data));
  });

  router.get('/trends', (req, res) => {
    const parsed = commonFilterSchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid query parameters', details: parsed.error.flatten() });
      return;
    }
    res.json(getMonthlyTrends(db, parsed.data));
  });

  return router;
}
