import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

// Helper to compute mathematically sound 15-digit Luhn check digit
function generateLuhnImei(prefix14: string): string {
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    let digit = parseInt(prefix14[i], 10);
    if (i % 2 === 1) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
  }
  const checkDigit = (10 - (sum % 10)) % 10;
  return `${prefix14}${checkDigit}`;
}

async function main() {
  console.log('--- FleetCommand Database Bootstrapper & Master Seeding ---');

  // 0. Clean up previous dummy/transient records to prevent unique constraint conflicts
  console.log('>> Resetting operational telemetry, subscriptions, and device tables...');
  try {
    await prisma.rechargeOrder.deleteMany({});
    await prisma.paymentReceipt.deleteMany({});
    await prisma.serviceBooking.deleteMany({});
    await prisma.latestDevicePosition.deleteMany({});
    await prisma.telemetryHistory.deleteMany({});
    await prisma.customerDeviceAssignment.deleteMany({});
    await prisma.subscription.deleteMany({});
    await prisma.esimProfile.deleteMany({});
    await prisma.whitelistRequest.deleteMany({});
    await prisma.whitelistHistory.deleteMany({});
    await prisma.deviceCorrection.deleteMany({});
    await prisma.inventoryMovement.deleteMany({});
    await prisma.device.deleteMany({});
    await prisma.customerVehicle.deleteMany({});
    await prisma.crmFollowUp.deleteMany({});
    await prisma.crmTimeline.deleteMany({});
    await prisma.serviceTicket.deleteMany({});
    await prisma.whatsAppReminderLog.deleteMany({});
    await prisma.customer.deleteMany({});
    console.log('>> Operational tables cleared successfully.');
  } catch (err: any) {
    console.warn('Cleanup notice (ignoring if tables empty):', err.message);
  }

  // 1. Root Organization
  const org = await prisma.organization.upsert({
    where: { id: 'org_fleetcommand_root' },
    update: {
      name: 'FleetCommand Telematics India',
    },
    create: {
      id: 'org_fleetcommand_root',
      name: 'FleetCommand Telematics India',
      currency: 'INR',
      timezone: 'Asia/Kolkata',
      language: 'en',
      expiryReminderWindowDays: 15,
      onlineThresholdSeconds: 120,
      staleThresholdSeconds: 600,
    },
  });
  console.log(`Verified Organization: ${org.name}`);

  // 2. Central Operational Hub / Branch
  const mainBranch = await prisma.branch.upsert({
    where: { organizationId_code: { organizationId: org.id, code: 'HQ-MAIN' } },
    update: {},
    create: {
      organizationId: org.id,
      name: 'Central Operations Hub',
      code: 'HQ-MAIN',
      address: 'Plot 42, Electronics City Phase-1, Bengaluru, Karnataka 560100',
      phone: '+91 80 4567 8900',
    },
  });
  console.log(`Verified Main Branch: ${mainBranch.name}`);

  // 3. System Roles & Access Control
  const superAdminRole = await prisma.role.upsert({
    where: { organizationId_name: { organizationId: org.id, name: 'SUPER_ADMIN' } },
    update: {},
    create: {
      organizationId: org.id,
      name: 'SUPER_ADMIN',
      description: 'Full unconstrained platform control and tenant management',
      isSystemRole: true,
    },
  });

  const adminRole = await prisma.role.upsert({
    where: { organizationId_name: { organizationId: org.id, name: 'ADMINISTRATOR' } },
    update: {},
    create: {
      organizationId: org.id,
      name: 'ADMINISTRATOR',
      description: 'Operations administrator with whitelist approval and user management',
      isSystemRole: true,
    },
  });

  // 4. User Accounts for Web & Mobile App Testing
  const adminPasswordHash = await bcrypt.hash('Admin@12345', 10);
  const driverPasswordHash = await bcrypt.hash('Driver@12345', 10);
  const demoPasswordHash = await bcrypt.hash('Demo@12345', 10);

  // User 1: Primary Super Admin
  const adminUser = await prisma.user.upsert({
    where: { email: 'admin@fleetcommand.in' },
    update: {
      fullName: 'System Administrator',
      passwordHash: adminPasswordHash,
      phone: '9800000000',
      isActive: true,
    },
    create: {
      organizationId: org.id,
      branchId: mainBranch.id,
      email: 'admin@fleetcommand.in',
      passwordHash: adminPasswordHash,
      fullName: 'System Administrator',
      phone: '9800000000',
      isActive: true,
    },
  });
  await prisma.userRole.upsert({
    where: { userId_roleId: { userId: adminUser.id, roleId: superAdminRole.id } },
    update: {},
    create: { userId: adminUser.id, roleId: superAdminRole.id },
  });

  // User 2: Dedicated Mobile Driver / Fleet Operator
  const driverUser = await prisma.user.upsert({
    where: { email: 'driver@fleetcommand.in' },
    update: {
      fullName: 'Fleet Operations Driver',
      passwordHash: driverPasswordHash,
      phone: '9811122233',
      isActive: true,
    },
    create: {
      organizationId: org.id,
      branchId: mainBranch.id,
      email: 'driver@fleetcommand.in',
      passwordHash: driverPasswordHash,
      fullName: 'Fleet Operations Driver',
      phone: '9811122233',
      isActive: true,
    },
  });
  await prisma.userRole.upsert({
    where: { userId_roleId: { userId: driverUser.id, roleId: superAdminRole.id } },
    update: {},
    create: { userId: driverUser.id, roleId: superAdminRole.id },
  });

  // User 3: Demo Account
  const demoUser = await prisma.user.upsert({
    where: { email: 'demo@fleetcommand.in' },
    update: {
      fullName: 'Demo Fleet Manager',
      passwordHash: demoPasswordHash,
      phone: '9822233344',
      isActive: true,
    },
    create: {
      organizationId: org.id,
      branchId: mainBranch.id,
      email: 'demo@fleetcommand.in',
      passwordHash: demoPasswordHash,
      fullName: 'Demo Fleet Manager',
      phone: '9822233344',
      isActive: true,
    },
  });
  await prisma.userRole.upsert({
    where: { userId_roleId: { userId: demoUser.id, roleId: superAdminRole.id } },
    update: {},
    create: { userId: demoUser.id, roleId: superAdminRole.id },
  });
  console.log(`Verified Users: admin@fleetcommand.in, driver@fleetcommand.in, demo@fleetcommand.in`);

  // 5. OEMs & Device Models (AIS-140 Certified Masters)
  const oemTeltonika = await prisma.oem.upsert({
    where: { organizationId_code: { organizationId: org.id, code: 'TELTONIKA' } },
    update: {},
    create: {
      organizationId: org.id,
      name: 'Teltonika Telematics',
      code: 'TELTONIKA',
      supportContact: 'support@teltonika.lt',
    },
  });

  const oemConcox = await prisma.oem.upsert({
    where: { organizationId_code: { organizationId: org.id, code: 'CONCOX' } },
    update: {},
    create: {
      organizationId: org.id,
      name: 'Jimi IoT / Concox',
      code: 'CONCOX',
      supportContact: 'support@jimilab.com',
    },
  });

  const modelFMC130 = await prisma.deviceModel.upsert({
    where: { oemId_modelName: { oemId: oemTeltonika.id, modelName: 'FMC130' } },
    update: {},
    create: {
      oemId: oemTeltonika.id,
      modelName: 'FMC130',
      protocolType: 'AIS140_TELTONIKA',
      certificationNumber: 'ARAI/AIS140/2023/1102',
    },
  });

  const modelVL02 = await prisma.deviceModel.upsert({
    where: { oemId_modelName: { oemId: oemConcox.id, modelName: 'VL02' } },
    update: {},
    create: {
      oemId: oemConcox.id,
      modelName: 'VL02',
      protocolType: 'AIS140_CONCOX',
      certificationNumber: 'ICAT/AIS140/2023/4521',
    },
  });

  // 6. Indian States & Transport Departments (RTO)
  const stateMH = await prisma.state.upsert({ where: { code: 'MH' }, update: {}, create: { name: 'Maharashtra', code: 'MH' } });
  const stateKA = await prisma.state.upsert({ where: { code: 'KA' }, update: {}, create: { name: 'Karnataka', code: 'KA' } });
  const stateDL = await prisma.state.upsert({ where: { code: 'DL' }, update: {}, create: { name: 'Delhi NCR', code: 'DL' } });
  const deptRTO = await prisma.department.upsert({ where: { code: 'RTO' }, update: {}, create: { name: 'Motor Vehicles Department (RTO)', code: 'RTO' } });

  const assocMH = await prisma.stateDepartmentAssociation.upsert({
    where: { stateId_departmentId: { stateId: stateMH.id, departmentId: deptRTO.id } },
    update: {},
    create: { stateId: stateMH.id, departmentId: deptRTO.id, compliancePortalUrl: 'https://transport.maharashtra.gov.in/vltd' },
  });

  const assocDL = await prisma.stateDepartmentAssociation.upsert({
    where: { stateId_departmentId: { stateId: stateDL.id, departmentId: deptRTO.id } },
    update: {},
    create: { stateId: stateDL.id, departmentId: deptRTO.id, compliancePortalUrl: 'https://transport.delhi.gov.in/vltd' },
  });

  // 7. Approved Vendor Registrations
  const vendorTeltonikaMH = await prisma.vendorRegistration.upsert({
    where: { oemId_vendorId: { oemId: oemTeltonika.id, vendorId: 'VR-MH-2024-TEL' } },
    update: {},
    create: { oemId: oemTeltonika.id, vendorId: 'VR-MH-2024-TEL', stateId: stateMH.id, certificateRef: 'CERT-MH-8821' },
  });

  const vendorConcoxKA = await prisma.vendorRegistration.upsert({
    where: { oemId_vendorId: { oemId: oemConcox.id, vendorId: 'VR-KA-2024-JIMI' } },
    update: {},
    create: { oemId: oemConcox.id, vendorId: 'VR-KA-2024-JIMI', stateId: stateKA.id, certificateRef: 'CERT-KA-4412' },
  });

  // 8. eSIM Providers & Plans
  const providerAirtel = await prisma.esimProvider.upsert({
    where: { organizationId_code: { organizationId: org.id, code: 'AIRTEL_IOT' } },
    update: {},
    create: { organizationId: org.id, name: 'Airtel IoT Solutions', code: 'AIRTEL_IOT', supportEmail: 'iot@airtel.in' },
  });

  const providerVi = await prisma.esimProvider.upsert({
    where: { organizationId_code: { organizationId: org.id, code: 'VI_M2M' } },
    update: {},
    create: { organizationId: org.id, name: 'Vodafone Idea M2M', code: 'VI_M2M', supportEmail: 'm2m@vodafoneidea.com' },
  });

  const planAirtel1Yr = await prisma.rechargePlan.upsert({
    where: { providerId_planCode: { providerId: providerAirtel.id, planCode: 'AIRTEL-M2M-1YR' } },
    update: {},
    create: {
      providerId: providerAirtel.id,
      planName: 'Airtel M2M National Roaming 1-Year',
      planCode: 'AIRTEL-M2M-1YR',
      validityDays: 365,
      dataLimitMb: 6000,
      smsCount: 1200,
      pricePaise: 120000,
    },
  });

  const planVi1Yr = await prisma.rechargePlan.upsert({
    where: { providerId_planCode: { providerId: providerVi.id, planCode: 'VI-M2M-1YR' } },
    update: {},
    create: {
      providerId: providerVi.id,
      planName: 'Vi M2M National Roaming 1-Year',
      planCode: 'VI-M2M-1YR',
      validityDays: 365,
      dataLimitMb: 6000,
      smsCount: 1200,
      pricePaise: 115000,
    },
  });

  // 9. Sample Customer with 2 Commercial Fleet Vehicles
  const customer = await prisma.customer.upsert({
    where: { id: 'cust_apex_logistics_01' },
    update: {
      companyName: 'Apex Logistics India Pvt Ltd',
      primaryContactName: 'Rajesh Sharma',
      phone: '+91 98230 12345',
      whatsappNumber: '+91 98230 12345',
      email: 'rajesh@apexlogistics.in',
    },
    create: {
      id: 'cust_apex_logistics_01',
      organizationId: org.id,
      type: 'BUSINESS',
      companyName: 'Apex Logistics India Pvt Ltd',
      primaryContactName: 'Rajesh Sharma',
      phone: '+91 98230 12345',
      whatsappNumber: '+91 98230 12345',
      email: 'rajesh@apexlogistics.in',
      billingAddress: 'Survey No. 48, Pune-Bangalore Highway, Pune, Maharashtra 411045',
      tags: 'KEY_ACCOUNT,COMMERCIAL_FLEET',
    },
  });
  console.log(`Created Customer: ${customer.companyName}`);

  // Vehicle 1: Tata Prima Heavy Hauler (MH 12 RN 4582)
  const vehicle1 = await prisma.customerVehicle.upsert({
    where: { customerId_registrationNumber: { customerId: customer.id, registrationNumber: 'MH 12 RN 4582' } },
    update: {},
    create: {
      customerId: customer.id,
      registrationNumber: 'MH 12 RN 4582',
      chassisNumber: 'MAT628100N5F12345',
      engineNumber: 'ENG89230192',
      vehicleType: 'TRUCK',
      makeModel: 'Tata Prima 5530.S',
      year: 2024,
    },
  });

  // Vehicle 2: Ashok Leyland Petroleum Tanker (DL 01 AB 9921)
  const vehicle2 = await prisma.customerVehicle.upsert({
    where: { customerId_registrationNumber: { customerId: customer.id, registrationNumber: 'DL 01 AB 9921' } },
    update: {},
    create: {
      customerId: customer.id,
      registrationNumber: 'DL 01 AB 9921',
      chassisNumber: 'MB1HFD700M9A67890',
      engineNumber: 'ENG48190311',
      vehicleType: 'TANKER',
      makeModel: 'Ashok Leyland 4220',
      year: 2023,
    },
  });
  console.log(`Created Vehicles: ${vehicle1.registrationNumber}, ${vehicle2.registrationNumber}`);

  // 10. Generate 2 Certified & Whitelisted Devices with Valid Luhn IMEIs
  const imei1 = generateLuhnImei('86024005123456'); // e.g. 860240051234566
  const imei2 = generateLuhnImei('86024005765432'); // e.g. 860240057654320

  // Device 1 (Assigned to MH 12 RN 4582 - Moving)
  const device1 = await prisma.device.upsert({
    where: { imei: imei1 },
    update: {
      status: 'INSTALLED',
    },
    create: {
      imei: imei1,
      serialNumber: 'SN-TEL-4582',
      oemId: oemTeltonika.id,
      modelId: modelFMC130.id,
      vendorRegistrationId: vendorTeltonikaMH.id,
      status: 'INSTALLED',
      inventoryLocationId: mainBranch.id,
      batchNumber: 'BATCH-2024-Q3',
      supplierName: 'Teltonika Direct India',
      notes: 'Whitelisted & Installed on Tata Prima 5530.S (MH 12 RN 4582)',
    },
  });

  // Device 2 (Assigned to DL 01 AB 9921 - Stopped)
  const device2 = await prisma.device.upsert({
    where: { imei: imei2 },
    update: {
      status: 'INSTALLED',
    },
    create: {
      imei: imei2,
      serialNumber: 'SN-CNX-9921',
      oemId: oemConcox.id,
      modelId: modelVL02.id,
      vendorRegistrationId: vendorConcoxKA.id,
      status: 'INSTALLED',
      inventoryLocationId: mainBranch.id,
      batchNumber: 'BATCH-2024-Q3',
      supplierName: 'Concox India Distributors',
      notes: 'Whitelisted & Installed on Ashok Leyland Tanker (DL 01 AB 9921)',
    },
  });
  console.log(`Created Devices: IMEI ${device1.imei} and IMEI ${device2.imei}`);

  // 11. Approved Whitelist Requests & MoRTH Certificates
  await prisma.whitelistRequest.upsert({
    where: { idempotencyKey: `WL_REQ_${device1.id}` },
    update: {},
    create: {
      deviceId: device1.id,
      step: 5,
      status: 'APPROVED',
      redisSyncStatus: 'SYNCHRONIZED',
      idempotencyKey: `WL_REQ_${device1.id}`,
      stateDepartmentAssociationId: assocMH.id,
      submittedByUserId: adminUser.id,
      reviewedByUserId: adminUser.id,
      approvalReason: 'MoRTH AIS-140 CMVR Rule 125H Fitment Verification Passed',
      draftData: JSON.stringify({ certificateNo: 'MORTH/AIS140/2026/004582', tacNo: 'ARAI/TAC/2024/8821' }),
    },
  });

  await prisma.whitelistRequest.upsert({
    where: { idempotencyKey: `WL_REQ_${device2.id}` },
    update: {},
    create: {
      deviceId: device2.id,
      step: 5,
      status: 'APPROVED',
      redisSyncStatus: 'SYNCHRONIZED',
      idempotencyKey: `WL_REQ_${device2.id}`,
      stateDepartmentAssociationId: assocDL.id,
      submittedByUserId: adminUser.id,
      reviewedByUserId: adminUser.id,
      approvalReason: 'MoRTH AIS-140 CMVR Rule 125H Fitment Verification Passed',
      draftData: JSON.stringify({ certificateNo: 'MORTH/AIS140/2026/009921', tacNo: 'ICAT/TAC/2024/4412' }),
    },
  });

  // 12. eSIM Profiles and Subscriptions
  const esim1 = await prisma.esimProfile.create({
    data: {
      deviceId: device1.id,
      providerId: providerAirtel.id,
      iccid: '89914500001234567890',
      msisdn: '+91 98200 45821',
      isActive: true,
    },
  });
  await prisma.subscription.create({
    data: {
      profileId: esim1.id,
      planId: planAirtel1Yr.id,
      startDate: new Date(),
      validityExpiry: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
      status: 'ACTIVE',
    },
  });

  const esim2 = await prisma.esimProfile.create({
    data: {
      deviceId: device2.id,
      providerId: providerVi.id,
      iccid: '89914500009876543210',
      msisdn: '+91 98110 99210',
      isActive: true,
    },
  });
  await prisma.subscription.create({
    data: {
      profileId: esim2.id,
      planId: planVi1Yr.id,
      startDate: new Date(),
      validityExpiry: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
      status: 'ACTIVE',
    },
  });

  // 13. Customer Device Assignments
  await prisma.customerDeviceAssignment.create({
    data: {
      customerId: customer.id,
      vehicleId: vehicle1.id,
      deviceId: device1.id,
      installerName: 'Vikram Joshi (Certified Tech)',
      notes: 'Mounted on dashboard under AIS-140 security seal #MH4582',
    },
  });

  await prisma.customerDeviceAssignment.create({
    data: {
      customerId: customer.id,
      vehicleId: vehicle2.id,
      deviceId: device2.id,
      installerName: 'Sunil Kumar (Certified Tech)',
      notes: 'Mounted on firewall under AIS-140 security seal #DL9921',
    },
  });

  // 14. Real-Time Latest Positions
  // Vehicle 1: Live Moving on Pune-Mumbai Expressway (18.7512, 73.4112), 54 km/h, Ignition ON
  await prisma.latestDevicePosition.upsert({
    where: { deviceId: device1.id },
    update: {},
    create: {
      deviceId: device1.id,
      latitude: 18.7512,
      longitude: 73.4112,
      speedKph: 54.5,
      headingDeg: 315.0,
      ignition: true,
      batteryVoltage: 12.8,
      satelliteCount: 16,
      eventTime: new Date(),
      connectivityStatus: 'ONLINE',
    },
  });

  // Vehicle 2: Stopped at Logistics Yard in Gurgaon / Delhi NCR (28.4595, 77.0266), 0 km/h, Ignition OFF
  await prisma.latestDevicePosition.upsert({
    where: { deviceId: device2.id },
    update: {},
    create: {
      deviceId: device2.id,
      latitude: 28.4595,
      longitude: 77.0266,
      speedKph: 0.0,
      headingDeg: 180.0,
      ignition: false,
      batteryVoltage: 12.4,
      satelliteCount: 14,
      eventTime: new Date(),
      connectivityStatus: 'ONLINE',
    },
  });

  // 15. Rich Telemetry Historical Waypoints for Immediate Trip Playback Testing
  const historicalPoints = [
    { lat: 18.5204, lng: 73.8567, spd: 42, ign: true, head: 310 },
    { lat: 18.5521, lng: 73.8112, spd: 55, ign: true, head: 312 },
    { lat: 18.5940, lng: 73.7650, spd: 62, ign: true, head: 315 },
    { lat: 18.6310, lng: 73.7120, spd: 58, ign: true, head: 318 },
    { lat: 18.6750, lng: 73.6420, spd: 68, ign: true, head: 320 },
    { lat: 18.7180, lng: 73.5510, spd: 64, ign: true, head: 315 },
    { lat: 18.7512, lng: 73.4112, spd: 54, ign: true, head: 315 },
  ];

  const now = Date.now();
  for (let idx = 0; idx < historicalPoints.length; idx++) {
    const pt = historicalPoints[idx];
    await prisma.telemetryHistory.create({
      data: {
        deviceId: device1.id,
        latitude: pt.lat,
        longitude: pt.lng,
        speedKph: pt.spd,
        headingDeg: pt.head,
        ignition: pt.ign,
        batteryVoltage: 12.8,
        satelliteCount: 16,
        eventTime: new Date(now - (historicalPoints.length - idx) * 3 * 60 * 1000),
      },
    });
  }

  console.log('--- Database Bootstrapping Complete ---');
  console.log('✓ MOBILE APP LOGIN CREDENTIALS (MOBILE NUMBER LOGIN):');
  console.log('  1. Driver User: Mobile: 9811122233 | Password: Driver@12345');
  console.log('  2. Super Admin: Mobile: 9800000000 | Password: Admin@12345');
  console.log('  3. Demo Owner:  Mobile: 9822233344 | Password: Demo@12345');
  console.log('  (All accounts support 10-digit mobile number or official email)');
  console.log('----------------------------------------------------------------');
  console.log('✓ 2 WHITELISTED TEST VEHICLES INSTALLED:');
  console.log(`  1. Registration: MH 12 RN 4582 (Tata Prima 5530.S)`);
  console.log(`     IMEI: ${imei1} | Status: MOVING (54.5 km/h, Ignition ON)`);
  console.log(`     Location: Pune-Mumbai Expressway (18.7512, 73.4112)`);
  console.log(`  2. Registration: DL 01 AB 9921 (Ashok Leyland 4220)`);
  console.log(`     IMEI: ${imei2} | Status: STOPPED (0 km/h, Ignition OFF)`);
  console.log(`     Location: Gurgaon Logistics Yard (28.4595, 77.0266)`);
  console.log('================================================================');
}

main()
  .catch((e) => {
    console.error('Seed Error:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
