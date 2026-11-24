/**
 * Local test database helper.
 *
 * Starts an ephemeral MongoDB instance on 127.0.0.1:27017 so the test suite
 * can run on machines without a system MongoDB install. The binary is cached
 * by mongodb-memory-server; data is discarded when this process exits.
 *
 * Usage: node scripts/dev-mongo.mjs
 */
import { MongoMemoryServer } from 'mongodb-memory-server';

const mongo = await MongoMemoryServer.create({
  instance: { port: 27017, dbName: 'dearspark' },
});

console.log(`[dev-mongo] listening at ${mongo.getUri()}`);
console.log('[dev-mongo] press Ctrl+C to stop');

const stop = async () => {
  await mongo.stop();
  process.exit(0);
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);

// Keep the process alive.
await new Promise(() => {});
