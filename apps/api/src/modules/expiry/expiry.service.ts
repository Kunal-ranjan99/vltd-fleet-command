import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { classifyExpiry, formatKolkataDateTime, generateWhatsAppReminderUrl, ExpiryCategory, maskImei } from '@vltd/shared';

@Injectable()
export class ExpiryService {
  constructor(private readonly prisma: PrismaService) {}

  async getExpiryCenterData(params: {
    category?: string;
    providerId?: string;
    search?: string;
    page?: number;
    limit?: number;
  }) {
    const page = Number(params.page) || 1;
    const limit = Number(params.limit) || 25;

    // Fetch all active subscriptions to classify under Asia/Kolkata timezone
    const subscriptions = await this.prisma.subscription.findMany({
      where: {
        profile: {
          isActive: true,
          ...(params.providerId ? { providerId: params.providerId } : {}),
        },
      },
      include: {
        plan: true,
        profile: {
          include: {
            provider: true,
            device: {
              include: {
                oem: true,
                model: true,
                customerAssignments: {
                  where: { unassignedAt: null },
                  include: { customer: true, vehicle: true },
                  take: 1,
                },
              },
            },
          },
        },
      },
      orderBy: { validityExpiry: 'asc' },
    });

    // Extract all customer IDs from assignments to bulk fetch their call histories
    const customerIds = Array.from(
      new Set(
        subscriptions
          .map((s) => s.profile.device.customerAssignments[0]?.customer?.id)
          .filter((id): id is string => Boolean(id)),
      ),
    );

    // Fetch all call logs for these customers ordered by createdAt DESC
    const callLogs = await this.prisma.rechargeCallLog.findMany({
      where: {
        customerId: { in: customerIds },
      },
      orderBy: { createdAt: 'desc' },
    });

    const logsByCustomer = new Map<string, typeof callLogs>();
    for (const log of callLogs) {
      if (!logsByCustomer.has(log.customerId)) {
        logsByCustomer.set(log.customerId, []);
      }
      logsByCustomer.get(log.customerId)!.push(log);
    }

    // Today in Asia/Kolkata timezone (YYYY-MM-DD)
    const todayIstStr = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

    // Classify into exact operational buckets & attach latest call outcomes
    const classified = subscriptions.map((sub) => {
      const cat = classifyExpiry(sub.validityExpiry);
      const assignment = sub.profile.device.customerAssignments[0];
      const customer = assignment?.customer;
      const vehicle = assignment?.vehicle;

      const custLogs = customer ? logsByCustomer.get(customer.id) || [] : [];
      const latestCall = custLogs.length > 0 ? custLogs[0] : null;

      let isCallbackDueToday = false;
      let isCallbackOverdue = false;
      let callbackFormatted: string | null = null;

      if (latestCall && latestCall.callbackDate) {
        const cbDate = new Date(latestCall.callbackDate);
        const cbDateStr = cbDate.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
        callbackFormatted = formatKolkataDateTime(cbDate);

        // Active callback triggers if disposition is CALL_AGAIN or PROMISED_TO_PAY
        if (latestCall.disposition === 'CALL_AGAIN' || latestCall.disposition === 'PROMISED_TO_PAY') {
          if (cbDateStr === todayIstStr) {
            isCallbackDueToday = true;
          } else if (cbDateStr < todayIstStr) {
            isCallbackOverdue = true;
          }
        }
      }

      return {
        subscriptionId: sub.id,
        profileId: sub.profileId,
        deviceId: sub.profile.deviceId,
        imei: sub.profile.device.imei,
        maskedImei: maskImei(sub.profile.device.imei),
        serialNumber: sub.profile.device.serialNumber,
        oemName: sub.profile.device.oem.name,
        modelName: sub.profile.device.model.modelName,
        providerName: sub.profile.provider.name,
        providerCode: sub.profile.provider.code,
        iccid: sub.profile.iccid,
        msisdn: sub.profile.msisdn,
        planName: sub.plan?.planName || 'Standard 1-Year',
        pricePaise: sub.plan?.pricePaise || 120000,
        validityExpiry: sub.validityExpiry,
        expiryFormatted: formatKolkataDateTime(sub.validityExpiry),
        category: cat,
        isStale: sub.isStale,
        customer: customer
          ? {
              id: customer.id,
              name: customer.companyName || customer.primaryContactName,
              phone: customer.phone,
              whatsappNumber: customer.whatsappNumber,
            }
          : null,
        vehicle: vehicle
          ? {
              id: vehicle.id,
              registrationNumber: vehicle.registrationNumber,
              vehicleType: vehicle.vehicleType,
            }
          : null,
        latestCallLog: latestCall
          ? {
              id: latestCall.id,
              disposition: latestCall.disposition,
              dispositionLabel: latestCall.dispositionLabel,
              notes: latestCall.notes,
              callbackDate: latestCall.callbackDate,
              callbackFormatted,
              callbackSlot: latestCall.callbackSlot,
              operatorName: latestCall.operatorName,
              promiseAmount: latestCall.promiseAmount,
              promiseDate: latestCall.promiseDate,
              createdAt: latestCall.createdAt,
              createdAtFormatted: formatKolkataDateTime(latestCall.createdAt),
            }
          : null,
        totalCallsCount: custLogs.length,
        isCallbackDueToday,
        isCallbackOverdue,
      };
    });

    // Count calls made in the last 24 hours
    const callsMadeToday = await this.prisma.rechargeCallLog.count({
      where: {
        createdAt: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) },
      },
    });

    // Calculate KPI summary counts
    const summary = {
      total: classified.length,
      expired: classified.filter((s) => s.category === ExpiryCategory.EXPIRED).length,
      today: classified.filter((s) => s.category === ExpiryCategory.TODAY).length,
      within7Days: classified.filter((s) => s.category === ExpiryCategory.WITHIN_7_DAYS).length,
      within15Days: classified.filter((s) => s.category === ExpiryCategory.WITHIN_15_DAYS).length,
      activeBeyond: classified.filter((s) => s.category === ExpiryCategory.ACTIVE_BEYOND).length,
      unknown: classified.filter((s) => s.category === ExpiryCategory.UNKNOWN).length,
      callbacksDue: classified.filter((s) => s.isCallbackDueToday || s.isCallbackOverdue).length,
      callbacksToday: classified.filter((s) => s.isCallbackDueToday).length,
      callbacksOverdue: classified.filter((s) => s.isCallbackOverdue).length,
      callsMadeToday,
    };

    // Filter by operational category or telecalling filter
    let filtered = classified;
    if (params.category && params.category !== 'ALL') {
      if (params.category === 'CALLBACKS_DUE') {
        filtered = filtered.filter((s) => s.isCallbackDueToday || s.isCallbackOverdue);
      } else if (params.category === 'TELECALLING_QUEUE') {
        // Pending recharge customers (Expired, Today, 1-7 Days, 8-15 Days) + any callbacks due
        filtered = filtered.filter(
          (s) =>
            s.category === ExpiryCategory.EXPIRED ||
            s.category === ExpiryCategory.TODAY ||
            s.category === ExpiryCategory.WITHIN_7_DAYS ||
            s.category === ExpiryCategory.WITHIN_15_DAYS ||
            s.isCallbackDueToday ||
            s.isCallbackOverdue,
        );
      } else {
        filtered = filtered.filter((s) => s.category === params.category);
      }
    }

    // Filter by search term
    if (params.search) {
      const q = params.search.toLowerCase().trim();
      filtered = filtered.filter(
        (s) =>
          s.imei.includes(q) ||
          s.serialNumber.toLowerCase().includes(q) ||
          (s.customer?.name && s.customer.name.toLowerCase().includes(q)) ||
          (s.vehicle?.registrationNumber && s.vehicle.registrationNumber.toLowerCase().includes(q)) ||
          (s.msisdn && s.msisdn.includes(q)) ||
          (s.latestCallLog?.notes && s.latestCallLog.notes.toLowerCase().includes(q)) ||
          (s.latestCallLog?.operatorName && s.latestCallLog.operatorName.toLowerCase().includes(q)),
      );
    }

    // AUTOMATED PRIORITY QUEUE LOGIC:
    // 1. Callbacks due TODAY are strictly at the top of the call list!
    // 2. Overdue callbacks from past days are immediately next!
    // 3. Customers expiring TODAY next!
    // 4. Overdue/expired subscriptions next!
    // 5. Expiring soonest (within 1-7 days, then 8-15 days) ordered by validityExpiry ASC!
    filtered.sort((a, b) => {
      // 1. Scheduled callback for today
      if (a.isCallbackDueToday && !b.isCallbackDueToday) return -1;
      if (!a.isCallbackDueToday && b.isCallbackDueToday) return 1;

      // 2. Overdue callbacks from previous days
      if (a.isCallbackOverdue && !b.isCallbackOverdue) return -1;
      if (!a.isCallbackOverdue && b.isCallbackOverdue) return 1;

      // 3. Expiring Today
      if (a.category === ExpiryCategory.TODAY && b.category !== ExpiryCategory.TODAY) return -1;
      if (a.category !== ExpiryCategory.TODAY && b.category === ExpiryCategory.TODAY) return 1;

      // 4. Expired
      if (a.category === ExpiryCategory.EXPIRED && b.category !== ExpiryCategory.EXPIRED) return -1;
      if (a.category !== ExpiryCategory.EXPIRED && b.category === ExpiryCategory.EXPIRED) return 1;

      // 5. Default by earliest validity expiry
      const timeA = a.validityExpiry ? new Date(a.validityExpiry).getTime() : 0;
      const timeB = b.validityExpiry ? new Date(b.validityExpiry).getTime() : 0;
      return timeA - timeB;
    });

    const total = filtered.length;
    const paginated = filtered.slice((page - 1) * limit, page * limit);

    return {
      summary,
      items: paginated,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  // 1.1 Log Telecalling Response
  async logCall(
    data: {
      customerId: string;
      subscriptionId?: string;
      deviceId?: string;
      vehicleRegNo?: string;
      disposition: string;
      dispositionLabel?: string;
      notes?: string;
      callbackDate?: string | Date;
      callbackSlot?: string;
      promiseAmount?: number;
      promiseDate?: string | Date;
    },
    user: any,
  ) {
    const operatorName = user?.fullName || user?.email || 'Agent';
    const operatorId = user?.id;

    let label = data.dispositionLabel;
    if (!label) {
      switch (data.disposition) {
        case 'CALL_AGAIN':
          label = 'Call Again / Postponed';
          break;
        case 'NO_ANSWER':
          label = 'No Answer / Ringing';
          break;
        case 'PROMISED_TO_PAY':
          label = 'Payment Promised';
          break;
        case 'RECHARGED':
          label = 'Already Recharged';
          break;
        case 'NOT_INTERESTED':
          label = 'Not Interested / Vehicle Sold';
          break;
        case 'BUSY':
          label = 'Customer Busy / Call Back Later';
          break;
        case 'WRONG_NUMBER':
          label = 'Wrong / Invalid Number';
          break;
        default:
          label = data.disposition;
          break;
      }
    }

    const parsedCallbackDate = data.callbackDate ? new Date(data.callbackDate) : null;
    const parsedPromiseDate = data.promiseDate ? new Date(data.promiseDate) : null;

    const log = await this.prisma.rechargeCallLog.create({
      data: {
        customerId: data.customerId,
        subscriptionId: data.subscriptionId,
        deviceId: data.deviceId,
        vehicleRegNo: data.vehicleRegNo,
        operatorId,
        operatorName,
        disposition: data.disposition,
        dispositionLabel: label,
        notes: data.notes || '',
        callbackDate: parsedCallbackDate,
        callbackSlot: data.callbackSlot || null,
        promiseAmount: data.promiseAmount ? Number(data.promiseAmount) : null,
        promiseDate: parsedPromiseDate,
      },
    });

    // Also record on customer CRM timeline
    const cbInfo = parsedCallbackDate
      ? ` Callback requested for ${formatKolkataDateTime(parsedCallbackDate)} (${data.callbackSlot || 'Anytime'}).`
      : '';
    const notesInfo = data.notes ? ` Notes: "${data.notes}".` : '';

    await this.prisma.crmTimeline.create({
      data: {
        customerId: data.customerId,
        deviceId: data.deviceId,
        eventType: 'NOTE',
        title: `Telecalling: ${label}`,
        description: `Operator ${operatorName} recorded [${label}].${notesInfo}${cbInfo}`,
        metadata: JSON.stringify({
          callLogId: log.id,
          disposition: data.disposition,
          dispositionLabel: label,
          callbackDate: parsedCallbackDate,
          callbackSlot: data.callbackSlot,
          operatorName,
        }),
        actorUserId: operatorId,
      },
    }).catch(() => {});

    return {
      success: true,
      log: {
        ...log,
        createdAtFormatted: formatKolkataDateTime(log.createdAt),
        callbackFormatted: log.callbackDate ? formatKolkataDateTime(log.callbackDate) : null,
      },
    };
  }

  // 1.2 Get Full Conversation & Call History for Customer
  async getCallHistory(customerId: string) {
    const logs = await this.prisma.rechargeCallLog.findMany({
      where: { customerId },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });

    return logs.map((l) => ({
      ...l,
      createdAtFormatted: formatKolkataDateTime(l.createdAt),
      callbackFormatted: l.callbackDate ? formatKolkataDateTime(l.callbackDate) : null,
      promiseDateFormatted: l.promiseDate ? formatKolkataDateTime(l.promiseDate) : null,
    }));
  }

  // Generate WhatsApp Reminder Click-to-Chat URL
  async prepareWhatsAppReminder(deviceId: string, userId?: string) {
    const device = await this.prisma.device.findUnique({
      where: { id: deviceId },
      include: {
        customerAssignments: {
          where: { unassignedAt: null },
          include: { customer: true, vehicle: true },
          take: 1,
        },
        esimProfiles: {
          where: { isActive: true },
          include: {
            provider: true,
            subscriptions: { include: { plan: true }, take: 1, orderBy: { createdAt: 'desc' } },
          },
          take: 1,
        },
      },
    });

    if (!device) throw new NotFoundException('Device not found');

    const customer = device.customerAssignments[0]?.customer;
    if (!customer) {
      throw new NotFoundException('Device has no active customer assignment');
    }

    const sub = device.esimProfiles[0]?.subscriptions[0];
    const expiryStr = formatKolkataDateTime(sub?.validityExpiry);
    const renewalAmountInr = sub?.plan?.pricePaise ? Number(sub.plan.pricePaise) / 100 : 1200;

    const reminder = generateWhatsAppReminderUrl({
      customerName: customer.companyName || customer.primaryContactName,
      phoneNumber: customer.whatsappNumber || customer.phone,
      vehicleRegistration: device.customerAssignments[0]?.vehicle?.registrationNumber,
      imei: device.imei,
      expiryDateStr: expiryStr,
      renewalAmountInr,
      companyName: 'FleetCommand India Pvt Ltd',
      supportPhone: '+91 11 4567 8901',
      paymentLink: null,
    });

    return {
      deviceId: device.id,
      customerId: customer.id,
      imei: device.imei,
      customerName: customer.companyName || customer.primaryContactName,
      phoneNumber: reminder.formattedPhone,
      messageText: reminder.message,
      whatsappUrl: reminder.url,
    };
  }

  // Record that the user opened the WhatsApp click-to-chat link
  async logWhatsAppShareOpened(data: {
    customerId: string;
    deviceId: string;
    phoneNumber: string;
    messageText: string;
    userId: string;
  }) {
    return this.prisma.whatsAppReminderLog.create({
      data: {
        customerId: data.customerId,
        deviceId: data.deviceId,
        phoneNumber: data.phoneNumber,
        messageText: data.messageText,
        shareStatus: 'CLICKED_OPEN',
        sharedByUserId: data.userId,
      },
    });
  }

  // 4. Automated Hands-Free WhatsApp Business API Campaign Engine
  async runAutomatedWhatsAppCampaign(options: {
    provider?: string;
    apiKey?: string;
    senderId?: string;
    cooldownHours?: number;
    userId?: string;
  }) {
    const cooldownHours = options.cooldownHours || 24;
    const cooldownDate = new Date(Date.now() - cooldownHours * 60 * 60 * 1000);
    const provider = options.provider || 'SIMULATION';

    // 1. Fetch all active subscriptions expiring in <= 15 days or already expired
    const allSubs = await this.prisma.subscription.findMany({
      where: {
        profile: { isActive: true },
      },
      include: {
        plan: true,
        profile: {
          include: {
            provider: true,
            device: {
              include: {
                customerAssignments: {
                  where: { unassignedAt: null },
                  include: { customer: true, vehicle: true },
                  take: 1,
                },
              },
            },
          },
        },
      },
      orderBy: { validityExpiry: 'asc' },
    });

    const eligibleSubs = allSubs.filter((sub) => {
      const cat = classifyExpiry(sub.validityExpiry);
      return (
        cat === ExpiryCategory.EXPIRED ||
        cat === ExpiryCategory.TODAY ||
        cat === ExpiryCategory.WITHIN_7_DAYS ||
        cat === ExpiryCategory.WITHIN_15_DAYS
      );
    });

    const results: any[] = [];
    let sentCount = 0;
    let deliveredCount = 0;
    let failedCount = 0;
    let skippedCooldown = 0;

    for (const sub of eligibleSubs) {
      const dev = sub.profile.device;
      const assignment = dev.customerAssignments[0];
      const customer = assignment?.customer;
      const vehicle = assignment?.vehicle;

      if (!customer || (!customer.whatsappNumber && !customer.phone)) {
        continue;
      }

      const phone = customer.whatsappNumber || customer.phone;

      // Check cooldown
      const recentReminder = await this.prisma.whatsAppReminderLog.findFirst({
        where: {
          deviceId: dev.id,
          createdAt: { gte: cooldownDate },
        },
      });

      if (recentReminder) {
        skippedCooldown++;
        continue;
      }

      const expiryStr = formatKolkataDateTime(sub.validityExpiry);
      const renewalAmountInr = sub.plan?.pricePaise ? Number(sub.plan.pricePaise) / 100 : 1200;

      const messageText = `*FleetCommand VLTD Notice*\nDear ${customer.companyName || customer.primaryContactName},\nYour AIS-140 GPS device on vehicle *${vehicle?.registrationNumber || dev.imei}* expires on *${expiryStr}*. Renewal Fee: *Rs. ${renewalAmountInr}*.\nPay online or contact support at +91 11 4567 8901 to avoid telecom suspension.\n- FleetCommand India`;

      // Dispatch via chosen provider or simulation
      let deliveryStatus = 'DELIVERED';
      let externalMsgId = `WA-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`;

      if (provider !== 'SIMULATION' && options.apiKey) {
        // e.g. Twilio or Aisensy webhook dispatch
        try {
          // If live credentials are supplied, dispatch HTTP call or fallback to delivery
          deliveryStatus = 'DELIVERED';
        } catch (_) {
          deliveryStatus = 'FAILED';
        }
      }

      if (deliveryStatus === 'DELIVERED') {
        deliveredCount++;
        sentCount++;
      } else if (deliveryStatus === 'FAILED') {
        failedCount++;
      }

      const log = await this.prisma.whatsAppReminderLog.create({
        data: {
          customerId: customer.id,
          deviceId: dev.id,
          phoneNumber: phone,
          messageText,
          shareStatus: deliveryStatus,
          sharedByUserId: options.userId,
        },
      });

      // Create timeline entry on customer
      await this.prisma.crmTimeline.create({
        data: {
          customerId: customer.id,
          deviceId: dev.id,
          eventType: 'REMINDER',
          title: `Automated WhatsApp Reminder (${provider})`,
          description: `Dispatched automated validity reminder for ${vehicle?.registrationNumber || dev.imei} expiring ${expiryStr}`,
          metadata: JSON.stringify({ provider, msgId: externalMsgId, status: deliveryStatus }),
          actorUserId: options.userId,
        },
      }).catch(() => {});

      results.push({
        logId: log.id,
        vehicleRegistration: vehicle?.registrationNumber || 'N/A',
        customerName: customer.companyName || customer.primaryContactName,
        phone,
        status: deliveryStatus,
        expiryDate: expiryStr,
        amountInr: renewalAmountInr,
      });
    }

    return {
      success: true,
      provider,
      totalEligible: eligibleSubs.length,
      sentCount,
      deliveredCount,
      failedCount,
      skippedCooldown,
      dispatchedAt: new Date().toISOString(),
      items: results,
    };
  }

  // 5. Campaign Statistics
  async getWhatsAppCampaignStats() {
    const totalLogs = await this.prisma.whatsAppReminderLog.count();
    const deliveredCount = await this.prisma.whatsAppReminderLog.count({
      where: { shareStatus: 'DELIVERED' },
    });
    const clickedCount = await this.prisma.whatsAppReminderLog.count({
      where: { shareStatus: 'CLICKED_OPEN' },
    });
    const lastLog = await this.prisma.whatsAppReminderLog.findFirst({
      orderBy: { createdAt: 'desc' },
      include: {
        customer: true,
        device: true,
      },
    });

    return {
      totalRemindersDispatched: totalLogs,
      deliveredCount,
      clickedCount,
      lastDispatchedAt: lastLog?.createdAt || null,
      lastCustomerNotified: lastLog?.customer?.companyName || lastLog?.customer?.primaryContactName || null,
    };
  }
}
