import { vi, describe, beforeEach, afterEach, it, expect } from 'vitest';
import supertest from 'supertest';

const mockDb = {
  collections: vi.fn(),
  documents: vi.fn(),
  getCollection: vi.fn(),
  getDocument: vi.fn(),
  insertCollection: vi.fn(),
  putCollection: vi.fn(),
  insertDocument: vi.fn(),
  putDocument: vi.fn(),
  putDocuments: vi.fn(),
  countByCollection: vi.fn(),
  documentsByCollection: vi.fn(),
  deleteCollection: vi.fn(),
  deleteDocuments: vi.fn(),
  deleteDocumentsByCollection: vi.fn(),
  reset: vi.fn(),
  close: vi.fn(),
};

vi.mock('./db.mjs', () => ({ db: mockDb }));

const { app } = await import('./index.mjs');
const request = supertest(app);

describe('Folio API', () => {
  beforeEach(() => { vi.clearAllMocks(); });
  afterEach(() => { vi.restoreAllMocks(); });

  const makeCollection = (overrides = {}) => ({
    id: 'col-1', name: 'Test', icon: 'folder', color: '#FFB224',
    description: '', schema: [], createdAt: '2024-01-01T00:00:00Z', updatedAt: '2024-01-01T00:00:00Z', ...overrides,
  });
  const makeDoc = (overrides = {}) => ({
    id: 'doc-1', collectionId: 'col-1', title: 'Test Doc',
    values: {}, tags: [], starred: false, createdAt: '2024-01-01T00:00:00Z', updatedAt: '2024-01-01T00:00:00Z', ...overrides,
  });

  describe('health', () => {
    it('returns health info', async () => {
      mockDb.collections.mockResolvedValue([makeCollection()]);
      mockDb.documents.mockResolvedValue([makeDoc()]);
      const res = await request.get('/api/health').expect(200);
      expect(res.body.ok).toBe(true);
      expect(res.body.storage).toBe('mongodb');
      expect(res.body.collections).toBe(1);
      expect(res.body.docs).toBe(1);
    });
  });

  describe('reset', () => {
    it('resets and returns counts', async () => {
      mockDb.reset.mockResolvedValue(undefined);
      mockDb.collections.mockResolvedValue([]);
      mockDb.documents.mockResolvedValue([]);
      const res = await request.post('/api/reset').expect(200);
      expect(res.body.ok).toBe(true);
      expect(mockDb.reset).toHaveBeenCalled();
    });
  });

  describe('collections', () => {
    it('GET /api/collections returns list with docCounts', async () => {
      mockDb.collections.mockResolvedValue([makeCollection(), makeCollection({ id: 'col-2', name: 'Second' })]);
      mockDb.countByCollection.mockResolvedValue(5);
      const res = await request.get('/api/collections').expect(200);
      expect(res.body.length).toBe(2);
      expect(res.body[0].docCount).toBe(5);
    });

    it('POST /api/collections creates a collection', async () => {
      mockDb.collections.mockResolvedValue([]);
      mockDb.insertCollection.mockResolvedValue(makeCollection({ id: 'new-1', name: 'New' }));
      mockDb.countByCollection.mockResolvedValue(0);
      const res = await request.post('/api/collections').send({ name: 'New' }).expect(201);
      expect(res.body.name).toBe('New');
      expect(mockDb.insertCollection).toHaveBeenCalled();
    });

    it('POST /api/collections returns 400 when name is empty', async () => {
      await request.post('/api/collections').send({ name: '' }).expect(400);
    });

    it('PATCH /api/collections/:id updates a collection', async () => {
      mockDb.getCollection.mockResolvedValue(makeCollection());
      mockDb.putCollection.mockResolvedValue(makeCollection({ name: 'Updated' }));
      mockDb.countByCollection.mockResolvedValue(3);
      const res = await request.patch('/api/collections/col-1').send({ name: 'Updated' }).expect(200);
      expect(res.body.name).toBe('Updated');
      expect(mockDb.putCollection).toHaveBeenCalled();
    });

    it('PATCH /api/collections/:id returns 404 when not found', async () => {
      mockDb.getCollection.mockResolvedValue(null);
      await request.patch('/api/collections/missing').send({ name: 'X' }).expect(404);
    });

    it('DELETE /api/collections/:id removes collection and its docs', async () => {
      const col = makeCollection();
      const doc = makeDoc();
      mockDb.getCollection.mockResolvedValue(col);
      mockDb.documents.mockResolvedValue([doc]);
      mockDb.deleteCollection.mockResolvedValue(undefined);
      mockDb.deleteDocumentsByCollection.mockResolvedValue(undefined);
      const res = await request.delete('/api/collections/col-1').expect(200);
      expect(res.body.collection.id).toBe('col-1');
      expect(res.body.documents.length).toBe(1);
    });

    it('DELETE /api/collections/:id returns 404 when not found', async () => {
      mockDb.getCollection.mockResolvedValue(null);
      await request.delete('/api/collections/missing').expect(404);
    });

    it('POST /api/collections/restore restores a collection', async () => {
      const col = makeCollection();
      mockDb.getCollection
        .mockResolvedValueOnce(null) // doesn't exist yet
        .mockResolvedValue(col); // after restore
      mockDb.putCollection.mockResolvedValue(col);
      mockDb.getDocument.mockResolvedValue(null);
      mockDb.putDocument.mockResolvedValue(makeDoc());
      mockDb.countByCollection.mockResolvedValue(1);
      const res = await request.post('/api/collections/restore')
        .send({ collection: col, documents: [makeDoc()] })
        .expect(200);
      expect(res.body.collection).toBeTruthy();
      expect(res.body.collection.docCount).toBe(1);
    });
  });

  describe('documents', () => {
    it('GET /api/collections/:id/documents returns filtered docs', async () => {
      const doc = makeDoc();
      mockDb.getCollection.mockResolvedValue(makeCollection());
      mockDb.documentsByCollection.mockResolvedValue([doc]);
      const res = await request.get('/api/collections/col-1/documents?sort=updated_desc').expect(200);
      expect(res.body.length).toBe(1);
      expect(res.body[0].title).toBe('Test Doc');
    });

    it('GET /api/collections/:id/documents returns 404 for missing collection', async () => {
      mockDb.getCollection.mockResolvedValue(null);
      await request.get('/api/collections/missing/documents').expect(404);
    });

    it('POST /api/collections/:id/documents creates a document', async () => {
      const col = makeCollection();
      const doc = makeDoc({ id: 'new-doc', title: 'New Doc' });
      mockDb.getCollection.mockResolvedValue(col);
      mockDb.insertDocument.mockResolvedValue(doc);
      mockDb.putCollection.mockResolvedValue(col);
      const res = await request.post('/api/collections/col-1/documents')
        .send({ title: 'New Doc', values: {}, tags: [], starred: false })
        .expect(201);
      expect(res.body.title).toBe('New Doc');
    });

    it('POST /api/collections/:id/documents returns 400 without title', async () => {
      mockDb.getCollection.mockResolvedValue(makeCollection());
      await request.post('/api/collections/col-1/documents').send({ title: '' }).expect(400);
    });

    it('GET /api/documents/:id returns a document', async () => {
      mockDb.getDocument.mockResolvedValue(makeDoc());
      const res = await request.get('/api/documents/doc-1').expect(200);
      expect(res.body.title).toBe('Test Doc');
    });

    it('GET /api/documents/:id returns 404 when not found', async () => {
      mockDb.getDocument.mockResolvedValue(null);
      await request.get('/api/documents/missing').expect(404);
    });

    it('PATCH /api/documents/:id updates a document', async () => {
      mockDb.getDocument.mockResolvedValue(makeDoc());
      mockDb.getCollection.mockResolvedValue(makeCollection());
      mockDb.putDocument.mockResolvedValue(makeDoc({ title: 'Updated' }));
      mockDb.putCollection.mockResolvedValue(makeCollection());
      const res = await request.patch('/api/documents/doc-1').send({ title: 'Updated' }).expect(200);
      expect(res.body.title).toBe('Updated');
    });

    it('DELETE /api/documents/:id removes a document', async () => {
      mockDb.getDocument.mockResolvedValue(makeDoc());
      mockDb.deleteDocuments.mockResolvedValue(undefined);
      const res = await request.delete('/api/documents/doc-1').expect(200);
      expect(res.body.id).toBe('doc-1');
    });

    it('POST /api/documents/bulk-delete removes multiple documents', async () => {
      mockDb.documents.mockResolvedValue([makeDoc({ id: 'doc-1' }), makeDoc({ id: 'doc-2' })]);
      mockDb.deleteDocuments.mockResolvedValue(undefined);
      const res = await request.post('/api/documents/bulk-delete')
        .send({ ids: ['doc-1', 'doc-2'] })
        .expect(200);
      expect(res.body.documents.length).toBe(2);
    });

    it('POST /api/documents/restore restores documents', async () => {
      mockDb.getCollection.mockResolvedValue(makeCollection());
      mockDb.getDocument.mockResolvedValue(null);
      mockDb.putDocument.mockResolvedValue(makeDoc());
      const res = await request.post('/api/documents/restore')
        .send({ documents: [makeDoc()] })
        .expect(200);
      expect(res.body.documents.length).toBe(1);
    });
  });

  describe('search', () => {
    it('GET /api/search returns recent docs when no query', async () => {
      mockDb.documents.mockResolvedValue([makeDoc({ title: 'Recent Doc' })]);
      mockDb.getCollection.mockResolvedValue(makeCollection());
      const res = await request.get('/api/search').expect(200);
      expect(res.body.length).toBe(1);
      expect(res.body[0].matchField).toBe('Recent');
    });

    it('GET /api/search returns matching docs with snippets', async () => {
      mockDb.documents.mockResolvedValue([makeDoc({ title: 'Heron at the pond' })]);
      mockDb.getCollection.mockResolvedValue(makeCollection());
      const res = await request.get('/api/search?q=heron').expect(200);
      expect(res.body.length).toBe(1);
      expect(res.body[0].matchField).toBe('Title');
      expect(res.body[0].snippet).toContain('Heron');
    });

    it('GET /api/search respects the limit param', async () => {
      const docs = Array.from({ length: 10 }, (_, i) => makeDoc({ id: `doc-${i}`, title: `Heron ${i}` }));
      mockDb.documents.mockResolvedValue(docs);
      mockDb.getCollection.mockResolvedValue(makeCollection());
      const res = await request.get('/api/search?q=heron&limit=3').expect(200);
      expect(res.body.length).toBe(3);
    });
  });

  describe('error handling', () => {
    it('returns 404 for unknown API routes', async () => {
      const res = await request.get('/api/unknown').expect(404);
      expect(res.body.message).toContain('Unknown');
    });
  });
});
