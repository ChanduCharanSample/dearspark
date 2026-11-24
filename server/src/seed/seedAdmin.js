import { User } from '../models/User.js';
import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';

/**
 * Optional first-admin bootstrap.
 *
 * No credentials live in source code: both values come from the environment
 * (ADMIN_EMAIL / ADMIN_PASSWORD). If either is missing — or an admin already
 * exists — this does nothing.
 *
 *   npm run seed:admin      # or automatically on server boot
 */
export async function seedAdmin() {
  if (!env.admin.email || !env.admin.password) {
    logger.info('Admin seed skipped (ADMIN_EMAIL / ADMIN_PASSWORD not set)');
    return null;
  }

  const existingAdmin = await User.findOne({ role: 'ADMIN' });
  if (existingAdmin) {
    logger.info('Admin seed skipped (an admin account already exists)');
    return null;
  }

  const email = env.admin.email.trim().toLowerCase();
  const existingUser = await User.findOne({ email });

  if (existingUser) {
    existingUser.role = 'ADMIN';
    existingUser.isEmailVerified = true;
    await existingUser.save({ validateBeforeSave: false });
    logger.info(`✦ Promoted existing account to ADMIN: ${email}`);
    return existingUser;
  }

  if (env.admin.password.length < 8) {
    logger.error('Admin seed failed: ADMIN_PASSWORD must be at least 8 characters');
    return null;
  }

  const user = await User.create({
    name: 'DearSpark Admin',
    email,
    passwordHash: await User.hashPassword(env.admin.password),
    role: 'ADMIN',
    isEmailVerified: true,
    avatarColor: 'gold',
  });

  logger.info(`✦ Seeded first ADMIN account: ${email}`);
  return user;
}

// Allow running directly: `npm run seed:admin -w server`
const isDirect = process.argv[1] && process.argv[1].includes('seedAdmin');
if (isDirect) {
  const { connectDB, disconnectDB } = await import('../config/db.js');
  await connectDB();
  await seedAdmin();
  await disconnectDB();
}
