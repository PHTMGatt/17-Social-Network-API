// utils/errors.ts - one place that turns errors into safe, meaningful JSON responses.
import { NextFunction, Request, Response } from 'express';
import mongoose from 'mongoose';

/** True only for a 24-character hex string (not objects like { $ne: null }). */
export const isObjectIdString = (value: unknown): value is string =>
  typeof value === 'string' && mongoose.isObjectIdOrHexString(value);

/** Copies only the listed fields from a request body, so clients can't set anything else. */
export const pickFields = (body: unknown, fields: readonly string[]): Record<string, unknown> => {
  const source = body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
  const picked: Record<string, unknown> = {};
  for (const field of fields) {
    if (source[field] !== undefined) picked[field] = source[field];
  }
  return picked;
};

const isDuplicateKeyError = (err: unknown): err is { code: number; keyPattern?: Record<string, unknown> } =>
  typeof err === 'object' && err !== null && (err as { code?: unknown }).code === 11000;

/** Sends a client-safe response: 400 for bad input, 409 for duplicates, generic 500 otherwise. */
export const sendError = (res: Response, err: unknown): void => {
  if (err instanceof mongoose.Error.ValidationError) {
    const errors = Object.fromEntries(
      Object.entries(err.errors).map(([path, error]) => [path, error.message])
    );
    res.status(400).json({ message: 'Validation failed', errors });
    return;
  }

  if (err instanceof mongoose.Error.CastError) {
    res.status(400).json({ message: `Invalid ${err.path}` });
    return;
  }

  if (isDuplicateKeyError(err)) {
    const field = Object.keys(err.keyPattern ?? {})[0] ?? 'value';
    res.status(409).json({ message: `That ${field} is already taken` });
    return;
  }

  console.error(err);
  res.status(500).json({ message: 'Something went wrong' });
};

/** Last-resort Express error handler (e.g. malformed JSON bodies). Never sends stack traces. */
export const errorMiddleware = (err: unknown, _req: Request, res: Response, _next: NextFunction): void => {
  const status = (err as { status?: unknown })?.status;
  if (typeof status === 'number' && status >= 400 && status < 500) {
    const message =
      (err as { type?: unknown }).type === 'entity.parse.failed' ? 'Malformed JSON body' : 'Bad request';
    res.status(status).json({ message });
    return;
  }
  sendError(res, err);
};
