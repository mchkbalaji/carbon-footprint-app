'use strict';

const EmissionFactor = require('../models/EmissionFactor');

/**
 * In-memory cache for emission factors.
 * Loaded once at startup; keyed by item_key for O(1) lookup.
 *
 * @type {Map<string, import('../models/EmissionFactor').EmissionFactorDoc> | null}
 */
let _cache = null;

/**
 * Returns the singleton emission factor cache Map.
 * Throws if the cache has not been initialised yet (call loadCache() first).
 *
 * @returns {Map<string, object>}
 */
function getCache() {
  if (!_cache) {
    throw new Error('[EmissionFactorCache] Cache not initialised. Call loadCache() during server startup.');
  }
  return _cache;
}

/**
 * Loads all emission factors from the database into an in-memory Map.
 * Should be called once after DB connection is established.
 * Safe to call again to refresh the cache (e.g. after re-seeding).
 *
 * @returns {Promise<Map<string, object>>}
 */
async function loadCache() {
  const factors = await EmissionFactor.find({}).lean();
  _cache = new Map(factors.map((f) => [f.item_key, f]));
  console.log(`[EmissionFactorCache] Loaded ${_cache.size} emission factors into cache.`);
  return _cache;
}

/**
 * Returns all emission factors as an array (for API responses / NLP prompt building).
 *
 * @returns {object[]}
 */
function getAllFactors() {
  return Array.from(getCache().values());
}

/**
 * Looks up a single emission factor by item_key.
 *
 * @param {string} itemKey - Normalised item key (e.g. 'cauliflower', 'petrol')
 * @returns {object | undefined}
 */
function getFactorByKey(itemKey) {
  return getCache().get(itemKey);
}

/**
 * Updates the in-memory cache with new factors dynamically.
 * @param {Array} newFactors - Array of emission factor documents
 */
function updateCache(newFactors) {
  if (!_cache) return;
  for (const f of newFactors) {
    _cache.set(f.item_key, f.toObject ? f.toObject() : f);
  }
}

module.exports = { loadCache, getCache, getAllFactors, getFactorByKey, updateCache };
