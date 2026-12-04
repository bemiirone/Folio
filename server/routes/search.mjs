import { Router } from 'express';
import { db } from '../db.mjs';
import { flatValue, SORTS } from '../helpers.mjs';

const router = Router();

/* ---------- typeahead search ---------- */

router.get('/api/search', async (req, res) => {
  const q = String(req.query['q'] ?? '').trim().toLowerCase();
  const limit = Math.min(
    20,
    Math.max(1, Number(req.query['limit']) || 8),
  );
  const allDocs = await db.documents();

  const meta = async (d) => {
    const c = await db.getCollection(d.collectionId);
    return {
      collectionId: d.collectionId,
      collectionName: c?.name ?? 'Unknown',
      icon: c?.icon ?? 'folder',
      color: c?.color ?? '#5B8CFF',
      schema: c?.schema ?? [],
    };
  };

  const recent = async (d) => {
    const m = await meta(d);
    const first =
      m.schema
        .map((f) => flatValue(d.values[f.key]))
        .find((v) => v.trim()) ?? d.tags.join(', ');
    return {
      doc: d,
      collectionId: m.collectionId,
      collectionName: m.collectionName,
      icon: m.icon,
      color: m.color,
      snippet: first.slice(0, 110),
      matchField: 'Recent',
    };
  };

  if (!q) {
    const sorted = [...allDocs]
      .sort(SORTS.updated_desc)
      .slice(0, 6);
    return res.json(await Promise.all(sorted.map(recent)));
  }

  const hits = [];
  for (const d of [...allDocs].sort(SORTS.updated_desc)) {
    const m = await meta(d);
    let source = null,
      matchField = null;
    if (d.title.toLowerCase().includes(q)) {
      source = d.title;
      matchField = 'Title';
    } else if (
      d.tags.join(' ').toLowerCase().includes(q)
    ) {
      source = d.tags.join(', ');
      matchField = 'Tags';
    } else {
      for (const f of m.schema) {
        const v = flatValue(d.values[f.key]);
        if (v.toLowerCase().includes(q)) {
          source = v;
          matchField = f.label;
          break;
        }
      }
      if (!source) {
        const any = Object.values(d.values)
          .map(flatValue)
          .find((v) => v.toLowerCase().includes(q));
        if (any) {
          source = any;
          matchField = 'Field';
        }
      }
    }
    if (!source) continue;
    const idx = source.toLowerCase().indexOf(q);
    const start = Math.max(0, idx - 32);
    const snippet =
      (start > 0 ? '…' : '') +
      source.slice(start, idx + q.length + 64) +
      (idx + q.length + 64 < source.length ? '…' : '');
    hits.push({
      doc: d,
      collectionId: m.collectionId,
      collectionName: m.collectionName,
      icon: m.icon,
      color: m.color,
      snippet,
      matchField,
    });
    if (hits.length >= limit) break;
  }
  res.json(hits);
});

export default router;
