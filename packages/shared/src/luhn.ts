/**
 * IMEI validation and Luhn algorithm utilities.
 * IMEIs are 15-digit numeric strings. Leading zeros MUST be preserved.
 */

/**
 * Validates that an IMEI is exactly 15 digits and passes the Luhn checksum (mod 10).
 */
export function isValidImei(imei: string): boolean {
  if (typeof imei !== 'string') return false;
  const trimmed = imei.trim();
  if (!/^\d{15}$/.test(trimmed)) return false;

  let sum = 0;
  for (let i = 0; i < 15; i++) {
    let digit = parseInt(trimmed.charAt(i), 10);
    // Double every second digit starting from index 1 (0-indexed: 1, 3, 5, 7, 9, 11, 13)
    if (i % 2 === 1) {
      digit *= 2;
      if (digit > 9) {
        digit -= 9;
      }
    }
    sum += digit;
  }

  return sum % 10 === 0;
}

/**
 * Computes the Luhn check digit for a 14-digit IMEI prefix.
 */
export function calculateImeiCheckDigit(first14: string): string {
  if (!/^\d{14}$/.test(first14)) {
    throw new Error('Prefix must be exactly 14 digits');
  }

  let sum = 0;
  for (let i = 0; i < 14; i++) {
    let digit = parseInt(first14.charAt(i), 10);
    if (i % 2 === 1) {
      digit *= 2;
      if (digit > 9) {
        digit -= 9;
      }
    }
    sum += digit;
  }

  const remainder = sum % 10;
  const checkDigit = remainder === 0 ? 0 : 10 - remainder;
  return checkDigit.toString();
}

/**
 * Formats/normalizes an IMEI string, ensuring leading zeros are preserved.
 */
export function sanitizeImei(imei: string): string {
  return imei.trim();
}
