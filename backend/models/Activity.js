'use strict';

const mongoose = require('mongoose');

/**
 * Line item sub-schema — one entry within an Activity.
 * Represents a single item parsed from the user's input (e.g. "1 kg tomato").
 */
const lineItemSchema = new mongoose.Schema(
  {
    item_key: { type: String, required: true, trim: true },
    display_name: { type: String, default: '' },
    quantity: { type: Number, required: true, min: [0, 'Quantity cannot be negative'] },
    unit: {
      type: String,
      required: true,
      enum: ['kg', 'litre', 'unit', 'g', 'ml'],
    },
    co2e_per_unit: { type: Number, default: 0 },
    co2e_subtotal: { type: Number, default: 0 },
    /**
     * true  — item could not be matched to a known emission factor.
     * A flagged item contributes 0 to total_co2e until manually resolved.
     * The UI must prompt the user to categorize unrecognized items.
     */
    unrecognized: { type: Boolean, default: false },
  },
  { _id: false } // sub-docs don't need their own _id
);

/**
 * Activity — a single logged purchase event (spec §3.3).
 * One activity = one category (grocery OR fuel).
 * Mixed natural-language inputs are split into two Activity documents at save time.
 */
const activitySchema = new mongoose.Schema(
  {
    user_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },

    input_method: {
      type: String,
      required: true,
      enum: {
        values: ['structured', 'natural_language'],
        message: 'input_method must be structured or natural_language',
      },
    },

    /** Original free-text from the user — only populated for natural_language entries */
    raw_input: {
      type: String,
      default: null,
      maxlength: [1000, 'Raw input must be at most 1000 characters'],
    },

    category: {
      type: String,
      required: true,
      // Extensible categories matching EmissionFactor
      enum: {
        values: ['grocery', 'fuel', 'other'],
        message: 'Category must be grocery, fuel, or other',
      },
      index: true,
    },

    line_items: {
      type: [lineItemSchema],
      required: true,
      validate: {
        validator: (items) => items.length > 0,
        message: 'An activity must have at least one line item',
      },
    },

    /** Sum of all line item co2e_subtotals — 0 for fully unrecognized activities */
    total_co2e: {
      type: Number,
      required: true,
      default: 0,
      min: [0, 'Total CO2e cannot be negative'],
    },

    logged_at: {
      type: Date,
      default: Date.now,
    },

    /** YYYY-Www — denormalized for fast weekly aggregation queries */
    week_period: {
      type: String,
      required: true,
      match: [/^\d{4}-W(0[1-9]|[1-4]\d|5[0-3])$/, 'week_period must be in YYYY-Www format'],
      index: true,
    },

    /**
     * Which parsing method produced these line items:
     * - 'structured' : user filled in a form
     * - 'local_match': local regex/alias matcher resolved without LLM
     * - 'llm'        : LLM call was required (Phase 2)
     */
    parsing_method: {
      type: String,
      enum: ['structured', 'local_match', 'llm'],
      default: 'structured',
    },
  },
  {
    timestamps: true,
    toJSON: { versionKey: false },
  }
);

// ─── Compound Indexes (spec §14.5) ────────────────────────────────────────────
// Most common query pattern: user's activities for a given week
activitySchema.index({ user_id: 1, week_period: 1 });

// category filter within user+week
activitySchema.index({ user_id: 1, week_period: 1, category: 1 });

const Activity = mongoose.model('Activity', activitySchema);

module.exports = Activity;
