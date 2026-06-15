'use strict';

const express = require('express');
const { verifyToken } = require('../middleware/auth');
const WeeklyRecord = require('../models/WeeklyRecord');
const AppError = require('../utils/AppError');
const { getCurrentWeekPeriod, weekPeriodToDateRange } = require('../utils/dateUtils');

const router = express.Router();
router.use(verifyToken);

// ─── GET /api/weekly-records ─────────────────────────────────────────────────

/**
 * Returns all weekly records for the authenticated user (history view).
 * Sorted newest-first.
 */
router.get('/', async (req, res, next) => {
  try {
    const records = await WeeklyRecord.find({ user_id: req.user._id })
      .sort({ week_period: -1 })
      .lean();

    res.json({
      status: 'success',
      data: {
        count: records.length,
        records: records.map(r => ({ ...r, week_label: weekPeriodToDateRange(r.week_period) })),
      },
    });
  } catch (err) {
    next(err);
  }
});

// ─── GET /api/weekly-records/current ─────────────────────────────────────────

/**
 * Returns the current week's WeeklyRecord.
 * Returns null (with 200) if no record exists yet — this shouldn't happen
 * after signup but is handled gracefully.
 */
router.get('/current', async (req, res, next) => {
  try {
    const currentPeriod = getCurrentWeekPeriod();

    const record = await WeeklyRecord.findOne({
      user_id: req.user._id,
      week_period: currentPeriod,
    }).lean();

    if (!record) {
      return res.json({
        status: 'success',
        data: {
          week_period: currentPeriod,
          record: null,
          current_balance: req.user.current_week_balance,
        },
      });
    }

    res.json({
      status: 'success',
      data: {
        week_period: currentPeriod,
        week_label: weekPeriodToDateRange(currentPeriod),
        record,
        current_balance: req.user.current_week_balance,
      },
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
