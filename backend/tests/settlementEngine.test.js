'use strict';

/**
 * Settlement Engine Tests
 *
 * The settlement engine performs DB operations, so these are integration-style tests
 * that mock the DB layer by testing the PURE LOGIC separately.
 *
 * We test the deterministic arithmetic of settlement outcomes here.
 * The report generator tests are embedded in reportGenerator.test.js (if created).
 *
 * For full integration tests, a mongodb-memory-server setup would be used.
 * These tests focus on the pure calculation logic extracted from the engine.
 */

// ── Test the pure arithmetic of settlement (extracted for testability) ──────

/**
 * Mirrors the settlement arithmetic from settlementEngine.js for pure testing.
 * In production this lives inside the DB transaction — extracted here for tests.
 */
function computeSettlementResult({ budget, startingDebt, totalCo2eSpent }) {
  const endingBalance = Math.round((budget - startingDebt - totalCo2eSpent) * 100) / 100;
  const isPositive = endingBalance >= 0;
  const nextMonthDebt = isPositive ? 0 : Math.abs(endingBalance);

  return {
    ending_balance: endingBalance,
    status: isPositive ? 'positive' : 'debt',
    tree_awarded: isPositive,
    next_month_debt: nextMonthDebt,
  };
}

describe('settlementEngine — pure arithmetic', () => {
  // ─── Positive month ──────────────────────────────────────────────────────────

  describe('positive month (under budget)', () => {
    test('user well under budget earns tree', () => {
      const result = computeSettlementResult({
        budget: 160,
        startingDebt: 0,
        totalCo2eSpent: 100,
      });
      expect(result.status).toBe('positive');
      expect(result.ending_balance).toBe(60);
      expect(result.tree_awarded).toBe(true);
      expect(result.next_month_debt).toBe(0);
    });

    test('user exactly at budget (balance = 0) earns tree', () => {
      const result = computeSettlementResult({
        budget: 160,
        startingDebt: 0,
        totalCo2eSpent: 160,
      });
      expect(result.status).toBe('positive');
      expect(result.ending_balance).toBe(0);
      expect(result.tree_awarded).toBe(true);
      expect(result.next_month_debt).toBe(0);
    });

    test('user with starting debt who stays under budget earns tree', () => {
      const result = computeSettlementResult({
        budget: 160,
        startingDebt: 20,
        totalCo2eSpent: 100,
      });
      // 160 - 20 - 100 = 40
      expect(result.status).toBe('positive');
      expect(result.ending_balance).toBe(40);
      expect(result.next_month_debt).toBe(0);
    });

    test('user who logged ZERO activities earns tree (positive balance)', () => {
      const result = computeSettlementResult({
        budget: 160,
        startingDebt: 0,
        totalCo2eSpent: 0,
      });
      expect(result.status).toBe('positive');
      expect(result.ending_balance).toBe(160);
      expect(result.tree_awarded).toBe(true);
    });
  });

  // ─── Debt month ───────────────────────────────────────────────────────────────

  describe('debt month (over budget)', () => {
    test('user over budget incurs debt', () => {
      const result = computeSettlementResult({
        budget: 160,
        startingDebt: 0,
        totalCo2eSpent: 200,
      });
      expect(result.status).toBe('debt');
      expect(result.ending_balance).toBe(-40);
      expect(result.tree_awarded).toBe(false);
      expect(result.next_month_debt).toBe(40);
    });

    test('debt carries over exactly (no interest/penalty — spec §1.2)', () => {
      const result = computeSettlementResult({
        budget: 160,
        startingDebt: 0,
        totalCo2eSpent: 182.5,
      });
      expect(result.status).toBe('debt');
      expect(result.next_month_debt).toBe(22.5);
      expect(result.next_month_debt).toBeCloseTo(22.5, 4);
    });

    test('compounding debt: user with starting debt goes further into debt', () => {
      // 160 budget - 50 starting debt - 130 spent = -20
      const result = computeSettlementResult({
        budget: 160,
        startingDebt: 50,
        totalCo2eSpent: 130,
      });
      expect(result.status).toBe('debt');
      expect(result.ending_balance).toBe(-20);
      expect(result.next_month_debt).toBe(20);
    });

    test('debt larger than next budget: balance starts negative', () => {
      // Edge case: next month starts with balance = budget - huge_debt
      // This is ALLOWED per spec §7.3
      const nextMonthResult = computeSettlementResult({
        budget: 160,
        startingDebt: 200, // debt exceeds budget
        totalCo2eSpent: 0,
      });
      // 160 - 200 - 0 = -40
      expect(nextMonthResult.ending_balance).toBe(-40);
      expect(nextMonthResult.status).toBe('debt');
    });
  });

  // ─── Floating point robustness ────────────────────────────────────────────────

  describe('floating point precision', () => {
    test('handles floating point correctly (no drift)', () => {
      // Classic floating point issue: 0.1 + 0.2 ≠ 0.3
      const result = computeSettlementResult({
        budget: 160.1,
        startingDebt: 0,
        totalCo2eSpent: 0.2,
      });
      // Should be 159.9, not 159.89999...
      expect(result.ending_balance).toBe(159.9);
    });

    test('rounds to 2 decimal places', () => {
      const result = computeSettlementResult({
        budget: 100,
        startingDebt: 0,
        totalCo2eSpent: 33.333,
      });
      // 100 - 33.333 = 66.667, rounded to 2dp = 66.67
      expect(result.ending_balance).toBe(66.67);
    });
  });

  // ─── Streak logic ─────────────────────────────────────────────────────────────

  describe('streak and tree logic', () => {
    test('positive month increments streak and tree count', () => {
      // Simulate user state
      let totalTrees = 5;
      let currentStreak = 3;
      const { status, tree_awarded } = computeSettlementResult({
        budget: 160, startingDebt: 0, totalCo2eSpent: 100,
      });
      if (status === 'positive') { totalTrees += 1; currentStreak += 1; }
      else { currentStreak = 0; }

      expect(totalTrees).toBe(6);
      expect(currentStreak).toBe(4);
    });

    test('debt month resets streak to 0 (not negative)', () => {
      let totalTrees = 5;
      let currentStreak = 3;
      const { status } = computeSettlementResult({
        budget: 160, startingDebt: 0, totalCo2eSpent: 200,
      });
      if (status === 'positive') { totalTrees += 1; currentStreak += 1; }
      else { currentStreak = 0; }

      expect(currentStreak).toBe(0);
      expect(totalTrees).toBe(5); // No tree awarded
    });
  });
});
