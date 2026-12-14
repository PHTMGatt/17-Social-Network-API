import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, User, Thought } from './helpers.mjs';

let api;

before(async () => {
  api = await startTestServer();
});

after(async () => {
  await api?.stop();
});

beforeEach(async () => {
  await api.reset();
});

const makeUser = async (username) => {
  const res = await api.request('POST', '/api/users', { username, email: `${username}@example.com` });
  assert.equal(res.status, 200, res.text);
  return res.json;
};

const missingId = '64b7f0f0f0f0f0f0f0f0f0f0';

// ---------- happy path stays working ----------

test('happy path: users, thoughts, reactions and friends', async () => {
  const alice = await makeUser('alice');
  const bob = await makeUser('bob');

  const thought = await api.request('POST', '/api/thoughts', {
    thoughtText: 'Hello',
    username: 'alice',
    userId: alice._id,
  });
  assert.equal(thought.status, 200, thought.text);

  const withThought = await api.request('GET', `/api/users/${alice._id}`);
  assert.equal(withThought.status, 200);
  assert.equal(withThought.json.thoughts.length, 1);
  assert.equal(withThought.json.thoughts[0].thoughtText, 'Hello');

  const reacted = await api.request('POST', `/api/thoughts/${thought.json._id}/reactions`, {
    reactionBody: 'Nice',
    username: 'bob',
  });
  assert.equal(reacted.status, 200, reacted.text);
  assert.equal(reacted.json.reactionCount, 1);

  const reactionId = reacted.json.reactions[0].reactionId;
  const unreacted = await api.request('DELETE', `/api/thoughts/${thought.json._id}/reactions/${reactionId}`);
  assert.equal(unreacted.status, 200, unreacted.text);
  assert.equal(unreacted.json.reactionCount, 0);

  const friended = await api.request('POST', `/api/users/${alice._id}/friends/${bob._id}`);
  assert.equal(friended.status, 200, friended.text);
  assert.equal(friended.json.friendCount, 1);

  const unfriended = await api.request('DELETE', `/api/users/${alice._id}/friends/${bob._id}`);
  assert.equal(unfriended.status, 200, unfriended.text);
  assert.equal(unfriended.json.friendCount, 0);

  const edited = await api.request('PUT', `/api/thoughts/${thought.json._id}`, { thoughtText: 'Edited' });
  assert.equal(edited.status, 200, edited.text);
  assert.equal(edited.json.thoughtText, 'Edited');
});

// ---------- error handling ----------

test('a malformed id returns 400 without dumping the Mongoose error', async () => {
  for (const path of ['/api/users/not-an-id', '/api/thoughts/not-an-id']) {
    const res = await api.request('GET', path);
    assert.equal(res.status, 400, `${path}: ${res.text}`);
    assert.ok(res.json?.message, 'has a message');
    assert.doesNotMatch(res.text, /CastError|for model|stringValue/);
  }
});

test('a missing required field returns 400 with the validation message', async () => {
  const res = await api.request('POST', '/api/users', { email: 'nobody@example.com' });
  assert.equal(res.status, 400, res.text);
  assert.match(res.json.errors.username, /Username is required/);
});

test('a duplicate username returns 409 without echoing database internals', async () => {
  await makeUser('alice');
  const res = await api.request('POST', '/api/users', { username: 'alice', email: 'other@example.com' });
  assert.equal(res.status, 409, res.text);
  assert.doesNotMatch(res.text, /E11000|keyPattern|keyValue|index/);
});

test('the same email in another letter case is a duplicate, and is stored lower-case', async () => {
  const res1 = await api.request('POST', '/api/users', { username: 'ann', email: ' Ann@Example.com ' });
  assert.equal(res1.status, 200, res1.text);
  assert.equal(res1.json.email, 'ann@example.com');
  const res2 = await api.request('POST', '/api/users', { username: 'ann2', email: 'ann@example.com' });
  assert.equal(res2.status, 409, res2.text);
  const res3 = await api.request('PUT', `/api/users/${res1.json._id}`, { email: 'NEW@Example.com' });
  assert.equal(res3.status, 200, res3.text);
  assert.equal(res3.json.email, 'new@example.com');
});

test('malformed JSON returns a JSON 400, not an HTML stack trace', async () => {
  const res = await api.request('POST', '/api/users', undefined, '{"username": ');
  assert.equal(res.status, 400);
  assert.match(res.type, /application\/json/);
  assert.doesNotMatch(res.text, /node_modules|at [A-Za-z.]+ \(/);
});

// ---------- data integrity ----------

test('creating a thought for a user that does not exist fails and creates nothing', async () => {
  const res = await api.request('POST', '/api/thoughts', {
    thoughtText: 'Orphan',
    username: 'ghost',
    userId: missingId,
  });
  assert.equal(res.status, 404, res.text);
  assert.equal(await Thought.countDocuments(), 0);
});

test('if the owner is deleted before the thought is linked, the request fails and leaves nothing', async (t) => {
  t.mock.method(User, 'exists', async () => ({ _id: missingId })); // the check passed, then the user went
  const res = await api.request('POST', '/api/thoughts', { thoughtText: 'Late', username: 'ghost', userId: missingId });
  assert.equal(res.status, 404, res.text);
  assert.equal(await Thought.countDocuments(), 0);
});

test('creating a thought without a userId fails and creates nothing', async () => {
  const res = await api.request('POST', '/api/thoughts', { thoughtText: 'Orphan', username: 'ghost' });
  assert.equal(res.status, 400, res.text);
  assert.equal(await Thought.countDocuments(), 0);
});

test('a query operator in userId cannot attach a thought to someone else', async () => {
  const victim = await makeUser('victim');
  const res = await api.request('POST', '/api/thoughts', {
    thoughtText: 'Injected',
    username: 'attacker',
    userId: { $ne: null },
  });
  assert.equal(res.status, 400, res.text);
  const after = await User.findById(victim._id);
  assert.equal(after.thoughts.length, 0);
  assert.equal(await Thought.countDocuments(), 0);
});

test('deleting a thought removes it from its user', async () => {
  const alice = await makeUser('alice');
  const thought = await api.request('POST', '/api/thoughts', {
    thoughtText: 'Short-lived',
    username: 'alice',
    userId: alice._id,
  });
  const del = await api.request('DELETE', `/api/thoughts/${thought.json._id}`);
  assert.equal(del.status, 200, del.text);

  const after = await User.findById(alice._id);
  assert.deepEqual(after.thoughts.map(String), []);
});

test('deleting a user removes them from every friend list', async () => {
  const alice = await makeUser('alice');
  const bob = await makeUser('bob');
  await api.request('POST', `/api/users/${alice._id}/friends/${bob._id}`);

  const del = await api.request('DELETE', `/api/users/${bob._id}`);
  assert.equal(del.status, 200, del.text);

  const res = await api.request('GET', `/api/users/${alice._id}`);
  assert.equal(res.json.friendCount, 0);
  assert.equal((await User.findById(alice._id)).friends.length, 0);
});

test('adding a friend that does not exist returns 404 and changes nothing', async () => {
  const alice = await makeUser('alice');
  const res = await api.request('POST', `/api/users/${alice._id}/friends/${missingId}`);
  assert.equal(res.status, 404, res.text);
  assert.equal((await User.findById(alice._id)).friends.length, 0);
});

test('a user cannot add themselves as a friend', async () => {
  const alice = await makeUser('alice');
  const res = await api.request('POST', `/api/users/${alice._id}/friends/${alice._id}`);
  assert.equal(res.status, 400, res.text);
  assert.equal((await User.findById(alice._id)).friends.length, 0);
});

// ---------- input whitelisting ----------

test('updating a user cannot overwrite friends or thoughts directly', async () => {
  const alice = await makeUser('alice');
  const res = await api.request('PUT', `/api/users/${alice._id}`, {
    email: 'alice2@example.com',
    friends: [missingId],
    thoughts: [missingId],
  });
  assert.equal(res.status, 200, res.text);
  assert.equal(res.json.email, 'alice2@example.com');
  const after = await User.findById(alice._id);
  assert.equal(after.friends.length, 0);
  assert.equal(after.thoughts.length, 0);
});

test('updating a thought cannot wipe its reactions', async () => {
  const alice = await makeUser('alice');
  const thought = await api.request('POST', '/api/thoughts', {
    thoughtText: 'Keep my reactions',
    username: 'alice',
    userId: alice._id,
  });
  await api.request('POST', `/api/thoughts/${thought.json._id}/reactions`, {
    reactionBody: 'First!',
    username: 'alice',
  });

  const res = await api.request('PUT', `/api/thoughts/${thought.json._id}`, {
    thoughtText: 'Edited',
    reactions: [],
  });
  assert.equal(res.status, 200, res.text);
  assert.equal(res.json.thoughtText, 'Edited');
  assert.equal(res.json.reactionCount, 1);
});
