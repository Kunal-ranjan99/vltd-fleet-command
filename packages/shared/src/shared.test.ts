import assert from 'node:assert';
import test from 'node:test';
import { isValidImei, calculateImeiCheckDigit, sanitizeImei } from './luhn';
import { classifyExpiry, formatKolkataDateTime } from './timezone';
import { ExpiryCategory } from './types';
import { normalizeWhatsAppNumber, maskImei, generateWhatsAppReminderUrl } from './whatsapp';

test('Luhn IMEI validation and check digit calculation', () => {
  // Valid IMEI examples
  const validImei = '860123456789012'; // Check calculation
  const prefix14 = '86012345678901';
  const checkDigit = calculateImeiCheckDigit(prefix14);
  const fullImei = prefix14 + checkDigit;
  assert.strictEqual(isValidImei(fullImei), true);

  // Preserve leading zeros
  const zeroPrefix = '01234567890123';
  const zeroCheckDigit = calculateImeiCheckDigit(zeroPrefix);
  const zeroImei = zeroPrefix + zeroCheckDigit;
  assert.strictEqual(zeroImei.startsWith('0'), true);
  assert.strictEqual(isValidImei(zeroImei), true);

  // Reject non-15 digits
  assert.strictEqual(isValidImei('12345'), false);
  assert.strictEqual(isValidImei('86012345678901a'), false);

  // Reject invalid check digit
  const badImei = prefix14 + ((parseInt(checkDigit, 10) + 1) % 10).toString();
  assert.strictEqual(isValidImei(badImei), false);
});

test('Timezone and expiry classification', () => {
  // Past date is EXPIRED
  const pastDate = new Date(Date.now() - 24 * 60 * 60 * 1000);
  assert.strictEqual(classifyExpiry(pastDate), ExpiryCategory.EXPIRED);

  // Null date is UNKNOWN
  assert.strictEqual(classifyExpiry(null), ExpiryCategory.UNKNOWN);
  assert.strictEqual(classifyExpiry(undefined), ExpiryCategory.UNKNOWN);

  // Date 3 days in future should be WITHIN_7_DAYS
  const in3Days = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);
  assert.strictEqual(classifyExpiry(in3Days), ExpiryCategory.WITHIN_7_DAYS);

  // Date 10 days in future should be WITHIN_15_DAYS
  const in10Days = new Date(Date.now() + 10 * 24 * 60 * 60 * 1000);
  assert.strictEqual(classifyExpiry(in10Days), ExpiryCategory.WITHIN_15_DAYS);

  // Date 40 days in future should be ACTIVE_BEYOND
  const in40Days = new Date(Date.now() + 40 * 24 * 60 * 60 * 1000);
  assert.strictEqual(classifyExpiry(in40Days), ExpiryCategory.ACTIVE_BEYOND);
});

test('WhatsApp reminder generator', () => {
  const normalized = normalizeWhatsAppNumber('+91 98765-43210');
  assert.strictEqual(normalized, '919876543210');

  const normalized10 = normalizeWhatsAppNumber('9876543210');
  assert.strictEqual(normalized10, '919876543210');

  const masked = maskImei('860123456789012');
  assert.strictEqual(masked, '860123******012');

  const result = generateWhatsAppReminderUrl({
    customerName: 'Rajesh Logistics',
    phoneNumber: '9876543210',
    vehicleRegistration: 'MH12AB1234',
    imei: '860123456789012',
    expiryDateStr: '30 Sep 2026',
    renewalAmountInr: 1200,
    companyName: 'FleetCommand India',
    supportPhone: '+91 80000 12345'
  });

  assert.strictEqual(result.formattedPhone, '919876543210');
  assert.ok(result.url.startsWith('https://wa.me/919876543210?text='));
  assert.ok(result.message.includes('Rajesh Logistics'));
  assert.ok(result.message.includes('MH12AB1234'));
  assert.ok(result.message.includes('1200'));
});
