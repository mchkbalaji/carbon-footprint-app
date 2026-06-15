'use strict';

const { validationResult } = require('express-validator');

/**
 * Validation runner middleware.
 * Must be placed AFTER express-validator check() chains in route definitions.
 *
 * If validation errors exist, responds with 400 and a structured errors array.
 * If clean, calls next() to continue to the route handler.
 *
 * Usage in routes:
 *   router.post('/signup', [
 *     body('email').isEmail(),
 *     body('password').isLength({ min: 8 }),
 *     validate,           // ← This middleware
 *     signupController,
 *   ]);
 *
 * @param {import('express').Request}  req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 */
function validate(req, res, next) {
  const errors = validationResult(req);

  if (!errors.isEmpty()) {
    return res.status(400).json({
      status: 'fail',
      message: 'Validation failed',
      errors: errors.array().map((e) => ({
        field: e.path,
        message: e.msg,
      })),
    });
  }

  next();
}

module.exports = { validate };
