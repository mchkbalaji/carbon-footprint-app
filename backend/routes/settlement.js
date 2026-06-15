'use strict';

const express = require('express');
const { verifyToken } = require('../middleware/auth');
const { settleMonth } = require('../engine/settlementEngine');
const AppError = require('../utils/AppError');
const { getCurrentPeriod } = require('../utils/dateUtils');

const router = express.Router();
router.use(verifyToken);

// ─── POST /api/settlement/simulate ────────────────────────────────────────────

/**
 * Demo-only endpoint: manually triggers month-end settlement for the current
 * user's current month. Useful for judges/presenters during demo.
 *
 * Spec §7.1 — "Manual Simulate Month End button".
 * Protected by JWT (any logged-in user can simulate their own month).
 *
 * This endpoint intentionally does NOT require a special admin flag for demo
 * simplicity. In production, this could be gated behind an admin check or removed.
 *
 * Body: (none required)
 * Optional body: { "month_period": "YYYY-MM" } to settle a specific past month.
 */

module.exports = router;
