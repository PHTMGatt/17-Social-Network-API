// Shared test setup: an in-memory MongoDB (never a real database) and the
// Express app listening on a random local port.
import { once } from 'node:events';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import app from '../dist/app.js';
import { User, Thought } from '../dist/models/index.js';

export { User, Thought };

export async function startTestServer() {
  const mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri('social-test'));
  await Promise.all([User.init(), Thought.init()]);

  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;

  const request = async (method, path, body, rawBody) => {
    const res = await fetch(base + path, {
      method,
      headers: body !== undefined || rawBody !== undefined ? { 'Content-Type': 'application/json' } : {},
      body: rawBody ?? (body !== undefined ? JSON.stringify(body) : undefined),
    });
    const text = await res.text();
    let json;
    try {
      json = JSON.parse(text);
    } catch {
      json = undefined;
    }
    return { status: res.status, json, text, type: res.headers.get('content-type') ?? '' };
  };

  const stop = async () => {
    await new Promise((resolve) => server.close(resolve));
    await mongoose.disconnect();
    await mongod.stop();
  };

  const reset = async () => {
    await User.deleteMany({});
    await Thought.deleteMany({});
  };

  return { request, stop, reset };
}
