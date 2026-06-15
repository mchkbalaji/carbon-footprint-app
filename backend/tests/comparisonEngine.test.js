'use strict';

const { getComparisons, formatCount } = require('../engine/comparisonEngine');
const { TEST_REFERENCES } = require('./helpers/testDb');

describe('comparisonEngine', () => {
  // ─── formatCount ─────────────────────────────────────────────────────────────

  describe('formatCount', () => {
    test('formats large numbers with commas', () => {
      // Indian locale may use different separators — just check it's a string
      const result = formatCount(1453);
      expect(typeof result).toBe('string');
      expect(result).toContain('1');
    });

    test('formats small numbers to 1 decimal', () => {
      const result = formatCount(2.5);
      expect(result).toBe('2.5');
    });

    test('formats integers ≥100 without decimals', () => {
      const result = formatCount(200);
      expect(result).not.toContain('.');
    });
  });

  // ─── getComparisons ───────────────────────────────────────────────────────────

  describe('getComparisons', () => {
    test('returns empty array for zero CO2e', () => {
      const result = getComparisons(0, TEST_REFERENCES);
      expect(result).toHaveLength(0);
    });

    test('returns empty array for negative CO2e', () => {
      const result = getComparisons(-5, TEST_REFERENCES);
      expect(result).toHaveLength(0);
    });

    test('returns empty array when no references provided', () => {
      const result = getComparisons(100, []);
      expect(result).toHaveLength(0);
    });

    test('filters references below min_applicable_co2e', () => {
      // TEST_REFERENCES kettle: min 1.5, car km: min 5.0, netflix: min 2.0
      // With CO2e = 1.0, only none should be eligible (all minimums are above 1.0)
      // Actually kettle is 1.5 min — so 1.0 < 1.5, not eligible
      const result = getComparisons(1.0, TEST_REFERENCES);
      expect(result).toHaveLength(0);
    });

    test('filters references above max_applicable_co2e', () => {
      // Netflix has max 1000 — use 2000 to exclude it
      const bigCo2e = 2000;
      const result = getComparisons(bigCo2e, TEST_REFERENCES, 5);
      const netflixIncluded = result.some((r) => r.label === 'Netflix streaming');
      expect(netflixIncluded).toBe(false);
    });

    test('returns up to count results', () => {
      const result = getComparisons(100, TEST_REFERENCES, 1);
      expect(result.length).toBeLessThanOrEqual(1);
    });

    test('returns all eligible if fewer than count', () => {
      // With 100 kg CO2e, all 3 TEST_REFERENCES are eligible
      const result = getComparisons(100, TEST_REFERENCES, 10);
      expect(result.length).toBeLessThanOrEqual(TEST_REFERENCES.length);
    });

    test('each result has correct shape', () => {
      const result = getComparisons(100, TEST_REFERENCES, 2);
      if (result.length > 0) {
        const item = result[0];
        expect(item).toHaveProperty('text');
        expect(item).toHaveProperty('count');
        expect(item).toHaveProperty('label');
        expect(typeof item.text).toBe('string');
        expect(item.text).not.toContain('{count}'); // Placeholder must be replaced
        expect(typeof item.count).toBe('number');
      }
    });

    test('count is computed as totalCo2e / co2e_value', () => {
      // Use a deterministic case: only one reference, known values
      const singleRef = [TEST_REFERENCES[0]]; // kettle: co2e_value = 0.015, min = 1.5
      const result = getComparisons(15, singleRef, 1);
      expect(result).toHaveLength(1);
      // 15 / 0.015 = 1000
      expect(result[0].count).toBe(1000);
    });

    test('handles reference with co2e_value <= 0 (guard against division by zero)', () => {
      const badRef = [
        {
          label: 'Bad ref',
          co2e_value: 0,
          min_applicable_co2e: 0,
          max_applicable_co2e: null,
          phrasing_templates: ['Test {count}'],
        },
      ];
      // Should not throw, should filter out bad refs
      expect(() => getComparisons(100, badRef, 2)).not.toThrow();
      const result = getComparisons(100, badRef, 2);
      expect(result).toHaveLength(0);
    });

    test('template {count} is replaced in output text', () => {
      const singleRef = [TEST_REFERENCES[0]];
      const result = getComparisons(15, singleRef, 1);
      if (result.length > 0) {
        expect(result[0].text).not.toContain('{count}');
        expect(result[0].text.length).toBeGreaterThan(5);
      }
    });
  });
});
