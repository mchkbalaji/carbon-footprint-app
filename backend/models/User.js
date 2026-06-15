'use strict';

const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const budgetConstants = require('../config/budget_constants.json');

const BCRYPT_COST = 12; // spec §14.1 — minimum cost factor 12

/** @typedef {'vegan'|'vegetarian'|'eggetarian'|'non_vegetarian'} DietType */
/** @typedef {'none'|'two_wheeler'|'four_wheeler'|'public_transport'} TransportMode */
/** @typedef {'petrol'|'diesel'|'cng'|'electric'|'none'|null} FuelType */

const userSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^\S+@\S+\.\S+$/, 'Please enter a valid email address'],
      maxlength: [254, 'Email must be at most 254 characters'],
    },

    /** bcrypt hash — NEVER returned in API responses (select: false) */
    password_hash: {
      type: String,
      required: [true, 'Password hash is required'],
      select: false, // Excluded from all queries by default — must be explicit to include
    },

    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      maxlength: [100, 'Name must be at most 100 characters'],
    },

    // ─── Onboarding fields (spec §4.1) ────────────────────────────────────────
    household_size: {
      type: Number,
      required: [true, 'Household size is required'],
      min: [1, 'Household size must be at least 1'],
      max: [20, 'Household size must be at most 20'],
      default: 1,
    },

    diet_type: {
      type: String,
      required: [true, 'Diet type is required'],
      enum: {
        values: ['vegan', 'vegetarian', 'eggetarian', 'non_vegetarian'],
        message: 'Diet type must be one of: vegan, vegetarian, eggetarian, non_vegetarian',
      },
      default: 'vegetarian',
    },

    primary_transport_mode: {
      type: String,
      required: [true, 'Primary transport mode is required'],
      enum: {
        values: ['none', 'two_wheeler', 'four_wheeler', 'public_transport'],
        message: 'Transport mode must be one of: none, two_wheeler, four_wheeler, public_transport',
      },
      default: 'none',
    },

    vehicle_fuel_type: {
      type: String,
      enum: {
        values: ['petrol', 'diesel', 'cng', 'electric', 'none'],
        message: 'Fuel type must be one of: petrol, diesel, cng, electric, none',
      },
      default: null,
    },

    // ─── Calculated / tracking fields ─────────────────────────────────────────
    weekly_budget_kgco2e: {
      type: Number,
      required: true,
      min: [0, 'Weekly budget cannot be negative'],
    },

    carried_over_debt: {
      type: Number,
      default: 0,
      min: [0, 'Carried-over debt cannot be negative'],
    },

    current_week_balance: {
      type: Number,
      default: 0,
      // NOTE: can be negative (user is in debt) — this is intentional (spec §FR-3.3)
    },

    current_streak: {
      type: Number,
      default: 0,
      min: [0, 'Streak cannot be negative'],
    },

    total_trees: {
      type: Number,
      default: 0,
      min: [0, 'Total trees cannot be negative'],
    },
  },
  {
    timestamps: true, // createdAt, updatedAt
    toJSON: {
      transform(doc, ret) {
        // Defensive: ensure password_hash never leaks even if selected
        delete ret.password_hash;
        delete ret.__v;
      },
    },
  }
);

// ─── Indexes ──────────────────────────────────────────────────────────────────
// email index is created by unique: true above
// No additional compound indexes needed on users — queries are by _id or email only

// ─── Instance Methods ─────────────────────────────────────────────────────────

/**
 * Verifies a plain-text password against the stored bcrypt hash.
 * NOTE: requires password_hash to be explicitly selected in the query.
 *
 * @param {string} candidatePassword - Plain-text password from the login request
 * @returns {Promise<boolean>}
 */
userSchema.methods.verifyPassword = async function verifyPassword(candidatePassword) {
  return bcrypt.compare(candidatePassword, this.password_hash);
};

/**
 * Calculates the weekly CO2e budget from the user's onboarding profile.
 * Uses constants from budget_constants.json — deterministic, spec §4.3.
 *
 * @returns {number} Weekly budget in kgCO2e
 */
userSchema.methods.calculateBudget = function calculateBudget() {
  const {
    BASE_GROCERY_BUDGET_KG_CO2E,
    BASE_FUEL_BUDGET_KG_CO2E,
    DIET_MULTIPLIERS,
    FUEL_MULTIPLIERS,
  } = budgetConstants;

  const dietMultiplier = DIET_MULTIPLIERS[this.diet_type] ?? 1.0;

  // Build the fuel multiplier key: {mode}_{fuel_type} or 'none' / 'public_transport'
  let fuelKey;
  if (this.primary_transport_mode === 'none') {
    fuelKey = 'none';
  } else if (this.primary_transport_mode === 'public_transport') {
    fuelKey = 'public_transport';
  } else {
    // two_wheeler or four_wheeler — requires fuel type
    const fuel = this.vehicle_fuel_type || 'petrol'; // default petrol if not set
    fuelKey = `${this.primary_transport_mode}_${fuel}`;
  }

  const fuelMultiplier = FUEL_MULTIPLIERS[fuelKey] ?? 1.0;

  const groceryBudget = BASE_GROCERY_BUDGET_KG_CO2E * this.household_size * dietMultiplier;
  const fuelBudget = BASE_FUEL_BUDGET_KG_CO2E * fuelMultiplier;

  // Total monthly budget
  const monthlyBudget = groceryBudget + fuelBudget;
  const weeklyBudget = monthlyBudget / 4.0;

  // Round to 2 decimal places to avoid floating-point drift
  return Math.round(weeklyBudget * 100) / 100;
};

// ─── Pre-save Hooks ───────────────────────────────────────────────────────────

/**
 * Hashes the password before saving if it has been modified.
 * The field `password_hash` is set from the route AFTER hashing — this hook
 * acts as a safety net in case a plain password were ever set accidentally.
 * We detect plain passwords by their lack of bcrypt prefix.
 */
userSchema.pre('save', async function hashPasswordIfNeeded() {
  // Only process if password_hash was explicitly modified
  if (!this.isModified('password_hash')) return;

  // If already a bcrypt hash (starts with $2a$ or $2b$), skip
  if (this.password_hash && this.password_hash.startsWith('$2')) return;

  // Otherwise hash it (shouldn't happen via routes — but safe fallback)
  this.password_hash = await bcrypt.hash(this.password_hash, BCRYPT_COST);
});

const User = mongoose.model('User', userSchema);

module.exports = User;
