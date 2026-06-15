'use strict';

/**
 * Comparison Engine — spec §5.4
 *
 * PURE MODULE: No I/O, no database calls.
 * All external data (comparison references) is passed in as parameters.
 *
 * Selects eligible "absurd comparison" references for a given CO2e total
 * and formats them using randomly chosen phrasing templates.
 * LLM usage here is NOT required — deterministic template substitution only.
 */

/**
 * @typedef {object} ComparisonRef
 * @property {string}   label                  - Short label (e.g. "Kettle boil")
 * @property {number}   co2e_value             - kgCO2e per one unit of this reference
 * @property {string}   unit_description       - e.g. "per boil"
 * @property {number}   min_applicable_co2e    - Minimum total_co2e to use this reference
 * @property {number|null} max_applicable_co2e - Maximum total_co2e (null = no upper bound)
 * @property {string[]} phrasing_templates     - 2-3 templates containing {count}
 */

/**
 * @typedef {object} ComparisonResult
 * @property {string} text  - Formatted comparison text (e.g. "That's 1,453 kettle boils!")
 * @property {number} count - Numeric count (total_co2e / co2e_value)
 * @property {string} label - Reference label
 */

/**
 * Seeded pseudo-random picker using a simple index selection.
 * Using Math.random() is fine here — the goal is UX variety, not security.
 *
 * @param {any[]} arr
 * @returns {any}
 */
function pickRandom(arr) {
  if (arr.length === 0) return undefined;
  return arr[Math.floor(Math.random() * arr.length)];
}

/**
 * Selects N random items from an array without replacement.
 *
 * @param {any[]} arr
 * @param {number} n
 * @returns {any[]}
 */
function pickRandomN(arr, n) {
  if (arr.length <= n) return [...arr];
  const shuffled = [...arr].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, n);
}

/**
 * Formats a number for display: rounds to 1 decimal, adds locale commas.
 *
 * @param {number} value
 * @returns {string} e.g. "1,453.2"
 */
function formatCount(value) {
  if (value >= 100) {
    // Large numbers: show as integers with commas
    return Math.round(value).toLocaleString('en-IN');
  }
  // Small numbers: one decimal place
  return parseFloat(value.toFixed(1)).toLocaleString('en-IN');
}

/**
 * Selects eligible comparison references for a given CO2e total and
 * returns formatted comparison strings.
 *
 * Spec §5.4 — deterministic selection logic (eligibility), random template variant.
 *
 * @param {number}          totalCo2eKg  - The user's total CO2e for the month (kgCO2e)
 * @param {ComparisonRef[]} references   - All comparison references from the DB/seed
 * @param {number}          [count=2]    - How many comparisons to return
 * @returns {ComparisonResult[]}
 */
function getComparisons(totalCo2eKg, references, count = 2) {
  if (totalCo2eKg <= 0) return [];
  if (!Array.isArray(references) || references.length === 0) return [];

  // Filter to references applicable for this CO2e range
  const eligible = references.filter((ref) => {
    if (ref.co2e_value <= 0) return false; // guard against division by zero
    if (totalCo2eKg < ref.min_applicable_co2e) return false;
    if (ref.max_applicable_co2e !== null && totalCo2eKg > ref.max_applicable_co2e) return false;
    return true;
  });

  if (eligible.length === 0) return [];

  // Pick up to `count` references at random
  const selected = pickRandomN(eligible, count);

  return selected.map((ref) => {
    const rawCount = totalCo2eKg / ref.co2e_value;
    const formattedCount = formatCount(rawCount);

    // Pick a random phrasing template from the available variants
    const template = pickRandom(ref.phrasing_templates) ?? ref.phrasing_templates[0];
    const text = template.replace('{count}', formattedCount);

    return {
      text,
      count: parseFloat(rawCount.toFixed(1)),
      label: ref.label,
    };
  });
}

module.exports = { getComparisons, formatCount };
