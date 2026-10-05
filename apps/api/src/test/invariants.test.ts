import * as assert from 'assert';
import { PrismaClient } from '@prisma/client';
import Redis from 'ioredis';
import { isValidImei, calculateImeiCheckDigit, classifyExpiry, ExpiryCategory, generateWhatsAppReminderUrl } from '@vltd/shared';

const prisma = new PrismaClient({
  datasources: {
    db: {
      url: process.env.DATABASE_URL || 'postgresql://postgres:postgrespassword@localhost:5433/vltd_fleet?schema=public',
    },
  },
});

const redis = new Redis(process.env.REDIS_URL || 'redis://localhost:6379');

async function runTests() {
  console.log('===============================================================');
  console.log('       VLTD Platform Critical Business Invariants Suite        ');
  console.log('===============================================================');

  // Test 1: Luhn IMEI
  console.log('Test 1: Validating 15-digit Luhn IMEI & Leading Zero Preservation...');
  {
    const prefix14 = '01234567890123';
    const checkDigit = calculateImeiCheckDigit(prefix14);
    const fullImei = prefix14 + checkDigit;

    assert.strictEqual(fullImei.length, 15);
    assert.strictEqual(fullImei.startsWith('0'), true, 'Leading zero must be preserved');
    assert.strictEqual(isValidImei(fullImei), true);

    // Reject corrupt IMEI
    assert.strictEqual(isValidImei('012345678901239'), false);
    assert.strictEqual(isValidImei('12345'), false);
    console.log('  ✔ Passed: 15-digit Luhn check and zero preservation verified.');
  }

  // Test 2: PostgreSQL Whitelist to Redis Set
  console.log('Test 2: Verifying PostgreSQL Whitelist to Redis Set Projection...');
  {
    const approvedCount = await prisma.whitelistRequest.count({ where: { status: 'APPROVED' } });
    assert.ok(approvedCount > 0, 'Database should contain approved devices from seed');

    const redisCount = await redis.scard('vltd:active_imeis');
    assert.strictEqual(redisCount, approvedCount, 'Redis set vltd:active_imeis must match approved count in PostgreSQL');

    const sampleDevice = await prisma.device.findFirst({
      where: { whitelistRequests: { some: { status: 'APPROVED' } } },
    });
    assert.ok(sampleDevice);

    const isAdmitted = await redis.sismember('vltd:active_imeis', sampleDevice.imei);
    assert.strictEqual(isAdmitted, 1, 'Approved device must be admitted via SISMEMBER');
    console.log(`  ✔ Passed: Exact Redis set match (${redisCount} devices in vltd:active_imeis).`);
  }

  // Test 3: Strict Decoupling
  console.log('Test 3: Asserting Service Payment NEVER Extends Subscription Validity...');
  {
    const device = await prisma.device.findFirst({
      where: { esimProfiles: { some: { isActive: true } } },
      include: { esimProfiles: { include: { subscriptions: true } } },
    });
    assert.ok(device);

    const sub = device.esimProfiles[0]?.subscriptions[0];
    assert.ok(sub);
    const originalExpiry = sub.validityExpiry;

    const serviceCat = await prisma.serviceCategory.findFirst();
    const cust = await prisma.customer.findFirst();

    const booking = await prisma.serviceBooking.create({
      data: {
        serviceCategoryId: serviceCat!.id,
        customerId: cust!.id,
        deviceId: device.id,
        amountPaise: BigInt(50000), // Rs 500
        bookingStatus: 'COMPLETED',
        notes: 'Test sensor calibration booking',
      },
    });
    assert.ok(booking);

    const subAfter = await prisma.subscription.findUnique({ where: { id: sub.id } });
    assert.deepStrictEqual(
      subAfter?.validityExpiry?.getTime(),
      originalExpiry?.getTime(),
      'Service payment must NEVER modify subscription validityExpiry date',
    );
    console.log('  ✔ Passed: Decoupling verified — Service payment recorded without altering eSIM validity.');
  }

  // Test 4: Timezone Expiry
  console.log('Test 4: Verifying Asia/Kolkata Expiry Boundaries...');
  {
    const pastDate = new Date(Date.now() - 3600 * 1000);
    assert.strictEqual(classifyExpiry(pastDate), ExpiryCategory.EXPIRED);

    const tenDays = new Date(Date.now() + 10 * 24 * 3600 * 1000);
    assert.strictEqual(classifyExpiry(tenDays), ExpiryCategory.WITHIN_15_DAYS);

    const fortyFiveDays = new Date(Date.now() + 45 * 24 * 3600 * 1000);
    assert.strictEqual(classifyExpiry(fortyFiveDays), ExpiryCategory.ACTIVE_BEYOND);
    console.log('  ✔ Passed: Accurate boundary cutoffs verified under Asia/Kolkata.');
  }

  // Test 5: WhatsApp URL
  console.log('Test 5: Verifying WhatsApp Click-to-Chat E.164 and URL Sanitization...');
  {
    const reminder = generateWhatsAppReminderUrl({
      customerName: 'SafeXpress Supply Chain',
      phoneNumber: '+91 98100 23456',
      vehicleRegistration: 'DL01AB8821',
      imei: '860240000001017',
      expiryDateStr: '30 Sep 2026',
      renewalAmountInr: 1200,
      companyName: 'FleetCommand India',
      supportPhone: '+91 11 4567 8901',
    });

    assert.strictEqual(reminder.formattedPhone, '919810023456');
    assert.ok(reminder.url.startsWith('https://wa.me/919810023456?text='));
    assert.ok(reminder.message.includes('DL01AB8821'));
    assert.ok(reminder.message.includes('1200'));
    console.log('  ✔ Passed: WhatsApp URL generated with E.164 normalization and template tags.');
  }

  console.log('===============================================================');
  console.log('  ALL 5 CRITICAL BUSINESS INVARIANTS VERIFIED SUCCESSFULLY!   ');
  console.log('===============================================================');

  await redis.quit();
  await prisma.$disconnect();
}

runTests().catch((err) => {
  console.error('Test Suite Failed:', err);
  process.exit(1);
});
