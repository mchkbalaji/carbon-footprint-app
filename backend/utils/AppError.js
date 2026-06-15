'use strict';

/**
 * AppError — operational (expected) errors that map to HTTP status codes.
 *
 * Distinguishing operational vs programmer errors lets the global error handler
 * decide whether to send a safe message to the client or log the full stack.
 *
 * Usage:
 *   throw new AppError('User not found', 404);
 *   throw new AppError('Email already in use', 409);
 */
class AppError extends Error {
  /**
   * @param {string} message      - Human-readable error message (safe to send to client)
   * @param {number} statusCode   - HTTP status code (4xx for client errors, 5xx for server)
   * @param {object} [meta={}]    - Optional additional structured data (not sent to client)
   */
  constructor(message, statusCode, meta = {}) {
    super(message);
    this.statusCode = statusCode;
    this.status = statusCode >= 500 ? 'error' : 'fail';
    this.isOperational = true; // marks as safe/expected — NOT a bug
    this.meta = meta;

    // Preserve proper prototype chain for instanceof checks
    Object.setPrototypeOf(this, AppError.prototype);

    // Capture stack trace, excluding constructor frame
    Error.captureStackTrace(this, this.constructor);
  }
}

module.exports = AppError;
