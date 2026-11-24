import cron from 'node-cron';
import { env } from '../config/env.js';
import { Settings } from '../models/index.js';
import { processDueLetters } from '../services/deliveryService.js';
import { pruneSessions } from '../services/sessionService.js';
import { logger } from '../utils/logger.js';

let task = null;
let running = false;

/**
 * The delivery scheduler.
 *
 * Reliability rules:
 *  - the DB decides what is due, not the browser
 *  - delivery itself is an atomic status transition (see deliveryService), so
 *    overlapping runs, multiple instances or a crashed process can never
 *    deliver the same Spark twice
 *  - the job is guarded by `running` so a slow sweep cannot stack up
 *  - platform settings can pause it from the admin control centre
 */
async function sweep() {
  if (running) return;
  running = true;
  const startedAt = Date.now();
  try {
    const settings = await Settings.getPlatform().catch(() => null);
    if (settings && settings.schedulerEnabled === false) return;

    const delivered = await processDueLetters();
    if (delivered > 0) logger.info('Scheduler delivered Sparks', { delivered });
  } catch (err) {
    logger.error('Scheduler sweep failed', { message: err.message });
  } finally {
    running = false;
    if (Date.now() - startedAt > 30_000) logger.warn('Scheduler sweep took unusually long');
  }
}

export function startScheduler() {
  if (!env.scheduler.enabled) {
    logger.warn('Delivery scheduler is DISABLED (SCHEDULER_ENABLED=false)');
    return null;
  }
  if (!cron.validate(env.scheduler.cron)) {
    logger.error('Invalid SCHEDULER_CRON expression — falling back to every minute', {
      cron: env.scheduler.cron,
    });
  }
  const expression = cron.validate(env.scheduler.cron) ? env.scheduler.cron : '*/1 * * * *';

  task = cron.schedule(expression, sweep, { scheduled: false, timezone: 'UTC' });
  task.start();

  // One pass shortly after boot so nothing that came due during downtime waits.
  setTimeout(sweep, 3_000).unref?.();

  // Housekeeping: drop expired/revoked sessions once an hour.
  cron.schedule('15 * * * *', () => pruneSessions().catch(() => null), { timezone: 'UTC' });

  logger.info('Delivery scheduler running', { cron: expression });
  return task;
}

export function stopScheduler() {
  if (task) {
    task.stop();
    task = null;
  }
}

/** Used by tests to trigger a delivery pass on demand. */
export { sweep as runSchedulerSweep };

export default { startScheduler, stopScheduler, runSchedulerSweep: sweep };
