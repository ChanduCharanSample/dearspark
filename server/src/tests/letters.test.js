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

test('a draft can be created, listed, edited and deleted', async () => {
  const owner = await makeUser(ctx, { email: 'drafts@example.com' });

  const created = await request(app)
    .post('/api/letters')
    .set('Authorization', authHeader(owner.token))
    .send({ title: 'Draft in progress', content: 'Still deciding how honest to be.', recipientType: 'SELF' });
  assert.equal(created.status, 201, `create failed: ${JSON.stringify(created.body)} | token=${String(owner.token).slice(0, 24)}`);
  assert.equal(created.body.data.status, 'DRAFT');
  const id = created.body.data.id;

  const patched = await request(app)
    .patch(`/api/letters/${id}`)
    .set('Authorization', authHeader(owner.token))
    .send({ content: 'More honest now.' });
  assert.equal(patched.status, 200);
  assert.equal(patched.body.data.content, 'More honest now.');

  const list = await request(app)
    .get('/api/letters?view=sent&status=DRAFT')
    .set('Authorization', authHeader(owner.token));
  assert.equal(list.status, 200);
  assert.equal(list.body.data.length, 1);

  const removed = await request(app)
    .delete(`/api/letters/${id}`)
    .set('Authorization', authHeader(owner.token));
  assert.equal(removed.status, 200);

  const after = await request(app)
    .get('/api/letters?view=sent')
    .set('Authorization', authHeader(owner.token));
  assert.equal(after.body.data.length, 0);
});

test('sealing validates the delivery date and rejects the past', async () => {
  const owner = await makeUser(ctx, { email: 'timing@example.com' });

  const created = await request(app)
    .post('/api/letters')
    .set('Authorization', authHeader(owner.token))
    .send({ title: 'Yesterday', content: 'This should not be schedulable in the past.', recipientType: 'SELF' });
  const id = created.body.data.id;

  const past = await request(app)
    .post(`/api/letters/${id}/seal`)
    .set('Authorization', authHeader(owner.token))
    .send({ scheduledFor: new Date(Date.now() - 86_400_000).toISOString() });
  assert.equal(past.status, 422);
  assert.equal(past.body.error.code, 'DATE_IN_PAST');

  const missing = await request(app)
    .post(`/api/letters/${id}/seal`)
    .set('Authorization', authHeader(owner.token))
    .send({});
  assert.equal(missing.status, 422);
  assert.equal(missing.body.error.code, 'DATE_REQUIRED');

  const good = await request(app)
    .post(`/api/letters/${id}/seal`)
    .set('Authorization', authHeader(owner.token))
    .send({ scheduledFor: new Date(Date.now() + 86_400_000).toISOString() });
  assert.equal(good.status, 200);
  assert.equal(good.body.data.status, 'SCHEDULED');
  assert.ok(good.body.data.scheduledFor);
});

test('scheduled Sparks stay hidden until the scheduler delivers them — exactly once', async () => {
  const author = await makeUser(ctx, { email: 'author@example.com' });
  const friendEmail = 'friend@example.com';
  await makeUser(ctx, { email: friendEmail });

  const created = await request(app)
    .post('/api/letters')
    .set('Authorization', authHeader(author.token))
    .send({
      title: 'For your graduation',
      content: 'I knew you would get here long before you did.',
      recipientType: 'PERSON',
      recipientName: 'Friend',
      recipientEmail: friendEmail,
      category: 'GRADUATION',
    });
  assert.equal(created.status, 201);
  const id = created.body.data.id;

  const sealed = await request(app)
    .post(`/api/letters/${id}/seal`)
    .set('Authorization', authHeader(author.token))
    .send({ scheduledFor: new Date(Date.now() + 60 * 60 * 1000).toISOString() });
  assert.equal(sealed.status, 200);
  assert.equal(sealed.body.data.status, 'SCHEDULED');

  // Recipient cannot see it before delivery. (Friend already has an account —
  // just sign them in again.)
  const friendLogin = await request(app)
    .post('/api/auth/login')
    .send({ email: friendEmail, password: 'SparkNotes99' });
  assert.equal(friendLogin.status, 200);
  const friend = { user: friendLogin.body.data.user, token: friendLogin.body.data.accessToken };
  const tooEarly = await request(app)
    .get(`/api/letters/${id}`)
    .set('Authorization', authHeader(friend.token));
  assert.equal(tooEarly.status, 404);
  assert.equal(tooEarly.body.error.code, 'NOT_DELIVERED');

  // Nobody can open it early (even without auth).
  const earlyOpen = await request(app).post(`/api/letters/${id}/open`).send({});
  assert.equal(earlyOpen.status, 404);

  // Move the due time into the past, exactly as time passing would.
  await Letter.updateOne({ _id: id }, { $set: { scheduledFor: new Date(Date.now() - 1000) } });
  const { processDueLetters } = await import('../services/deliveryService.js');

  const firstRun = await processDueLetters();
  assert.equal(firstRun, 1);

  // Repeat sweeps must never deliver the same Spark again.
  const secondRun = await processDueLetters();
  assert.equal(secondRun, 0);
  const thirdRun = await processDueLetters();
  assert.equal(thirdRun, 0);

  const deliveredEmails = capturedEmails({ to: friendEmail }).filter((m) =>
    /left you a Spark/i.test(m.subject),
  );
  assert.equal(deliveredEmails.length, 1, 'recipient must receive exactly one delivery email');

  // Now the recipient can read it.
  const readable = await request(app)
    .get(`/api/letters/${id}`)
    .set('Authorization', authHeader(friend.token));
  assert.equal(readable.status, 200);
  assert.equal(readable.body.data.viewer, 'recipient');
  assert.ok(readable.body.data.content.includes('long before you did'));
  // Sender identity must never appear in the recipient payload.
  assert.equal(JSON.stringify(readable.body).includes(author.email), false);
  assert.equal(readable.body.data.sender, undefined);

  // Opening transitions DELIVERED → OPENED and notifies the author once.
  const opened = await request(app).post(`/api/letters/${id}/open`).set('Authorization', authHeader(friend.token));
  assert.equal(opened.status, 200);
  assert.equal(opened.body.data.status, 'OPENED');
  assert.ok(opened.body.data.openedAt);

  const notifications = await request(app)
    .get('/api/notifications')
    .set('Authorization', authHeader(author.token));
  const openedNotes = notifications.body.data.filter((n) => n.type === 'SPARK_OPENED');
  assert.equal(openedNotes.length, 1);

  // Sender cannot open a letter addressed to someone else as "recipient view".
  const authorView = await request(app)
    .get(`/api/letters/${id}`)
    .set('Authorization', authHeader(author.token));
  assert.equal(authorView.body.data.viewer, 'owner');
});

test('unrelated users cannot read, edit or delete someone else’s Spark', async () => {
  const owner = await makeUser(ctx, { email: 'private@example.com' });
  const stranger = await makeUser(ctx, { email: 'stranger@example.com' });

  const created = await request(app)
    .post('/api/letters')
    .set('Authorization', authHeader(owner.token))
    .send({ title: 'Deeply private', content: 'Not for your eyes.', recipientType: 'SELF' });
  const id = created.body.data.id;

  const read = await request(app).get(`/api/letters/${id}`).set('Authorization', authHeader(stranger.token));
  assert.equal(read.status, 404);

  const edit = await request(app)
    .patch(`/api/letters/${id}`)
    .set('Authorization', authHeader(stranger.token))
    .send({ content: 'tampered' });
  assert.equal(edit.status, 404);

  const del = await request(app).delete(`/api/letters/${id}`).set('Authorization', authHeader(stranger.token));
  assert.equal(del.status, 404);

  // Strangers also cannot seal it.
  const seal = await request(app)
    .post(`/api/letters/${id}/seal`)
    .set('Authorization', authHeader(stranger.token))
    .send({ scheduledFor: new Date(Date.now() + 100000).toISOString() });
  assert.equal(seal.status, 404);
});

test('Future Me letters arrive in the author’s own inbox and open like any other', async () => {
  const me = await makeUser(ctx, { email: 'futureme@example.com' });

  const sealed = await makeLetter(ctx, me.token, {
    body: { title: 'Letter from a year ago', content: 'If you are reading this, you kept going.', category: 'FUTURE_ME' },
    seal: { scheduledFor: new Date(Date.now() + 60_000).toISOString() },
  });
  assert.equal(sealed.status, 'SCHEDULED');

  await Letter.updateOne({ _id: sealed.id }, { $set: { scheduledFor: new Date(Date.now() - 1000) } });
  const { processDueLetters } = await import('../services/deliveryService.js');
  await processDueLetters();

  const inbox = await request(app)
    .get('/api/letters?view=inbox')
    .set('Authorization', authHeader(me.token));
  assert.equal(inbox.status, 200);
  assert.equal(inbox.body.data.length, 1);
  assert.equal(inbox.body.data[0].isNew, true);

  const overview = await request(app).get('/api/letters/overview').set('Authorization', authHeader(me.token));
  assert.equal(overview.status, 200);
  assert.equal(overview.body.data.delivered, 1);
  assert.equal(overview.body.data.inboxUnread, 1);
});

test('an instant Spark is readable immediately after sealing', async () => {
  const owner = await makeUser(ctx, { email: 'instant@example.com' });

  const created = await request(app)
    .post('/api/letters')
    .set('Authorization', authHeader(owner.token))
    .send({ title: 'Right now', content: 'Some things should not wait for a calendar.', recipientType: 'SELF' });
  const id = created.body.data.id;

  const sealed = await request(app)
    .post(`/api/letters/${id}/seal`)
    .set('Authorization', authHeader(owner.token))
    .send({ deliveryType: 'INSTANT' });
  assert.equal(sealed.status, 200);
  assert.equal(sealed.body.data.status, 'DELIVERED');

  const read = await request(app).get(`/api/letters/${id}`).set('Authorization', authHeader(owner.token));
  assert.equal(read.status, 200);
  assert.ok(read.body.data.content.includes('should not wait'));
});
