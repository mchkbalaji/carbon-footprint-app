'use strict';

/**
 * LLM Parser — spec §6.4
 *
 * Wraps the llmClient's `parseNaturalLanguage` function with additional
 * validation against the known emission factors table. Falls back gracefully
 * to null if the LLM is unavailable or returns unparseable output.
 *
 * This ensures zero-LLM operation is safe — callers show the structured form
 * when this returns null.
 */

const { parseNaturalLanguage } = require('../llm/llmClient');

/**
 * Builds the system prompt for LLM parsing (spec §6.4).
 * Injects all valid item_keys so the model can only return known items.
 *
 * @param {object[]} factors - All emission factor documents
 * @returns {string}
 */
function buildSystemPrompt(factors) {
  const groceryKeys = factors.filter((f) => f.category === 'grocery').map((f) => f.item_key);
  const fuelKeys = factors.filter((f) => f.category === 'fuel').map((f) => f.item_key);

  return `You are a parser that extracts purchase items from a sentence.
Valid item keys (grocery): ${groceryKeys.join(', ')}
Valid item keys (fuel): ${fuelKeys.join(', ')}

Given the user's sentence, extract a JSON array of items in this exact format:
[{"item_key": "<one of the valid keys above, or 'unknown'>", "quantity": <number>, "unit": "<kg|litre|unit|g|ml>"}]

Rules:
- If no quantity is mentioned for a countable item, use quantity: 1, unit: "unit"
- If no unit is mentioned for a measurable item, infer the most likely unit (kg for groceries, litre for fuel)
- If the item doesn't match any valid key, use item_key: "unknown" and include the raw text in a "raw_text" field
- Return ONLY the JSON array, no other text, no markdown code fences`;
}

/**
 * Validates LLM output: ensures all item_keys are either 'unknown' or exist in the factors table.
 *
 * @param {any} parsed - Parsed JSON from LLM
 * @param {Set<string>} validKeys - Set of all valid item_keys
 * @returns {Array<{item_key: string, quantity: number, unit: string}>}
 */
function validateLLMOutput(parsed, validKeys) {
  if (!Array.isArray(parsed)) throw new Error('LLM returned non-array');

  return parsed
    .filter((item) => item && typeof item === 'object' && item.item_key)
    .map((item) => ({
      item_key: validKeys.has(item.item_key) ? item.item_key : 'unknown',
      quantity: Math.max(0, parseFloat(item.quantity) || 1),
      unit: ['kg', 'litre', 'unit', 'g', 'ml'].includes(item.unit) ? item.unit : 'unit',
      ...(item.raw_text ? { raw_text: item.raw_text } : {}),
    }));
}

/**
 * Attempts to parse a natural-language input using the LLM, then validates
 * the output against the known emission factors.
 *
 * @param {string}   rawInput - The user's free-text input
 * @param {object[]} factors  - All emission factor documents
 * @returns {Promise<Array<{item_key: string, quantity: number, unit: string}> | null>}
 *   Parsed items array, or null if LLM failed/unavailable.
 */
async function parseWithLLM(rawInput, factors) {
  try {
    // Use the shared llmClient which handles Gemini API calls
    const parsedItems = await parseNaturalLanguage(rawInput);

    if (!parsedItems || !Array.isArray(parsedItems) || parsedItems.length === 0) {
      return null;
    }

    // Validate against known factors
    const validKeys = new Set(factors.map((f) => f.item_key));
    return validateLLMOutput(parsedItems, validKeys);
  } catch (err) {
    // Any error (API key missing, network, parse failure) → graceful fallback
    console.error('[LLMParser] Failed to parse LLM response:', err.message);
    return null;
  }
}

module.exports = { parseWithLLM, buildSystemPrompt };
