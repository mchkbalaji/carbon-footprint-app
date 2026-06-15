'use strict';

/**
 * Date/period utility functions for ISO weeks.
 * All functions are pure (no I/O, no side effects) — testable in isolation.
 */

/**
 * Get ISO week number
 * @param {Date} d 
 */
function getISOWeek(d) {
  const date = new Date(d.getTime());
  date.setHours(0, 0, 0, 0);
  // Thursday in current week decides the year
  date.setDate(date.getDate() + 3 - (date.getDay() + 6) % 7);
  // January 4 is always in week 1
  const week1 = new Date(date.getFullYear(), 0, 4);
  return 1 + Math.round(((date.getTime() - week1.getTime()) / 86400000 - 3 + (week1.getDay() + 6) % 7) / 7);
}

/**
 * Get ISO week year
 * @param {Date} d 
 */
function getISOWeekYear(d) {
  const date = new Date(d.getTime());
  date.setDate(date.getDate() + 3 - (date.getDay() + 6) % 7);
  return date.getFullYear();
}

/**
 * Formats a year + week into a YYYY-Www string.
 *
 * @param {number} year
 * @param {number} week
 * @returns {string} e.g. "2026-W24"
 */
function formatWeekPeriod(year, week) {
  return `${year}-W${String(week).padStart(2, '0')}`;
}

/**
 * Returns the current ISO week period string.
 *
 * @returns {string} e.g. "2026-W24"
 */
function getCurrentWeekPeriod() {
  const now = new Date();
  return formatWeekPeriod(getISOWeekYear(now), getISOWeek(now));
}

/**
 * Increments a YYYY-Www period string by one week.
 *
 * @param {string} period - e.g. "2026-W24"
 * @returns {string}        e.g. "2026-W25"
 */
function incrementWeekPeriod(period) {
  const [yearStr, weekStr] = period.split('-W');
  let year = parseInt(yearStr, 10);
  let week = parseInt(weekStr, 10);
  
  // Find max weeks in this year (Dec 28 is always in the last ISO week of the year)
  const dec28 = new Date(year, 11, 28);
  const totalWeeks = getISOWeek(dec28);

  if (week < totalWeeks) {
    return formatWeekPeriod(year, week + 1);
  } else {
    return formatWeekPeriod(year + 1, 1);
  }
}

/**
 * Decrements a YYYY-Www period string by one week.
 *
 * @param {string} period - e.g. "2026-W24"
 * @returns {string}        e.g. "2026-W23"
 */
function decrementWeekPeriod(period) {
  const [yearStr, weekStr] = period.split('-W');
  let year = parseInt(yearStr, 10);
  let week = parseInt(weekStr, 10);
  
  if (week > 1) {
    return formatWeekPeriod(year, week - 1);
  } else {
    // Determine the total weeks in the PREVIOUS year
    const dec28Prev = new Date(year - 1, 11, 28);
    const lastWeekPrevYear = getISOWeek(dec28Prev);
    return formatWeekPeriod(year - 1, lastWeekPrevYear);
  }
}

/**
 * Returns a human-readable label from a YYYY-Www period string.
 *
 * @param {string} period - e.g. "2026-W24"
 * @returns {string}        e.g. "Week 24, 2026"
 */
function periodToLabel(period) {
  const [year, week] = period.split('-W');
  return `Week ${parseInt(week, 10)}, ${year}`;
}

/**
 * Converts a YYYY-Www ISO week string into a friendly "15 Jun – 21 Jun 2026" date range.
 * ISO weeks run Monday–Sunday.
 *
 * @param {string} period - e.g. "2026-W25"
 * @returns {string}        e.g. "15 Jun – 21 Jun 2026"
 */
function weekPeriodToDateRange(period) {
  const [yearStr, weekStr] = period.split('-W');
  const year = parseInt(yearStr, 10);
  const week = parseInt(weekStr, 10);

  // Find Jan 4 of the year (always in week 1) then get its Monday
  const jan4 = new Date(year, 0, 4);
  const jan4DayOfWeek = (jan4.getDay() + 6) % 7; // Mon=0 … Sun=6
  const week1Monday = new Date(jan4.getTime() - jan4DayOfWeek * 86400000);

  // Monday of the requested week
  const monday = new Date(week1Monday.getTime() + (week - 1) * 7 * 86400000);
  // Sunday of the requested week
  const sunday = new Date(monday.getTime() + 6 * 86400000);

  const fmt = (d) => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  return `${fmt(monday)} – ${fmt(sunday)} ${sunday.getFullYear()}`;
}

/**
 * Validates that a string is a valid YYYY-Www period.
 *
 * @param {string} period
 * @returns {boolean}
 */
function isValidPeriod(period) {
  return /^\d{4}-W(0[1-9]|[1-4]\d|5[0-3])$/.test(period);
}

module.exports = {
  getCurrentPeriod: getCurrentWeekPeriod, // Re-exported for compatibility with auth route
  getCurrentWeekPeriod,
  formatWeekPeriod,
  incrementWeekPeriod,
  decrementWeekPeriod,
  periodToLabel,
  weekPeriodToDateRange,
  isValidPeriod,
};
