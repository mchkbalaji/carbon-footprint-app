'use strict';

const express = require('express');
const { body } = require('express-validator');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const WeeklyRecord = require('../models/WeeklyRecord');
const { validate } = require('../middleware/validate');
const { authLimiter } = require('../middleware/rateLimiter');
const AppError = require('../utils/AppError');
const { getCurrentWeekPeriod } = require('../utils/dateUtils');

const router = express.Router();
const BCRYPT_COST = 12; // spec §14.1
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '7d';

// ─── Validation Rules ──────────────────────────────────────────────────────────

const signupValidation = [
  body('email')
    .trim()
    .isEmail()
    .withMessage('Must be a valid email address')
    .normalizeEmail(),

  body('password')
    .isLength({ min: 8, max: 128 })
    .withMessage('Password must be between 8 and 128 characters')
    .matches(/\d/)
    .withMessage('Password must contain at least one number'),

  body('name')
    .trim()
    .notEmpty()
    .withMessage('Name is required')
    .isLength({ max: 100 })
    .withMessage('Name must be at most 100 characters'),

  body('household_size')
    .isInt({ min: 1, max: 20 })
    .withMessage('Household size must be an integer between 1 and 20'),

  body('diet_type')
    .isIn(['vegan', 'vegetarian', 'eggetarian', 'non_vegetarian'])
    .withMessage('Diet type must be one of: vegan, vegetarian, eggetarian, non_vegetarian'),

  body('primary_transport_mode')
    .isIn(['none', 'two_wheeler', 'four_wheeler', 'public_transport'])
    .withMessage('Transport mode must be one of: none, two_wheeler, four_wheeler, public_transport'),

  body('vehicle_fuel_type')
    .optional({ nullable: true })
    .isIn(['petrol', 'diesel', 'cng', 'electric', 'none'])
    .withMessage('Fuel type must be one of: petrol, diesel, cng, electric, none'),
];

const loginValidation = [
  body('email')
    .trim()
    .isEmail()
    .withMessage('Must be a valid email address')
    .normalizeEmail(),

  body('password')
    .notEmpty()
    .withMessage('Password is required'),
];

// ─── Helpers ──────────────────────────────────────────────────────────────────

/**
 * Signs a JWT for the given user ID.
 *
 * @param {string} userId
 * @returns {string}
 */
function signToken(userId) {
  return jwt.sign({ id: userId }, process.env.JWT_SECRET, {
    expiresIn: JWT_EXPIRES_IN,
  });
}

/**
 * Sends a success response with user data and JWT token.
 * Deliberately excludes password_hash from the response.
 *
 * @param {import('express').Response} res
 * @param {number} statusCode
 * @param {object} user - Mongoose User document
 */
function sendAuthResponse(res, statusCode, user) {
  const token = signToken(user._id.toString());

  // Convert to plain object; password_hash is excluded by schema's toJSON transform
  const userData = user.toJSON();

  res.status(statusCode).json({
    status: 'success',
    token,
    data: { user: userData },
  });
}

// ─── POST /api/auth/signup ─────────────────────────────────────────────────────

/**
 * Creates a new user account and runs the onboarding budget calculation.
 * Also creates the first MonthlyRecord for the current month.
 */
router.post(
  '/signup',
  authLimiter,
  signupValidation,
  validate,
  async (req, res, next) => {
    try {
      const {
        email,
        password,
        name,
        household_size,
        diet_type,
        primary_transport_mode,
        vehicle_fuel_type,
      } = req.body;

      // Hash password BEFORE creating the user doc (spec §14.1 — cost factor 12)
      const password_hash = await bcrypt.hash(password, BCRYPT_COST);

      // Build user document
      const user = new User({
        email,
        password_hash,
        name,
        household_size: Number(household_size),
        diet_type,
        primary_transport_mode,
        vehicle_fuel_type: vehicle_fuel_type ?? null,
      });

      // Calculate initial budget (spec §4.3) — deterministic, uses budget_constants.json
      user.weekly_budget_kgco2e = user.calculateBudget();
      user.current_week_balance = user.weekly_budget_kgco2e; // starts equal to budget (no debt)

      await user.save();

      // Create the first WeeklyRecord for this user's current week (spec §7.3)
      const currentPeriod = getCurrentWeekPeriod();
      await WeeklyRecord.create({
        user_id: user._id,
        week_period: currentPeriod,
        budget: user.weekly_budget_kgco2e,
        starting_debt: 0,
        status: 'in_progress',
      });

      sendAuthResponse(res, 201, user);
    } catch (err) {
      next(err);
    }
  }
);

// ─── POST /api/auth/login ──────────────────────────────────────────────────────

/**
 * Authenticates a user by email + password and returns a JWT.
 * Uses timing-safe comparison via bcrypt to prevent timing attacks.
 */
router.post(
  '/login',
  authLimiter,
  loginValidation,
  validate,
  async (req, res, next) => {
    try {
      const { email, password } = req.body;

      // Fetch user WITH password_hash (normally excluded by select: false)
      const user = await User.findOne({ email }).select('+password_hash');

      // Use constant-time comparison — avoid early return on "user not found"
      // to prevent user enumeration via timing differences
      const isPasswordValid =
        user ? await user.verifyPassword(password) : await bcrypt.hash(password, BCRYPT_COST);

      if (!user || !isPasswordValid) {
        throw new AppError('Invalid email or password.', 401);
      }

      sendAuthResponse(res, 200, user);
    } catch (err) {
      next(err);
    }
  }
);

module.exports = router;
