'use strict';

const express = require('express');
const { body } = require('express-validator');
const { verifyToken } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { autoSettleIfNeeded } = require('../engine/settlementEngine');
const User = require('../models/User');
const WeeklyRecord = require('../models/WeeklyRecord');
const AppError = require('../utils/AppError');
const { getCurrentWeekPeriod, weekPeriodToDateRange } = require('../utils/dateUtils');

const router = express.Router();

// All routes here require authentication
router.use(verifyToken);

// ─── Validation Rules ──────────────────────────────────────────────────────────

const updateProfileValidation = [
  body('name')
    .optional()
    .trim()
    .notEmpty()
    .withMessage('Name cannot be empty')
    .isLength({ max: 100 })
    .withMessage('Name must be at most 100 characters'),

  body('household_size')
    .optional()
    .isInt({ min: 1, max: 20 })
    .withMessage('Household size must be an integer between 1 and 20'),

  body('diet_type')
    .optional()
    .isIn(['vegan', 'vegetarian', 'eggetarian', 'non_vegetarian'])
    .withMessage('Invalid diet type'),

  body('primary_transport_mode')
    .optional()
    .isIn(['none', 'two_wheeler', 'four_wheeler', 'public_transport'])
    .withMessage('Invalid transport mode'),

  body('vehicle_fuel_type')
    .optional({ nullable: true })
    .isIn(['petrol', 'diesel', 'cng', 'electric', 'none', null])
    .withMessage('Invalid fuel type'),
];

// ─── GET /api/users/me ────────────────────────────────────────────────────────

/**
 * Returns the current user's profile, balance, and streak.
 * Also triggers auto-settlement if the calendar month has rolled over (spec §7.1).
 */
router.get('/me', async (req, res, next) => {
  try {
    // Auto-settle if needed (spec §7.1)
    await autoSettleIfNeeded(req.user._id);

    // Re-fetch user after potential settlement (balance may have updated)
    const user = await User.findById(req.user._id);
    if (!user) throw new AppError('User not found', 404);

    // Fetch current week's record
    const currentPeriod = getCurrentWeekPeriod();
    const currentRecord = await WeeklyRecord.findOne({
      user_id: user._id,
      week_period: currentPeriod,
    }).lean();

    res.json({
      status: 'success',
      data: {
        user: user.toJSON(),
        current_period: currentPeriod,
        current_week_label: weekPeriodToDateRange(currentPeriod),
        current_week: currentRecord
          ? {
              week_period: currentRecord.week_period,
              week_label: weekPeriodToDateRange(currentRecord.week_period),
              budget: currentRecord.budget,
              starting_debt: currentRecord.starting_debt,
              total_co2e_spent: currentRecord.total_co2e_spent,
              current_balance: user.current_week_balance,
              category_totals: currentRecord.category_totals,
              status: currentRecord.status,
            }
          : null,
      },
    });
  } catch (err) {
    next(err);
  }
});

// ─── PUT /api/users/me ────────────────────────────────────────────────────────

/**
 * Updates the user's profile fields.
 * Budget recalculation takes effect from NEXT week only (spec §FR-1.4).
 * Current week's WeeklyRecord.budget is NOT changed retroactively.
 */
router.put('/me', updateProfileValidation, validate, async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id);
    if (!user) throw new AppError('User not found', 404);

    const allowedFields = [
      'name',
      'household_size',
      'diet_type',
      'primary_transport_mode',
      'vehicle_fuel_type',
    ];

    // Only update fields that were sent in the request
    let budgetChanged = false;
    const budgetAffectingFields = [
      'household_size',
      'diet_type',
      'primary_transport_mode',
      'vehicle_fuel_type',
    ];

    for (const field of allowedFields) {
      if (req.body[field] !== undefined) {
        user[field] = req.body[field];
        if (budgetAffectingFields.includes(field)) budgetChanged = true;
      }
    }

    if (budgetChanged) {
      // Recalculate budget for NEXT week — does NOT change current week's record
      user.weekly_budget_kgco2e = user.calculateBudget();
    }

    await user.save();

    res.json({
      status: 'success',
      message: budgetChanged
        ? 'Profile updated. New budget will apply from next week.'
        : 'Profile updated.',
      data: { user: user.toJSON() },
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
