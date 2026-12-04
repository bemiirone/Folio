import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import { db } from '../db.mjs';
import {
  bad,
  docInput,
  missing,
  now,
  SORTS,
  touch,
} from '../helpers.mjs';

const router = Router();

/* ---------- list by collection ---------- */

router.get('/api/collections/:id/documents', async (req, res) => {
  const col = await db.getCollection(req.params.id);
  if (!col) return missing(res, 'Collection');
  const q = String(req.query['q'] ?? '').trim().toLowerCase();
  const tag =
    String(req.query['tag'] ?? '').trim().toLowerCase() || null;
  const starred = req.query['starred'] === '1';
  const sortFn =
    SORTS[String(req.query['sort'] ?? 'updated_desc')] ??
    SORTS.updated_desc;
  const docs = await db.documentsByCollection(col.id, {
    q,
    tag,
    starred,
    sortFn,
  });
  res.json(docs);
});

/* ---------- create document ---------- */

router.post('/api/collections/:id/documents', async (req, res) => {
  const col = await db.getCollection(req.params.id);
  if (!col) return missing(res, 'Collection');
  const input = docInput(req.body, res);
  if (!input) return;
  const doc = {
    id: randomUUID(),
    collectionId: col.id,
    ...input,
    createdAt: now(),
    updatedAt: now(),
  };
  await db.insertDocument(doc);
  await touch(col);
  res.status(201).json(doc);
});

/* ---------- get document ---------- */

router.get('/api/documents/:id', async (req, res) => {
  const doc = await db.getDocument(req.params.id);
  if (!doc) return missing(res, 'Document');
  res.json(doc);
});

/* ---------- update document ---------- */

router.patch('/api/documents/:id', async (req, res) => {
  const doc = await db.getDocument(req.params.id);
  if (!doc) return missing(res, 'Document');
  const b = req.body ?? {};
  if (b.title !== undefined) {
    const title = String(b.title).trim();
    if (!title) return bad(res, 'A document needs a title.');
    doc.title = title.slice(0, 160);
  }
  if (b.values !== undefined && typeof b.values === 'object') {
    const clean = {};
    for (const [k, v] of Object.entries(b.values)) {
      if (['__proto__', 'constructor', 'prototype'].includes(k))
        continue;
      clean[k] = v;
    }
    doc.values = clean;
  }
  if (b.tags !== undefined)
    doc.tags = [
      ...new Set(
        (Array.isArray(b.tags) ? b.tags : [])
          .map((t) => String(t).trim().toLowerCase())
          .filter(Boolean),
      ),
    ].slice(0, 12);
  if (b.starred !== undefined) doc.starred = Boolean(b.starred);
  doc.updatedAt = now();
  const col = await db.getCollection(doc.collectionId);
  if (col) await touch(col);
  await db.putDocument(doc);
  res.json(doc);
});

/* ---------- delete document ---------- */

router.delete('/api/documents/:id', async (req, res) => {
  const doc = await db.getDocument(req.params.id);
  if (!doc) return missing(res, 'Document');
  await db.deleteDocuments([doc.id]);
  res.json(doc);
});

/* ---------- bulk delete ---------- */

router.post('/api/documents/bulk-delete', async (req, res) => {
  const ids = Array.isArray(req.body?.ids) ? req.body.ids : [];
  const docs = await db
    .documents()
    .then((d) => d.filter((x) => ids.includes(x.id)));
  await db.deleteDocuments(ids);
  res.json({ documents: docs });
});

/* ---------- restore documents ---------- */

router.post('/api/documents/restore', async (req, res) => {
  const inserted = [];
  for (const d of Array.isArray(req.body?.documents)
    ? req.body.documents
    : []) {
    if (
      d?.id &&
      d?.collectionId &&
      (await db.getCollection(d.collectionId)) &&
      !(await db.getDocument(d.id))
    ) {
      await db.putDocument(d);
      inserted.push(d);
    }
  }
  res.json({ documents: inserted });
});

export default router;
