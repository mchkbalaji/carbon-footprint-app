'use strict';

const express = require('express');
const { getAllFactors } = require('../config/emissionFactorCache');

const router = express.Router();
// NOTE: This route is intentionally PUBLIC (no auth required).
// Emission factors are needed to populate the structured form dropdown
// before the user is logged in (e.g. during demo/preview).

// ─── GET /api/emission-factors ────────────────────────────────────────────────

/**
 * Returns all emission factors from the in-memory cache.
 * Used by the frontend to populate:
 * - Grocery dropdown (filter by category='grocery')
 * - Fuel dropdown (filter by category='fuel')
 *
 * Response is served from memory — zero DB query (spec §14.5).
 */
router.get('/', (req, res) => {
  const factors = getAllFactors();

  res.json({
    status: 'success',
    data: {
      count: factors.length,
      factors,
    },
  });
});

module.exports = router;
