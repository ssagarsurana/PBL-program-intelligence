import { Router } from 'express';
import { z } from 'zod';
import type { SqliteDb } from '../db/client.js';
import {
  getGrantEvidence,
  getGrantFinance,
  getGrantPerformance,
  listGrants,
} from '../services/grantService.js';

const monthQuerySchema = z.object({
  month: z.string().regex(/^\d{4}-\d{2}$/).optional(),
});

const evidenceQuerySchema = z.object({
  grantId: z.string().min(1).optional(),
  month: z.string().regex(/^\d{4}-\d{2}$/).optional(),
});

export function createGrantsRouter(db: SqliteDb): Router {
  const router = Router();

  router.get('/', (_req, res) => {
    res.json({
      scope: 'grant_reporting',
      grants: listGrants(db),
    });
  });

  router.get('/:grantId/performance', (req, res) => {
    const parsed = monthQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid query parameters', details: parsed.error.flatten() });
      return;
    }
    const items = getGrantPerformance(db, req.params.grantId, parsed.data.month);
    if (items.length === 0) {
      res.status(404).json({ error: 'Grant performance records not found for requested parameters.' });
      return;
    }
    res.json({
      scope: 'grant_reporting',
      grantId: req.params.grantId,
      count: items.length,
      records: items,
    });
  });

  router.get('/:grantId/finance', (req, res) => {
    const parsed = monthQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid query parameters', details: parsed.error.flatten() });
      return;
    }
    const items = getGrantFinance(db, req.params.grantId, parsed.data.month);
    if (items.length === 0) {
      res.status(404).json({ error: 'Grant finance records not found for requested parameters.' });
      return;
    }
    res.json({
      scope: 'grant_reporting',
      grantId: req.params.grantId,
      count: items.length,
      records: items,
    });
  });

  router.get('/:grantId/evidence', (req, res) => {
    const parsed = monthQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid query parameters', details: parsed.error.flatten() });
      return;
    }
    res.json(
      getGrantEvidence(db, {
        grantId: req.params.grantId,
        month: parsed.data.month,
      })
    );
  });

  // Flat cross-grant evidence endpoint as well
  router.get('/evidence/all', (req, res) => {
    const parsed = evidenceQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid query parameters', details: parsed.error.flatten() });
      return;
    }
    res.json(getGrantEvidence(db, parsed.data));
  });

  return router;
}
