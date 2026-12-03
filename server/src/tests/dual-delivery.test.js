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

const { Letter } = models;

const BODY = {
  title: 'A quiet note',
  content: 'Something worth keeping, written in the dark and sent toward the light.',
  category: 'CUSTOM',
};

async function createAndSeal(token, { deliveryMode, recipientType = 'SELF', recipientEmail = null, recipientName = null, scheduledFor = null, seal = null } = {}) {
  const created = await request(app)
    .post('/api/letters')
    .set('Authorization', authHeader(token))
    .send({ ...BODY, recipientType, recipientName, recipientEmail, deliveryMode });
  assert.equal(created.status, 201, `create failed: ${JSON.stringify(created.body)}`);
  const id = created.body.data.id;

  const sealBody = seal || (scheduledFor
    ? { deliveryType: 'SCHEDULED', scheduledFor: scheduledFor.toISOString() }
    : { deliveryType: 'INSTANT' });
  const sealed = await request(app)
    .post(`/api/letters/${id}/seal`)
    .set('Authorization', authHeader(token))
    .send(sealBody);
  assert.equal(sealed.status, 200, `seal failed: ${JSON.stringify(sealed.body)}`);
  return { id, sealed: sealed.body.data };
}

// ─────────────────────────────────────────────────────────────
// PRIVATE_LINK security
// ─────────────────────────────────────────────────────────────
test('PRIVATE_LINK — secure token, hash-only storage, once-only shareLink', async () => {
  const author = await makeUser(ctx, { email: 'pl@example.com' });

  const { id, sealed } = await createAndSeal(author.token, { deliveryMode: 'PRIVATE_LINK' });
  assert.equal(sealed.deliveryMode, 'PRIVATE_LINK');
  assert.ok(sealed.shareLink, 'a shareLink must be returned once');
  assert.match(sealed.shareLink, /\/open-spark\//);
  assert.ok(!sealed.shareLink.includes(id), 'Mongo id must not be the token');

  // raw token must NOT be persisted; only a SHA-256 digest
  const rawToken = sealed.shareLink.split('/open-spark/')[1];
  const doc = await Letter.findById(id).select('+shareTokenHash +shareTokenExpiresAt');
  assert.ok(doc.shareTokenHash, 'hash stored');
  assert.notEqual(doc.shareTokenHash, rawToken, 'raw token not stored');
  assert.equal(doc.shareTokenHash.length, 64, 'SHA-256 hex');
  assert.equal(doc.hasShareLink, true);

  // owner view must not leak the digest
  const owner = await request(app).get(`/api/letters/${id}`).set('Authorization', authHeader(author.token));
  assert.equal(owner.body.data.shareTokenHash, undefined);
  assert.equal(JSON.stringify(owner.body).includes(rawToken), false);

  // the token is not returned again later
  const again = await request(app).get(`/api/letters/${id}`).set('Authorization', authHeader(author.token));
  assert.equal(again.body.data.shareLink, undefined);
});

test('PRIVATE_LINK — no content before delivery, safe WAITING shape, then content', async () => {
  const author = await makeUser(ctx, { email: 'pl2@example.com' });
  const future = new Date(Date.now() + 60 * 60 * 1000);
  const { sealed } = await createAndSeal(author.token, { deliveryMode: 'PRIVATE_LINK', scheduledFor: future });
  const token = sealed.shareLink.split('/open-spark/')[1];

  // WAITING: safe info only, no content, no identity
  const before = await request(app).get(`/api/open-spark/${encodeURIComponent(token)}`);
  assert.equal(before.status, 200);
  assert.equal(before.body.data.state, 'WAITING');
  assert.equal(before.body.data.letter, undefined);
  assert.equal(JSON.stringify(before.body).includes(BODY.content), false);
  assert.equal(before.headers['cache-control'], 'no-store, max-age=0');

  // force due + sweep
  const { processDueLetters } = await import('../services/deliveryService.js');
  // (scheduledFor is in future; rewind it like time passing)
  const id = sealed.id;
  await Letter.updateOne({ _id: id }, { $set: { scheduledFor: new Date(Date.now() - 1000) } });
  assert.equal(await processDueLetters(), 1);

  const after = await request(app).get(`/api/open-spark/${encodeURIComponent(token)}`);
  assert.equal(after.status, 200);
  assert.ok(['DELIVERED', 'ALREADY_OPENED'].includes(after.body.data.state));
  assert.equal(after.body.data.letter.content, BODY.content);
  // no identity leak
  const raw = JSON.stringify(after.body);
  assert.equal(raw.includes(author.email), false);
  assert.equal(raw.includes(author.user.id), false);
  assert.equal(after.body.data.letter.sender, undefined);
  assert.equal(after.body.data.letter.recipientEmail, undefined);
});

test('PRIVATE_LINK — invalid token rejected', async () => {
  const res = await request(app).get('/api/open-spark/this-token-does-not-exist');
  assert.equal(res.status, 404);
  assert.equal(res.body.error.code, 'INVALID_LINK');
  assert.equal(JSON.stringify(res.body).includes(BODY.content), false);
});

test('PRIVATE_LINK — revoked link rejected and no longer readable', async () => {
  const author = await makeUser(ctx, { email: 'rev@example.com' });
  const { id, sealed } = await createAndSeal(author.token, { deliveryMode: 'PRIVATE_LINK' });
  const token = sealed.shareLink.split('/open-spark/')[1];

  const revoke = await request(app).post(`/api/letters/${id}/share/revoke`).set('Authorization', authHeader(author.token));
  assert.equal(revoke.status, 200);
  assert.equal(revoke.body.data.hasShareLink, false);

  const res = await request(app).get(`/api/open-spark/${encodeURIComponent(token)}`);
  assert.equal(res.status, 404);
  assert.equal(res.body.error.code, 'REVOKED_LINK');
  assert.equal(JSON.stringify(res.body).includes(BODY.content), false);
});

// ─────────────────────────────────────────────────────────────
// IN_APP + BOTH
// ─────────────────────────────────────────────────────────────
test('IN_APP — registered recipient inbox only; no share link', async () => {
  const author = await makeUser(ctx, { email: 'in@example.com' });
  const recipient = await makeUser(ctx, { email: 'in-recip@example.com' });

  const { sealed } = await createAndSeal(author.token, {
    deliveryMode: 'IN_APP',
    recipientType: 'PERSON',
    recipientEmail: recipient.email,
    recipientName: 'Recipient',
  });
  assert.equal(sealed.deliveryMode, 'IN_APP');
  assert.equal(sealed.shareLink, null);

  const inbox = await request(app).get('/api/letters?view=inbox').set('Authorization', authHeader(recipient.token));
  assert.equal(inbox.body.data.length, 1);

  // not readable by an unrelated user
  const stranger = await makeUser(ctx, { email: 'in-stranger@example.com' });
  const blocked = await request(app).get(`/api/letters/${sealed.id}`).set('Authorization', authHeader(stranger.token));
  assert.equal(blocked.status, 404);
});

test('BOTH — one letter, one delivery; inbox + private link; no duplicate', async () => {
  const author = await makeUser(ctx, { email: 'both@example.com' });
  const recipient = await makeUser(ctx, { email: 'both-recip@example.com' });

  const { id, sealed } = await createAndSeal(author.token, {
    deliveryMode: 'BOTH',
    recipientType: 'PERSON',
    recipientEmail: recipient.email,
    recipientName: 'Recipient',
    scheduledFor: new Date(Date.now() + 60 * 60 * 1000),
  });
  assert.equal(sealed.deliveryMode, 'BOTH');
  const token = sealed.shareLink.split('/open-spark/')[1];

  const { processDueLetters } = await import('../services/deliveryService.js');
  await Letter.updateOne({ _id: id }, { $set: { scheduledFor: new Date(Date.now() - 1000) } });

  const first = await processDueLetters();
  assert.equal(first, 1);
  const second = await processDueLetters();
  assert.equal(second, 0, 'idempotent — no duplicate delivery');

  // registered inbox
  const inbox = await request(app).get('/api/letters?view=inbox').set('Authorization', authHeader(recipient.token));
  assert.equal(inbox.body.data.length, 1, 'one inbox item');

  // private link
  const link = await request(app).get(`/api/open-spark/${encodeURIComponent(token)}`);
  assert.ok(['DELIVERED', 'ALREADY_OPENED'].includes(link.body.data.state));
  assert.equal(link.body.data.letter.content, BODY.content);
});

test('PRIVATE_LINK-only — recipient inbox stays empty; scheduler does not duplicate', async () => {
  const author = await makeUser(ctx, { email: 'pl3@example.com' });
  const recipient = await makeUser(ctx, { email: 'pl3-recip@example.com' });

  const { id } = await createAndSeal(author.token, {
    deliveryMode: 'PRIVATE_LINK',
    recipientType: 'PERSON',
    recipientEmail: recipient.email,
    recipientName: 'Recipient',
    scheduledFor: new Date(Date.now() + 60 * 60 * 1000),
  });

  const { processDueLetters } = await import('../services/deliveryService.js');
  await Letter.updateOne({ _id: id }, { $set: { scheduledFor: new Date(Date.now() - 1000) } });
  assert.equal(await processDueLetters(), 1);
  assert.equal(await processDueLetters(), 0);

  const inbox = await request(app).get('/api/letters?view=inbox').set('Authorization', authHeader(recipient.token));
  assert.equal(inbox.body.data.length, 0, 'private-link-only never lands in inbox');
});

test('invalid deliveryMode is rejected; default is IN_APP', async () => {
  const author = await makeUser(ctx, { email: 'dm@example.com' });

  const bad = await request(app).post('/api/letters').set('Authorization', authHeader(author.token)).send({ ...BODY, deliveryMode: 'CARRIER_PIGEON' });
  assert.equal(bad.status, 422);

  const ok = await request(app).post('/api/letters').set('Authorization', authHeader(author.token)).send(BODY);
  assert.equal(ok.body.data.deliveryMode, 'IN_APP');
});
