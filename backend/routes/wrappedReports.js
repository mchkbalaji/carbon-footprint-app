'use strict';

const express = require('express');
const { param } = require('express-validator');
const { verifyToken } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const WrappedReport = require('../models/WrappedReport');
const AppError = require('../utils/AppError');
const { isValidPeriod } = require('../utils/dateUtils');

const router = express.Router();
router.use(verifyToken);

// ─── GET /api/wrapped-reports ─────────────────────────────────────────────────

/**
 * Returns a summary list of all past wrapped reports for the user.
 * Does NOT include the full cards array (too large for a list view).
 * Frontend uses this to build the "Past Reports" archive on the profile page.
 */
router.get('/', async (req, res, next) => {
  try {
    const reports = await WrappedReport.find({ user_id: req.user._id })
      .select('week_period createdAt')
      .sort({ week_period: -1 })
      .lean();

    res.json({
      status: 'success',
      data: {
        count: reports.length,
        reports,
      },
    });
  } catch (err) {
    next(err);
  }
});

// ─── GET /api/wrapped-reports/:week_period ───────────────────────────────────

/**
 * Returns a specific Wrapped report with its full cards array.
 * Used by the Wrapped Report Viewer screen.
 */
router.get(
  '/:week_period',
  [
    param('week_period')
      .custom((val) => /^\d{4}-W(0[1-9]|[1-4]\d|5[0-3])$/.test(val))
      .withMessage('week_period must be in YYYY-Www format'),
  ],
  validate,
  async (req, res, next) => {
    try {
      const { week_period } = req.params;

      const report = await WrappedReport.findOne({
        user_id: req.user._id,
        week_period,
      }).lean();

      if (!report) {
        throw new AppError(
          `No wrapped report found for period ${week_period}. Settlement may not have run yet.`,
          404
        );
      }

      res.json({
        status: 'success',
        data: { report },
      });
    } catch (err) {
      next(err);
    }
  }
);

module.exports = router;
