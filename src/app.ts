// app.ts - builds the Express app without opening a DB connection or a port,
// so server.ts (and the tests) decide how to connect and listen.
import express from 'express';
import routes from './routes/index.js';
import { errorMiddleware } from './utils/errors.js';

const app = express();

app.use(express.urlencoded({ extended: true }));
app.use(express.json());

app.use(routes);

// Must come last: turns malformed JSON and unexpected errors into JSON (no stack traces).
app.use(errorMiddleware);

export default app;
