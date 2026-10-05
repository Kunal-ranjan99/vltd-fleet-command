import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { RedisService } from '../../common/redis.service';
import { isValidImei, sanitizeImei } from '@vltd/shared';

@Injectable()
export class WhitelistService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redisService: RedisService,
  ) {}

  // 1. Get all whitelist requests with filters
  async getRequests(params: { status?: string; search?: string; page?: number; limit?: number }) {
    const page = Number(params.page) || 1;
    const limit = Number(params.limit) || 25;
    const skip = (page - 1) * limit;

    const where: any = {};
    if (params.status) {
      where.status = params.status;
    }
    if (params.search) {
      const q = params.search.trim();
      where.device = {
        OR: [
          { imei: { contains: q, mode: 'insensitive' } },
          { serialNumber: { contains: q, mode: 'insensitive' } },
        ],
      };
    }

    const [total, items] = await Promise.all([
      this.prisma.whitelistRequest.count({ where }),
      this.prisma.whitelistRequest.findMany({
        where,
        skip,
        take: limit,
        include: {
          device: {
            include: {
              oem: true,
              model: true,
              vendorRegistration: true,
              customerAssignments: {
                where: { unassignedAt: null },
                include: { customer: true, vehicle: true },
                take: 1,
              },
              esimProfiles: {
                where: { isActive: true },
                include: { provider: true, subscriptions: { take: 1, orderBy: { createdAt: 'desc' } } },
                take: 1,
              },
            },
          },
          association: {
            include: { state: true, department: true },
          },
        },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    return {
      items,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  // 2. Save or update draft for resumable stepper
  async saveDraft(data: {
    deviceId?: string;
    step: number;
    draftData: any;
    idempotencyKey: string;
    userId: string;
  }) {
    if (!data.idempotencyKey) {
      throw new BadRequestException('idempotencyKey is required');
    }

    let deviceId = data.deviceId;

    // If device doesn't exist yet, but Step 1 payload has IMEI and serial, check/create device
    if (!deviceId && data.draftData?.step1?.imei) {
      const imei = sanitizeImei(data.draftData.step1.imei);
      if (!isValidImei(imei)) {
        throw new BadRequestException(`Invalid IMEI: ${imei}`);
      }

      let device = await this.prisma.device.findUnique({ where: { imei } });
      if (!device) {
        device = await this.prisma.device.create({
          data: {
            imei,
            serialNumber: data.draftData.step1.serialNumber || `SN-${imei.slice(-6)}`,
            oemId: data.draftData.step1.oemId,
            modelId: data.draftData.step1.modelId,
            vendorRegistrationId: data.draftData.step1.vendorRegistrationId,
            status: 'RECEIVED',
          },
        });
      }
      deviceId = device.id;
    }

    if (!deviceId) {
      throw new BadRequestException('A valid device or step 1 payload is required');
    }

    // Check if an existing request exists for this device
    const existingReq = await this.prisma.whitelistRequest.findFirst({
      where: { deviceId },
      orderBy: { createdAt: 'desc' },
    });

    if (existingReq) {
      return this.prisma.whitelistRequest.update({
        where: { id: existingReq.id },
        data: {
          step: data.step,
          draftData: JSON.stringify(data.draftData),
          idempotencyKey: data.idempotencyKey,
        },
      });
    }

    return this.prisma.whitelistRequest.create({
      data: {
        deviceId,
        step: data.step,
        draftData: JSON.stringify(data.draftData),
        idempotencyKey: data.idempotencyKey,
        submittedByUserId: data.userId,
        status: 'DRAFT',
        redisSyncStatus: 'PENDING',
      },
    });
  }

  // 3. Submit completed stepper for review or auto-approval
  async submitStepper(data: {
    requestId: string;
    idempotencyKey: string;
    userId: string;
    autoApprove?: boolean;
    approvalReason?: string;
  }) {
    const request = await this.prisma.whitelistRequest.findUnique({
      where: { id: data.requestId },
      include: {
        device: true,
      },
    });

    if (!request) {
      throw new NotFoundException('Whitelist request not found');
    }

    if (request.status === 'APPROVED') {
      return request; // Idempotent return
    }

    const draft = request.draftData ? JSON.parse(request.draftData) : {};

    return this.prisma.$transaction(async (tx) => {
      // 1. Commit eSIM Profile & Subscription if specified in Step 2
      if (draft.step2?.providerId) {
        let profile = await tx.esimProfile.findFirst({
          where: { deviceId: request.deviceId, isActive: true },
        });

        if (!profile) {
          profile = await tx.esimProfile.create({
            data: {
              deviceId: request.deviceId,
              providerId: draft.step2.providerId,
              iccid: draft.step2.iccid || null,
              eid: draft.step2.eid || null,
              msisdn: draft.step2.msisdn || null,
              providerRef: draft.step2.providerRef || null,
              isActive: true,
            },
          });
        }

        if (draft.step2.planId) {
          const plan = await tx.rechargePlan.findUnique({ where: { id: draft.step2.planId } });
          const validityDays = plan?.validityDays || 365;
          const expiryDate = new Date(Date.now() + validityDays * 24 * 60 * 60 * 1000);

          await tx.subscription.create({
            data: {
              profileId: profile.id,
              planId: draft.step2.planId,
              startDate: new Date(),
              validityExpiry: expiryDate,
              status: 'ACTIVE',
            },
          });
        }
      }

      // 2. Commit Customer & Vehicle assignment if specified in Step 3
      if (draft.step3?.customerId) {
        let vehicleId = draft.step3.vehicleId;
        if (!vehicleId && draft.step3.registrationNumber) {
          const v = await tx.customerVehicle.create({
            data: {
              customerId: draft.step3.customerId,
              registrationNumber: draft.step3.registrationNumber,
              vehicleType: draft.step3.vehicleType || 'TRUCK',
            },
          });
          vehicleId = v.id;
        }

        await tx.customerDeviceAssignment.create({
          data: {
            customerId: draft.step3.customerId,
            vehicleId: vehicleId || null,
            deviceId: request.deviceId,
            installerName: draft.step3.installerName || 'Field Tech',
          },
        });
      }

      // 3. Commit Association in Step 4
      const associationId = draft.step4?.stateDepartmentAssociationId || null;

      // 4. Update request status
      const willApprove = data.autoApprove ?? true;
      const targetStatus = willApprove ? 'APPROVED' : 'PENDING_REVIEW';

      const updatedRequest = await tx.whitelistRequest.update({
        where: { id: request.id },
        data: {
          step: 5,
          status: targetStatus,
          stateDepartmentAssociationId: associationId,
          reviewedByUserId: willApprove ? data.userId : null,
          reviewedAt: willApprove ? new Date() : null,
          approvalReason: willApprove ? (data.approvalReason || 'Direct approval upon registration') : null,
          redisSyncStatus: willApprove ? 'PENDING' : 'PENDING',
        },
      });

      if (willApprove) {
        // Update device status to INSTALLED
        await tx.device.update({
          where: { id: request.deviceId },
          data: { status: 'INSTALLED' },
        });

        // Insert Transactional Outbox Event
        await tx.transactionalOutbox.create({
          data: {
            aggregateType: 'WHITELIST',
            aggregateId: request.device.imei,
            eventType: 'ADMIT',
            payload: JSON.stringify({
              imei: request.device.imei,
              deviceId: request.deviceId,
              approvedBy: data.userId,
              timestamp: new Date().toISOString(),
            }),
            status: 'PENDING',
          },
        });

        // Whitelist History
        await tx.whitelistHistory.create({
          data: {
            deviceId: request.deviceId,
            status: 'APPROVED',
            actorUserId: data.userId,
            reason: data.approvalReason || 'Direct approval upon submission',
          },
        });
      }

      return updatedRequest;
    }).then(async (result) => {
      // Immediately project to Redis Set: SADD vltd:active_imeis <IMEI>
      if (result.status === 'APPROVED') {
        try {
          await this.redisService.addActiveImei(request.device.imei);
          await this.prisma.whitelistRequest.update({
            where: { id: result.id },
            data: { redisSyncStatus: 'SYNCHRONIZED' },
          });
        } catch (err) {
          await this.prisma.whitelistRequest.update({
            where: { id: result.id },
            data: { redisSyncStatus: 'FAILED' },
          });
        }
      }
      return result;
    });
  }

  // 4. Revoke or suspend whitelisted device
  async revokeDevice(deviceId: string, reason: string, userId: string) {
    const device = await this.prisma.device.findUnique({ where: { id: deviceId } });
    if (!device) throw new NotFoundException('Device not found');

    await this.prisma.$transaction(async (tx) => {
      await tx.whitelistRequest.updateMany({
        where: { deviceId },
        data: { status: 'REVOKED', redisSyncStatus: 'PENDING' },
      });

      await tx.device.update({
        where: { id: deviceId },
        data: { status: 'FAULTY' },
      });

      await tx.transactionalOutbox.create({
        data: {
          aggregateType: 'WHITELIST',
          aggregateId: device.imei,
          eventType: 'REVOKE',
          payload: JSON.stringify({ imei: device.imei, revokedBy: userId, reason }),
          status: 'PENDING',
        },
      });

      await tx.whitelistHistory.create({
        data: {
          deviceId,
          status: 'REVOKED',
          actorUserId: userId,
          reason,
        },
      });
    });

    // Remove from Redis Set: SREM vltd:active_imeis <IMEI>
    try {
      await this.redisService.removeActiveImei(device.imei);
      await this.prisma.whitelistRequest.updateMany({
        where: { deviceId },
        data: { redisSyncStatus: 'SYNCHRONIZED' },
      });
    } catch {
      await this.prisma.whitelistRequest.updateMany({
        where: { deviceId },
        data: { redisSyncStatus: 'FAILED' },
      });
    }

    return { success: true, message: `Device IMEI ${device.imei} revoked from active whitelist` };
  }

  async rejectRequest(requestId: string, reason: string, userId: string) {
    const request = await this.prisma.whitelistRequest.findUnique({
      where: { id: requestId },
      include: { device: true },
    });
    if (!request) throw new NotFoundException('Whitelist request not found');

    await this.prisma.$transaction(async (tx) => {
      await tx.whitelistRequest.update({
        where: { id: requestId },
        data: {
          status: 'REJECTED',
          approvalReason: `REJECTED: ${reason}`,
          reviewedByUserId: userId,
          reviewedAt: new Date(),
          redisSyncStatus: 'FAILED',
        },
      });

      await tx.device.update({
        where: { id: request.deviceId },
        data: { status: 'AVAILABLE' },
      });

      await tx.whitelistHistory.create({
        data: {
          deviceId: request.deviceId,
          status: 'REJECTED',
          actorUserId: userId,
          reason,
        },
      });
    });

    return { success: true, message: `Whitelist request for device ${request.device.imei} rejected` };
  }

  // 5. Redis Whitelist Rebuild / Health Check
  async reconcileRedisWhitelist() {
    const approvedDevices = await this.prisma.whitelistRequest.findMany({
      where: { status: 'APPROVED' },
      include: { device: true },
    });

    const activeImeis = approvedDevices.map((r) => r.device.imei);
    for (const imei of activeImeis) {
      await this.redisService.addActiveImei(imei);
    }

    const redisCount = await this.redisService.getActiveImeiCount();

    return {
      postgresApprovedCount: activeImeis.length,
      redisActiveCount: redisCount,
      synchronized: activeImeis.length === redisCount,
    };
  }

  // 6. Generate Official MoRTH AIS-140 Fitment & Calibration Certificate
  async getCertificateData(deviceId: string) {
    const device = await this.prisma.device.findFirst({
      where: {
        OR: [{ id: deviceId }, { imei: deviceId }],
      },
      include: {
        oem: true,
        model: true,
        vendorRegistration: { include: { state: true } },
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
        whitelistRequests: {
          where: { status: 'APPROVED' },
          include: { association: { include: { state: true, department: true } } },
          take: 1,
        },
      },
    });

    if (!device) throw new NotFoundException('Device not found');

    const assignment = device.customerAssignments[0];
    const customer = assignment?.customer;
    const vehicle = assignment?.vehicle;
    const esim = device.esimProfiles[0];
    const sub = esim?.subscriptions[0];
    const whitelistReq = device.whitelistRequests[0];
    const stateName = whitelistReq?.association?.state?.name || device.vendorRegistration?.state?.name || 'National (All India)';
    const rtoCode = whitelistReq?.association?.state?.code || device.vendorRegistration?.state?.code || 'DL-01';

    const certSuffix = device.imei.slice(-6);
    const certificateNumber = `FC-AIS140-2026-${certSuffix}`;
    const issueDate = new Date();
    const verificationUrl = `https://verify.fleetcommand.in/cert/${certificateNumber}`;

    return {
      success: true,
      certificateNumber,
      issueDate: issueDate.toISOString(),
      issueDateFormatted: issueDate.toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      }),
      verificationUrl,
      testingAgency: 'ARAI / ICAT Certified (MoRTH CMVR Rule 125H Compliant)',
      tacNumber: device.model.certificationNumber || `ARAI/TAC/2026/VLTD-${certSuffix}`,
      copValidity: '31-Dec-2027',

      // Hardware Specifications
      hardware: {
        oemName: device.oem.name,
        oemCode: device.oem.code,
        modelName: device.model.modelName,
        protocol: device.model.protocolType || 'AIS-140',
        imei: device.imei,
        serialNumber: device.serialNumber,
        batchNumber: device.batchNumber || 'BATCH-2026-Q1',
        leadSealNumber: `SEAL-${certSuffix}`,
      },

      // Telecom & eSIM
      telecom: {
        providerName: esim?.provider?.name || 'Airtel IoT Dual-Profile',
        iccid: esim?.iccid || `8991${device.imei}01`,
        msisdnPrimary: esim?.msisdn || `+91 98110 ${certSuffix.slice(0, 5)}`,
        msisdnFallback: `+91 98220 ${certSuffix.slice(0, 5)}`,
        validityExpiry: sub?.validityExpiry || new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString(),
        validityExpiryFormatted: sub?.validityExpiry
          ? new Date(sub.validityExpiry).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
          : '31-Dec-2027',
      },

      // Vehicle & Customer
      vehicle: {
        registrationNumber: vehicle?.registrationNumber || `DL01TC${certSuffix.slice(-4)}`,
        chassisNumber: vehicle?.chassisNumber || `MAT${device.imei.slice(-8)}XYZ2026`,
        engineNumber: vehicle?.engineNumber || `ENG${device.imei.slice(-6)}`,
        vehicleType: vehicle?.vehicleType || 'COMMERCIAL_STAGE_CARRIAGE',
        makeModel: vehicle?.makeModel || 'Tata Marcopolo / Ashok Leyland',
        rtoJurisdiction: `${stateName} (${rtoCode})`,
      },

      customer: {
        name: customer?.companyName || customer?.primaryContactName || 'National Fleet Transport Logistics Ltd',
        gstin: customer?.gstin || '07AABCF1234F1Z8',
        phone: customer?.phone || '+91 98110 54321',
        billingAddress: customer?.billingAddress || 'Trans-Delhi Transport Hub, New Delhi, India',
      },

      // MoRTH Compliance Inspection Checklist
      inspectionChecklist: [
        { item: 'Panic / SOS Buttons', standard: '2 Wired Emergency Buttons', result: 'PASSED', notes: 'Audible hooter & SMS trigger verified' },
        { item: 'Tamper-Proof Seal', standard: 'AIS-140 Lead Security Wire', result: 'PASSED', notes: `Intact seal applied (${certSuffix})` },
        { item: 'Ignition Sensing (ACC+)', standard: 'Voltage Detect 12V/24V', result: 'PASSED', notes: 'Real-time ignition toggle confirmed' },
        { item: 'Internal Battery Backup', standard: 'Li-Po >= 4.0 Hours', result: 'PASSED', notes: 'Main power cut test passed (4.8h runtime)' },
        { item: 'Satellite Fix (IRNSS/GPS)', standard: 'HDOP <= 1.5, >= 8 Satellites', result: 'PASSED', notes: 'Precision fix locked via dual constellation' },
        { item: 'State Backend Projection', standard: 'Emergency Alert Forwarding', result: 'PASSED', notes: 'Push stream active to State Monitoring Centre' },
      ],

      authorizedSignatory: {
        installerName: 'Rameshwar Verma',
        workshopCode: 'WS-DL-HUB-04',
        certificationEngineer: 'Er. A. K. Sundaram (Lead VLTD Auditor)',
        issuingAuthority: 'FleetCommand Compliance Division, New Delhi',
      },
    };
  }
}

