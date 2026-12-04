import { randomUUID } from 'node:crypto';
import { db } from './db.mjs';

/* ---------- constants ---------- */

export const FIELD_TYPES = new Set([
  'text', 'textarea', 'number', 'date', 'select', 'tags', 'toggle', 'email',
]);

export const PALETTE = [
  '#FFB224', '#F04A32', '#5B8CFF', '#23C48E',
  '#E86BD0', '#9D7BFF', '#B7E34D', '#39C6E8',
];

export const SORTS = {
  updated_desc: (a, b) => b.updatedAt.localeCompare(a.updatedAt),
  updated_asc: (a, b) => a.updatedAt.localeCompare(b.updatedAt),
  title_asc: (a, b) => a.title.localeCompare(b.title),
  created_desc: (a, b) => b.createdAt.localeCompare(a.createdAt),
};

/* ---------- small utils ---------- */

export const now = () => new Date().toISOString();

export const flatValue = (v) =>
  Array.isArray(v) ? v.join(' ') : v == null ? '' : String(v);

/* ---------- response helpers ---------- */

export const bad = (res, message) => res.status(400).json({ message });

export const missing = (res, what) =>
  res.status(404).json({ message: `${what} not found.` });

/* ---------- db wrappers ---------- */

export const withCount = async (c) => ({
  ...c,
  docCount: await db.countByCollection(c.id),
});

export const touch = async (c) => {
  c.updatedAt = now();
  await db.putCollection(c);
};

/* ---------- schema sanitizer ---------- */

export function sanitizeSchema(raw) {
  if (!Array.isArray(raw)) return null;
  const seen = new Set();
  const out = [];
  for (const f of raw.slice(0, 40)) {
    if (!f || typeof f !== 'object') continue;
    let key = String(f.key ?? '')
      .toLowerCase()
      .replace(/[^a-z0-9_]/g, '_')
      .replace(/^_+|_+$/g, '');
    if (!/^[a-z][a-z0-9_]*$/.test(key) || !FIELD_TYPES.has(f.type)) continue;
    while (seen.has(key)) key += '_2';
    seen.add(key);
    out.push({
      id: typeof f.id === 'string' && f.id ? f.id : randomUUID().slice(0, 8),
      key,
      label: String(f.label ?? key).slice(0, 80) || key,
      type: f.type,
      required: Boolean(f.required),
      ...(f.type === 'select'
        ? {
            options: Array.isArray(f.options)
              ? f.options
                  .map((o) => String(o).slice(0, 60))
                  .filter(Boolean)
                  .slice(0, 24)
              : [],
          }
        : {}),
      ...(f.type === 'number'
        ? {
            min: Number.isFinite(f.min) ? f.min : null,
            max: Number.isFinite(f.max) ? f.max : null,
          }
        : {}),
      ...(f.placeholder
        ? { placeholder: String(f.placeholder).slice(0, 120) }
        : {}),
    });
  }
  return out;
}

/* ---------- document input validator ---------- */

export function docInput(body, res) {
  const title = String(body?.title ?? '').trim();
  if (!title) {
    bad(res, 'A document needs a title.');
    return null;
  }
  const values = {};
  if (body?.values && typeof body.values === 'object') {
    for (const [k, v] of Object.entries(body.values)) {
      if (['__proto__', 'constructor', 'prototype'].includes(k)) continue;
      values[k] = v;
    }
  }
  const tags = [
    ...new Set(
      (Array.isArray(body?.tags) ? body.tags : [])
        .map((t) => String(t).trim().toLowerCase())
        .filter(Boolean),
    ),
  ].slice(0, 12);
  return {
    title: title.slice(0, 160),
    values,
    tags,
    starred: Boolean(body?.starred),
  };
}
