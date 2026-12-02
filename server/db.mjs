import { MongoClient } from 'mongodb';

const uri = process.env.MONGODB_URI;
const dbName = process.env.MONGODB_DB ?? 'folio';

let client = null;

let clientPromise = null;

function getClient() {
  if (!uri) throw new Error('MONGODB_URI is not set.');
  if (!clientPromise) {
    const c = new MongoClient(uri, {
      maxPoolSize: 5,
      serverSelectionTimeoutMS: 8000,
    });
    clientPromise = c.connect().catch((err) => {
      clientPromise = null;
      throw err;
    });
  }
  return clientPromise;
}

async function getDb() {
  const c = await getClient();
  return c.db(dbName);
}

const noMongoId = { projection: { _id: 0 } };
const flatValue = (v) => (Array.isArray(v) ? v.join(' ') : v == null ? '' : String(v));
const docHaystack = (d) =>
  [d.title, (d.tags ?? []).join(' '), ...Object.values(d.values ?? {}).map(flatValue)]
    .join(' \u0001 ')
    .toLowerCase();

export class MongoDb {
  async collections() {
    const db = await getDb();
    return db.collection('collections').find({}, noMongoId).toArray();
  }

  async documents() {
    const db = await getDb();
    return db.collection('documents').find({}, noMongoId).toArray();
  }

  async getCollection(id) {
    const db = await getDb();
    return db.collection('collections').findOne({ id }, noMongoId);
  }

  async getDocument(id) {
    const db = await getDb();
    return db.collection('documents').findOne({ id }, noMongoId);
  }

  async insertCollection(col) {
    const db = await getDb();
    const record = { ...col };
    delete record._id;
    await db.collection('collections').insertOne(record);
    return record;
  }

  async putCollection(col) {
    const db = await getDb();
    const record = { ...col };
    delete record._id;
    await db
      .collection('collections')
      .updateOne({ id: record.id }, { $set: record }, { upsert: true });
    return record;
  }

  async insertDocument(doc) {
    const db = await getDb();
    const record = { ...doc };
    delete record._id;
    await db.collection('documents').insertOne(record);
    return record;
  }

  async putDocument(doc) {
    const db = await getDb();
    const record = { ...doc };
    delete record._id;
    await db
      .collection('documents')
      .updateOne({ id: record.id }, { $set: record }, { upsert: true });
    return record;
  }

  async putDocuments(docs) {
    if (!docs.length) return;
    const db = await getDb();
    await db.collection('documents').bulkWrite(
      docs.map((doc) => {
        const record = { ...doc };
        delete record._id;
        return {
          updateOne: {
            filter: { id: record.id },
            update: { $set: record },
            upsert: true,
          },
        };
      }),
    );
  }

  async countByCollection(collectionId) {
    const db = await getDb();
    return db.collection('documents').countDocuments({ collectionId });
  }

  async documentsByCollection(collectionId, { q, tag, starred, sortFn } = {}) {
    const db = await getDb();
    const filter = { collectionId };
    if (starred) filter.starred = true;
    if (tag) filter.tags = tag;
    let docs = await db.collection('documents').find(filter, noMongoId).toArray();
    if (q) {
      const lower = q.toLowerCase();
      docs = docs.filter((d) => docHaystack(d).includes(lower));
    }
    if (sortFn) docs.sort(sortFn);
    return docs;
  }

  async deleteCollection(id) {
    const db = await getDb();
    await db.collection('collections').deleteOne({ id });
  }

  async deleteDocuments(ids) {
    if (!ids.length) return;
    const db = await getDb();
    await db.collection('documents').deleteMany({ id: { $in: ids } });
  }

  async deleteDocumentsByCollection(collectionId) {
    const db = await getDb();
    await db.collection('documents').deleteMany({ collectionId });
  }

  async reset(seedFn) {
    const data = seedFn();
    const db = await getDb();
    await Promise.all([
      db.collection('collections').deleteMany({}),
      db.collection('documents').deleteMany({}),
    ]);
    if (data.collections?.length) {
      await db.collection('collections').insertMany(data.collections);
    }
    if (data.documents?.length) {
      await db.collection('documents').insertMany(data.documents);
    }
  }

  async close() {
    if (!clientPromise) return;
    const c = await clientPromise.catch(() => null);
    clientPromise = null;
    if (c) await c.close();
  }
}

export const db = new MongoDb();
