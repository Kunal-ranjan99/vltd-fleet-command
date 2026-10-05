import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

async function main() {
  console.log('--- FleetCommand Database Bootstrapper & Master Seeding ---');

  // 0. Clean up dummy/transient records if they exist to keep the database fresh
  console.log('>> Cleaning up any previous dummy transactions, devices, and test records...');
  try {
    await prisma.rechargeOrder.deleteMany({});
    await prisma.paymentReceipt.deleteMany({});
    await prisma.serviceBooking.deleteMany({});
    await prisma.latestDevicePosition.deleteMany({});
    await prisma.customerDeviceAssignment.deleteMany({});
    await prisma.subscription.deleteMany({});
    await prisma.esimProfile.deleteMany({});
    await prisma.whitelistRequest.deleteMany({});
    await prisma.device.deleteMany({});
    await prisma.customerVehicle.deleteMany({});
    await prisma.crmFollowUp.deleteMany({});
    await prisma.serviceTicket.deleteMany({});
    await prisma.customer.deleteMany({});
    console.log('>> Dummy tables cleared successfully. Retaining system masters and root administrator.');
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

  const opsRole = await prisma.role.upsert({
    where: { organizationId_name: { organizationId: org.id, name: 'INVENTORY_OPERATIONS' } },
    update: {},
    create: {
      organizationId: org.id,
      name: 'INVENTORY_OPERATIONS',
      description: 'Device inwarding, mapping, and inventory status transitions',
      isSystemRole: true,
    },
  });

  const accountsRole = await prisma.role.upsert({
    where: { organizationId_name: { organizationId: org.id, name: 'ACCOUNTS' } },
    update: {},
    create: {
      organizationId: org.id,
      name: 'ACCOUNTS',
      description: 'Financial transactions, receipts, and payments management',
      isSystemRole: true,
    },
  });

  const supportRole = await prisma.role.upsert({
    where: { organizationId_name: { organizationId: org.id, name: 'SUPPORT' } },
    update: {},
    create: {
      organizationId: org.id,
      name: 'SUPPORT',
      description: 'Customer service, ticket resolution, and device troubleshooting',
      isSystemRole: true,
    },
  });

  // 4. Default Super Admin User
  const passwordHash = await bcrypt.hash('Admin@12345', 10);
  const adminUser = await prisma.user.upsert({
    where: { email: 'admin@fleetcommand.in' },
    update: {
      fullName: 'System Administrator',
      passwordHash: passwordHash,
      isActive: true,
    },
    create: {
      organizationId: org.id,
      branchId: mainBranch.id,
      email: 'admin@fleetcommand.in',
      passwordHash: passwordHash,
      fullName: 'System Administrator',
      phone: '+91 98000 00000',
      isActive: true,
    },
  });

  await prisma.userRole.upsert({
    where: { userId_roleId: { userId: adminUser.id, roleId: superAdminRole.id } },
    update: {},
    create: { userId: adminUser.id, roleId: superAdminRole.id },
  });
  console.log(`Verified Super Admin User: ${adminUser.email}`);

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

  const oemQueclink = await prisma.oem.upsert({
    where: { organizationId_code: { organizationId: org.id, code: 'QUECLINK' } },
    update: {},
    create: {
      organizationId: org.id,
      name: 'Queclink Wireless Solutions',
      code: 'QUECLINK',
      supportContact: 'support@queclink.com',
    },
  });

  const oemRoadpoint = await prisma.oem.upsert({
    where: { organizationId_code: { organizationId: org.id, code: 'ROADPOINT' } },
    update: {},
    create: {
      organizationId: org.id,
      name: 'Roadpoint India Ltd',
      code: 'ROADPOINT',
      supportContact: 'support@roadpoint.in',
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

  const modelGV300 = await prisma.deviceModel.upsert({
    where: { oemId_modelName: { oemId: oemQueclink.id, modelName: 'GV300' } },
    update: {},
    create: {
      oemId: oemQueclink.id,
      modelName: 'GV300',
      protocolType: 'AIS140_QUECLINK',
      certificationNumber: 'ARAI/AIS140/2022/9812',
    },
  });

  const modelRP140 = await prisma.deviceModel.upsert({
    where: { oemId_modelName: { oemId: oemRoadpoint.id, modelName: 'RP-VLTD140' } },
    update: {},
    create: {
      oemId: oemRoadpoint.id,
      modelName: 'RP-VLTD140',
      protocolType: 'AIS140_STANDARD',
      certificationNumber: 'ICAT/AIS140/2024/0114',
    },
  });

  // 6. Indian States & Transport Departments (RTO)
  const stateMH = await prisma.state.upsert({ where: { code: 'MH' }, update: {}, create: { name: 'Maharashtra', code: 'MH' } });
  const stateKA = await prisma.state.upsert({ where: { code: 'KA' }, update: {}, create: { name: 'Karnataka', code: 'KA' } });
  const stateDL = await prisma.state.upsert({ where: { code: 'DL' }, update: {}, create: { name: 'Delhi NCR', code: 'DL' } });
  const stateTN = await prisma.state.upsert({ where: { code: 'TN' }, update: {}, create: { name: 'Tamil Nadu', code: 'TN' } });
  const stateGJ = await prisma.state.upsert({ where: { code: 'GJ' }, update: {}, create: { name: 'Gujarat', code: 'GJ' } });
  const stateUP = await prisma.state.upsert({ where: { code: 'UP' }, update: {}, create: { name: 'Uttar Pradesh', code: 'UP' } });
  const stateRJ = await prisma.state.upsert({ where: { code: 'RJ' }, update: {}, create: { name: 'Rajasthan', code: 'RJ' } });
  const stateHR = await prisma.state.upsert({ where: { code: 'HR' }, update: {}, create: { name: 'Haryana', code: 'HR' } });

  const deptRTO = await prisma.department.upsert({ where: { code: 'RTO' }, update: {}, create: { name: 'Motor Vehicles Department (RTO)', code: 'RTO' } });
  const deptPolice = await prisma.department.upsert({ where: { code: 'POLICE' }, update: {}, create: { name: 'State Police Control Center', code: 'POLICE' } });

  await prisma.stateDepartmentAssociation.upsert({
    where: { stateId_departmentId: { stateId: stateMH.id, departmentId: deptRTO.id } },
    update: {},
    create: { stateId: stateMH.id, departmentId: deptRTO.id, compliancePortalUrl: 'https://transport.maharashtra.gov.in/vltd' },
  });

  await prisma.stateDepartmentAssociation.upsert({
    where: { stateId_departmentId: { stateId: stateKA.id, departmentId: deptRTO.id } },
    update: {},
    create: { stateId: stateKA.id, departmentId: deptRTO.id, compliancePortalUrl: 'https://transport.karnataka.gov.in/vltd' },
  });

  await prisma.stateDepartmentAssociation.upsert({
    where: { stateId_departmentId: { stateId: stateDL.id, departmentId: deptRTO.id } },
    update: {},
    create: { stateId: stateDL.id, departmentId: deptRTO.id, compliancePortalUrl: 'https://transport.delhi.gov.in/vltd' },
  });

  // 7. Approved Vendor Registrations
  await prisma.vendorRegistration.upsert({
    where: { oemId_vendorId: { oemId: oemTeltonika.id, vendorId: 'VR-MH-2024-TEL' } },
    update: {},
    create: { oemId: oemTeltonika.id, vendorId: 'VR-MH-2024-TEL', stateId: stateMH.id, certificateRef: 'CERT-MH-8821' },
  });

  await prisma.vendorRegistration.upsert({
    where: { oemId_vendorId: { oemId: oemConcox.id, vendorId: 'VR-KA-2024-JIMI' } },
    update: {},
    create: { oemId: oemConcox.id, vendorId: 'VR-KA-2024-JIMI', stateId: stateKA.id, certificateRef: 'CERT-KA-4412' },
  });

  await prisma.vendorRegistration.upsert({
    where: { oemId_vendorId: { oemId: oemQueclink.id, vendorId: 'VR-DL-2024-QUEC' } },
    update: {},
    create: { oemId: oemQueclink.id, vendorId: 'VR-DL-2024-QUEC', stateId: stateDL.id, certificateRef: 'CERT-DL-1109' },
  });

  await prisma.vendorRegistration.upsert({
    where: { oemId_vendorId: { oemId: oemRoadpoint.id, vendorId: 'VR-MH-2024-RP' } },
    update: {},
    create: { oemId: oemRoadpoint.id, vendorId: 'VR-MH-2024-RP', stateId: stateMH.id, certificateRef: 'CERT-MH-9943' },
  });

  // 8. eSIM M2M Providers & Recharge Plans
  const providerAirtel = await prisma.esimProvider.upsert({
    where: { organizationId_code: { organizationId: org.id, code: 'AIRTEL_IOT' } },
    update: {},
    create: {
      organizationId: org.id,
      name: 'Airtel IoT Solutions',
      code: 'AIRTEL_IOT',
      supportEmail: 'iot-support@airtel.com',
      apiMode: 'MOCK',
    },
  });

  const providerVi = await prisma.esimProvider.upsert({
    where: { organizationId_code: { organizationId: org.id, code: 'VI_M2M' } },
    update: {},
    create: {
      organizationId: org.id,
      name: 'Vodafone Idea M2M',
      code: 'VI_M2M',
      supportEmail: 'm2m@vodafoneidea.com',
      apiMode: 'MOCK',
    },
  });

  const providerBsnl = await prisma.esimProvider.upsert({
    where: { organizationId_code: { organizationId: org.id, code: 'BSNL_M2M' } },
    update: {},
    create: {
      organizationId: org.id,
      name: 'BSNL M2M Telematics',
      code: 'BSNL_M2M',
      supportEmail: 'telematics@bsnl.co.in',
      apiMode: 'MOCK',
    },
  });

  // Recharge Plans (1-Year & 2-Year AIS-140 subscriptions)
  const planAirtel1Yr = await prisma.rechargePlan.upsert({
    where: { providerId_planCode: { providerId: providerAirtel.id, planCode: 'AIR-AIS140-1YR' } },
    update: {},
    create: {
      providerId: providerAirtel.id,
      planName: 'Airtel AIS-140 Annual 500MB/mo + 100 SMS',
      planCode: 'AIR-AIS140-1YR',
      validityDays: 365,
      dataLimitMb: 6000,
      smsCount: 1200,
      pricePaise: 120000,
    },
  });

  await prisma.rechargePlan.upsert({
    where: { providerId_planCode: { providerId: providerAirtel.id, planCode: 'AIR-AIS140-2YR' } },
    update: {},
    create: {
      providerId: providerAirtel.id,
      planName: 'Airtel AIS-140 2-Year Commercial Bundle',
      planCode: 'AIR-AIS140-2YR',
      validityDays: 730,
      dataLimitMb: 12000,
      smsCount: 2400,
      pricePaise: 220000,
    },
  });

  await prisma.rechargePlan.upsert({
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

  // 9. Provider Compatibility
  await prisma.providerCompatibility.upsert({
    where: { oemId_modelId_providerId: { oemId: oemTeltonika.id, modelId: modelFMC130.id, providerId: providerAirtel.id } },
    update: {},
    create: { oemId: oemTeltonika.id, modelId: modelFMC130.id, providerId: providerAirtel.id },
  });
  await prisma.providerCompatibility.upsert({
    where: { oemId_modelId_providerId: { oemId: oemTeltonika.id, modelId: modelFMC130.id, providerId: providerVi.id } },
    update: {},
    create: { oemId: oemTeltonika.id, modelId: modelFMC130.id, providerId: providerVi.id },
  });
  await prisma.providerCompatibility.upsert({
    where: { oemId_modelId_providerId: { oemId: oemConcox.id, modelId: modelVL02.id, providerId: providerAirtel.id } },
    update: {},
    create: { oemId: oemConcox.id, modelId: modelVL02.id, providerId: providerAirtel.id },
  });
  await prisma.providerCompatibility.upsert({
    where: { oemId_modelId_providerId: { oemId: oemRoadpoint.id, modelId: modelRP140.id, providerId: providerBsnl.id } },
    update: {},
    create: { oemId: oemRoadpoint.id, modelId: modelRP140.id, providerId: providerBsnl.id },
  });

  // 10. Service Categories
  await prisma.serviceCategory.upsert({
    where: { organizationId_name: { organizationId: org.id, name: 'Standard Installation' } },
    update: {},
    create: { organizationId: org.id, name: 'Standard Installation', type: 'INSTALLATION', defaultPricePaise: 50000 },
  });
  await prisma.serviceCategory.upsert({
    where: { organizationId_name: { organizationId: org.id, name: 'Sensor & Panic Calibration' } },
    update: {},
    create: { organizationId: org.id, name: 'Sensor & Panic Calibration', type: 'MAINTENANCE', defaultPricePaise: 35000 },
  });
  await prisma.serviceCategory.upsert({
    where: { organizationId_name: { organizationId: org.id, name: 'Wiring & Fuse Repair' } },
    update: {},
    create: { organizationId: org.id, name: 'Wiring & Fuse Repair', type: 'REPAIR', defaultPricePaise: 40000 },
  });

  console.log('--- Database Bootstrapping Complete ---');
  console.log('✓ Root Admin: admin@fleetcommand.in / Admin@12345');
  console.log('✓ Master Catalogs: OEMs, Models, States, RTO Depts, eSIM Providers, Recharge Plans');
  console.log('✓ Clean state: All dummy customer & vehicle test data removed. System ready for live production.');
}

main()
  .catch((e) => {
    console.error('Seed Error:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
