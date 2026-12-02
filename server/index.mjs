import { existsSync } from 'node:fs';
import express from 'express';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { db } from './db.mjs';
import { seed } from './seed.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const PORT = process.env['PORT'] || 3000;

const app = express();
app.use(express.json({ limit: '2mb' }));

// CORS for anyone running `ng serve` without the proxy; harmless with it.
app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,DELETE,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});

app.use((req, res, next) => {
  if (req.path === '/api/health') return next();
  const t = Date.now();
  res.on('finish', () => console.log(`${req.method} ${req.originalUrl} → ${res.statusCode} (${Date.now() - t}ms)`));
  next();
});

/* ---------- helpers ---------- */

const FIELD_TYPES = new Set(['text', 'textarea', 'number', 'date', 'select', 'tags', 'toggle', 'email']);
const PALETTE = ['#FFB224', '#F04A32', '#5B8CFF', '#23C48E', '#E86BD0', '#9D7BFF', '#B7E34D', '#39C6E8'];
const SORTS = {
  updated_desc: (a, b) => b.updatedAt.localeCompare(a.updatedAt),
  updated_asc: (a, b) => a.updatedAt.localeCompare(b.updatedAt),
  title_asc: (a, b) => a.title.localeCompare(b.title),
  created_desc: (a, b) => b.createdAt.localeCompare(a.createdAt),
};

const now = () => new Date().toISOString();
const bad = (res, message) => res.status(400).json({ message });
const missing = (res, what) => res.status(404).json({ message: `${what} not found.` });
const withCount = async (c) => ({ ...c, docCount: await db.countByCollection(c.id) });
const touch = async (c) => { c.updatedAt = now(); await db.putCollection(c); };

const flatValue = (v) => Array.isArray(v) ? v.join(' ') : v == null ? '' : String(v);
const docHaystack = (d) => [d.title, d.tags.join(' '), ...Object.values(d.values).map(flatValue)].join(' \u0001 ').toLowerCase();

function sanitizeSchema(raw) {
  if (!Array.isArray(raw)) return null;
  const seen = new Set();
  const out = [];
  for (const f of raw.slice(0, 40)) {
    if (!f || typeof f !== 'object') continue;
    let key = String(f.key ?? '').toLowerCase().replace(/[^a-z0-9_]/g, '_').replace(/^_+|_+$/g, '');
    if (!/^[a-z][a-z0-9_]*$/.test(key) || !FIELD_TYPES.has(f.type)) continue;
    while (seen.has(key)) key += '_2';
    seen.add(key);
    out.push({
      id: typeof f.id === 'string' && f.id ? f.id : randomUUID().slice(0, 8),
      key,
      label: String(f.label ?? key).slice(0, 80) || key,
      type: f.type,
      required: Boolean(f.required),
      ...(f.type === 'select' ? { options: (Array.isArray(f.options) ? f.options : []).map((o) => String(o).slice(0, 60)).filter(Boolean).slice(0, 24) } : {}),
      ...(f.type === 'number' ? { min: Number.isFinite(f.min) ? f.min : null, max: Number.isFinite(f.max) ? f.max : null } : {}),
      ...(f.placeholder ? { placeholder: String(f.placeholder).slice(0, 120) } : {}),
    });
  }
  return out;
}

function docInput(body, res) {
  const title = String(body?.title ?? '').trim();
  if (!title) { bad(res, 'A document needs a title.'); return null; }
  const values = {};
  if (body?.values && typeof body.values === 'object') {
    for (const [k, v] of Object.entries(body.values)) {
      if (['__proto__', 'constructor', 'prototype'].includes(k)) continue;
      values[k] = v;
    }
  }
  const tags = [...new Set((Array.isArray(body?.tags) ? body.tags : []).map((t) => String(t).trim().toLowerCase()).filter(Boolean))].slice(0, 12);
  return { title: title.slice(0, 160), values, tags, starred: Boolean(body?.starred) };
}

/* ---------- health & meta ---------- */

app.get('/api/health', async (_req, res) => {
  const cols = await db.collections();
  const docs = await db.documents();
  res.json({
    ok: true, name: 'folio', version: '1.0.0',
    collections: cols.length, docs: docs.length,
    uptime: Math.round(process.uptime()), storage: 'mongodb',
  });
});

app.post('/api/reset', async (_req, res) => {
  await db.reset(seed);
  const cols = await db.collections();
  const docs = await db.documents();
  res.json({ ok: true, collections: cols.length, docs: docs.length });
});

/* ---------- collections ---------- */

app.get('/api/collections', async (_req, res) => {
  const cols = await db.collections();
  const withCounts = await Promise.all(cols.map(withCount));
  res.json(withCounts.sort((a, b) => a.createdAt.localeCompare(b.createdAt)));
});

app.post('/api/collections', async (req, res) => {
  const name = String(req.body?.name ?? '').trim();
  if (!name) return bad(res, 'A collection needs a name.');
  const col = {
    id: randomUUID(), name: name.slice(0, 60),
    description: String(req.body?.description ?? '').slice(0, 200),
    icon: req.body?.icon ?? 'folder',
    color: /^#[0-9a-fA-F]{6}$/.test(req.body?.color ?? '') ? req.body.color : PALETTE[(await db.collections()).length % PALETTE.length],
    schema: sanitizeSchema(req.body?.schema ?? []) ?? [],
    createdAt: now(), updatedAt: now(),
  };
  await db.insertCollection(col);
  res.status(201).json(await withCount(col));
});

app.patch('/api/collections/:id', async (req, res) => {
  const col = await db.getCollection(req.params.id);
  if (!col) return missing(res, 'Collection');
  const b = req.body ?? {};
  if (b.name !== undefined) {
    const name = String(b.name).trim();
    if (!name) return bad(res, 'A collection needs a name.');
    col.name = name.slice(0, 60);
  }
  if (b.description !== undefined) col.description = String(b.description).slice(0, 200);
  if (b.icon !== undefined) col.icon = b.icon;
  if (b.color !== undefined && /^#[0-9a-fA-F]{6}$/.test(b.color)) col.color = b.color;
  if (b.schema !== undefined) {
    const schema = sanitizeSchema(b.schema);
    if (!schema) return bad(res, 'Schema must be an array of field definitions.');
    col.schema = schema;
  }
  col.updatedAt = now();
  await db.putCollection(col);
  res.json(await withCount(col));
});

app.delete('/api/collections/:id', async (req, res) => {
  const col = await db.getCollection(req.params.id);
  if (!col) return missing(res, 'Collection');
  const documents = await db.documents().then((d) => d.filter((x) => x.collectionId === col.id));
  await Promise.all([
    db.deleteCollection(col.id),
    db.deleteDocumentsByCollection(col.id),
  ]);
  res.json({ collection: col, documents });
});

app.post('/api/collections/restore', async (req, res) => {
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
  res.json({ collection: await withCount(restored), documents: inserted });
});

/* ---------- documents ---------- */

app.get('/api/collections/:id/documents', async (req, res) => {
  const col = await db.getCollection(req.params.id);
  if (!col) return missing(res, 'Collection');
  const q = String(req.query['q'] ?? '').trim().toLowerCase();
  const tag = String(req.query['tag'] ?? '').trim().toLowerCase() || null;
  const starred = req.query['starred'] === '1';
  const sortFn = SORTS[String(req.query['sort'] ?? 'updated_desc')] ?? SORTS.updated_desc;
  const docs = await db.documentsByCollection(col.id, { q, tag, starred, sortFn });
  res.json(docs);
});

app.post('/api/collections/:id/documents', async (req, res) => {
  const col = await db.getCollection(req.params.id);
  if (!col) return missing(res, 'Collection');
  const input = docInput(req.body, res);
  if (!input) return;
  const doc = { id: randomUUID(), collectionId: col.id, ...input, createdAt: now(), updatedAt: now() };
  await db.insertDocument(doc);
  await touch(col);
  res.status(201).json(doc);
});

app.get('/api/documents/:id', async (req, res) => {
  const doc = await db.getDocument(req.params.id);
  if (!doc) return missing(res, 'Document');
  res.json(doc);
});

app.patch('/api/documents/:id', async (req, res) => {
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
      if (['__proto__', 'constructor', 'prototype'].includes(k)) continue;
      clean[k] = v;
    }
    doc.values = clean;
  }
  if (b.tags !== undefined) doc.tags = [...new Set((Array.isArray(b.tags) ? b.tags : []).map((t) => String(t).trim().toLowerCase()).filter(Boolean))].slice(0, 12);
  if (b.starred !== undefined) doc.starred = Boolean(b.starred);
  doc.updatedAt = now();
  const col = await db.getCollection(doc.collectionId);
  if (col) await touch(col);
  await db.putDocument(doc);
  res.json(doc);
});

app.delete('/api/documents/:id', async (req, res) => {
  const doc = await db.getDocument(req.params.id);
  if (!doc) return missing(res, 'Document');
  await db.deleteDocuments([doc.id]);
  res.json(doc);
});

app.post('/api/documents/bulk-delete', async (req, res) => {
  const ids = Array.isArray(req.body?.ids) ? req.body.ids : [];
  const docs = await db.documents().then((d) => d.filter((x) => ids.includes(x.id)));
  await db.deleteDocuments(ids);
  res.json({ documents: docs });
});

app.post('/api/documents/restore', async (req, res) => {
  const inserted = [];
  for (const d of Array.isArray(req.body?.documents) ? req.body.documents : []) {
    if (d?.id && d?.collectionId && (await db.getCollection(d.collectionId)) && !(await db.getDocument(d.id))) {
      await db.putDocument(d);
      inserted.push(d);
    }
  }
  res.json({ documents: inserted });
});

/* ---------- typeahead search ---------- */

app.get('/api/search', async (req, res) => {
  const q = String(req.query['q'] ?? '').trim().toLowerCase();
  const limit = Math.min(20, Math.max(1, Number(req.query['limit']) || 8));
  const allDocs = await db.documents();

  const meta = async (d) => {
    const c = await db.getCollection(d.collectionId);
    return { collectionId: d.collectionId, collectionName: c?.name ?? 'Unknown', icon: c?.icon ?? 'folder', color: c?.color ?? '#5B8CFF', schema: c?.schema ?? [] };
  };
  const recent = async (d) => {
    const m = await meta(d);
    const first = m.schema.map((f) => flatValue(d.values[f.key])).find((v) => v.trim()) ?? d.tags.join(', ');
    return { doc: d, collectionId: m.collectionId, collectionName: m.collectionName, icon: m.icon, color: m.color, snippet: first.slice(0, 110), matchField: 'Recent' };
  };

  if (!q) {
    const sorted = [...allDocs].sort(SORTS.updated_desc).slice(0, 6);
    return res.json(await Promise.all(sorted.map(recent)));
  }

  const hits = [];
  for (const d of [...allDocs].sort(SORTS.updated_desc)) {
    const m = await meta(d);
    let source = null, matchField = null;
    if (d.title.toLowerCase().includes(q)) { source = d.title; matchField = 'Title'; }
    else if (d.tags.join(' ').toLowerCase().includes(q)) { source = d.tags.join(', '); matchField = 'Tags'; }
    else {
      for (const f of m.schema) {
        const v = flatValue(d.values[f.key]);
        if (v.toLowerCase().includes(q)) { source = v; matchField = f.label; break; }
      }
      if (!source) {
        const any = Object.values(d.values).map(flatValue).find((v) => v.toLowerCase().includes(q));
        if (any) { source = any; matchField = 'Field'; }
      }
    }
    if (!source) continue;
    const idx = source.toLowerCase().indexOf(q);
    const start = Math.max(0, idx - 32);
    const snippet = (start > 0 ? '…' : '') + source.slice(start, idx + q.length + 64) + (idx + q.length + 64 < source.length ? '…' : '');
    hits.push({ doc: d, collectionId: m.collectionId, collectionName: m.collectionName, icon: m.icon, color: m.color, snippet, matchField });
    if (hits.length >= limit) break;
  }
  res.json(hits);
});

/* ---------- api 404 + errors ---------- */

app.use('/api', (_req, res) => res.status(404).json({ message: 'Unknown API route.' }));
app.use((err, _req, res, _next) => {
  console.error('[folio-api]', err);
  res.status(500).json({ message: 'Internal server error.' });
});

/* ---------- serve the built app when dist exists ---------- */

const dist = join(here, '..', 'dist', 'folio', 'browser');
if (existsSync(join(dist, 'index.html'))) {
  app.use(express.static(dist));
  app.use((req, res, next) => {
    if (req.method !== 'GET' || req.path.startsWith('/api')) return next();
    res.sendFile(join(dist, 'index.html'));
  });
}

app.listen(PORT, async () => {
  const cols = await db.collections();
  const docs = await db.documents();
  console.log('');
  console.log('  📒 Folio local API');
  console.log(`  → http://localhost:${PORT}/api  ·  storage: mongodb`);
  console.log(`  → ${cols.length} collections, ${docs.length} documents`);
  if (existsSync(join(dist, 'index.html'))) console.log(`  → serving built app at http://localhost:${PORT}`);
  console.log('  → ng serve proxies /api here automatically (proxy.conf.json)');
  console.log('');
});

process.on('SIGINT', async () => { await db.close(); process.exit(0); });
process.on('SIGTERM', async () => { await db.close(); process.exit(0); });
