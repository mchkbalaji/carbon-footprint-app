'use strict';

const AppError = require('../utils/AppError');

/**
 * Global error handler middleware (spec §14.1, §14.3).
 *
 * Single exit point for all error responses. Handles:
 * - Operational AppError instances (safe, known errors → specific messages)
 * - Mongoose validation errors → 400 with field-level detail
 * - Mongoose cast errors (bad ObjectId etc.) → 400
 * - Mongoose duplicate key errors → 409
 * - JWT errors (should be caught earlier, but as safety net)
 * - Programmer errors (unexpected) → generic 500 in production
 *
 * Security: In production, stack traces are NEVER sent to the client.
 *
 * @param {Error} err
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next  // eslint-disable-line no-unused-vars
 */
function errorHandler(err, req, res, next) { // eslint-disable-line no-unused-vars
  const isDev = process.env.NODE_ENV === 'development';

  // ── Mongoose: Validation Error ─────────────────────────────────────────────
  if (err.name === 'ValidationError') {
    const messages = Object.values(err.errors).map((e) => e.message);
    console.error('[Mongoose ValidationError]:', messages);
    return res.status(400).json({
      status: 'fail',
      message: 'Validation failed',
      errors: messages,
    });
  }

  // ── Mongoose: Cast Error (e.g. invalid ObjectId format) ───────────────────
  if (err.name === 'CastError') {
    return res.status(400).json({
      status: 'fail',
      message: `Invalid value for field: ${err.path}`,
    });
  }

  // ── Mongoose: Duplicate Key ────────────────────────────────────────────────
  if (err.code === 11000) {
    const field = Object.keys(err.keyValue ?? {})[0] ?? 'field';
    const value = err.keyValue?.[field];
    return res.status(409).json({
      status: 'fail',
      message: `${field} '${value}' is already in use.`,
    });
  }

  // ── Operational AppError ───────────────────────────────────────────────────
  if (err.isOperational) {
    return res.status(err.statusCode).json({
      status: err.status,
      message: err.message,
    });
  }

  // ── Programmer / Unknown Error ─────────────────────────────────────────────
  // Log full error internally; never expose internals to client
  console.error('[ERROR]', {
    method: req.method,
    url: req.originalUrl,
    message: err.message,
    stack: err.stack,
  });

  return res.status(500).json({
    status: 'error',
    message: isDev
      ? err.message // In dev mode, show actual error for easier debugging
      : 'Something went wrong. Please try again later.',
    ...(isDev && { stack: err.stack }),
  });
}

module.exports = { errorHandler };
