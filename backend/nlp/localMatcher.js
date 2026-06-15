'use strict';

/**
 * Local Matcher — spec §6.3
 *
 * PURE MODULE: No I/O, no LLM calls.
 * Attempts to parse natural-language input into structured line items using
 * regex quantity extraction and alias dictionary lookup.
 *
 * This is the FIRST parsing step — LLM is only called if this returns null.
 * For most demo inputs (straightforward phrasings), this resolves without LLM.
 *
 * Spec goal: LLM should trigger for <15% of real inputs.
 */

// ─── Quantity Extraction ──────────────────────────────────────────────────────

/**
 * Regex to extract: (quantity) (unit)?  e.g. "2 litres", "500g", "1.5 kg"
 * Supports: kg, g, litre/liter/l, ml, unit
 */
const QTY_UNIT_REGEX =
  /(\d+(?:\.\d+)?)\s*(kg|kgs|kilogram|kilograms|g|gram|grams|litre|litres|liter|liters|l\b|ml|millilitre|milliliter|unit|units|piece|pieces|pcs?)?/gi;

/** Maps raw unit strings from user text to canonical units */
const UNIT_NORMALISE_MAP = {
  kg: 'kg',
  kgs: 'kg',
  kilogram: 'kg',
  kilograms: 'kg',
  g: 'g',
  gram: 'g',
  grams: 'g',
  litre: 'litre',
  litres: 'litre',
  liter: 'litre',
  liters: 'litre',
  l: 'litre',
  ml: 'ml',
  millilitre: 'ml',
  milliliter: 'ml',
  unit: 'unit',
  units: 'unit',
  piece: 'unit',
  pieces: 'unit',
  pc: 'unit',
  pcs: 'unit',
};

// ─── Private Helpers ──────────────────────────────────────────────────────────

/**
 * Preprocesses raw text: lowercase, remove punctuation (except decimal points).
 *
 * @param {string} text
 * @returns {string}
 */
function preprocess(text) {
  return text
    .toLowerCase()
    .replace(/[^\w\s.]/g, ' ') // keep alphanumeric, whitespace, dots
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Extracts all (quantity, rawUnit) pairs found in the text.
 * Returns an array ordered by position in the string.
 *
 * @param {string} text - Preprocessed text
 * @returns {Array<{ quantity: number, rawUnit: string|null, index: number }>}
 */
function extractQuantities(text) {
  const results = [];
  const regex = new RegExp(QTY_UNIT_REGEX.source, 'gi');
  let match;

  while ((match = regex.exec(text)) !== null) {
    const quantity = parseFloat(match[1]);
    const rawUnit = match[2]?.toLowerCase() ?? null;
    results.push({ quantity, rawUnit, index: match.index });
  }

  return results;
}

/**
 * Normalises a raw unit string to a canonical unit.
 * Returns 'unit' if the raw unit is null or unrecognised.
 *
 * @param {string|null} rawUnit
 * @returns {'kg'|'g'|'litre'|'ml'|'unit'}
 */
function normaliseUnit(rawUnit) {
  if (!rawUnit) return 'unit';
  return UNIT_NORMALISE_MAP[rawUnit] ?? 'unit';
}

/**
 * Checks if a given text contains an alias for a specific emission factor.
 * Checks both the item_key and all aliases.
 *
 * @param {string} text - Preprocessed text
 * @param {object} factor - Emission factor document
 * @returns {boolean}
 */
function textContainsFactor(text, factor) {
  // Check item_key directly
  if (text.includes(factor.item_key)) return true;

  // Check display_name (lowercase)
  if (factor.display_name && text.includes(factor.display_name.toLowerCase())) return true;

  // Check all aliases
  if (Array.isArray(factor.aliases)) {
    for (const alias of factor.aliases) {
      if (alias && text.includes(alias.toLowerCase())) return true;
    }
  }

  return false;
}

/**
 * Finds the nearest quantity mention to a factor's name in the text.
 * "Nearest" = closest by character index.
 *
 * @param {string} text - Preprocessed text
 * @param {object} factor - Emission factor document
 * @param {Array<{ quantity: number, rawUnit: string|null, index: number }>} quantities
 * @returns {{ quantity: number, unit: string } | null}
 */
function findNearestQuantity(text, factor, quantities) {
  if (quantities.length === 0) {
    // No quantities in text at all — default to 1 unit
    return { quantity: 1, unit: 'unit' };
  }

  // Find the character position of the factor mention
  let factorIndex = -1;
  const checkTerms = [factor.item_key, factor.display_name?.toLowerCase(), ...(factor.aliases ?? [])];

  for (const term of checkTerms) {
    if (!term) continue;
    const idx = text.indexOf(term.toLowerCase());
    if (idx !== -1) {
      factorIndex = idx;
      break;
    }
  }

  if (factorIndex === -1) return { quantity: 1, unit: 'unit' };

  // Find the quantity closest to factorIndex by character distance
  let closest = null;
  let minDist = Infinity;

  for (const q of quantities) {
    const dist = Math.abs(q.index - factorIndex);
    if (dist < minDist) {
      minDist = dist;
      closest = q;
    }
  }

  if (!closest) return { quantity: 1, unit: 'unit' };

  return {
    quantity: closest.quantity,
    unit: normaliseUnit(closest.rawUnit),
  };
}

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * @typedef {object} ParsedItem
 * @property {string} item_key
 * @property {number} quantity
 * @property {string} unit
 */

/**
 * Attempts to parse a natural-language string into structured line items
 * using only local regex + alias matching.
 *
 * Returns null if ZERO items could be identified — this signals to the caller
 * to fall back to the LLM parser.
 *
 * Spec §6.3 — called before any LLM attempt.
 *
 * @param {string}   rawInput   - Original free-text from user
 * @param {object[]} factors    - Array of emission factor documents (getAllFactors())
 * @returns {ParsedItem[] | null}
 *   Array of parsed items (possibly partial), or null if nothing was found.
 */
function matchLocally(rawInput, factors) {
  if (!rawInput || typeof rawInput !== 'string') return null;
  if (!Array.isArray(factors) || factors.length === 0) return null;

  const text = preprocess(rawInput);
  const quantities = extractQuantities(text);

  const matched = [];
  const usedQuantityIndices = new Set();

  for (const factor of factors) {
    if (!textContainsFactor(text, factor)) continue;

    // Find the nearest quantity to this factor mention
    const { quantity, unit } = findNearestQuantity(text, factor, quantities);

    matched.push({
      item_key: factor.item_key,
      quantity,
      unit,
    });
  }

  // Return null if nothing was found — triggers LLM fallback
  if (matched.length === 0) return null;

  return matched;
}

module.exports = { matchLocally, preprocess, extractQuantities, normaliseUnit };
