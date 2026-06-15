'use strict';

/**
 * Settlement Engine — spec §7
 *
 * Orchestrates week-end settlement: aggregates activities, updates records,
 * awards trees/streaks, carries over debt, and triggers report generation.
 *
 * NOTE: This module performs DB operations (it is NOT a pure function like the other engines).
 * It uses MongoDB transactions for atomicity (spec §14.5).
 *
 * The settlement function is IDEMPOTENT for the same (userId, period) pair —
 * calling it twice on an already-settled month is a no-op.
 */

const mongoose = require('mongoose');
const Activity = require('../models/Activity');
const WeeklyRecord = require('../models/WeeklyRecord');
const WrappedReport = require('../models/WrappedReport');
const User = require('../models/User');
const ComparisonReference = require('../models/ComparisonReference');
const { generateWrappedCards } = require('./reportGenerator');
const { getCurrentWeekPeriod, incrementWeekPeriod } = require('../utils/dateUtils');
const AppError = require('../utils/AppError');

/**
 * Gets an existing WeeklyRecord for (userId, period) or creates a new one.
 * Called within a session for transaction safety.
 *
 * @param {mongoose.Types.ObjectId} userId
 * @param {string} period - YYYY-MM
 * @param {number} budget
 * @param {number} startingDebt
 * @param {mongoose.ClientSession} session
 * @returns {Promise<object>} MonthlyRecord document
 */
async function getOrCreateWeeklyRecord(userId, period, budget, startingDebt, session) {
  let record = await WeeklyRecord.findOne({ user_id: userId, week_period: period }).session(
    session
  );

  if (!record) {
    [record] = await WeeklyRecord.create(
      [
        {
          user_id: userId,
          week_period: period,
          budget,
          starting_debt: startingDebt,
          status: 'in_progress',
        },
      ],
      { session }
    );
  }

  return record;
}

/**
 * Core settlement function (spec §7.2).
 *
 * Idempotency: If the record for (userId, period) is already settled
 * (status !== 'in_progress'), this function returns early with the existing data.
 *
 * @param {string|mongoose.Types.ObjectId} userId
 * @param {string} [period]  - YYYY-MM to settle; defaults to current month
 * @returns {Promise<{
 *   settled_period: string,
 *   status: 'positive'|'debt',
 *   ending_balance: number,
 *   tree_awarded: boolean,
 *   total_trees: number,
 *   current_streak: number,
 *   new_week_period: string,
 *   new_starting_debt: number,
 *   wrapped_report_id: string
 * }>}
 * @throws {AppError} if user not found
 */
async function settleWeek(userId, period, forceRecalculate = false) {
  const weekPeriod = period ?? getCurrentWeekPeriod();

  // ── Fetch user (with current balance state) ──────────────────────────────
  const user = await User.findById(userId);
  if (!user) throw new AppError('User not found', 404);

  // ── Check idempotency — skip if already settled ──────────────────────────
  const existingRecord = await WeeklyRecord.findOne({
    user_id: userId,
    week_period: weekPeriod,
  });

  if (!forceRecalculate && existingRecord && existingRecord.status !== 'in_progress') {
    // Already settled — find and return the existing report
    const existingReport = await WrappedReport.findOne({
      user_id: userId,
      week_period: weekPeriod,
    });
    return {
      settled_period: weekPeriod,
      status: existingRecord.status,
      ending_balance: existingRecord.ending_balance,
      tree_awarded: existingRecord.status === 'positive',
      total_trees: user.total_trees,
      current_streak: user.current_streak,
      new_week_period: incrementWeekPeriod(weekPeriod),
      new_starting_debt: user.carried_over_debt,
      wrapped_report_id: existingReport?._id?.toString() ?? null,
    };
  }

  // ── Load all ComparisonReferences for the report ─────────────────────────
  const references = await ComparisonReference.find({}).lean();

  // ── Start MongoDB transaction ─────────────────────────────────────────────
  const session = await mongoose.startSession();

  try {
    let settlementResult;

    await session.withTransaction(async () => {
      // ── Aggregate activities for the period ───────────────────────────────
      const [aggregation] = await Activity.aggregate([
        { $match: { user_id: new mongoose.Types.ObjectId(userId), week_period: weekPeriod } },
        {
          $group: {
            _id: '$category',
            category_co2e: { $sum: '$total_co2e' }
          }
        },
        {
          $group: {
            _id: null,
            total_co2e: { $sum: '$category_co2e' },
            category_totals_array: { $push: { k: '$_id', v: { $round: ['$category_co2e', 2] } } }
          }
        },
        {
          $project: {
            total_co2e: 1,
            category_totals: { $arrayToObject: '$category_totals_array' }
          }
        }
      ]).session(session);

      const totalCo2eSpent = aggregation?.total_co2e ?? 0;
      const categoryTotalsMap = aggregation?.category_totals ?? {};

      const record = await getOrCreateWeeklyRecord(
        userId,
        weekPeriod,
        user.weekly_budget_kgco2e,
        user.carried_over_debt,
        session
      );

      // ── Calculate ending balance (spec §7.2) ──────────────────────────────
      const endingBalance =
        Math.round((record.budget - record.starting_debt - totalCo2eSpent) * 100) / 100;

      const isPositive = endingBalance >= 0;

      // ── Update weekly record ─────────────────────────────────────────────
      record.total_co2e_spent = Math.round(totalCo2eSpent * 100) / 100;
      record.category_totals = categoryTotalsMap;
      record.ending_balance = endingBalance;
      record.status = isPositive ? 'positive' : 'debt';
      record.report_generated = true;

      // ── Update user ───────────────────────────────────────────────────────
      const nextWeekDebt = isPositive ? 0 : Math.abs(endingBalance);
      const nextPeriod = incrementWeekPeriod(weekPeriod);
      const nextBalance = user.weekly_budget_kgco2e - nextWeekDebt;

      if (isPositive) {
        user.total_trees += 1;
        user.current_streak += 1;
      } else {
        user.current_streak = 0;
      }

      user.carried_over_debt = nextWeekDebt;
      user.current_week_balance = nextBalance;

      // ── Generate Wrapped report ───────────────────────────────────────────
      // Pass plain objects to keep reportGenerator pure
      const cards = await generateWrappedCards(user.toObject(), record.toObject(), references);

      // ── Persist in parallel ───────────────────────────────────────────────
      const [savedRecord, savedUser] = await Promise.all([
        record.save({ session }),
        user.save({ session }),
      ]);

      // Upsert wrapped report (idempotent)
      const wrappedReport = await WrappedReport.findOneAndUpdate(
        { user_id: userId, week_period: weekPeriod },
        { user_id: userId, week_period: weekPeriod, cards },
        { upsert: true, new: true, session }
      );

      await getOrCreateWeeklyRecord(
        userId,
        nextPeriod,
        savedUser.weekly_budget_kgco2e,
        nextWeekDebt,
        session
      );

      settlementResult = {
        settled_period: weekPeriod,
        status: savedRecord.status,
        ending_balance: savedRecord.ending_balance,
        tree_awarded: isPositive,
        total_trees: savedUser.total_trees,
        current_streak: savedUser.current_streak,
        new_week_period: nextPeriod,
        new_starting_debt: nextWeekDebt,
        wrapped_report_id: wrappedReport._id.toString(),
      };
    });

    return settlementResult;
  } finally {
    await session.endSession();
  }
}

/**
 * Auto-settlement check — called on every authenticated request to detect
 * if the calendar has rolled into a new week since the user's last record.
 *
 * This is the "automatic check" trigger described in spec §7.1.
 *
 * @param {string|mongoose.Types.ObjectId} userId
 * @returns {Promise<void>}  Triggers settlement if needed; otherwise no-op
 */
async function autoSettleIfNeeded(userId) {
  const currentPeriod = getCurrentWeekPeriod();

  // Find the most recent non-in-progress record to determine last settled week
  const latestRecord = await WeeklyRecord.findOne({ user_id: userId })
    .sort({ week_period: -1 })
    .select('week_period status')
    .lean();

  if (!latestRecord) {
    // First-time user — no past records to settle, ensure current month record exists
    const user = await User.findById(userId).select('weekly_budget_kgco2e carried_over_debt');
    if (user) {
      await WeeklyRecord.findOneAndUpdate(
        { user_id: userId, week_period: currentPeriod },
        {
          $setOnInsert: {
            user_id: userId,
            week_period: currentPeriod,
            budget: user.weekly_budget_kgco2e,
            starting_debt: user.carried_over_debt,
            status: 'in_progress',
          },
        },
        { upsert: true, new: false }
      );
    }
    return;
  }

  if (latestRecord.week_period < currentPeriod && latestRecord.status === 'in_progress') {
    try {
      await settleWeek(userId, latestRecord.week_period);
    } catch (err) {
      // Auto-settlement failures should not block user access — log and continue
      console.error(`[Settlement] Auto-settlement failed for user ${userId}:`, err.message);
    }
  }
}

module.exports = { settleWeek, autoSettleIfNeeded };
