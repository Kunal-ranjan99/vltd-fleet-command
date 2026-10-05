import { PrismaClient } from '@prisma/client';
import { TelemetryProcessor } from './processors/telemetry.processor';
import { ExpiryProcessor } from './processors/expiry.processor';

async function bootstrap() {
  console.log('========================================================');
  console.log('       Starting FleetCommand Background Worker Node     ');
  console.log('========================================================');

  const prisma = new PrismaClient();
  const redisUrl = process.env.REDIS_URL || 'redis://localhost:6379';

  // 1. Telemetry Ingestion Worker
  const telemetryProcessor = new TelemetryProcessor(redisUrl, prisma);
  await telemetryProcessor.start();

  // 2. Expiry Classifier Worker
  const expiryProcessor = new ExpiryProcessor(prisma);
  expiryProcessor.start();

  process.on('SIGINT', async () => {
    console.log('Shutting down background workers...');
    telemetryProcessor.stop();
    expiryProcessor.stop();
    await prisma.$disconnect();
    process.exit(0);
  });
}

bootstrap().catch(console.error);
