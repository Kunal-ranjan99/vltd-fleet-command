import { PrismaClient } from '@prisma/client';
import Redis from 'ioredis';

const prisma = new PrismaClient();
const redis = new Redis(process.env.REDIS_URL || 'redis://localhost:6379');

async function sync() {
  console.log('--- Syncing Approved IMEIs to Redis Set vltd:active_imeis ---');
  const approved = await prisma.whitelistRequest.findMany({
    where: { status: 'APPROVED' },
    include: { device: true },
  });

  console.log(`Found ${approved.length} approved devices in PostgreSQL`);
  const pipeline = redis.pipeline();
  pipeline.del('vltd:active_imeis');

  for (const item of approved) {
    pipeline.sadd('vltd:active_imeis', item.device.imei);
  }

  await pipeline.exec();
  const count = await redis.scard('vltd:active_imeis');
  console.log(`Redis Set vltd:active_imeis now contains ${count} active IMEIs`);
  
  // Test membership check for first device
  const sampleImei = approved[0]?.device.imei;
  const isMember = await redis.sismember('vltd:active_imeis', sampleImei);
  console.log(`Verification: SISMEMBER vltd:active_imeis ${sampleImei} => ${isMember === 1 ? 'TRUE (ADMITTED)' : 'FALSE'}`);

  await redis.quit();
  await prisma.$disconnect();
}

sync().catch(console.error);
