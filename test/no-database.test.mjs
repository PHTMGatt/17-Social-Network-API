// The most common first-run mistake is a database that isn't running.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const server = fileURLToPath(new URL('../dist/server.js', import.meta.url));

test('without a database the server says why and stops, with no stack trace', { timeout: 30_000 }, async () => {
  // Nothing listens on port 1.
  const child = spawn(process.execPath, [server], {
    env: { ...process.env, MONGODB_URI: 'mongodb://127.0.0.1:1/social-test' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let output = '';
  child.stdout.on('data', (d) => (output += d));
  child.stderr.on('data', (d) => (output += d));
  const code = await new Promise((resolve) => child.on('close', resolve));
  assert.equal(code, 1, output);
  assert.match(output, /Could not reach MongoDB/);
  assert.doesNotMatch(output, /\n\s+at /);
});
