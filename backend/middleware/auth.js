'use strict';

const jwt = require('jsonwebtoken');
const AppError = require('../utils/AppError');
const User = require('../models/User');

/**
 * JWT verification middleware.
 *
 * Extracts the Bearer token from the Authorization header, verifies it,
 * fetches the corresponding user, and attaches it to req.user.
 *
 * Security considerations (spec §14.1):
 * - Token must be in Authorization: Bearer <token> format
 * - Expired tokens are rejected with 401
 * - Users deleted after token issue are rejected (re-verify against DB)
 *
 * @param {import('express').Request}  req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 */
async function verifyToken(req, res, next) {
  try {
    // ── Extract token ─────────────────────────────────────────────────────────
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new AppError('Access denied. No token provided.', 401);
    }

    const token = authHeader.slice(7); // Remove "Bearer " prefix

    if (!token) {
      throw new AppError('Access denied. Token is empty.', 401);
    }

    // ── Verify token ──────────────────────────────────────────────────────────
    let decoded;
    try {
      decoded = jwt.verify(token, process.env.JWT_SECRET);
    } catch (jwtErr) {
      if (jwtErr.name === 'TokenExpiredError') {
        throw new AppError('Session expired. Please log in again.', 401);
      }
      if (jwtErr.name === 'JsonWebTokenError') {
        throw new AppError('Invalid token. Please log in again.', 401);
      }
      throw new AppError('Token verification failed.', 401);
    }

    // ── Fetch user from DB ────────────────────────────────────────────────────
    // This ensures deleted users can't use old tokens (spec §14.1)
    const user = await User.findById(decoded.id).select('+id');

    if (!user) {
      throw new AppError('The account associated with this token no longer exists.', 401);
    }

    // ── Attach to request ─────────────────────────────────────────────────────
    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}

module.exports = { verifyToken };
