'use strict';

/**
 * Test helpers — shared utilities for unit and integration tests.
 *
 * buildFactorsMap: Creates a Map<item_key, factor> from an array —
 * mirrors the in-memory cache used in production.
 * Allows tests to pass custom factors without touching the DB.
 */

/**
 * Builds an in-memory Map from an array of emission factor objects.
 * Mirrors what emissionFactorCache.loadCache() does at startup.
 *
 * @param {object[]} factors
 * @returns {Map<string, object>}
 */
function buildFactorsMap(factors) {
  return new Map(factors.map((f) => [f.item_key, f]));
}

/**
 * Standard test emission factors — a small subset for unit testing.
 * Does NOT require DB access.
 */
const TEST_FACTORS = [
  {
    category: 'grocery',
    item_key: 'rice',
    display_name: 'Rice',
    unit: 'kg',
    co2e_per_unit: 2.7,
    aliases: ['basmati', 'chawal'],
    avg_unit_weight_kg: null,
  },
  {
    category: 'grocery',
    item_key: 'tomato',
    display_name: 'Tomato',
    unit: 'kg',
    co2e_per_unit: 1.44,
    aliases: ['tomatoes', 'tamatar'],
    avg_unit_weight_kg: 0.1,
  },
  {
    category: 'grocery',
    item_key: 'cauliflower',
    display_name: 'Cauliflower',
    unit: 'kg',
    co2e_per_unit: 0.4,
    aliases: ['gobi', 'gobhi', 'phool gobhi'],
    avg_unit_weight_kg: 0.6,
  },
  {
    category: 'grocery',
    item_key: 'eggs',
    display_name: 'Eggs',
    unit: 'unit',
    co2e_per_unit: 0.2,
    aliases: ['egg', 'anda'],
    avg_unit_weight_kg: 0.06,
  },
  {
    category: 'fuel',
    item_key: 'petrol',
    display_name: 'Petrol',
    unit: 'litre',
    co2e_per_unit: 2.31,
    aliases: ['gasoline', 'unleaded'],
    avg_unit_weight_kg: null,
  },
  {
    category: 'fuel',
    item_key: 'diesel',
    display_name: 'Diesel',
    unit: 'litre',
    co2e_per_unit: 2.68,
    aliases: ['diesel fuel'],
    avg_unit_weight_kg: null,
  },
];

/** Standard comparison references for testing */
const TEST_REFERENCES = [
  {
    label: 'Kettle boil',
    co2e_value: 0.015,
    unit_description: 'per boil',
    min_applicable_co2e: 1.5,
    max_applicable_co2e: null,
    phrasing_templates: ['That is like boiling a kettle {count} times!'],
  },
  {
    label: '1 km car drive',
    co2e_value: 0.12,
    unit_description: 'per km',
    min_applicable_co2e: 5.0,
    max_applicable_co2e: null,
    phrasing_templates: ['That is driving {count} km!'],
  },
  {
    label: 'Netflix streaming',
    co2e_value: 0.036,
    unit_description: 'per hour',
    min_applicable_co2e: 2.0,
    max_applicable_co2e: 1000.0,
    phrasing_templates: ['That is {count} hours of streaming!'],
  },
];

module.exports = { buildFactorsMap, TEST_FACTORS, TEST_REFERENCES };
