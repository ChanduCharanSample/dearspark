import { env } from './config/env.js';
import { connectDB } from './config/db.js';
import { createApp } from './app.js';
import { initEmail } from './services/emailService.js';
import { startScheduler } from './jobs/scheduler.js';
import { seedAdmin } from './seed/seedAdmin.js';
import { logger } from './utils/logger.js';

/**
 * DearSpark API entry point.
 * Boot order: env → database → email → HTTP → scheduler → optional admin seed.
 */
async function bootstrap() {
  await connectDB();
  initEmail();

  const app = createApp();

  // Bind explicitly on 0.0.0.0 so container hosts (Render Free) route traffic.
  const server = app.listen(env.port, '0.0.0.0', () => {
    logger.info(`🚀 DearSpark API listening on http://0.0.0.0:${env.port}`, {
      env: env.nodeEnv,
      client: env.clientUrl,
    });
  });

  // Delivery sweep — the database is the source of truth, never the browser.
  startScheduler();

  // Safe optional admin bootstrap (no credentials in source code).
  await seedAdmin().catch((err) => logger.error('Admin seed failed', { message: err.message }));

  const shutdown = async (signal) => {
    logger.info(`${signal} received — shutting down gracefully`);
    server.close(async () => {
      const { default: mongoose } = await import('mongoose');
      await mongoose.connection.close();
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10_000).unref();
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('unhandledRejection', (reason) => {
    logger.error('Unhandled promise rejection', { message: reason?.message || String(reason) });
  });

  return server;
}

bootstrap().catch((err) => {
  logger.error('Failed to start DearSpark API', { message: err.message, stack: err.stack });
  process.exit(1);
});
