'use strict';

const { matchLocally, preprocess, extractQuantities, normaliseUnit } = require('../nlp/localMatcher');
const { TEST_FACTORS } = require('./helpers/testDb');

describe('localMatcher', () => {
  // ─── preprocess ───────────────────────────────────────────────────────────────

  describe('preprocess', () => {
    test('lowercases text', () => {
      expect(preprocess('TOMATO 2KG')).toBe('tomato 2kg');
    });

    test('removes punctuation except dots', () => {
      // Commas/exclamation marks are replaced by a space, then consecutive
      // spaces are collapsed — final output has single spaces.
      expect(preprocess('bought tomatoes, onions!')).toBe('bought tomatoes onions');
    });

    test('collapses multiple spaces', () => {
      expect(preprocess('rice   1   kg')).toBe('rice 1 kg');
    });

    test('trims whitespace', () => {
      expect(preprocess('  rice  ')).toBe('rice');
    });
  });

  // ─── normaliseUnit ────────────────────────────────────────────────────────────

  describe('normaliseUnit', () => {
    test('normalises kg variants', () => {
      expect(normaliseUnit('kg')).toBe('kg');
      expect(normaliseUnit('kgs')).toBe('kg');
      expect(normaliseUnit('kilogram')).toBe('kg');
      expect(normaliseUnit('kilograms')).toBe('kg');
    });

    test('normalises litre variants', () => {
      expect(normaliseUnit('litre')).toBe('litre');
      expect(normaliseUnit('litres')).toBe('litre');
      expect(normaliseUnit('liter')).toBe('litre');
      expect(normaliseUnit('l')).toBe('litre');
    });

    test('normalises gram variants', () => {
      expect(normaliseUnit('g')).toBe('g');
      expect(normaliseUnit('gram')).toBe('g');
      expect(normaliseUnit('grams')).toBe('g');
    });

    test('normalises unit/piece variants', () => {
      expect(normaliseUnit('piece')).toBe('unit');
      expect(normaliseUnit('pieces')).toBe('unit');
      expect(normaliseUnit('pcs')).toBe('unit');
    });

    test('returns "unit" for null or unknown', () => {
      expect(normaliseUnit(null)).toBe('unit');
      expect(normaliseUnit('unknown')).toBe('unit');
    });
  });

  // ─── extractQuantities ────────────────────────────────────────────────────────

  describe('extractQuantities', () => {
    test('extracts simple number with unit', () => {
      const result = extractQuantities('2 kg rice');
      expect(result).toHaveLength(1);
      expect(result[0].quantity).toBe(2);
      expect(result[0].rawUnit).toBe('kg');
    });

    test('extracts decimal number', () => {
      const result = extractQuantities('1.5 litres petrol');
      expect(result).toHaveLength(1);
      expect(result[0].quantity).toBe(1.5);
    });

    test('extracts number without unit', () => {
      const result = extractQuantities('bought 3 tomatoes');
      expect(result.length).toBeGreaterThan(0);
      expect(result[0].quantity).toBe(3);
    });

    test('extracts multiple quantities', () => {
      const result = extractQuantities('2 kg rice and 3 litres petrol');
      expect(result.length).toBeGreaterThanOrEqual(2);
    });
  });

  // ─── matchLocally (main function) ─────────────────────────────────────────────

  describe('matchLocally', () => {
    test('returns null for empty input', () => {
      expect(matchLocally('', TEST_FACTORS)).toBeNull();
      expect(matchLocally(null, TEST_FACTORS)).toBeNull();
    });

    test('returns null for empty factors array', () => {
      expect(matchLocally('2 kg rice', [])).toBeNull();
    });

    test('matches item by item_key', () => {
      const result = matchLocally('I bought 2 kg rice', TEST_FACTORS);
      expect(result).not.toBeNull();
      const riceItem = result.find((i) => i.item_key === 'rice');
      expect(riceItem).toBeDefined();
      expect(riceItem.quantity).toBe(2);
      expect(riceItem.unit).toBe('kg');
    });

    test('matches item by alias (gobi → cauliflower)', () => {
      const result = matchLocally('bought a gobi', TEST_FACTORS);
      expect(result).not.toBeNull();
      const cauliItem = result.find((i) => i.item_key === 'cauliflower');
      expect(cauliItem).toBeDefined();
    });

    test('matches item by alias (tamatar → tomato)', () => {
      const result = matchLocally('1 kg tamatar', TEST_FACTORS);
      expect(result).not.toBeNull();
      const tomatoItem = result.find((i) => i.item_key === 'tomato');
      expect(tomatoItem).toBeDefined();
      expect(tomatoItem.quantity).toBe(1);
    });

    test('defaults to quantity 1 unit when no number in text', () => {
      const result = matchLocally('I bought a cauliflower', TEST_FACTORS);
      expect(result).not.toBeNull();
      const item = result.find((i) => i.item_key === 'cauliflower');
      expect(item).toBeDefined();
      expect(item.quantity).toBe(1);
      expect(item.unit).toBe('unit');
    });

    test('handles fuel entries', () => {
      const result = matchLocally('filled 2 litres of petrol', TEST_FACTORS);
      expect(result).not.toBeNull();
      const petrolItem = result.find((i) => i.item_key === 'petrol');
      expect(petrolItem).toBeDefined();
      expect(petrolItem.quantity).toBe(2);
      expect(petrolItem.unit).toBe('litre');
    });

    test('handles mixed grocery + fuel in one sentence', () => {
      const result = matchLocally(
        'I bought a cauliflower and filled 2 litres of petrol in my bike',
        TEST_FACTORS
      );
      expect(result).not.toBeNull();
      const keys = result.map((i) => i.item_key);
      expect(keys).toContain('cauliflower');
      expect(keys).toContain('petrol');
    });

    test('handles g unit', () => {
      const result = matchLocally('bought 500g rice', TEST_FACTORS);
      expect(result).not.toBeNull();
      const riceItem = result.find((i) => i.item_key === 'rice');
      expect(riceItem).toBeDefined();
      expect(riceItem.unit).toBe('g');
      expect(riceItem.quantity).toBe(500);
    });

    test('returns null if no known items found', () => {
      // 'dragon wings' contains no term present in TEST_FACTORS keys or aliases
      const result = matchLocally('I bought some unicorn meat and dragon wings', TEST_FACTORS);
      expect(result).toBeNull();
    });

    test('is case-insensitive', () => {
      const result = matchLocally('BOUGHT 2KG RICE', TEST_FACTORS);
      expect(result).not.toBeNull();
      const riceItem = result?.find((i) => i.item_key === 'rice');
      expect(riceItem).toBeDefined();
    });
  });
});
