import { Router } from 'express';
import { z } from 'zod';
import type { SqliteDb } from '../db/client.js';
import { getMonthlyReviewSummary } from '../services/reviewService.js';

const summaryQuerySchema = z.object({
  month: z.string().regex(/^\d{4}-\d{2}$/).default('2025-09'),
  district: z.string().min(1).optional(),
  block: z.string().min(1).optional(),
  grade: z.enum(['all', '6', '7', '8']).default('all'),
  subjectTaught: z
    .enum(['all', 'Math and Science', 'Science', 'Math', 'Not applicable'])
    .default('all'),
  sessionSubject: z.enum(['all', 'science', 'math']).default('all'),
});

export function createReviewRouter(db: SqliteDb): Router {
  const router = Router();

  // GET /api/review/summary?month=2025-09&district=...&block=...
  router.get('/summary', (req, res) => {
    const parsed = summaryQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid query parameters', details: parsed.error.flatten() });
      return;
    }
    res.json(getMonthlyReviewSummary(db, parsed.data));
  });

  return router;
}
