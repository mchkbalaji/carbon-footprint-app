'use strict';

const mongoose = require('mongoose');

/**
 * WeeklyRecord — one document per user per calendar week.
 * Created at start of each week; updated during settlement.
 */
const weeklyRecordSchema = new mongoose.Schema(
  {
    user_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },

    /** YYYY-Www — the week this record covers */
    week_period: {
      type: String,
      required: true,
      match: [/^\d{4}-W(0[1-9]|[1-4]\d|5[0-3])$/, 'week_period must be in YYYY-Www format'],
    },

    /** Snapshot of weekly_budget_kgco2e at the start of this week */
    budget: {
      type: Number,
      required: true,
      min: [0, 'Budget cannot be negative'],
    },

    /** Debt carried over from the previous week (0 if none) */
    starting_debt: {
      type: Number,
      default: 0,
      min: [0, 'Starting debt cannot be negative'],
    },

    /** Sum of all activity total_co2e for this period — updated on settlement */
    total_co2e_spent: {
      type: Number,
      default: 0,
      min: [0, 'Total CO2e spent cannot be negative'],
    },

    /**
     * budget - starting_debt - total_co2e_spent
     * Positive → user is under budget; negative → debt
     * Populated on settlement; null while 'in_progress'
     */
    ending_balance: {
      type: Number,
      default: null,
    },

    status: {
      type: String,
      required: true,
      enum: {
        values: ['in_progress', 'positive', 'debt'],
        message: 'Status must be in_progress, positive, or debt',
      },
      default: 'in_progress',
    },

    /** Dynamic Map storing sub-total CO2e for any category logged this week */
    category_totals: {
      type: Map,
      of: Number,
      default: {},
    },

    /** true after settleMonth() has run and the wrapped report is ready */
    report_generated: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
    toJSON: { versionKey: false },
  }
);

// ─── Compound Indexes ────────────────────────────────────────────
// Uniqueness: only one record per user per week
weeklyRecordSchema.index({ user_id: 1, week_period: 1 }, { unique: true });

const WeeklyRecord = mongoose.model('WeeklyRecord', weeklyRecordSchema);

module.exports = WeeklyRecord;
