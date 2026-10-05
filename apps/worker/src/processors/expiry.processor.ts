import { PrismaClient } from '@prisma/client';
import { classifyExpiry, ExpiryCategory } from '@vltd/shared';

export class ExpiryProcessor {
  private prisma: PrismaClient;
  private intervalId: NodeJS.Timeout | null = null;

  constructor(prisma: PrismaClient) {
    this.prisma = prisma;
  }

  start() {
    console.log('[Worker: Expiry Processor] Starting scheduled subscription classifier job...');
    // Run immediately on boot, then every hour
    this.classifyAll().catch(console.error);
    this.intervalId = setInterval(() => {
      this.classifyAll().catch(console.error);
    }, 60 * 60 * 1000);
  }

  async classifyAll() {
    const subscriptions = await this.prisma.subscription.findMany({
      where: { validityExpiry: { not: null } },
    });

    let updatedCount = 0;
    for (const sub of subscriptions) {
      const category = classifyExpiry(sub.validityExpiry);
      let newStatus = sub.status;

      if (category === ExpiryCategory.EXPIRED) {
        newStatus = 'EXPIRED';
      } else if (
        category === ExpiryCategory.TODAY ||
        category === ExpiryCategory.WITHIN_7_DAYS ||
        category === ExpiryCategory.WITHIN_15_DAYS
      ) {
        newStatus = 'EXPIRING_SOON';
      } else if (category === ExpiryCategory.ACTIVE_BEYOND) {
        newStatus = 'ACTIVE';
      }

      if (newStatus !== sub.status) {
        await this.prisma.subscription.update({
          where: { id: sub.id },
          data: { status: newStatus },
        });
        updatedCount++;
      }
    }

    if (updatedCount > 0) {
      console.log(`[Worker: Expiry Processor] Updated status for ${updatedCount} subscriptions.`);
    }
  }

  stop() {
    if (this.intervalId) clearInterval(this.intervalId);
  }
}
