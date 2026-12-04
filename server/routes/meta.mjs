import { Router } from 'express';
import { db } from '../db.mjs';
import { bad, withCount } from '../helpers.mjs';

const router = Router();

/* ---------- health ---------- */

router.get('/api/health', async (_req, res) => {
  const cols = await db.collections();
  const docs = await db.documents();
  res.json({
    ok: true,
    name: 'folio',
    version: '1.0.0',
    collections: cols.length,
    docs: docs.length,
    uptime: Math.round(process.uptime()),
    storage: 'mongodb',
  });
});

/* ---------- reset ---------- */

router.post('/api/reset', async (_req, res) => {
  const { seed } = await import('../seed.mjs');
  await db.reset(seed);
  const cols = await db.collections();
  const docs = await db.documents();
  res.json({ ok: true, collections: cols.length, docs: docs.length });
});

export default router;
