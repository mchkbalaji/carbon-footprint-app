'use strict';

const EmissionFactor = require('../models/EmissionFactor');
const { estimateEmissionFactor } = require('../llm/llmClient');
const { getCache, updateCache } = require('../config/emissionFactorCache');

/**
 * Checks an array of line items for unrecognized factors.
 * If any are found, it queries the LLM for an estimation, saves it to the database,
 * and updates the in-memory cache so subsequent calls are instant.
 * 
 * @param {Array} lineItems - Array of { item_key, quantity, unit, category } 
 * @param {Map} factorsMap - Current emission factors map
 * @returns {Promise<void>}
 */
async function resolveUnknownFactors(lineItems, factorsMap) {
  if (!lineItems || lineItems.length === 0) return;

  for (const item of lineItems) {
    if (!item.item_key) continue;

    // Normalize
    const itemKey = item.item_key.toLowerCase().trim();

    if (!factorsMap.has(itemKey)) {
      console.log(`[AI Estimator] Missing factor for "${itemKey}". Consulting LLM...`);
      
      // Call LLM
      const estimatedCo2e = await estimateEmissionFactor(itemKey, item.unit || 'unit');
      
      console.log(`[AI Estimator] LLM estimated ${estimatedCo2e} kg CO2e per ${item.unit || 'unit'} for "${itemKey}". Saving to DB.`);

      // Save to MongoDB
      try {
        const newFactor = await EmissionFactor.create({
          item_key: itemKey,
          display_name: itemKey.charAt(0).toUpperCase() + itemKey.slice(1),
          category: (item.category || 'other').toLowerCase(),
          unit: (item.unit || 'unit').toLowerCase(),
          co2e_per_unit: estimatedCo2e,
          aliases: [itemKey],
          source: 'llm'
        });

        // Update in-memory cache
        updateCache([newFactor]);
        
        // Ensure factorsMap is updated for the immediate calculation
        factorsMap.set(itemKey, newFactor.toObject ? newFactor.toObject() : newFactor);
      } catch (err) {
        if (err.code === 11000) {
          // Race condition: another request just created it. It's fine.
          console.log(`[AI Estimator] Factor for "${itemKey}" was just created by another request.`);
        } else {
          console.error(`[AI Estimator] Failed to save estimated factor for "${itemKey}":`, err);
        }
      }
    }
  }
}

module.exports = {
  resolveUnknownFactors
};
