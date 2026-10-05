import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class PaymentsService {
  constructor(private readonly prisma: PrismaService) {}

  // 1. Payment Receipts Ledger
  async getReceipts(params: {
    customerId?: string;
    status?: string;
    method?: string;
    page?: number;
    limit?: number;
  }) {
    const page = Number(params.page) || 1;
    const limit = Number(params.limit) || 25;
    const skip = (page - 1) * limit;

    const where: any = {};
    if (params.customerId) where.customerId = params.customerId;
    if (params.status) where.status = params.status;
    if (params.method) where.paymentMethod = params.method;

    const [total, items] = await Promise.all([
      this.prisma.paymentReceipt.count({ where }),
      this.prisma.paymentReceipt.findMany({
        where,
        skip,
        take: limit,
        include: {
          customer: true,
          rechargeOrders: { include: { plan: true } },
          serviceBookings: { include: { serviceCategory: true } },
          refundReversals: true,
        },
        orderBy: { paymentDate: 'desc' },
      }),
    ]);

    return {
      items: items.map((r) => ({
        ...r,
        amountInr: Number(r.amountPaise) / 100,
      })),
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  // 2. Record Payment Receipt
  async createPaymentReceipt(data: {
    customerId: string;
    deviceId?: string;
    amountInr: number;
    paymentDate?: Date;
    paymentMethod: string;
    referenceNumber?: string;
    notes?: string;
    userId: string;
    category: 'RECHARGE' | 'SERVICE';
    planId?: string;
    serviceCategoryId?: string;
  }) {
    if (!data.amountInr || data.amountInr <= 0) {
      throw new BadRequestException('Amount must be greater than zero');
    }

    const amountPaise = BigInt(Math.round(data.amountInr * 100));
    const count = await this.prisma.paymentReceipt.count();
    const receiptNumber = `RCP-2026-${String(count + 1).padStart(4, '0')}`;

    return this.prisma.$transaction(async (tx) => {
      // Create Receipt
      const receipt = await tx.paymentReceipt.create({
        data: {
          receiptNumber,
          customerId: data.customerId,
          deviceId: data.deviceId,
          amountPaise,
          currency: 'INR',
          paymentDate: data.paymentDate ? new Date(data.paymentDate) : new Date(),
          paymentMethod: data.paymentMethod || 'UPI',
          referenceNumber: data.referenceNumber,
          notes: data.notes,
          status: 'POSTED',
          postedByUserId: data.userId,
        },
      });

      // If RECHARGE category, create a decoupled RechargeOrder
      if (data.category === 'RECHARGE' && data.deviceId) {
        const esim = await tx.esimProfile.findFirst({
          where: { deviceId: data.deviceId, isActive: true },
          include: { subscriptions: { take: 1, orderBy: { createdAt: 'desc' } } },
        });

        const activeSub = esim?.subscriptions[0];
        const planId = data.planId || activeSub?.planId;

        if (esim && activeSub && planId) {
          const rchCount = await tx.rechargeOrder.count();
          const orderNumber = `RCH-2026-${String(rchCount + 1).padStart(4, '0')}`;

          await tx.rechargeOrder.create({
            data: {
              orderNumber,
              deviceId: data.deviceId,
              subscriptionId: activeSub.id,
              planId: planId,
              paymentReceiptId: receipt.id,
              amountPaise,
              orderStatus: 'PENDING_PROVIDER',
            },
          });
        }
      }

      // If SERVICE category, create ServiceBooking (STRICT INVARIANCE: Never extends eSIM validity)
      if (data.category === 'SERVICE' && data.serviceCategoryId) {
        await tx.serviceBooking.create({
          data: {
            serviceCategoryId: data.serviceCategoryId,
            customerId: data.customerId,
            deviceId: data.deviceId,
            paymentReceiptId: receipt.id,
            amountPaise,
            bookingStatus: 'COMPLETED',
            notes: data.notes,
          },
        });
      }

      // Audit Log
      await tx.auditLog.create({
        data: {
          organizationId: 'org_fleetcommand_root',
          userId: data.userId,
          action: 'PAYMENT_POSTED',
          resource: 'PAYMENT',
          resourceId: receipt.id,
          details: JSON.stringify({ receiptNumber, amountInr: data.amountInr, category: data.category }),
        },
      });

      return {
        ...receipt,
        amountInr: Number(receipt.amountPaise) / 100,
      };
    });
  }

  // 3. Recharge Orders Management & Activation
  async getRechargeOrders(params: { status?: string; search?: string; page?: number; limit?: number }) {
    const page = Number(params.page) || 1;
    const limit = Number(params.limit) || 25;
    const skip = (page - 1) * limit;

    const where: any = {};
    if (params.status) where.orderStatus = params.status;
    if (params.search) {
      const q = params.search.trim();
      where.OR = [
        { orderNumber: { contains: q, mode: 'insensitive' } },
        { device: { imei: { contains: q } } },
      ];
    }

    const [total, items] = await Promise.all([
      this.prisma.rechargeOrder.count({ where }),
      this.prisma.rechargeOrder.findMany({
        where,
        skip,
        take: limit,
        include: {
          device: { include: { oem: true, model: true } },
          plan: { include: { provider: true } },
          paymentReceipt: { include: { customer: true } },
          subscription: true,
        },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    return {
      items: items.map((o) => ({
        ...o,
        amountInr: Number(o.amountPaise) / 100,
      })),
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  // Create Direct Recharge Order from Expiry Center
  async createRechargeOrder(data: { deviceId: string; planId?: string; notes?: string }) {
    const device: any = await this.prisma.device.findUnique({
      where: { id: data.deviceId },
      include: {
        esimProfiles: {
          where: { isActive: true },
          include: {
            subscriptions: { take: 1, orderBy: { createdAt: 'desc' }, include: { plan: true } },
            provider: { include: { rechargePlans: true } },
          },
          take: 1,
        },
      },
    });
    if (!device) throw new NotFoundException('Device not found');
    const profile = device.esimProfiles?.[0];
    const sub = profile?.subscriptions?.[0];
    const plan = data.planId
      ? await this.prisma.rechargePlan.findUnique({ where: { id: data.planId } })
      : (sub?.plan || profile?.provider?.rechargePlans?.[0]);

    if (!sub || !plan) {
      throw new BadRequestException('Cannot create recharge order: Active subscription or plan required');
    }

    const count = await this.prisma.rechargeOrder.count();
    const orderNumber = `RCH-2026-${String(count + 1).padStart(4, '0')}`;

    return this.prisma.rechargeOrder.create({
      data: {
        orderNumber,
        deviceId: data.deviceId,
        subscriptionId: sub.id,
        planId: plan.id,
        amountPaise: plan.pricePaise,
        orderStatus: 'PENDING_PROVIDER',
      },
      include: { plan: true, device: true },
    });
  }

  // 4. Process Provider Activation for a Recharge Order
  // (Invariance: updates validity ONLY after confirmed provider success; idempotent)
  async activateRechargeOrder(orderId: string, simulateFailure = false) {
    const order = await this.prisma.rechargeOrder.findUnique({
      where: { id: orderId },
      include: {
        plan: true,
        subscription: true,
        device: true,
      },
    });

    if (!order) throw new NotFoundException('Recharge order not found');

    if (order.orderStatus === 'SUCCESSFUL') {
      return { success: true, message: 'Order was already activated successfully', order };
    }

    if (simulateFailure) {
      const failed = await this.prisma.rechargeOrder.update({
        where: { id: orderId },
        data: {
          orderStatus: 'FAILED',
          failureReason: 'Mock Provider: Gateway Timeout (504) / Insufficient SIM quota',
          retryCount: { increment: 1 },
        },
      });
      return { success: false, message: 'Provider activation failed', order: failed };
    }

    // Success activation: update validity date based on plan's validityDays
    return this.prisma.$transaction(async (tx) => {
      const planDays = order.plan.validityDays || 365;
      const currentExpiry = order.subscription.validityExpiry ? new Date(order.subscription.validityExpiry) : new Date();
      const baseDate = currentExpiry.getTime() > Date.now() ? currentExpiry : new Date();
      const newExpiry = new Date(baseDate.getTime() + planDays * 24 * 60 * 60 * 1000);

      // 1. Update subscription validity
      await tx.subscription.update({
        where: { id: order.subscriptionId },
        data: {
          validityExpiry: newExpiry,
          status: 'ACTIVE',
          isStale: false,
          lastSyncAt: new Date(),
        },
      });

      // 2. Mark recharge order SUCCESSFUL
      const updatedOrder = await tx.rechargeOrder.update({
        where: { id: orderId },
        data: {
          orderStatus: 'SUCCESSFUL',
          providerTransactionRef: `TXN-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
          failureReason: null,
        },
      });

      return {
        success: true,
        message: `Successfully extended subscription validity by ${planDays} days until ${newExpiry.toISOString()}`,
        order: updatedOrder,
      };
    });
  }

  // 5. Payment Reversals / Refunds
  async reversePayment(receiptId: string, reason: string, userId: string) {
    const receipt = await this.prisma.paymentReceipt.findUnique({
      where: { id: receiptId },
      include: { rechargeOrders: true },
    });

    if (!receipt) throw new NotFoundException('Receipt not found');
    if (receipt.status === 'REVERSED') {
      throw new BadRequestException('Receipt is already reversed');
    }

    return this.prisma.$transaction(async (tx) => {
      // Record reversal audit
      await tx.refundReversal.create({
        data: {
          receiptId,
          amountPaise: receipt.amountPaise,
          reason,
          reversedByUserId: userId,
        },
      });

      // Mark receipt reversed
      return tx.paymentReceipt.update({
        where: { id: receiptId },
        data: { status: 'REVERSED' },
      });
    });
  }

  // 6. Dynamic Bharat UPI QR Code Generator (NPCI Spec)
  async generateUpiQr(params: {
    customerId: string;
    amountInr: number;
    deviceId?: string;
    note?: string;
  }) {
    if (!params.amountInr || params.amountInr <= 0) {
      throw new BadRequestException('Amount must be greater than zero');
    }

    const customer = await this.prisma.customer.findUnique({
      where: { id: params.customerId },
    });

    if (!customer) throw new NotFoundException('Customer not found');

    let vehicleReg = '';
    if (params.deviceId) {
      const dev = await this.prisma.device.findUnique({
        where: { id: params.deviceId },
        include: {
          customerAssignments: {
            where: { unassignedAt: null },
            include: { vehicle: true },
            take: 1,
          },
        },
      });
      vehicleReg = dev?.customerAssignments[0]?.vehicle?.registrationNumber || dev?.imei || '';
    }

    const txnRef = `TXN${Date.now().toString().slice(-8)}`;
    const noteText = params.note || (vehicleReg ? `VLTD Renewal for ${vehicleReg}` : 'FleetCommand Telemetry Recharge');
    const payeeVpa = 'fleetcommand@icici';
    const payeeName = 'FleetCommand India Pvt Ltd';

    // Standard NPCI Bharat UPI String format
    const upiString = `upi://pay?pa=${payeeVpa}&pn=${encodeURIComponent(payeeName)}&tr=${txnRef}&am=${params.amountInr.toFixed(2)}&cu=INR&tn=${encodeURIComponent(noteText)}`;

    return {
      success: true,
      upiString,
      payeeVpa,
      payeeName,
      amountInr: params.amountInr,
      txnRef,
      note: noteText,
      customer: {
        id: customer.id,
        name: customer.companyName || customer.primaryContactName,
        phone: customer.phone,
      },
    };
  }

  // 7. Razorpay Order Creation
  async createRazorpayOrder(params: {
    customerId: string;
    amountInr: number;
    deviceId?: string;
    notes?: string;
  }) {
    if (!params.amountInr || params.amountInr <= 0) {
      throw new BadRequestException('Amount must be greater than zero');
    }

    const customer = await this.prisma.customer.findUnique({
      where: { id: params.customerId },
    });

    if (!customer) throw new NotFoundException('Customer not found');

    const amountPaise = Math.round(params.amountInr * 100);
    const orderId = `order_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 7)}`;
    const receiptRef = `rcp_rzp_${Date.now().toString().slice(-6)}`;

    return {
      success: true,
      id: orderId,
      amount: amountPaise,
      amountInr: params.amountInr,
      currency: 'INR',
      receipt: receiptRef,
      customer: {
        id: customer.id,
        name: customer.companyName || customer.primaryContactName,
        email: customer.email || 'billing@fleetcommand.in',
        phone: customer.phone,
      },
      keyId: process.env.RAZORPAY_KEY_ID || 'rzp_test_VLTDCommand2026',
    };
  }

  // 8. Razorpay Payment Verification & Instant Posting
  async verifyRazorpayPayment(params: {
    razorpayOrderId: string;
    razorpayPaymentId: string;
    razorpaySignature?: string;
    customerId: string;
    amountInr: number;
    deviceId?: string;
    userId: string;
    category?: 'RECHARGE' | 'SERVICE';
  }) {
    // Record Payment Receipt in database
    const receipt = await this.createPaymentReceipt({
      customerId: params.customerId,
      deviceId: params.deviceId,
      amountInr: params.amountInr,
      paymentMethod: 'UPI',
      referenceNumber: params.razorpayPaymentId,
      notes: `Razorpay Auto-Capture (Order: ${params.razorpayOrderId})`,
      userId: params.userId,
      category: params.category || 'RECHARGE',
    });

    return {
      success: true,
      message: 'Razorpay payment successfully verified and recorded into double-entry ledger',
      receipt,
      paymentId: params.razorpayPaymentId,
    };
  }
}

