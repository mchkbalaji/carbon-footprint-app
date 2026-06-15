'use strict';

const express = require('express');
const { body, query } = require('express-validator');
const { verifyToken } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { calculateCO2e, splitByCategory } = require('../engine/calculationEngine');
const { matchLocally } = require('../nlp/localMatcher');
const { parseNaturalLanguage, extractReceiptData } = require('../llm/llmClient');
const multer = require('multer');
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });
const { resolveUnknownFactors } = require('../engine/aiEstimationEngine');
const { getAllFactors, getCache } = require('../config/emissionFactorCache');
const Activity = require('../models/Activity');
const User = require('../models/User');
const WeeklyRecord = require('../models/WeeklyRecord');
const AppError = require('../utils/AppError');
const { getCurrentWeekPeriod } = require('../utils/dateUtils');

const router = express.Router();
router.use(verifyToken);

// ─── Validation Rules ──────────────────────────────────────────────────────────

const structuredActivityValidation = [
  body('input_method')
    .equals('structured')
    .withMessage('input_method must be "structured" for this endpoint format'),

  body('category')
    .isIn(['grocery', 'fuel'])
    .withMessage('category must be grocery or fuel'),

  body('line_items')
    .isArray({ min: 1 })
    .withMessage('line_items must be a non-empty array'),

  body('line_items.*.item_key')
    .trim()
    .notEmpty()
    .withMessage('Each line item must have an item_key'),

  body('line_items.*.quantity')
    .isFloat({ min: 0.001 })
    .withMessage('Each line item must have a positive quantity'),

  body('line_items.*.unit')
    .isIn(['kg', 'g', 'litre', 'ml', 'unit'])
    .withMessage('Each line item unit must be one of: kg, g, litre, ml, unit'),
];

const nlpActivityValidation = [
  body('input_method')
    .equals('natural_language')
    .withMessage('input_method must be "natural_language"'),

  body('raw_input')
    .trim()
    .notEmpty()
    .withMessage('raw_input is required for natural_language input')
    .isLength({ max: 1000 })
    .withMessage('raw_input must be at most 1000 characters'),
];

const weekQueryValidation = [
  query('week')
    .optional()
    .matches(/^\d{4}-W(0[1-9]|[1-4]\d|5[0-3])$/)
    .withMessage('week must be in YYYY-Www format'),
];

// ─── Helpers ──────────────────────────────────────────────────────────────────

/**
 * Updates the user's current_week_balance and the WeeklyRecord's running totals.
 * Called after every successfully logged activity.
 *
 * @param {string} userId
 * @param {string} period
 * @param {number} co2eAdded
 * @param {'grocery'|'fuel'} category
 */
async function updateBalance(userId, period, co2eAdded, category) {
  // Atomic balance decrement on user
  await User.findByIdAndUpdate(userId, {
    $inc: { current_week_balance: -co2eAdded },
  });

  // Increment running totals on WeeklyRecord
  const incFields = { total_co2e_spent: co2eAdded, [`category_totals.${category}`]: co2eAdded };

  await WeeklyRecord.findOneAndUpdate(
    { user_id: userId, week_period: period },
    { $inc: incFields },
    { upsert: true }
  );
}

/**
 * Builds and saves a single Activity document, then updates balances.
 *
 * @param {object} params
 * @returns {Promise<import('../models/Activity').default>}
 */
async function saveActivity({
  userId,
  period,
  inputMethod,
  rawInput,
  category,
  lineItems,
  totalCo2e,
  parsingMethod,
}) {
  const activity = await Activity.create({
    user_id: userId,
    input_method: inputMethod,
    raw_input: rawInput ?? null,
    category,
    line_items: lineItems,
    total_co2e: totalCo2e,
    week_period: period,
    parsing_method: parsingMethod,
  });

  await updateBalance(userId, period, totalCo2e, category);
  return activity;
}

// ─── POST /api/activities ─────────────────────────────────────────────────────

/**
 * Logs a new activity — structured or natural language.
 *
 * For natural_language input:
 * 1. Try local matcher (spec §6.3) — no LLM needed for most inputs
 * 2. If local matcher finds nothing, try LLM (Phase 2 stub — currently gracefully fails)
 * 3. If both fail, return partial parse with unrecognized items for user to fix
 *
 * For mixed-category natural language (grocery + fuel in one sentence):
 * Creates TWO Activity documents, one per category (spec §10.2 recommendation).
 */
router.post(
  '/',
  [
    // Accept either structured or NL — union validation
    body('input_method')
      .isIn(['structured', 'natural_language'])
      .withMessage('input_method must be structured or natural_language'),

    body('raw_input')
      .if(body('input_method').equals('natural_language'))
      .trim()
      .notEmpty()
      .withMessage('raw_input is required for natural_language input')
      .isLength({ max: 1000 }),

    body('category')
      .if(body('input_method').equals('structured'))
      .isIn(['grocery', 'fuel'])
      .withMessage('category is required for structured input'),

    body('line_items')
      .if(body('input_method').equals('structured'))
      .isArray({ min: 1 })
      .withMessage('line_items must be a non-empty array for structured input'),
  ],
  validate,
  async (req, res, next) => {
    try {
      const userId = req.user._id;
      const weekPeriod = getCurrentWeekPeriod();
      const factorsMap = getCache();
      const allFactors = getAllFactors();

      // ── STRUCTURED INPUT PATH ──────────────────────────────────────────────
      if (req.body.input_method === 'structured') {
        const { category, line_items } = req.body;

        // Ensure all factors are known (resolving unknowns via LLM + DB cache)
        await resolveUnknownFactors(line_items, factorsMap);
        
        const result = calculateCO2e(line_items, factorsMap);

        const activity = await saveActivity({
          userId,
          period: weekPeriod,
          inputMethod: 'structured',
          rawInput: null,
          category,
          lineItems: result.lineItems,
          totalCo2e: result.total,
          parsingMethod: 'structured',
        });

        // Fetch updated balance for response
        const updatedUser = await User.findById(userId).select('current_week_balance');

        return res.status(201).json({
          status: 'success',
          data: {
            activity: activity.toJSON(),
            has_unrecognized: result.hasUnrecognized,
            current_week_balance_after: updatedUser.current_week_balance,
            parsing_method: 'structured',
          },
        });
      }

      // ── NATURAL LANGUAGE INPUT PATH ────────────────────────────────────────
      const { raw_input } = req.body;
      let parsedItems = null;
      let parsingMethod = 'local_match';

      // Step 1: Try local matcher (spec §6.3)
      parsedItems = matchLocally(raw_input, allFactors);

      // Step 2: If local matcher found nothing, try LLM
      if (!parsedItems) {
        parsingMethod = 'llm';
        parsedItems = await parseNaturalLanguage(raw_input);
      }

      // Step 3: If both failed, return empty with guidance (spec §6.5)
      if (!parsedItems || parsedItems.length === 0) {
        return res.status(200).json({
          status: 'partial',
          message:
            "We couldn't fully understand that — please review and complete the entries using the structured form.",
          data: {
            line_items: [],
            parsing_method: parsingMethod,
            requires_manual_entry: true,
          },
        });
      }

      // Step 4: Resolve unknown factors via LLM before calculating
      await resolveUnknownFactors(parsedItems, factorsMap);
      
      const result = calculateCO2e(parsedItems, factorsMap);

      // Step 5: Split by category (spec §10.2 — option b)
      const { grocery: groceryItems, fuel: fuelItems } = splitByCategory(
        result.lineItems,
        factorsMap
      );

      const savedActivities = [];

      // Save grocery activity (if any)
      if (groceryItems.length > 0) {
        const groceryResult = calculateCO2e(
          groceryItems.map((i) => ({ item_key: i.item_key, quantity: i.quantity, unit: i.unit })),
          factorsMap
        );
        const act = await saveActivity({
          userId,
          period: weekPeriod,
          inputMethod: 'natural_language',
          rawInput: raw_input,
          category: 'grocery',
          lineItems: groceryResult.lineItems,
          totalCo2e: groceryResult.total,
          parsingMethod,
        });
        savedActivities.push(act.toJSON());
      }

      // Save fuel activity (if any)
      if (fuelItems.length > 0) {
        const fuelResult = calculateCO2e(
          fuelItems.map((i) => ({ item_key: i.item_key, quantity: i.quantity, unit: i.unit })),
          factorsMap
        );
        const act = await saveActivity({
          userId,
          period: weekPeriod,
          inputMethod: 'natural_language',
          rawInput: raw_input,
          category: 'fuel',
          lineItems: fuelResult.lineItems,
          totalCo2e: fuelResult.total,
          parsingMethod,
        });
        savedActivities.push(act.toJSON());
      }

      const updatedUser = await User.findById(userId).select('current_week_balance');
      const totalCo2eSaved = result.total;

      return res.status(201).json({
        status: 'success',
        data: {
          activities: savedActivities,
          total_co2e: totalCo2eSaved,
          has_unrecognized: result.hasUnrecognized,
          current_week_balance_after: updatedUser.current_week_balance,
          parsing_method: parsingMethod,
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

// ─── POST /api/activities/upload-receipt ───────────────────────────────────────

/**
 * Uploads an image of a receipt and uses AI to parse it into activities.
 */
router.post(
  '/upload-receipt',
  upload.single('receipt'),
  async (req, res, next) => {
    try {
      if (!req.file) {
        return res.status(400).json({ status: 'fail', message: 'No image file provided.' });
      }

      const userId = req.user._id;
      const weekPeriod = getCurrentWeekPeriod();
      const factorsMap = getCache();

      // Extract line items using Gemini Vision
      const parsedItems = await extractReceiptData(req.file.buffer, req.file.mimetype);

      if (!parsedItems || parsedItems.length === 0) {
        return res.status(400).json({
          status: 'fail',
          message: 'Could not extract any items from the receipt.',
        });
      }

      // Resolve unknowns
      await resolveUnknownFactors(parsedItems, factorsMap);
      
      const result = calculateCO2e(parsedItems, factorsMap);

      // Split by category
      const { grocery: groceryItems, fuel: fuelItems } = splitByCategory(result.lineItems, factorsMap);

      const savedActivities = [];

      if (groceryItems.length > 0) {
        const groceryResult = calculateCO2e(
          groceryItems.map((i) => ({ item_key: i.item_key, quantity: i.quantity, unit: i.unit })),
          factorsMap
        );
        const act = await saveActivity({
          userId, period: weekPeriod, inputMethod: 'natural_language', rawInput: 'Receipt Scan',
          category: 'grocery', lineItems: groceryResult.lineItems, totalCo2e: groceryResult.total, parsingMethod: 'llm'
        });
        savedActivities.push(act.toJSON());
      }

      if (fuelItems.length > 0) {
        const fuelResult = calculateCO2e(
          fuelItems.map((i) => ({ item_key: i.item_key, quantity: i.quantity, unit: i.unit })),
          factorsMap
        );
        const act = await saveActivity({
          userId, period: weekPeriod, inputMethod: 'natural_language', rawInput: 'Receipt Scan',
          category: 'fuel', lineItems: fuelResult.lineItems, totalCo2e: fuelResult.total, parsingMethod: 'llm'
        });
        savedActivities.push(act.toJSON());
      }

      const updatedUser = await User.findById(userId).select('current_week_balance');

      return res.status(201).json({
        status: 'success',
        data: {
          activities: savedActivities,
          total_co2e: result.total,
          has_unrecognized: result.hasUnrecognized,
          current_week_balance_after: updatedUser.current_week_balance,
          parsing_method: 'llm',
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

// ─── POST /api/activities/parse-preview ───────────────────────────────────────

/**
 * Parses a natural-language input WITHOUT saving.
 * Allows the frontend to show parsed items for user confirmation/editing before save.
 * Spec §10.1.
 */
router.post(
  '/parse-preview',
  [
    body('raw_input')
      .trim()
      .notEmpty()
      .withMessage('raw_input is required')
      .isLength({ max: 1000 }),
  ],
  validate,
  async (req, res, next) => {
    try {
      const { raw_input } = req.body;
      const allFactors = getAllFactors();
      const factorsMap = getCache();

      let parsedItems = matchLocally(raw_input, allFactors);
      let parsingMethod = 'local_match';

      if (!parsedItems) {
        parsingMethod = 'llm';
        parsedItems = await parseWithLLM(raw_input, allFactors);
      }

      if (!parsedItems || parsedItems.length === 0) {
        return res.json({
          status: 'partial',
          message: "Couldn't fully parse this input. Please use the structured form.",
          data: { line_items: [], parsing_method: parsingMethod, requires_manual_entry: true },
        });
      }

      const result = calculateCO2e(parsedItems, factorsMap);

      res.json({
        status: 'success',
        data: {
          line_items: result.lineItems,
          total_co2e: result.total,
          has_unrecognized: result.hasUnrecognized,
          parsing_method: parsingMethod,
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

// ─── GET /api/activities?week=YYYY-Www ────────────────────────────────────────

/**
 * Lists all activities for the authenticated user for a given week.
 * Defaults to current week if no ?week query param provided.
 */
router.get('/', weekQueryValidation, validate, async (req, res, next) => {
  try {
    const week = req.query.week ?? getCurrentWeekPeriod();

    const activities = await Activity.find({
      user_id: req.user._id,
      week_period: week,
    })
      .sort({ logged_at: -1 })
      .lean();

    res.json({
      status: 'success',
      data: {
        week_period: week,
        count: activities.length,
        activities,
      },
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
