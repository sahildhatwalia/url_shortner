require('dotenv').config();
const Link = require('../models/Link');
const connectDB = require('../config/db');
const { encryptUrl } = require('../utils/encryption');

const BATCH_SIZE = 500;

async function migrate() {
  await connectDB();
  let batch = [];
  let migrated = 0;

  const flush = async () => {
    if (!batch.length) return;
    await Link.collection.bulkWrite(batch, { ordered: true });
    migrated += batch.length;
    batch = [];
  };

  try {
    const cursor = Link.collection
      .find({ originalUrl: { $exists: true } })
      .batchSize(BATCH_SIZE);
    for await (const link of cursor) {
      if (typeof link.originalUrl !== 'string') {
        throw new Error(`Link ${link._id} has an invalid plaintext destination URL`);
      }
      batch.push({
        updateOne: {
          filter: { _id: link._id, originalUrl: link.originalUrl },
          update: {
            $set: { originalUrlEncrypted: encryptUrl(link.originalUrl) },
            $unset: { originalUrl: '' },
          },
        },
      });
      if (batch.length >= BATCH_SIZE) await flush();
    }
    await flush();

    const remaining = await Link.collection.countDocuments({ originalUrl: { $exists: true } });
    if (remaining) throw new Error(`${remaining} plaintext destination URLs remain; rerun the migration`);
    console.log(`Encrypted ${migrated} destination URL(s)`);
  } finally {
    await Link.db.close();
  }
}

migrate().catch((error) => {
  console.error('Link URL encryption migration failed:', error.message);
  process.exitCode = 1;
});
