'use strict';

/**
 * Report Generator — spec §8
 *
 * PURE MODULE: Builds the wrapped report card array from settlement data.
 * No I/O, no database calls. All data is passed in as parameters.
 *
 * Card types: summary, breakdown, comparison, result, suggestion
 * Each card follows the schema defined in spec §8.1.
 */

const { getComparisons } = require('./comparisonEngine');
const { periodToLabel } = require('../utils/dateUtils');
const { generateSuggestion } = require('../llm/llmClient');

// ─── Static Suggestion Bank (spec §8.3) ──────────────────────────────────────
// Fallback suggestions when LLM is unavailable (Phase 2 deferred).
// Indexed by `${category}_${severity}`.

const STATIC_SUGGESTIONS = {
  grocery_normal:
    'Try swapping one non-veg meal for a plant-based one next week — small changes add up.',
  grocery_high:
    'Groceries were your biggest contributor this month. Consider planning meals around lentils, beans, and seasonal vegetables — they have a much lower footprint than meat and dairy.',
  fuel_normal:
    'Consider combining errands into single trips to cut down on short fuel-heavy drives.',
  fuel_high:
    'Fuel made up a large share of your footprint. If possible, try carpooling or public transport for 1–2 days a week — even small shifts reduce your monthly total significantly.',
  grocery_zero:
    'Great start! Logging your grocery purchases regularly will give you a more complete picture of your footprint.',
  fuel_zero:
    'Great start! Logging your fuel usage regularly will help you understand your commute impact.',
};

// ─── Private Helpers ──────────────────────────────────────────────────────────

/**
 * Returns a suggestion string for the given category and severity.
 * Always returns a string — never throws.
 *
 * @param {'grocery'|'fuel'} category
 * @param {'normal'|'high'|'zero'} severity
 * @returns {string}
 */
function getStaticSuggestion(category, severity) {
  const key = `${category}_${severity}`;
  return STATIC_SUGGESTIONS[key] ?? STATIC_SUGGESTIONS[`${category}_normal`] ?? '';
}

/**
 * Determines which category to focus the suggestion on and its severity.
 *
 * @param {object} record - WeeklyRecord document (plain object)
 * @returns {{ focusCategory: 'grocery'|'fuel', severity: 'normal'|'high'|'zero' }}
 */
function resolveSuggestionFocus(record) {
  // Support both Mongoose Map (.get) and plain object
  const totalsObj = typeof record.category_totals?.get === 'function' 
    ? Object.fromEntries(record.category_totals) 
    : (record.category_totals || {});
    
  const { status } = record;
  let topCategory = 'grocery';
  let maxCo2e = -1;
  let total = 0;

  for (const [cat, co2e] of Object.entries(totalsObj)) {
    total += co2e;
    if (co2e > maxCo2e) {
      maxCo2e = co2e;
      topCategory = cat;
    }
  }

  if (total === 0) {
    return { focusCategory: 'grocery', severity: 'zero' };
  }

  const severity = status === 'debt' ? 'high' : 'normal';
  return { focusCategory: topCategory, severity };
}

// ─── Card Builders ────────────────────────────────────────────────────────────

/**
 * Card 1: Summary — total footprint vs budget (spec §8.2)
 *
 * @param {object} record
 * @param {string} weekPeriod
 * @returns {object}
 */
function buildSummaryCard(record, weekPeriod) {
  const { total_co2e_spent = 0, budget } = record;
  const percentageUsed =
    budget > 0 ? parseFloat(((total_co2e_spent / budget) * 100).toFixed(1)) : 0;

  return {
    card_type: 'summary',
    title: `Week ${weekPeriod.split('-W')[1]} Wrapped`,
    body: `You spent ${total_co2e_spent.toFixed(1)} kg CO2e out of your ${budget.toFixed(1)} kg budget.`,
    visual_data: {
      spent: parseFloat(total_co2e_spent.toFixed(2)),
      budget: parseFloat(budget.toFixed(2)),
      percentage_used: percentageUsed,
    },
    background_theme: 'neutral',
  };
}

/**
 * Card 2: Category Breakdown (spec §8.2)
 *
 * @param {object} record
 * @returns {object}
 */
function buildBreakdownCard(record) {
  const totalsObj = typeof record.category_totals?.get === 'function' 
    ? Object.fromEntries(record.category_totals) 
    : (record.category_totals || {});

  let total = 0;
  let topCategory = 'None';
  let maxCo2e = -1;

  const entries = Object.entries(totalsObj);
  for (const [cat, co2e] of entries) {
    total += co2e;
    if (co2e > maxCo2e) {
      maxCo2e = co2e;
      topCategory = cat.charAt(0).toUpperCase() + cat.slice(1);
    }
  }

  // Calculate percentages
  const percentages = {};
  let accumulatedPct = 0;
  
  // Sort entries to make it deterministic and handle remainder cleanly
  entries.sort((a, b) => b[1] - a[1]);

  entries.forEach(([cat, co2e], index) => {
    if (total === 0) {
      percentages[cat] = 0;
      return;
    }
    if (index === entries.length - 1 && entries.length > 1) {
      percentages[cat] = 100 - accumulatedPct;
    } else if (entries.length === 1) {
      percentages[cat] = 100;
    } else {
      const pct = Math.round((co2e / total) * 100);
      percentages[cat] = pct;
      accumulatedPct += pct;
    }
  });

  const bodyParts = entries.map(([cat]) => `${percentages[cat]}% ${cat.charAt(0).toUpperCase() + cat.slice(1)}`);

  return {
    card_type: 'breakdown',
    title: total === 0 ? 'No impact to report' : `Your biggest impact was ${topCategory}`,
    body: total === 0 ? 'No activities logged this week.' : bodyParts.join(', '),
    visual_data: {
      category_totals: entries.reduce((acc, [cat, co2e]) => {
        acc[cat] = parseFloat(co2e.toFixed(2));
        return acc;
      }, {}),
      percentages
    },
    background_theme: 'neutral',
  };
}

/**
 * Card 3: Absurd Comparisons (spec §8.2)
 *
 * @param {number} totalCo2eKg
 * @param {object[]} references - ComparisonReference documents (plain objects)
 * @returns {object}
 */
function buildComparisonCard(totalCo2eKg, references) {
  const comparisons = getComparisons(totalCo2eKg, references, 2);

  return {
    card_type: 'comparison',
    title: 'Put it in perspective',
    body: 'That’s the equivalent of...',
    visual_data: {
      comparisons:
        comparisons.length > 0
          ? comparisons
          : [{ text: 'Not enough data for a comparison this week.', label: 'N/A', count: 0 }],
    },
    background_theme: 'neutral',
  };
}

/**
 * Card 4: Result — tree awarded or debt incurred (spec §8.2)
 *
 * @param {object} record
 * @param {object} user - User document (plain object)
 * @returns {object}
 */
function buildResultCard(record, user) {
  const { ending_balance, status } = record;
  const { total_trees, current_streak } = user;
  const isPositive = status === 'positive';

  return {
    card_type: 'result',
    title: isPositive ? "You're in the green! 🌳" : 'Over budget this week',
    body: isPositive
      ? `You stayed under budget and earned a new tree for your forest. Balance: +${Math.abs(ending_balance).toFixed(1)} kg CO2e remaining.`
      : `You went ${Math.abs(ending_balance).toFixed(1)} kg CO2e over. This carries into next week — but you've got this.`,
    visual_data: {
      status,
      ending_balance: parseFloat(ending_balance.toFixed(2)),
      tree_awarded: isPositive,
      total_trees,
      current_streak,
    },
    background_theme: isPositive ? 'green' : 'red',
  };
}

/**
 * Card 5: Suggestion (spec §8.2)
 *
 * @param {object} record
 * @returns {object}
 */
async function buildSuggestionCard(record) {
  const { focusCategory, severity } = resolveSuggestionFocus(record);
  
  // Try LLM first
  let suggestionText = '';
  let source = 'llm';
  
  try {
    suggestionText = await generateSuggestion(focusCategory, severity);
  } catch (err) {
    // Fallback to static
    suggestionText = getStaticSuggestion(focusCategory, severity);
    source = 'static';
  }

  return {
    card_type: 'suggestion',
    title: 'Looking Ahead',
    body: suggestionText,
    visual_data: {
      focus_category: focusCategory,
      suggestion_source: source,
    },
    background_theme: 'neutral',
  };
}

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * Generates the full array of wrapped report cards for a settled month.
 *
 * Spec §8 — pure function, deterministic given the same inputs.
 *
 * @param {object}   user         - User document (plain object, with total_trees + current_streak already updated)
 * @param {object}   record       - Settled WeeklyRecord document (plain object)
 * @param {object[]} references   - ComparisonReference documents (plain objects)
 * @returns {object[]}            - Array of 5 card objects
 */
async function generateWrappedCards(user, record, references) {
  const { week_period, total_co2e_spent = 0 } = record;

  const suggestionCard = await buildSuggestionCard(record);

  const cards = [
    buildSummaryCard(record, week_period),
    buildBreakdownCard(record),
    buildComparisonCard(total_co2e_spent, references),
    buildResultCard(record, user),
    suggestionCard,
  ];

  return cards;
}

module.exports = { generateWrappedCards, getStaticSuggestion, resolveSuggestionFocus };
