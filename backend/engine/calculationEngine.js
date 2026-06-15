'use strict';

/**
 * Calculation Engine — spec §5
 *
 * PURE MODULE: No I/O, no database calls, no network calls.
 * All external data (emission factors) is passed in as parameters.
 * This design ensures 100% unit testability without mocks.
 *
 * The engine converts structured line items into CO2e values using
 * pre-loaded emission factors. It is the single source of truth for
 * all CO2e arithmetic in the application.
 */

// ─── Unit Conversion Constants ────────────────────────────────────────────────

/** Supported unit conversions (from → to mapping, applied as multipliers) */
const UNIT_CONVERSIONS = {
  g_to_kg: 1 / 1000,
  ml_to_litre: 1 / 1000,
};

// ─── Private Helpers ──────────────────────────────────────────────────────────

/**
 * Converts a quantity from one unit to another.
 * Returns null if the conversion is not possible (triggers unrecognized flag).
 *
 * @param {number} quantity - Original quantity
 * @param {string} fromUnit - Unit provided by user/parser ('kg'|'g'|'litre'|'ml'|'unit')
 * @param {string} toUnit   - Unit the emission factor is expressed in
 * @param {number|null} avgUnitWeightKg - Average weight in kg for 'unit' items
 * @returns {{ convertedQty: number } | null} null if conversion is impossible
 */
function convertUnits(quantity, fromUnit, toUnit, avgUnitWeightKg) {
  // Identical units — no conversion needed
  if (fromUnit === toUnit) {
    return { convertedQty: quantity };
  }

  // g → kg
  if (fromUnit === 'g' && toUnit === 'kg') {
    return { convertedQty: quantity * UNIT_CONVERSIONS.g_to_kg };
  }

  // ml → litre
  if (fromUnit === 'ml' && toUnit === 'litre') {
    return { convertedQty: quantity * UNIT_CONVERSIONS.ml_to_litre };
  }

  // unit → kg (e.g. "1 cauliflower" → kg using avg_unit_weight_kg)
  if (fromUnit === 'unit' && toUnit === 'kg') {
    if (avgUnitWeightKg != null && avgUnitWeightKg > 0) {
      return { convertedQty: quantity * avgUnitWeightKg };
    }
    // No weight defined for this item — cannot convert
    return null;
  }

  // unit → litre (less common, but possible e.g. "1 bottle" → litre)
  if (fromUnit === 'unit' && toUnit === 'litre') {
    if (avgUnitWeightKg != null && avgUnitWeightKg > 0) {
      return { convertedQty: quantity * avgUnitWeightKg };
    }
    return null;
  }

  // All other mismatches are unresolvable
  return null;
}

/**
 * Rounds a float to N decimal places (avoids floating-point drift in CO2e values).
 *
 * @param {number} value
 * @param {number} [decimals=4]
 * @returns {number}
 */
function roundTo(value, decimals = 4) {
  return Math.round(value * 10 ** decimals) / 10 ** decimals;
}

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * @typedef {object} InputLineItem
 * @property {string} item_key  - Normalised item key (e.g. 'cauliflower', 'petrol')
 * @property {number} quantity  - Amount the user purchased
 * @property {string} unit      - Unit of quantity ('kg'|'g'|'litre'|'ml'|'unit')
 */

/**
 * @typedef {object} ResultLineItem
 * @property {string}  item_key       - Same as input
 * @property {string}  display_name   - Human-readable name from emission factor
 * @property {number}  quantity       - Same as input
 * @property {string}  unit           - Same as input
 * @property {number}  co2e_per_unit  - Factor's CO2e per its native unit (0 if unrecognized)
 * @property {number}  co2e_subtotal  - quantity × co2e_per_unit after unit conversion (0 if unrecognized)
 * @property {boolean} unrecognized   - true if factor not found OR unit cannot be converted
 */

/**
 * @typedef {object} CalculationResult
 * @property {ResultLineItem[]} lineItems      - Annotated line items with CO2e values
 * @property {number}           total          - Sum of all co2e_subtotals (kgCO2e)
 * @property {boolean}          hasUnrecognized - true if ANY item could not be resolved
 */

/**
 * Calculates CO2e for an array of line items using a pre-loaded emission factor Map.
 *
 * Spec §5.2 — pure function, deterministic, no I/O.
 *
 * @param {InputLineItem[]} lineItems      - Items to calculate (from form or NLP parser)
 * @param {Map<string, object>} factorsMap - Emission factors keyed by item_key (O(1) lookup)
 * @returns {CalculationResult}
 */
function calculateCO2e(lineItems, factorsMap) {
  if (!Array.isArray(lineItems) || lineItems.length === 0) {
    return { lineItems: [], total: 0, hasUnrecognized: false };
  }

  if (!(factorsMap instanceof Map)) {
    throw new TypeError('factorsMap must be a Map<string, object>');
  }

  let total = 0;
  let hasUnrecognized = false;

  const resultItems = lineItems.map((item) => {
    const { item_key, quantity, unit } = item;

    // ── Step 1: look up emission factor (O(1)) ──────────────────────────────
    const factor = factorsMap.get(item_key);

    if (!factor) {
      hasUnrecognized = true;
      return {
        item_key,
        display_name: item_key, // fallback — UI should show as "Unrecognized"
        quantity,
        unit,
        co2e_per_unit: 0,
        co2e_subtotal: 0,
        unrecognized: true,
      };
    }

    // ── Step 2: convert units if needed (spec §5.3) ─────────────────────────
    const conversionResult = convertUnits(
      quantity,
      unit,
      factor.unit,
      factor.avg_unit_weight_kg ?? null
    );

    if (!conversionResult) {
      // Spec §5.3: unresolvable unit mismatch → flag as unrecognized
      hasUnrecognized = true;
      return {
        item_key,
        display_name: factor.display_name,
        quantity,
        unit,
        co2e_per_unit: 0,
        co2e_subtotal: 0,
        unrecognized: true,
      };
    }

    // ── Step 3: compute subtotal ─────────────────────────────────────────────
    const { convertedQty } = conversionResult;
    const co2eSubtotal = roundTo(convertedQty * factor.co2e_per_unit);
    total += co2eSubtotal;

    return {
      item_key,
      display_name: factor.display_name,
      quantity,
      unit,
      co2e_per_unit: factor.co2e_per_unit,
      co2e_subtotal: co2eSubtotal,
      unrecognized: false,
    };
  });

  return {
    lineItems: resultItems,
    total: roundTo(total),
    hasUnrecognized,
  };
}

/**
 * Splits a mixed-category line items array into separate grocery and fuel arrays.
 * Used after NLP parsing when a single sentence contains both categories.
 *
 * @param {ResultLineItem[]} lineItems
 * @param {Map<string, object>} factorsMap
 * @returns {{ grocery: ResultLineItem[], fuel: ResultLineItem[] }}
 */
function splitByCategory(lineItems, factorsMap) {
  const grocery = [];
  const fuel = [];

  for (const item of lineItems) {
    const factor = factorsMap.get(item.item_key);
    const category = factor?.category ?? 'grocery'; // default to grocery if unknown
    if (category === 'fuel') {
      fuel.push(item);
    } else {
      grocery.push(item);
    }
  }

  return { grocery, fuel };
}

module.exports = { calculateCO2e, convertUnits, splitByCategory, roundTo };
