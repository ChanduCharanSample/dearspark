import mongoose from 'mongoose';
import { env } from './env.js';
import { logger } from '../utils/logger.js';

/** Mongo connection lifecycle — the database is the source of truth. */
export async function connectDB(uri = env.mongoUri) {
  mongoose.set('strictQuery', true);

  mongoose.connection.on('connected', () => logger.info('MongoDB connected', { uri: redact(uri) }));
  mongoose.connection.on('error', (err) => logger.error('MongoDB error', { message: err.message }));
  mongoose.connection.on('disconnected', () => logger.warn('MongoDB disconnected'));

  await mongoose.connect(uri, {
    autoIndex: !env.isProduction,
    maxPoolSize: 10,
    serverSelectionTimeoutMS: 10_000,
    heartbeatFrequencyMS: 10_000,
  });

  return mongoose.connection;
}

export async function disconnectDB() {
  await mongoose.connection.close();
}

/** Never log credentials. */
function redact(uri) {
  try {
    return uri.replace(/\/\/[^@]*@/, '//***@');
  } catch {
    return 'mongodb://***';
  }
}

export default connectDB;
