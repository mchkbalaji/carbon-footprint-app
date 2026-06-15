'use strict';

const mongoose = require('mongoose');

/**
 * WrappedReport — the "monthly wrapped" report generated after settlement (spec §3.5, §8).
 * Stores an array of card objects, each ready for frontend rendering.
 */
const wrappedReportSchema = new mongoose.Schema(
  {
    user_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },

    week_period: {
      type: String,
      required: true,
      match: [/^\d{4}-W(0[1-9]|[1-4]\d|5[0-3])$/, 'week_period must be in YYYY-Www format'],
    },

    /**
     * Array of card objects following the spec §8.1 schema:
     * {
     *   card_type: 'summary'|'breakdown'|'comparison'|'result'|'suggestion',
     *   title: string,
     *   body: string,
     *   visual_data: object,
     *   background_theme: 'green'|'red'|'amber'|'neutral'
     * }
     */
    cards: {
      type: [mongoose.Schema.Types.Mixed],
      required: true,
      validate: {
        validator: (cards) => Array.isArray(cards) && cards.length > 0,
        message: 'Wrapped report must have at least one card',
      },
    },
  },
  {
    timestamps: true,
    toJSON: { versionKey: false },
  }
);

// ─── Compound Indexes ──────────────────────────────────────────────────────────
// One report per user per week; fast lookup by user + period
wrappedReportSchema.index({ user_id: 1, week_period: 1 }, { unique: true });

const WrappedReport = mongoose.model('WrappedReport', wrappedReportSchema);

module.exports = WrappedReport;
