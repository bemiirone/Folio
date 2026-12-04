import { existsSync } from 'node:fs';
import express from 'express';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { db } from './db.mjs';
import metaRouter from './routes/meta.mjs';
import collectionsRouter from './routes/collections.mjs';
import documentsRouter from './routes/documents.mjs';
import searchRouter from './routes/search.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const PORT = process.env['PORT'] || 3000;

const app = express();

/* ---------- middleware ---------- */

app.use(express.json({ limit: '2mb' }));

// CORS for anyone running `ng serve` without the proxy.
app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,DELETE,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});

// Request logger (skips health to keep output clean).
app.use((req, res, next) => {
  if (req.path === '/api/health') return next();
  const t = Date.now();
  res.on('finish', () =>
    console.log(`${req.method} ${req.originalUrl} → ${res.statusCode} (${Date.now() - t}ms)`),
  );
  next();
});

/* ---------- mount routers ---------- */

app.use(metaRouter);
app.use(collectionsRouter);
app.use(documentsRouter);
app.use(searchRouter);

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

/* ---------- listen (skip for Vercel / Vitest) ---------- */

if (!process.env.VERCEL && !process.env.VITEST) {
  app.listen(PORT, () => {
    console.log(`\n  📒 Folio API → http://localhost:${PORT}/api`);
    console.log(`  → MongoDB: ${process.env.MONGODB_DB ?? 'folio'}\n`);
  });

  process.on('SIGINT', async () => { await db.close(); process.exit(0); });
  process.on('SIGTERM', async () => { await db.close(); process.exit(0); });
}

export { app };
