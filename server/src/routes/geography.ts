import { Router } from 'express';
import { z } from 'zod';
import type { SqliteDb } from '../db/client.js';
import {
  getGeographyPerformance,
  getSchoolDrilldown,
} from '../services/geographyService.js';

const baseQuerySchema = z.object({
  month: z.string().regex(/^\d{4}-\d{2}$/).default('2025-09'),
  district: z.string().min(1).optional(),
  block: z.string().min(1).optional(),
  grade: z.enum(['all', '6', '7', '8']).default('all'),
  subjectTaught: z
    .enum(['all', 'Math and Science', 'Science', 'Math', 'Not applicable'])
    .default('all'),
  sessionSubject: z.enum(['all', 'science', 'math']).default('all'),
});

const performanceQuerySchema = baseQuerySchema.extend({
  level: z.enum(['district', 'block']).default('district'),
  minSchools: z.coerce.number().int().min(1).max(500).default(1),
  sortBy: z
    .enum(['attendancePct', 'participationPct', 'evidencePct', 'gapToOnTrackPp', 'schoolCount'])
    .default('attendancePct'),
  order: z.enum(['asc', 'desc']).default('asc'),
  limit: z.coerce.number().int().min(1).max(500).optional(),
});

const schoolsQuerySchema = baseQuerySchema.extend({
  riskStatus: z.enum(['On Track', 'Behind', 'At Risk', 'Critical']).optional(),
  search: z.string().optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(25),
});

export function createGeographyRouter(db: SqliteDb): Router {
  const router = Router();

  router.get('/performance', (req, res) => {
    const parsed = performanceQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid query parameters', details: parsed.error.flatten() });
      return;
    }
    res.json(getGeographyPerformance(db, parsed.data));
  });

  router.get('/schools', (req, res) => {
    const parsed = schoolsQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid query parameters', details: parsed.error.flatten() });
      return;
    }
    res.json(getSchoolDrilldown(db, parsed.data));
  });

  return router;
}
