import test, { after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { bootstrap, makeUser, makeLetter, authHeader } from './helpers.js';

const ctx = await bootstrap();
const { app, request, wipe, disconnectDB, models } = ctx;

after(async () => {
  await disconnectDB();
});
beforeEach(async () => {
  await wipe();
});

const { Letter } = models;

async function publishAnonymousSpark(author) {
  const created = await request(app)
    .post('/api/letters')
    .set('Authorization', authHeader(author.token))
    .send({
      title: 'To whoever needs this today',
      content: 'You are not behind. You are exactly where your story needs you to be right now.',
      category: 'ENCOURAGEMENT',
      recipientType: 'PUBLIC',
      isAnonymous: true,
    });
  assert.equal(created.status, 201);

  const sealed = await request(app)
    .post(`/api/letters/${created.body.data.id}/seal`)
    .set('Authorization', authHeader(author.token))
    .send({ deliveryType: 'INSTANT' });
  assert.equal(sealed.status, 200);
  return sealed.body.data;
}

test('the discover feed exposes no sender identity — ever', async () => {
  const author = await makeUser(ctx, { email: 'anon-author@example.com', name: 'Secret Scribe' });
  const spark = await publishAnonymousSpark(author);
  assert.equal(spark.isPublic, true);

  const feed = await request(app).get('/api/discover');
  assert.equal(feed.status, 200);
  assert.equal(feed.body.data.length, 1);

  const raw = JSON.stringify(feed.body);
  assert.equal(raw.includes('anon-author@example.com'), false, 'no emails in the public feed');
  assert.equal(raw.includes(author.user.id), false, 'no user ids in the public feed');
  assert.equal(raw.includes('Secret Scribe'), false, 'no author names in the public feed');
  assert.equal(raw.includes('sender'), false, 'no sender field at all');
  assert.equal(raw.includes('recipient'), false, 'no recipient field at all');

  const entry = feed.body.data[0];
  assert.equal(entry.authorLabel, 'Anonymous');
  assert.equal(entry.signature, '', 'anonymised Sparks drop the signature too');
  assert.equal(entry.content.length > 0, true);

  const detail = await request(app).get(`/api/discover/${entry.id}`);
  assert.equal(detail.status, 200);
  assert.equal(detail.body.data.sender, undefined);
  assert.equal(JSON.stringify(detail.body).includes('anon-author@example.com'), false);

  // A signed public Spark shows only the author-chosen signature.
  const signed = await request(app)
    .post('/api/letters')
    .set('Authorization', authHeader(author.token))
    .send({
      title: 'A thank you I never sent',
      content: 'Thank you for the quiet ways you showed up for me.',
      category: 'THANK_YOU',
      recipientType: 'PUBLIC',
      isAnonymous: false,
      signature: '— M.',
    });
  await request(app)
    .post(`/api/letters/${signed.body.data.id}/seal`)
    .set('Authorization', authHeader(author.token))
    .send({ deliveryType: 'INSTANT' });

  const feed2 = await request(app).get('/api/discover');
  const signedEntry = feed2.body.data.find((l) => l.title.startsWith('A thank you'));
  assert.equal(signedEntry.signature, '— M.');
  assert.equal(signedEntry.authorLabel, '— M.');
  assert.equal(JSON.stringify(feed2.body).includes('anon-author@example.com'), false);
});

test('private Sparks never appear in discover, even for their author', async () => {
  const author = await makeUser(ctx, { email: 'private-author@example.com' });
  await makeLetter(ctx, author.token, {
    body: { title: 'Only for me', content: 'This is nobody else’s business.', recipientType: 'SELF' },
    seal: { scheduledFor: new Date(Date.now() + 60_000).toISOString() },
  });

  const feed = await request(app).get('/api/discover');
  assert.equal(feed.status, 200);
  assert.equal(feed.body.data.length, 0);
});

test('a scheduled Public Spark stays out of the discover feed until it publishes', async () => {
  const author = await makeUser(ctx, { email: 'sched-author@example.com' });

  const created = await request(app)
    .post('/api/letters')
    .set('Authorization', authHeader(author.token))
    .send({
      title: 'A letter for next year',
      content: 'If you ever doubt yourself, remember this letter was written with love.',
      category: 'FUTURE_ME',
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

  const before = await request(app).get('/api/discover');
  assert.equal(before.status, 200);
  assert.equal(before.body.data.some((l) => l.id === id), false, 'a scheduled Spark must not be discoverable yet');

  const detail = await request(app).get(`/api/discover/${id}`);
  assert.equal(detail.status, 404, 'a scheduled Spark must not be addressable before publication');

  await Letter.updateOne({ _id: id }, { $set: { scheduledFor: new Date(Date.now() - 1000) } });
  const { processDueLetters } = await import('../services/deliveryService.js');
  assert.equal(await processDueLetters(), 1);

  const after = await request(app).get('/api/discover');
  const entry = after.body.data.find((l) => l.id === id);
  assert.ok(entry, 'the Spark must appear in Discover once its time passes');
  assert.equal(entry.authorLabel, 'Anonymous');
});

test('reactions are one-per-person, toggleable and never leak who reacted', async () => {
  const author = await makeUser(ctx, { email: 'react-author@example.com' });
  const reader = await makeUser(ctx, { email: 'reader@example.com' });
  const spark = await publishAnonymousSpark(author);

  const first = await request(app)
    .post(`/api/letters/${spark.id}/reactions`)
    .set('Authorization', authHeader(reader.token))
    .send({ type: 'FELT_THIS' });
  assert.equal(first.status, 200);
  assert.equal(first.body.data.mode, 'added');
  assert.equal(first.body.data.reactions.total, 1);
  assert.equal(first.body.data.reactions.viewerReaction, 'FELT_THIS');

  // Switching reaction type moves the vote instead of duplicating it.
  const changed = await request(app)
    .post(`/api/letters/${spark.id}/reactions`)
    .set('Authorization', authHeader(reader.token))
    .send({ type: 'BEAUTIFUL' });
  assert.equal(changed.body.data.mode, 'changed');
  assert.equal(changed.body.data.reactions.total, 1);
  assert.equal(changed.body.data.reactions.counts.FELT_THIS, 0);
  assert.equal(changed.body.data.reactions.counts.BEAUTIFUL, 1);

  // Reacting the same way again takes it back.
  const removed = await request(app)
    .post(`/api/letters/${spark.id}/reactions`)
    .set('Authorization', authHeader(reader.token))
    .send({ type: 'BEAUTIFUL' });
  assert.equal(removed.body.data.mode, 'removed');
  assert.equal(removed.body.data.reactions.total, 0);

  // Unknown reaction types are rejected outright.
  const bogus = await request(app)
    .post(`/api/letters/${spark.id}/reactions`)
    .set('Authorization', authHeader(reader.token))
    .send({ type: 'THUMBS_DOWN' });
  assert.equal(bogus.status, 422);

  // The public feed still shows nothing about who reacted.
  const feed = await request(app).get('/api/discover').set('Authorization', authHeader(reader.token));
  assert.equal(feed.body.data[0].reactions.viewerReaction, null);
  assert.equal(JSON.stringify(feed.body).includes('reader@example.com'), false);
});

test('reactions require an account and only work on public Sparks', async () => {
  const author = await makeUser(ctx, { email: 'r2@example.com' });
  const reader = await makeUser(ctx, { email: 'r3@example.com' });
  const spark = await publishAnonymousSpark(author);

  const guest = await request(app).post(`/api/letters/${spark.id}/reactions`).send({ type: 'HOPE' });
  assert.equal(guest.status, 401);

  const priv = await makeLetter(ctx, author.token, {
    body: { title: 'Private', content: 'Not public at all, thank you.', recipientType: 'SELF' },
    seal: { deliveryType: 'INSTANT' },
  });
  const onPrivate = await request(app)
    .post(`/api/letters/${priv.id}/reactions`)
    .set('Authorization', authHeader(reader.token))
    .send({ type: 'HOPE' });
  assert.equal(onPrivate.status, 404);
});

test('public Sparks can be reported exactly once per person', async () => {
  const author = await makeUser(ctx, { email: 'report-author@example.com' });
  const reader = await makeUser(ctx, { email: 'reporter@example.com' });
  const spark = await publishAnonymousSpark(author);

  const ok = await request(app)
    .post(`/api/letters/${spark.id}/report`)
    .set('Authorization', authHeader(reader.token))
    .send({ reason: 'spam', description: 'Looks like an ad.' });
  assert.equal(ok.status, 201);

  const dup = await request(app)
    .post(`/api/letters/${spark.id}/report`)
    .set('Authorization', authHeader(reader.token))
    .send({ reason: 'spam' });
  assert.equal(dup.status, 409);
  assert.equal(dup.body.error.code, 'ALREADY_REPORTED');

  const badReason = await request(app)
    .post(`/api/letters/${spark.id}/report`)
    .set('Authorization', authHeader(reader.token))
    .send({ reason: 'because-i-said-so' });
  assert.equal(badReason.status, 422);
});
