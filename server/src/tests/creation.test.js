import test, { after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { bootstrap, makeUser, makeLetter, authHeader } from './helpers.js';

const ctx = await bootstrap();
const { app, request, wipe, disconnectDB, models, capturedEmails } = ctx;

after(async () => {
  await disconnectDB();
});
beforeEach(async () => {
  await wipe();
});

const { Letter } = models;

/** Seal a letter and run the delivery sweep once it is due. */
async function sealAndSweep(token, overrides = {}) {
  const created = await request(app)
    .post('/api/letters')
    .set('Authorization', authHeader(token))
    .send({
      title: 'Words I keep meaning to write',
      content: 'There is a sentence inside me that has been waiting a very long time for a good night.',
      category: 'FUTURE_ME',
      ...overrides.body,
    });
  assert.equal(created.status, 201, `create failed: ${JSON.stringify(created.body)}`);

  const sealed = await request(app)
    .post(`/api/letters/${created.body.data.id}/seal`)
    .set('Authorization', authHeader(token))
    .send(overrides.seal || { deliveryType: 'INSTANT' });
  assert.equal(sealed.status, 200, `seal failed: ${JSON.stringify(sealed.body)}`);

  if (sealed.body.data.status === 'SCHEDULED') {
    await Letter.updateOne({ _id: sealed.body.data.id }, { $set: { scheduledFor: new Date(Date.now() - 1000) } });
    const { processDueLetters } = await import('../services/deliveryService.js');
    assert.equal(await processDueLetters(), 1);
  }

  return sealed.body.data;
}

// ─────────────────────────────────────────────────────────────
// TEST 1 — Future Me / Future Me / future date → private delivery
// ─────────────────────────────────────────────────────────────
test('TEST 1 — Future Me category with a Future Me destination delivers privately to the author', async () => {
  const me = await makeUser(ctx, { email: 't1-future@example.com' });

  const sealed = await makeLetter(ctx, me.token, {
    body: { title: 'To future me', content: 'You will keep going even when it feels impossible.', category: 'FUTURE_ME' },
    seal: { scheduledFor: new Date(Date.now() + 60 * 60 * 1000).toISOString() },
  });
  assert.equal(sealed.status, 'SCHEDULED');
  assert.equal(sealed.recipientType, 'SELF');

  await Letter.updateOne({ _id: sealed.id }, { $set: { scheduledFor: new Date(Date.now() - 1000) } });
  const { processDueLetters } = await import('../services/deliveryService.js');
  assert.equal(await processDueLetters(), 1);

  const inbox = await request(app).get('/api/letters?view=inbox').set('Authorization', authHeader(me.token));
  assert.equal(inbox.status, 200);
  assert.equal(inbox.body.data.length, 1);
  assert.equal(inbox.body.data[0].status, 'DELIVERED');

  const read = await request(app).get(`/api/letters/${sealed.id}`).set('Authorization', authHeader(me.token));
  assert.equal(read.status, 200);
  assert.equal(read.body.data.viewer, 'owner');
});

// ─────────────────────────────────────────────────────────────
// TEST 2 — Anonymous category + Future Me destination + future date
// ─────────────────────────────────────────────────────────────
test('TEST 2 — an Anonymous letter can wait for the user’s own future', async () => {
  const me = await makeUser(ctx, { email: 't2-anon-future@example.com' });

  const sealed = await makeLetter(ctx, me.token, {
    body: { title: 'Quiet for future me', content: 'You will be kinder to yourself than you were yesterday.', category: 'ANONYMOUS', recipientType: 'SELF' },
    seal: { scheduledFor: new Date(Date.now() + 60 * 60 * 1000).toISOString() },
  });
  assert.equal(sealed.recipientType, 'SELF');
  assert.equal(sealed.isAnonymous, true);

  await Letter.updateOne({ _id: sealed.id }, { $set: { scheduledFor: new Date(Date.now() - 1000) } });
  const { processDueLetters } = await import('../services/deliveryService.js');
  assert.equal(await processDueLetters(), 1);

  const inbox = await request(app).get('/api/letters?view=inbox').set('Authorization', authHeader(me.token));
  assert.equal(inbox.body.data.length, 1);
  assert.equal(inbox.body.data[0].isAnonymous, true);
});

// ─────────────────────────────────────────────────────────────
// TEST 3 — Anonymous category + Anonymous destination stays private
// ─────────────────────────────────────────────────────────────
test('TEST 3 — an unaddressed Anonymous Spark is private until it becomes available', async () => {
  const me = await makeUser(ctx, { email: 't3-anon-private@example.com' });

  const sealed = await sealAndSweep(me.token, {
    body: { title: 'An unaddressed thought', content: 'Not for anyone yet, just for later.', category: 'ANONYMOUS', recipientType: 'ANONYMOUS' },
    seal: { deliveryType: 'INSTANT' },
  });
  assert.equal(sealed.recipientType, 'ANONYMOUS');
  assert.equal(sealed.isAnonymous, true);
  assert.equal(sealed.isPublic, false);

  const inbox = await request(app).get('/api/letters?view=inbox').set('Authorization', authHeader(me.token));
  assert.equal(inbox.body.data.length, 1);

  const feed = await request(app).get('/api/discover');
  assert.equal(feed.status, 200);
  assert.equal(feed.body.data.some((l) => l.id === sealed.id), false, 'private Sparks never enter Discover');

  const stranger = await makeUser(ctx, { email: 't3-stranger@example.com' });
  const blocked = await request(app).get(`/api/letters/${sealed.id}`).set('Authorization', authHeader(stranger.token));
  assert.equal(blocked.status, 404);
});

// ─────────────────────────────────────────────────────────────
// TEST 4 — Custom category + Public destination + publish now
// ─────────────────────────────────────────────────────────────
test('TEST 4 — a Custom Anonymous Public Spark publishes now and appears in Discover without identity', async () => {
  const author = await makeUser(ctx, { email: 't4-author@example.com', name: 'Secret Scribe' });

  const sealed = await sealAndSweep(author.token, {
    body: { title: 'A custom spark for the world', content: 'Something ordinary deserves an extraordinary listener.', category: 'CUSTOM', recipientType: 'PUBLIC', isAnonymous: true },
    seal: { deliveryType: 'INSTANT' },
  });
  assert.equal(sealed.isPublic, true);
  assert.equal(sealed.isAnonymous, true);

  const feed = await request(app).get('/api/discover');
  assert.equal(feed.status, 200);
  const entry = feed.body.data.find((l) => l.id === sealed.id);
  assert.ok(entry, 'published public Spark must be in the feed');
  assert.equal(entry.authorLabel, 'Anonymous');
  assert.equal(JSON.stringify(feed.body).includes('Secret Scribe'), false);
  assert.equal(JSON.stringify(feed.body).includes(author.email), false);
});

// ─────────────────────────────────────────────────────────────
// TEST 5 — Anonymous category + Public destination + future publish
// ─────────────────────────────────────────────────────────────
test('TEST 5 — an Anonymous Public Spark waits and publishes at its chosen moment', async () => {
  const author = await makeUser(ctx, { email: 't5-author@example.com' });

  const created = await request(app)
    .post('/api/letters')
    .set('Authorization', authHeader(author.token))
    .send({
      title: 'A thought for next year',
      content: 'If you ever doubt yourself, remember this letter was written with love.',
      category: 'ANONYMOUS',
      recipientType: 'PUBLIC',
      isAnonymous: true,
    });
  assert.equal(created.status, 201);
  const id = created.body.data.id;

  const sealed = await request(app)
    .post(`/api/letters/${id}/seal`)
    .set('Authorization', authHeader(author.token))
    .send({ deliveryType: 'SCHEDULED', scheduledFor: new Date(Date.now() + 60 * 60 * 1000).toISOString() });
  assert.equal(sealed.status, 200);
  assert.equal(sealed.body.data.status, 'SCHEDULED');
  assert.equal(sealed.body.data.isPublic, true);

  const before = await request(app).get('/api/discover');
  assert.equal(before.body.data.some((l) => l.id === id), false, 'scheduled Public Sparks must stay out of Discover');

  const detail = await request(app).get(`/api/discover/${id}`);
  assert.equal(detail.status, 404, 'scheduled Public Sparks must not be addressable before publication');

  await Letter.updateOne({ _id: id }, { $set: { scheduledFor: new Date(Date.now() - 1000) } });
  const { processDueLetters } = await import('../services/deliveryService.js');
  assert.equal(await processDueLetters(), 1);

  const after = await request(app).get('/api/discover');
  const entry = after.body.data.find((l) => l.id === id);
  assert.ok(entry, 'the Spark must appear in Discover once published');
  assert.equal(entry.authorLabel, 'Anonymous');
});

// ─────────────────────────────────────────────────────────────
// TEST 6 — Thank You + Someone Specific + future delivery
// ─────────────────────────────────────────────────────────────
test('TEST 6 — a Thank You addressed to a person keeps its scheduled delivery', async () => {
  const author = await makeUser(ctx, { email: 't6-author@example.com' });
  const recipient = await makeUser(ctx, { email: 't6-recipient@example.com', name: 'Grace Hopper' });

  const created = await request(app)
    .post('/api/letters')
    .set('Authorization', authHeader(author.token))
    .send({
      title: 'Thank you for the encouragement',
      content: 'You saw the best version of me and helped me become it.',
      category: 'THANK_YOU',
      recipientType: 'PERSON',
      recipientName: 'Grace',
      recipientEmail: recipient.email,
    });
  const id = created.body.data.id;

  const sealed = await request(app)
    .post(`/api/letters/${id}/seal`)
    .set('Authorization', authHeader(author.token))
    .send({ deliveryType: 'SCHEDULED', scheduledFor: new Date(Date.now() + 60 * 60 * 1000).toISOString() });
  assert.equal(sealed.status, 200);

  await Letter.updateOne({ _id: id }, { $set: { scheduledFor: new Date(Date.now() - 1000) } });
  const { processDueLetters } = await import('../services/deliveryService.js');
  assert.equal(await processDueLetters(), 1);

  const deliveryEmails = capturedEmails({ to: recipient.email }).filter((m) => /left you a Spark/i.test(m.subject));
  assert.equal(deliveryEmails.length, 1, 'the recipient must get exactly one delivery email');

  const received = await request(app).get('/api/letters?view=inbox').set('Authorization', authHeader(recipient.token));
  assert.equal(received.status, 200);
  assert.equal(received.body.data.length, 1);
});

// ─────────────────────────────────────────────────────────────
// TEST 7 — Friend category + Future Me destination is a valid combination
// ─────────────────────────────────────────────────────────────
test('TEST 7 — the category must not force a recipient, even for a Friend', async () => {
  const me = await makeUser(ctx, { email: 't7-friend@example.com' });

  const sealed = await makeLetter(ctx, me.token, {
    body: { title: 'For the friend who got it', content: 'You always understood without me having to explain.', category: 'FRIEND' },
    seal: { scheduledFor: new Date(Date.now() + 60 * 60 * 1000).toISOString() },
  });
  assert.equal(sealed.status, 'SCHEDULED');
  assert.equal(sealed.recipientType, 'SELF');
});

// ─────────────────────────────────────────────────────────────
// TEST 8 — destination hygiene: only PERSON carries recipient details
// ─────────────────────────────────────────────────────────────
test('TEST 8 — destination changes never retain incompatible recipient information', async () => {
  const me = await makeUser(ctx, { email: 't8-hygiene@example.com' });

  const publicLetter = await sealAndSweep(me.token, {
    body: { title: 'Published to the world', content: 'No address needed for this one.', category: 'CUSTOM', recipientType: 'PUBLIC', isAnonymous: true },
    seal: { deliveryType: 'INSTANT' },
  });
  assert.equal(publicLetter.recipientEmail, null);
  assert.equal(publicLetter.recipientName, '');

  const privateLetter = await sealAndSweep(me.token, {
    body: { title: 'Keeps for me', content: 'No address needed for this one either.', category: 'CUSTOM', recipientType: 'ANONYMOUS' },
    seal: { deliveryType: 'INSTANT' },
  });
  assert.equal(privateLetter.recipientEmail, null);
  assert.equal(privateLetter.recipientName, '');
});

// ─────────────────────────────────────────────────────────────
// TEST 9 — a signed Public Spark requires a signature to publish
// ─────────────────────────────────────────────────────────────
test('TEST 9 — signed Public Sparks must add a signature before sealing', async () => {
  const author = await makeUser(ctx, { email: 't9-author@example.com' });

  const created = await request(app)
    .post('/api/letters')
    .set('Authorization', authHeader(author.token))
    .send({
      title: 'Signed for the world',
      content: 'I wanted you to know who wrote this.',
      category: 'SOMEONE_SPECIAL',
      recipientType: 'PUBLIC',
      isAnonymous: false,
    });
  const id = created.body.data.id;

  const unsigned = await request(app)
    .post(`/api/letters/${id}/seal`)
    .set('Authorization', authHeader(author.token))
    .send({ deliveryType: 'INSTANT' });
  assert.equal(unsigned.status, 422);
  assert.equal(unsigned.body.error.code, 'SIGNATURE_REQUIRED');

  const patched = await request(app)
    .patch(`/api/letters/${id}`)
    .set('Authorization', authHeader(author.token))
    .send({ signature: '— A. Author' });
  assert.equal(patched.status, 200);

  const sealed = await request(app)
    .post(`/api/letters/${id}/seal`)
    .set('Authorization', authHeader(author.token))
    .send({ deliveryType: 'INSTANT' });
  assert.equal(sealed.status, 200);
  assert.equal(sealed.body.data.isPublic, true);
});
