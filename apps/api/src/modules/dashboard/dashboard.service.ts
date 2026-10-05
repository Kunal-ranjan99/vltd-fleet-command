import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { classifyExpiry, ExpiryCategory } from '@vltd/shared';

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async getMetrics(orgId: string) {
    const [
      totalDevices,
      availableDevices,
      installedDevices,
      whitelistedRequests,
      pendingRequests,
      onlinePositions,
      stalePositions,
      offlinePositions,
      neverSeenPositions,
      subscriptions,
      rechargeReceipts,
      serviceReceipts,
      rechargeOrders,
      dueFollowUps,
      openTickets,
    ] = await Promise.all([
      this.prisma.device.count({ where: { isArchived: false } }),
      this.prisma.device.count({ where: { status: 'AVAILABLE', isArchived: false } }),
      this.prisma.device.count({ where: { status: 'INSTALLED', isArchived: false } }),
      this.prisma.whitelistRequest.count({ where: { status: 'APPROVED' } }),
      this.prisma.whitelistRequest.count({ where: { status: 'PENDING_REVIEW' } }),
      this.prisma.latestDevicePosition.count({ where: { connectivityStatus: 'ONLINE' } }),
      this.prisma.latestDevicePosition.count({ where: { connectivityStatus: 'STALE' } }),
      this.prisma.latestDevicePosition.count({ where: { connectivityStatus: 'OFFLINE' } }),
      this.prisma.latestDevicePosition.count({ where: { connectivityStatus: 'NEVER_SEEN' } }),
      this.prisma.subscription.findMany({ select: { validityExpiry: true } }),
      this.prisma.paymentReceipt.aggregate({
        _sum: { amountPaise: true },
        where: { status: 'POSTED', rechargeOrders: { some: {} } },
      }),
      this.prisma.paymentReceipt.aggregate({
        _sum: { amountPaise: true },
        where: { status: 'POSTED', serviceBookings: { some: {} } },
      }),
      this.prisma.rechargeOrder.groupBy({
        by: ['orderStatus'],
        _count: { id: true },
      }),
      this.prisma.crmFollowUp.count({ where: { isCompleted: false } }),
      this.prisma.serviceTicket.count({ where: { status: { in: ['OPEN', 'IN_PROGRESS'] } } }),
    ]);

    // Calculate expiry distribution
    let expiredCount = 0;
    let expiringTodayCount = 0;
    let expiring7DaysCount = 0;
    let expiring15DaysCount = 0;

    for (const s of subscriptions) {
      const cat = classifyExpiry(s.validityExpiry);
      if (cat === ExpiryCategory.EXPIRED) expiredCount++;
      if (cat === ExpiryCategory.TODAY) expiringTodayCount++;
      if (cat === ExpiryCategory.WITHIN_7_DAYS) expiring7DaysCount++;
      if (cat === ExpiryCategory.WITHIN_15_DAYS) expiring15DaysCount++;
    }

    const rechargeMap = rechargeOrders.reduce((acc, curr) => {
      acc[curr.orderStatus] = curr._count.id;
      return acc;
    }, {} as Record<string, number>);

    return {
      inventory: {
        total: totalDevices,
        available: availableDevices,
        installed: installedDevices,
        whitelisted: whitelistedRequests,
        pendingReview: pendingRequests,
      },
      connectivity: {
        online: onlinePositions,
        stale: stalePositions,
        offline: offlinePositions,
        neverSeen: neverSeenPositions,
      },
      expiry: {
        expired: expiredCount,
        expiringToday: expiringTodayCount,
        expiring7Days: expiring7DaysCount,
        expiring15Days: expiring15DaysCount,
        totalRenewalsDue: expiredCount + expiringTodayCount + expiring7DaysCount + expiring15DaysCount,
      },
      financials: {
        rechargeCollectionsInr: Number(rechargeReceipts._sum.amountPaise || 0) / 100,
        serviceCollectionsInr: Number(serviceReceipts._sum.amountPaise || 0) / 100,
        totalCollectionsInr: (Number(rechargeReceipts._sum.amountPaise || 0) + Number(serviceReceipts._sum.amountPaise || 0)) / 100,
      },
      operations: {
        pendingRechargeActivations: rechargeMap['PENDING_PROVIDER'] || 0,
        failedRechargeActivations: rechargeMap['FAILED'] || 0,
        successfulRecharges: rechargeMap['SUCCESSFUL'] || 0,
        dueFollowUps,
        openTickets,
      },
    };
  }
}
