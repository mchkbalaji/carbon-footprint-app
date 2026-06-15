'use strict';

const { calculateCO2e, convertUnits, splitByCategory, roundTo } = require('../engine/calculationEngine');
const { buildFactorsMap, TEST_FACTORS } = require('./helpers/testDb');

describe('calculationEngine', () => {
  let factorsMap;

  beforeAll(() => {
    factorsMap = buildFactorsMap(TEST_FACTORS);
  });

  // ─── roundTo ─────────────────────────────────────────────────────────────────

  describe('roundTo', () => {
    test('rounds to 4 decimal places by default', () => {
      expect(roundTo(2.70001)).toBe(2.7);
      expect(roundTo(1.44444444)).toBe(1.4444);
      expect(roundTo(0.00005)).toBe(0.0001);
    });

    test('rounds to custom decimal places', () => {
      expect(roundTo(2.7, 2)).toBe(2.7);
      expect(roundTo(1.456, 2)).toBe(1.46);
    });

    test('handles zero', () => {
      expect(roundTo(0)).toBe(0);
    });
  });

  // ─── convertUnits ─────────────────────────────────────────────────────────────

  describe('convertUnits', () => {
    test('same unit → returns same quantity', () => {
      expect(convertUnits(2, 'kg', 'kg', null)).toEqual({ convertedQty: 2 });
      expect(convertUnits(3, 'litre', 'litre', null)).toEqual({ convertedQty: 3 });
    });

    test('g → kg divides by 1000', () => {
      expect(convertUnits(500, 'g', 'kg', null)).toEqual({ convertedQty: 0.5 });
      expect(convertUnits(1000, 'g', 'kg', null)).toEqual({ convertedQty: 1 });
    });

    test('ml → litre divides by 1000', () => {
      expect(convertUnits(500, 'ml', 'litre', null)).toEqual({ convertedQty: 0.5 });
    });

    test('unit → kg using avg_unit_weight_kg', () => {
      expect(convertUnits(2, 'unit', 'kg', 0.6)).toEqual({ convertedQty: 1.2 }); // 2 cauliflowers
      expect(convertUnits(6, 'unit', 'kg', 0.06)).toEqual({ convertedQty: 0.36 }); // 6 eggs
    });

    test('unit → kg with no avg_unit_weight returns null', () => {
      expect(convertUnits(2, 'unit', 'kg', null)).toBeNull();
      expect(convertUnits(2, 'unit', 'kg', 0)).toBeNull();
    });

    test('unresolvable mismatch returns null', () => {
      expect(convertUnits(2, 'kg', 'litre', null)).toBeNull();
      expect(convertUnits(2, 'litre', 'kg', null)).toBeNull();
    });
  });

  // ─── calculateCO2e ────────────────────────────────────────────────────────────

  describe('calculateCO2e', () => {
    test('calculates correct CO2e for kg item', () => {
      // 2 kg rice × 2.7 kg CO2e/kg = 5.4
      const result = calculateCO2e([{ item_key: 'rice', quantity: 2, unit: 'kg' }], factorsMap);
      expect(result.total).toBeCloseTo(5.4, 4);
      expect(result.hasUnrecognized).toBe(false);
      expect(result.lineItems[0].co2e_subtotal).toBeCloseTo(5.4, 4);
      expect(result.lineItems[0].display_name).toBe('Rice');
    });

    test('calculates correct CO2e for litre item', () => {
      // 3 litres petrol × 2.31 kg CO2e/litre = 6.93
      const result = calculateCO2e(
        [{ item_key: 'petrol', quantity: 3, unit: 'litre' }],
        factorsMap
      );
      expect(result.total).toBeCloseTo(6.93, 4);
      expect(result.lineItems[0].unrecognized).toBe(false);
    });

    test('handles g → kg unit conversion', () => {
      // 500g tomato × 1.44 kg CO2e/kg = 0.72
      const result = calculateCO2e(
        [{ item_key: 'tomato', quantity: 500, unit: 'g' }],
        factorsMap
      );
      expect(result.total).toBeCloseTo(0.72, 4);
    });

    test('handles unit → kg conversion via avg_unit_weight_kg (cauliflower)', () => {
      // 2 cauliflowers × 0.6 kg each × 0.4 kgCO2e/kg = 0.48
      const result = calculateCO2e(
        [{ item_key: 'cauliflower', quantity: 2, unit: 'unit' }],
        factorsMap
      );
      expect(result.total).toBeCloseTo(0.48, 4);
      expect(result.hasUnrecognized).toBe(false);
    });

    test('handles unit → unit (eggs)', () => {
      // 6 eggs × 0.2 kg CO2e/unit = 1.2
      const result = calculateCO2e(
        [{ item_key: 'eggs', quantity: 6, unit: 'unit' }],
        factorsMap
      );
      expect(result.total).toBeCloseTo(1.2, 4);
    });

    test('flags unrecognized item_key', () => {
      const result = calculateCO2e(
        [{ item_key: 'unicorn_meat', quantity: 1, unit: 'kg' }],
        factorsMap
      );
      expect(result.hasUnrecognized).toBe(true);
      expect(result.total).toBe(0);
      expect(result.lineItems[0].unrecognized).toBe(true);
      expect(result.lineItems[0].co2e_subtotal).toBe(0);
    });

    test('flags unresolvable unit mismatch as unrecognized', () => {
      // petrol unit is 'litre' — passing 'kg' has no conversion path
      const result = calculateCO2e(
        [{ item_key: 'petrol', quantity: 2, unit: 'kg' }],
        factorsMap
      );
      expect(result.hasUnrecognized).toBe(true);
      expect(result.lineItems[0].unrecognized).toBe(true);
    });

    test('handles multiple items and sums total correctly', () => {
      const items = [
        { item_key: 'rice', quantity: 1, unit: 'kg' },       // 2.7
        { item_key: 'petrol', quantity: 2, unit: 'litre' },  // 4.62
        { item_key: 'tomato', quantity: 500, unit: 'g' },    // 0.72
      ];
      const result = calculateCO2e(items, factorsMap);
      expect(result.total).toBeCloseTo(8.04, 3);
      expect(result.hasUnrecognized).toBe(false);
      expect(result.lineItems).toHaveLength(3);
    });

    test('handles mixed recognized + unrecognized items', () => {
      const items = [
        { item_key: 'rice', quantity: 1, unit: 'kg' },
        { item_key: 'unknown_item', quantity: 1, unit: 'kg' },
      ];
      const result = calculateCO2e(items, factorsMap);
      expect(result.total).toBeCloseTo(2.7, 4);
      expect(result.hasUnrecognized).toBe(true);
      expect(result.lineItems[0].unrecognized).toBe(false);
      expect(result.lineItems[1].unrecognized).toBe(true);
    });

    test('returns empty result for empty line items array', () => {
      const result = calculateCO2e([], factorsMap);
      expect(result.total).toBe(0);
      expect(result.lineItems).toHaveLength(0);
      expect(result.hasUnrecognized).toBe(false);
    });

    test('throws TypeError if factorsMap is not a Map', () => {
      expect(() => calculateCO2e([{ item_key: 'rice', quantity: 1, unit: 'kg' }], {})).toThrow(
        TypeError
      );
    });
  });

  // ─── splitByCategory ──────────────────────────────────────────────────────────

  describe('splitByCategory', () => {
    test('splits grocery and fuel items correctly', () => {
      const lineItems = [
        { item_key: 'rice', quantity: 1, unit: 'kg', co2e_subtotal: 2.7, unrecognized: false },
        { item_key: 'petrol', quantity: 2, unit: 'litre', co2e_subtotal: 4.62, unrecognized: false },
        { item_key: 'tomato', quantity: 1, unit: 'kg', co2e_subtotal: 1.44, unrecognized: false },
      ];
      const { grocery, fuel } = splitByCategory(lineItems, factorsMap);
      expect(grocery).toHaveLength(2);
      expect(fuel).toHaveLength(1);
      expect(grocery.map((i) => i.item_key)).toContain('rice');
      expect(grocery.map((i) => i.item_key)).toContain('tomato');
      expect(fuel[0].item_key).toBe('petrol');
    });

    test('handles all-grocery items', () => {
      const lineItems = [{ item_key: 'rice', quantity: 1, unit: 'kg' }];
      const { grocery, fuel } = splitByCategory(lineItems, factorsMap);
      expect(grocery).toHaveLength(1);
      expect(fuel).toHaveLength(0);
    });
  });
});
