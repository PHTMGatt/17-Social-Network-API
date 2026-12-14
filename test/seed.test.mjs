// `npm run seed` must actually reach the database and finish.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';

const seedScript = fileURLToPath(new URL('../dist/utils/seed.js', import.meta.url));

test('seed script connects, seeds and exits 0', { timeout: 60_000 }, async () => {
  const mongod = await MongoMemoryServer.create();
  const uri = mongod.getUri('seed-test');
  try {
    const child = spawn(process.execPath, [seedScript], {
      env: { ...process.env, MONGODB_URI: uri },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let output = '';
    child.stdout.on('data', (d) => (output += d));
    child.stderr.on('data', (d) => (output += d));
    const code = await new Promise((resolve) => child.on('close', resolve));
    assert.equal(code, 0, output);

    const conn = await mongoose.createConnection(uri).asPromise();
    try {
      const users = await conn.collection('users').find().toArray();
      const thoughts = await conn.collection('thoughts').find().toArray();
      assert.deepEqual(users.map((u) => u.username).sort(), ['alice', 'bob']);
      assert.equal(thoughts.length, 1);
      const alice = users.find((u) => u.username === 'alice');
      assert.deepEqual(alice.thoughts.map(String), [String(thoughts[0]._id)]);
    } finally {
      await conn.close();
    }
  } finally {
    await mongod.stop();
  }
});
