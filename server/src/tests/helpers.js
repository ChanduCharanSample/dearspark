/**
 * Shared test bootstrap.
 *
 * Every test file runs in its own process (node --test), so each one calls
 * `bootstrap()` first: it points the app at an isolated database, wipes it,
 * initialises the capture-mode email service and mounts the Express app.
 */

let cached = null;

export async function bootstrap() {
  if (cached) return cached;

  process.env.NODE_ENV = process.env.NODE_ENV || 'test';
  // Each test FILE gets its own database so suites can never interfere with
  // each other, even if the runner decides to overlap them.
  const path = await import('node:path');
  const file = path
    .basename(process.argv[1] || 'suite')
    .replace(/\.(test|spec)\.m?js$/i, '')
    .replace(/\.m?js$/i, '')
    .replace(/[^a-zA-Z0-9_-]/g, '_');
  process.env.MONGO_URI = `mongodb://127.0.0.1:27017/dearspark_test_${file}`;
  process.env.LOG_LEVEL = process.env.LOG_LEVEL || 'silent';

  const { connectDB, disconnectDB } = await import('../config/db.js');
  const { initEmail, capturedEmails, clearCapturedEmails } = await import('../services/emailService.js');
  const { createApp } = await import('../app.js');
  const models = await import('../models/index.js');
  const request = (await import('supertest')).default;

  await connectDB(process.env.MONGO_URI);
  initEmail();

  const app = createApp();

  async function wipe() {
    const collections = await (await import('mongoose')).default.connection.db.collections();
    for (const collection of collections) {
      if (!collection.collectionName.startsWith('system.')) {
        await collection.deleteMany({});
      }
    }
    clearCapturedEmails();
  }

  await wipe();

  cached = { app, request, wipe, disconnectDB, models, capturedEmails, clearCapturedEmails };
  return cached;
}

/** Register + verify + login in one call. Returns { user, token }. */
export async function makeUser(ctx, { name = 'Ada Lovelace', email, password = 'SparkNotes99' } = {}) {
  const { app, request, capturedEmails } = ctx;
  const addr = email || `user-${Math.random().toString(36).slice(2, 10)}@example.com`;

  const reg = await request(app).post('/api/auth/register').send({ name, email: addr, password });
  if (reg.status !== 201) throw new Error(`register failed: ${reg.status} ${JSON.stringify(reg.body)}`);

  const mail = capturedEmails({ to: addr }).at(-1);
  const token = new URL(mail.link).searchParams.get('token');
  const verify = await request(app).post('/api/auth/verify-email').send({ token });
  if (verify.status !== 200) throw new Error(`verify failed: ${verify.status} ${JSON.stringify(verify.body)}`);

  const login = await request(app).post('/api/auth/login').send({ email: addr, password });
  if (login.status !== 200) throw new Error(`login failed: ${login.status} ${JSON.stringify(login.body)}`);

  return {
    user: login.body.data.user,
    token: login.body.data.accessToken,
    email: addr,
    password,
  };
}

/** Create + seal a letter, returning the API's letter object. */
export async function makeLetter(ctx, token, overrides = {}) {
  const { app, request } = ctx;
  const created = await request(app)
    .post('/api/letters')
    .set('Authorization', `Bearer ${token}`)
    .send({
      title: 'The thing I never said',
      content: 'I have been carrying this sentence around for a while, and it deserves a home.',
      category: 'APOLOGY',
      recipientType: 'SELF',
      ...overrides.body,
    });
  if (created.status !== 201) throw new Error(`create failed: ${created.status} ${JSON.stringify(created.body)}`);

  const id = created.body.data.id;
  const sealed = await request(app)
    .post(`/api/letters/${id}/seal`)
    .set('Authorization', `Bearer ${token}`)
    .send(overrides.seal || { scheduledFor: new Date(Date.now() + 60_000).toISOString() });

  if (sealed.status !== 200) throw new Error(`seal failed: ${sealed.status} ${JSON.stringify(sealed.body)}`);
  return sealed.body.data;
}

/** Header value helper: `.set('Authorization', authHeader(token))`. */
export const authHeader = (token) => `Bearer ${token}`;
