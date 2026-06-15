'use strict';

const rateLimit = require('express-rate-limit');

/** Base rate limiter options shared across all limiters */
const BASE_OPTIONS = {
  standardHeaders: true,  // Return rate limit info in RateLimit-* headers
  legacyHeaders: false,   // Disable X-RateLimit-* legacy headers
  handler: (req, res) => {
    res.status(429).json({
      status: 'fail',
      message: 'Too many requests. Please slow down and try again later.',
    });
  },
};

/**
 * Strict limiter for authentication endpoints (spec §14.1).
 * Max 10 requests per IP per 15 minutes.
 * Prevents brute-force login/signup attacks.
 */
const authLimiter = rateLimit({
  ...BASE_OPTIONS,
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10,
  message: 'Too many authentication attempts. Please try again in 15 minutes.',
});

/**
 * General API limiter for all other endpoints (spec §14.1).
 * Max 100 requests per IP per 15 minutes.
 */
const apiLimiter = rateLimit({
  ...BASE_OPTIONS,
  windowMs: 15 * 60 * 1000,
  max: 100,
});

module.exports = { authLimiter, apiLimiter };
