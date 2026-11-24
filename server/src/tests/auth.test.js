import test, { before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { bootstrap, makeUser } from './helpers.js';

const ctx = await bootstrap();
const { app, request, wipe, disconnectDB, capturedEmails } = ctx;

before(() => {});
after(async () => {
  await disconnectDB();
});
beforeEach(async () => {
  await wipe();
});

test('register creates an account, rejects duplicate emails and weak passwords', async () => {
  const weak = await request(app)
    .post('/api/auth/register')
    .send({ name: 'Weak', email: 'weak@example.com', password: 'short' });
  assert.equal(weak.status, 422);
  assert.equal(weak.body.error.code, 'VALIDATION_ERROR');
  assert.ok(weak.body.error.details.password);

  const ok = await request(app)
    .post('/api/auth/register')
    .send({ name: 'Grace Hopper', email: 'grace@example.com', password: 'CompileTime9' });
  assert.equal(ok.status, 201);
  assert.equal(ok.body.data.user.email, 'grace@example.com');
  assert.equal(ok.body.data.user.isEmailVerified, false);
  // No secrets ever leave the API.
  assert.equal(ok.body.data.user.passwordHash, undefined);
  assert.equal(JSON.stringify(ok.body).includes('passwordHash'), false);

  const dup = await request(app)
    .post('/api/auth/register')
    .send({ name: 'Impostor', email: 'GRACE@example.com', password: 'CompileTime9' });
  assert.equal(dup.status, 422);
  assert.equal(dup.body.error.code, 'EMAIL_TAKEN');
});

test('registration sends a verification email whose link verifies the account', async () => {
  const email = 'verify-me@example.com';
  const reg = await request(app)
    .post('/api/auth/register')
    .send({ name: 'Katherine Johnson', email, password: 'OrbitCalc77' });
  assert.equal(reg.status, 201);

  const mail = capturedEmails({ to: email }).at(-1);
  assert.ok(mail, 'a verification email must be captured');
  assert.match(mail.subject, /Welcome to DearSpark/);
  assert.ok(mail.link.includes('/verify-email?token='));

  const token = new URL(mail.link).searchParams.get('token');
  const verify = await request(app).post('/api/auth/verify-email').send({ token });
  assert.equal(verify.status, 200, `verify failed: ${JSON.stringify(verify.body)} | token=${token} | link=${mail.link}`);

  // Re-using the token is handled gracefully, garbage tokens are rejected.
  const again = await request(app).post('/api/auth/verify-email').send({ token });
  assert.equal(again.status, 200);
  assert.equal(again.body.data.alreadyVerified, true);

  const bogus = await request(app).post('/api/auth/verify-email').send({ token: 'not-a-real-token' });
  assert.equal(bogus.status, 400);
  assert.equal(bogus.body.error.code, 'TOKEN_INVALID');
});

test('login issues an access token, rejects bad credentials, and /me works', async () => {
  const user = await makeUser(ctx, { email: 'login@example.com', password: 'CorrectHorse7' });

  const wrong = await request(app)
    .post('/api/auth/login')
    .send({ email: user.email, password: 'WrongPassword1' });
  assert.equal(wrong.status, 401);
  assert.equal(wrong.body.error.code, 'INVALID_CREDENTIALS');

  const unknown = await request(app)
    .post('/api/auth/login')
    .send({ email: 'nobody@example.com', password: 'Whatever123' });
  assert.equal(unknown.status, 401);

  const me = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${user.token}`);
  assert.equal(me.status, 200);
  assert.equal(me.body.data.user.email, user.email);

  const anonymous = await request(app).get('/api/auth/me');
  assert.equal(anonymous.status, 401);
});

test('forgotten passwords: reset link works once and invalidates sessions', async () => {
  const user = await makeUser(ctx, { email: 'reset@example.com', password: 'OldPass1234' });

  const forgot = await request(app).post('/api/auth/forgot-password').send({ email: user.email });
  assert.equal(forgot.status, 200);

  const mail = capturedEmails({ to: user.email }).at(-1);
  assert.ok(mail?.link.includes('/reset-password?token='));
  const token = new URL(mail.link).searchParams.get('token');

  const reset = await request(app)
    .post('/api/auth/reset-password')
    .send({ token, password: 'BrandNew1234' });
  assert.equal(reset.status, 200);

  // Old token cannot be replayed.
  const replay = await request(app)
    .post('/api/auth/reset-password')
    .send({ token, password: 'BrandNew1234' });
  assert.equal(replay.status, 400);
  assert.equal(replay.body.error.code, 'TOKEN_INVALID');

  // Old password no longer works; the old access token is stale.
  const oldLogin = await request(app)
    .post('/api/auth/login')
    .send({ email: user.email, password: 'OldPass1234' });
  assert.equal(oldLogin.status, 401);

  const newLogin = await request(app)
    .post('/api/auth/login')
    .send({ email: user.email, password: 'BrandNew1234' });
  assert.equal(newLogin.status, 200);

  const staleMe = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${user.token}`);
  assert.equal(staleMe.status, 401, 'tokenVersion bump must invalidate old JWTs');
});

test('sealing requires a verified email address', async () => {
  // Register but skip verification.
  const email = 'unverified@example.com';
  await request(app).post('/api/auth/register').send({ name: 'No Verify', email, password: 'Passw0rd!' });
  const login = await request(app).post('/api/auth/login').send({ email, password: 'Passw0rd!' });
  const token = login.body.data.accessToken;

  const created = await request(app)
    .post('/api/letters')
    .set('Authorization', `Bearer ${token}`)
    .send({ title: 'Later', content: 'Words that wait until the moment is right.', recipientType: 'SELF' });
  assert.equal(created.status, 201);

  const sealed = await request(app)
    .post(`/api/letters/${created.body.data.id}/seal`)
    .set('Authorization', `Bearer ${token}`)
    .send({ scheduledFor: new Date(Date.now() + 86_400_000).toISOString() });
  assert.equal(sealed.status, 403);
  assert.equal(sealed.body.error.code, 'EMAIL_NOT_VERIFIED');
});
