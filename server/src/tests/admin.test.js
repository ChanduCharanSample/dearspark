import test, { after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { bootstrap, makeUser, authHeader } from './helpers.js';

const ctx = await bootstrap();
const { app, request, wipe, disconnectDB, models } = ctx;

after(async () => {
  await disconnectDB();
});
beforeEach(async () => {
  await wipe();
});

const { User, Letter } = models;

/** Create an ADMIN straight from the model (the way seedAdmin.js does). */
async function makeAdmin(email = 'admin@example.com') {
  return User.create({
    name: 'Platform Admin',
    email,
    passwordHash: await User.hashPassword('AdminPass123'),
    role: 'ADMIN',
    isEmailVerified: true,
  });
}

async function login(email, password) {
  const res = await request(app).post('/api/auth/login').send({ email, password });
  return res;
}

test('admin routes are closed to normal users, whatever they claim', async () => {
  const user = await makeUser(ctx, { email: 'not-admin@example.com' });

  const routes = [
    'get/api/admin/dashboard',
    'get/api/admin/users',
    'get/api/admin/letters',
    'get/api/admin/reports',
    'get/api/admin/analytics',
    'get/api/admin/settings',
  ];

  for (const route of routes) {
    const [method, ...segments] = route.split('/');
    const res = await request(app)[method](`/${segments.join('/')}`).set('Authorization', authHeader(user.token));
    assert.equal(res.status, 403, `${route} must be forbidden for USER — got ${res.status} ${JSON.stringify(res.body)}`);
    assert.equal(res.body.error.code, 'ADMIN_REQUIRED');
  }

  // Anonymous → 401, not 403 (never leak that the route exists as forbidden).
  const anon = await request(app).get('/api/admin/dashboard');
  assert.equal(anon.status, 401);

  // Trying to smuggle a role through the request body does nothing.
  const sneaky = await login('not-admin@example.com', 'SparkNotes99');
  assert.equal(sneaky.body.data.user.role, 'USER');
  const patch = await request(app)
    .patch('/api/profile')
    .set('Authorization', authHeader(sneaky.body.data.accessToken))
    .send({ role: 'ADMIN' });
  assert.equal(patch.status, 200);
  const stillUser = await request(app)
    .get('/api/auth/me')
    .set('Authorization', authHeader(sneaky.body.data.accessToken));
  assert.equal(stillUser.body.data.user.role, 'USER', 'clients can never promote themselves');
});

test('admin dashboard reports platform numbers without leaking secrets', async () => {
  await makeAdmin();
  const author = await makeUser(ctx, { email: 'dash-author@example.com' });

  // one scheduled + one public instant Spark
  const scheduled = await request(app)
    .post('/api/letters')
    .set('Authorization', authHeader(author.token))
    .send({ title: 'Waiting', content: 'This one is still waiting for its moment.', recipientType: 'SELF' });
  await request(app)
    .post(`/api/letters/${scheduled.body.data.id}/seal`)
    .set('Authorization', authHeader(author.token))
    .send({ scheduledFor: new Date(Date.now() + 3_600_000).toISOString() });

  const publicLetter = await request(app)
    .post('/api/letters')
    .set('Authorization', authHeader(author.token))
    .send({ title: 'Public words', content: 'For whoever wanders in here.', recipientType: 'PUBLIC', isAnonymous: true });
  await request(app)
    .post(`/api/letters/${publicLetter.body.data.id}/seal`)
    .set('Authorization', authHeader(author.token))
    .send({ deliveryType: 'INSTANT' });

  const adminLogin = await login('admin@example.com', 'AdminPass123');
  assert.equal(adminLogin.status, 200);
  const token = adminLogin.body.data.accessToken;

  const dash = await request(app).get('/api/admin/dashboard').set('Authorization', authHeader(token));
  assert.equal(dash.status, 200);
  assert.ok(dash.body.data.users.total >= 2);
  assert.equal(dash.body.data.letters.scheduled, 1);
  assert.ok(dash.body.data.letters.delivered >= 1);

  const raw = JSON.stringify(dash.body);
  assert.equal(raw.includes('passwordHash'), false);
  assert.equal(raw.includes('AdminPass123'), false);

  const analytics = await request(app).get('/api/admin/analytics?days=30').set('Authorization', authHeader(token));
  assert.equal(analytics.status, 200);
  assert.ok(Array.isArray(analytics.body.data.registrations));
  assert.ok(analytics.body.data.rates);
});

test('admin can deactivate and reactivate accounts, killing active sessions', async () => {
  const admin = await makeAdmin('admin2@example.com');
  const victim = await makeUser(ctx, { email: 'victim@example.com' });

  const token = (await login('admin2@example.com', 'AdminPass123')).body.data.accessToken;

  const list = await request(app).get('/api/admin/users?q=victim').set('Authorization', authHeader(token));
  assert.equal(list.status, 200);
  assert.equal(list.body.data.length, 1);
  assert.equal(JSON.stringify(list.body).includes('passwordHash'), false, 'admin lists never include hashes');

  const deactivate = await request(app)
    .patch(`/api/admin/users/${victim.user.id}/status`)
    .set('Authorization', authHeader(token))
    .send({ status: 'DEACTIVATED', reason: 'Terms violation.' });
  assert.equal(deactivate.status, 200);

  // The victim's existing access token is refused from now on.
  const stale = await request(app).get('/api/auth/me').set('Authorization', authHeader(victim.token));
  assert.equal(stale.status, 403);
  assert.equal(stale.body.error.code, 'ACCOUNT_DEACTIVATED');

  // And they cannot log back in.
  const blocked = await login('victim@example.com', 'SparkNotes99');
  assert.equal(blocked.status, 403);
  assert.equal(blocked.body.error.code, 'ACCOUNT_DEACTIVATED');

  const reactivate = await request(app)
    .patch(`/api/admin/users/${victim.user.id}/status`)
    .set('Authorization', authHeader(token))
    .send({ status: 'ACTIVE' });
  assert.equal(reactivate.status, 200);
  const backIn = await login('victim@example.com', 'SparkNotes99');
  assert.equal(backIn.status, 200);

  // Admins cannot deactivate themselves.
  const self = await request(app)
    .patch(`/api/admin/users/${admin._id}/status`)
    .set('Authorization', authHeader(token))
    .send({ status: 'DEACTIVATED' });
  assert.equal(self.status, 400);
});

test('moderation removes public content from the feed and updates the report queue', async () => {
  const author = await makeUser(ctx, { email: 'mod-author@example.com' });
  const reader = await makeUser(ctx, { email: 'mod-reporter@example.com' });
  await makeAdmin('mod@example.com');
  const token = (await login('mod@example.com', 'AdminPass123')).body.data.accessToken;

  const created = await request(app)
    .post('/api/letters')
    .set('Authorization', authHeader(author.token))
    .send({ title: 'Something reportable', content: 'Rude, unhelpful content goes here.', recipientType: 'PUBLIC', isAnonymous: true });
  const id = created.body.data.id;
  await request(app)
    .post(`/api/letters/${id}/seal`)
    .set('Authorization', authHeader(author.token))
    .send({ deliveryType: 'INSTANT' });

  await request(app)
    .post(`/api/letters/${id}/report`)
    .set('Authorization', authHeader(reader.token))
    .send({ reason: 'inappropriate', description: 'Not okay.' });

  const reports = await request(app).get('/api/admin/reports?status=PENDING').set('Authorization', authHeader(token));
  assert.equal(reports.status, 200);
  assert.equal(reports.body.data.length, 1);
  const reportId = reports.body.data[0].id;

  // Feed shows it before moderation.
  const before = await request(app).get('/api/discover');
  assert.equal(before.body.data.length, 1);

  const reviewed = await request(app)
    .patch(`/api/admin/reports/${reportId}`)
    .set('Authorization', authHeader(token))
    .send({ status: 'ACTIONED', actionTaken: 'Content removed.', removeContent: true });
  assert.equal(reviewed.status, 200);

  const after = await request(app).get('/api/discover');
  assert.equal(after.body.data.length, 0, 'removed content must leave the public feed');

  // The letter detail view is moderation-safe: no auth secrets anywhere.
  const detail = await request(app).get(`/api/admin/letters/${id}`).set('Authorization', authHeader(token));
  assert.equal(detail.status, 200);
  const raw = JSON.stringify(detail.body);
  assert.equal(raw.includes('passwordHash'), false);
  assert.equal(raw.includes('tokenHash'), false);
  // Anonymous letters stay anonymous from moderators too.
  assert.equal(detail.body.data.author.redacted, true);

  // Restore puts it back.
  const restore = await request(app)
    .patch(`/api/admin/letters/${id}/moderation`)
    .set('Authorization', authHeader(token))
    .send({ action: 'restore' });
  assert.equal(restore.status, 200);
  const restored = await request(app).get('/api/discover');
  assert.equal(restored.body.data.length, 1);
});

test('admin settings round-trip and gate public publishing', async () => {
  await makeAdmin('settings@example.com');
  const author = await makeUser(ctx, { email: 'settings-author@example.com' });
  const token = (await login('settings@example.com', 'AdminPass123')).body.data.accessToken;

  const toggled = await request(app)
    .patch('/api/admin/settings')
    .set('Authorization', authHeader(token))
    .send({ publicPublishingEnabled: false, announcement: 'Back soon.' });
  assert.equal(toggled.status, 200);

  const created = await request(app)
    .post('/api/letters')
    .set('Authorization', authHeader(author.token))
    .send({ title: 'Wanted but paused', content: 'The world is not ready for these words yet.', recipientType: 'PUBLIC' });
  assert.equal(created.status, 403, 'public publishing must respect the platform switch');

  const fetched = await request(app).get('/api/admin/settings').set('Authorization', authHeader(token));
  assert.equal(fetched.body.data.publicPublishingEnabled, false);
  assert.equal(fetched.body.data.announcement, 'Back soon.');
});
