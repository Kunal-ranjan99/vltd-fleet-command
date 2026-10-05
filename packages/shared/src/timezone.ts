/**
 * Timezone and Expiry Boundary Calculations for Asia/Kolkata (IST = UTC+05:30)
 */

import { ExpiryCategory } from './types';

export const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

/**
 * Returns current timestamp adjusted to Asia/Kolkata.
 */
export function getNowInKolkata(): Date {
  return new Date();
}

/**
 * Classifies a subscription's expiry date into standard operational categories.
 * Boundaries are calculated relative to Asia/Kolkata calendar days.
 * 
 * Rules:
 * - Date-only validity remains active through 23:59:59 IST of that date.
 * - Timestamp-based expiry is EXPIRED once the exact instant has passed.
 * - TODAY: expires between now and end of current IST day.
 * - WITHIN_7_DAYS: expires within next 7 days.
 * - WITHIN_15_DAYS: expires within next 15 days (the reminder window).
 * - ACTIVE_BEYOND: expires after 15 days.
 * - UNKNOWN: validity date is null, undefined, or unparsed.
 */
export function classifyExpiry(validityExpiry: Date | string | null | undefined): ExpiryCategory {
  if (!validityExpiry) {
    return ExpiryCategory.UNKNOWN;
  }

  const expiryDate = new Date(validityExpiry);
  if (isNaN(expiryDate.getTime())) {
    return ExpiryCategory.UNKNOWN;
  }

  const now = new Date();
  if (expiryDate.getTime() < now.getTime()) {
    return ExpiryCategory.EXPIRED;
  }

  // Calculate IST day boundaries
  const nowIstTime = now.getTime() + IST_OFFSET_MS;
  const nowIst = new Date(nowIstTime);
  
  // End of today in IST
  const endOfTodayIst = new Date(Date.UTC(
    nowIst.getUTCFullYear(),
    nowIst.getUTCMonth(),
    nowIst.getUTCDate(),
    23, 59, 59, 999
  )).getTime() - IST_OFFSET_MS;

  if (expiryDate.getTime() <= endOfTodayIst) {
    return ExpiryCategory.TODAY;
  }

  const sevenDaysLimit = endOfTodayIst + (7 * 24 * 60 * 60 * 1000);
  if (expiryDate.getTime() <= sevenDaysLimit) {
    return ExpiryCategory.WITHIN_7_DAYS;
  }

  const fifteenDaysLimit = endOfTodayIst + (15 * 24 * 60 * 60 * 1000);
  if (expiryDate.getTime() <= fifteenDaysLimit) {
    return ExpiryCategory.WITHIN_15_DAYS;
  }

  return ExpiryCategory.ACTIVE_BEYOND;
}

/**
 * Formats a Date in Asia/Kolkata locale string (e.g., "25 Sep 2026, 06:30 PM IST").
 */
export function formatKolkataDateTime(date: Date | string | null | undefined): string {
  if (!date) return '-';
  const d = new Date(date);
  if (isNaN(d.getTime())) return '-';
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  }).format(d) + ' IST';
}
