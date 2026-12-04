import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import { db } from '../db.mjs';
import { bad, missing, now, PALETTE, sanitizeSchema, withCount } from '../helpers.mjs';

const router = Router();

/* ---------- list ---------- */

router.get('/api/collections', async (_req, res) => {
  const cols = await db.collections();
  const withCounts = await Promise.all(cols.map(withCount));
  res.json(
    withCounts.sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
  );
});

/* ---------- create ---------- */

router.post('/api/collections', async (req, res) => {
  const name = String(req.body?.name ?? '').trim();
  if (!name) return bad(res, 'A collection needs a name.');
  const existing = await db.collections();
  const col = {
    id: randomUUID(),
    name: name.slice(0, 60),
    description: String(req.body?.description ?? '').slice(0, 200),
    icon: req.body?.icon ?? 'folder',
    color: /^#[0-9a-fA-F]{6}$/.test(req.body?.color ?? '')
      ? req.body.color
      : PALETTE[existing.length % PALETTE.length],
    schema: sanitizeSchema(req.body?.schema ?? []) ?? [],
    createdAt: now(),
    updatedAt: now(),
  };
  await db.insertCollection(col);
  res.status(201).json(await withCount(col));
});

/* ---------- update ---------- */

router.patch('/api/collections/:id', async (req, res) => {
  const col = await db.getCollection(req.params.id);
  if (!col) return missing(res, 'Collection');
  const b = req.body ?? {};
  if (b.name !== undefined) {
    const name = String(b.name).trim();
    if (!name) return bad(res, 'A collection needs a name.');
    col.name = name.slice(0, 60);
  }
  if (b.description !== undefined)
    col.description = String(b.description).slice(0, 200);
  if (b.icon !== undefined) col.icon = b.icon;
  if (b.color !== undefined && /^#[0-9a-fA-F]{6}$/.test(b.color))
    col.color = b.color;
  if (b.schema !== undefined) {
    const schema = sanitizeSchema(b.schema);
    if (!schema)
      return bad(res, 'Schema must be an array of field definitions.');
    col.schema = schema;
  }
  col.updatedAt = now();
  await db.putCollection(col);
  res.json(await withCount(col));
});

/* ---------- delete ---------- */

router.delete('/api/collections/:id', async (req, res) => {
  const col = await db.getCollection(req.params.id);
  if (!col) return missing(res, 'Collection');
  const documents = await db
    .documents()
    .then((d) => d.filter((x) => x.collectionId === col.id));
  await Promise.all([
    db.deleteCollection(col.id),
    db.deleteDocumentsByCollection(col.id),
  ]);
  res.json({ collection: col, documents });
});

/* ---------- restore ---------- */

router.post('/api/collections/restore', async (req, res) => {
  const { collection, documents } = req.body ?? {};
  if (!collection?.id) return bad(res, 'Nothing to restore.');
  const existing = await db.getCollection(collection.id);
  if (!existing) await db.putCollection(collection);
  const inserted = [];
  for (const d of Array.isArray(documents) ? documents : []) {
    if (d?.id && !(await db.getDocument(d.id))) {
      await db.putDocument(d);
      inserted.push(d);
    }
  }
  const restored = await db.getCollection(collection.id);
  res.json({
    collection: await withCount(restored),
    documents: inserted,
  });
});

export default router;
