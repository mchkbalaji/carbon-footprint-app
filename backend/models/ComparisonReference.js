'use strict';

const mongoose = require('mongoose');

/**
 * ComparisonReference — static lookup table for "absurd comparisons" (spec §3.6, §5.4).
 * Seeded once; read-only at runtime.
 *
 * Each entry represents a real-world CO2e reference point.
 * The calculation engine selects eligible entries based on total_co2e bounds
 * and substitutes {count} into a randomly chosen phrasing template.
 */
const comparisonReferenceSchema = new mongoose.Schema(
  {
    /** Short label for internal reference and analytics (e.g. "Kettle boil") */
    label: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },

    /** kgCO2e per ONE unit of this reference (e.g. 0.015 per kettle boil) */
    co2e_value: {
      type: Number,
      required: true,
      min: [0.000001, 'CO2e value must be greater than 0 to avoid division by zero'],
    },

    /** Human description of the unit (e.g. "per boil", "per km") */
    unit_description: {
      type: String,
      required: true,
      trim: true,
    },

    /**
     * Minimum total_co2e (kg) for which this comparison is appropriate.
     * Prevents nonsensical tiny fractions (e.g. "0.002 Eiffel Towers").
     */
    min_applicable_co2e: {
      type: Number,
      required: true,
      default: 0,
      min: [0, 'min_applicable_co2e cannot be negative'],
    },

    /**
     * Maximum total_co2e (kg) for which this comparison is appropriate.
     * null = no upper bound.
     */
    max_applicable_co2e: {
      type: Number,
      default: null,
    },

    /**
     * Array of 2–3 phrasing templates for random variety.
     * Each must contain the {count} placeholder.
     * e.g. ["Your footprint equals {count} kettle boils!", "That's {count} cups of tea boiled."]
     */
    phrasing_templates: {
      type: [String],
      required: true,
      validate: {
        validator: (templates) =>
          templates.length >= 1 && templates.every((t) => t.includes('{count}')),
        message: 'phrasing_templates must have at least 1 entry and each must contain {count}',
      },
    },
  },
  {
    timestamps: false, // static data — no need to track updates
    toJSON: { versionKey: false },
  }
);

const ComparisonReference = mongoose.model('ComparisonReference', comparisonReferenceSchema);

module.exports = ComparisonReference;
