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
  console.log('==========================================================');
  console.log('   FleetCommand Master Seeding & Baseline Initialization  ');
  console.log('==========================================================');

  // 0. Clean up previous records to ensure a fresh, consistent state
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
    
    // Explicitly clean up legacy conflicting demo user
    await prisma.userRole.deleteMany({
      where: { user: { email: 'demo@fleetcommand.in' } }
    }).catch(() => {});
    await prisma.user.deleteMany({
      where: { email: 'demo@fleetcommand.in' }
    }).catch(() => {});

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
  console.log(`✓ Organization: ${org.name}`);

  // 2. Central Operations Hub / Branch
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

  // 3. System Roles
  const superAdminRole = await prisma.role.upsert({
    where: { organizationId_name: { organizationId: org.id, name: 'SUPER_ADMIN' } },
    update: {},
    create: {
      organizationId: org.id,
      name: 'SUPER_ADMIN',
      description: 'Full platform administrative control',
      isSystemRole: true,
    },
  });

  const fleetOperatorRole = await prisma.role.upsert({
    where: { organizationId_name: { organizationId: org.id, name: 'FLEET_OPERATOR' } },
    update: {},
    create: {
      organizationId: org.id,
      name: 'FLEET_OPERATOR',
      description: 'Fleet owner and commercial vehicle operator',
      isSystemRole: true,
    },
  });

  // 4. User Accounts: Super Admin (Backend), Fleet Owner (Mobile App), and Driver
  const adminPasswordHash = await bcrypt.hash('Admin@12345', 10);
  const demoPasswordHash = await bcrypt.hash('Demo@12345', 10);
  const driverPasswordHash = await bcrypt.hash('Driver@12345', 10);

  // User A: Super Admin for backend management
  const adminUser = await prisma.user.upsert({
    where: { email: 'admin@fleetcommand.in' },
    update: {
      fullName: 'System Super Administrator',
      passwordHash: adminPasswordHash,
      phone: '9800000000',
      isActive: true,
    },
    create: {
      organizationId: org.id,
      branchId: mainBranch.id,
      email: 'admin@fleetcommand.in',
      passwordHash: adminPasswordHash,
      fullName: 'System Super Administrator',
      phone: '9800000000',
      isActive: true,
    },
  });
  await prisma.userRole.upsert({
    where: { userId_roleId: { userId: adminUser.id, roleId: superAdminRole.id } },
    update: {},
    create: { userId: adminUser.id, roleId: superAdminRole.id },
  });

  // User A2: Superuser Administrator alias for backend web login
  const superuserUser = await prisma.user.upsert({
    where: { email: 'superuser@fleetcommand.in' },
    update: {
      fullName: 'Superuser Administrator',
      passwordHash: adminPasswordHash,
      phone: '9800000001',
      isActive: true,
    },
    create: {
      organizationId: org.id,
      branchId: mainBranch.id,
      email: 'superuser@fleetcommand.in',
      passwordHash: adminPasswordHash,
      fullName: 'Superuser Administrator',
      phone: '9800000001',
      isActive: true,
    },
  });
  await prisma.userRole.upsert({
    where: { userId_roleId: { userId: superuserUser.id, roleId: superAdminRole.id } },
    update: {},
    create: { userId: superuserUser.id, roleId: superAdminRole.id },
  });

  // User B: Fleet Owner for mobile app login (Attached to Customer with 2 devices)
  const ownerUser = await prisma.user.upsert({
    where: { email: 'owner@apexlogistics.in' },
    update: {
      fullName: 'Rajesh Sharma (Fleet Owner)',
      passwordHash: demoPasswordHash,
      phone: '9822233344',
      isActive: true,
    },
    create: {
      organizationId: org.id,
      branchId: mainBranch.id,
      email: 'owner@apexlogistics.in',
      passwordHash: demoPasswordHash,
      fullName: 'Rajesh Sharma (Fleet Owner)',
      phone: '9822233344',
      isActive: true,
    },
  });
  await prisma.userRole.upsert({
    where: { userId_roleId: { userId: ownerUser.id, roleId: fleetOperatorRole.id } },
    update: {},
    create: { userId: ownerUser.id, roleId: fleetOperatorRole.id },
  });

  // User C: Driver account for mobile app testing
  const driverUser = await prisma.user.upsert({
    where: { email: 'driver@fleetcommand.in' },
    update: {
      fullName: 'Commercial Fleet Driver',
      passwordHash: driverPasswordHash,
      phone: '9811122233',
      isActive: true,
    },
    create: {
      organizationId: org.id,
      branchId: mainBranch.id,
      email: 'driver@fleetcommand.in',
      passwordHash: driverPasswordHash,
      fullName: 'Commercial Fleet Driver',
      phone: '9811122233',
      isActive: true,
    },
  });
  await prisma.userRole.upsert({
    where: { userId_roleId: { userId: driverUser.id, roleId: fleetOperatorRole.id } },
    update: {},
    create: { userId: driverUser.id, roleId: fleetOperatorRole.id },
  });

  // User D: Quick Test Operator (9876543210)
  const testUser1 = await prisma.user.upsert({
    where: { email: 'testoperator@fleetcommand.in' },
    update: {
      fullName: 'Fleet Operations Lead',
      passwordHash: demoPasswordHash,
      phone: '9876543210',
      isActive: true,
    },
    create: {
      organizationId: org.id,
      branchId: mainBranch.id,
      email: 'testoperator@fleetcommand.in',
      passwordHash: demoPasswordHash,
      fullName: 'Fleet Operations Lead',
      phone: '9876543210',
      isActive: true,
    },
  });
  await prisma.userRole.upsert({
    where: { userId_roleId: { userId: testUser1.id, roleId: fleetOperatorRole.id } },
    update: {},
    create: { userId: testUser1.id, roleId: fleetOperatorRole.id },
  });

  // User E: Backup Test Operator (9999999999)
  const testUser2 = await prisma.user.upsert({
    where: { email: 'operator99@fleetcommand.in' },
    update: {
      fullName: 'National Dispatch Operator',
      passwordHash: demoPasswordHash,
      phone: '9999999999',
      isActive: true,
    },
    create: {
      organizationId: org.id,
      branchId: mainBranch.id,
      email: 'operator99@fleetcommand.in',
      passwordHash: demoPasswordHash,
      fullName: 'National Dispatch Operator',
      phone: '9999999999',
      isActive: true,
    },
  });
  await prisma.userRole.upsert({
    where: { userId_roleId: { userId: testUser2.id, roleId: fleetOperatorRole.id } },
    update: {},
    create: { userId: testUser2.id, roleId: fleetOperatorRole.id },
  });

  console.log(`✓ Super Admin: Mobile: 9800000000 | Email: admin@fleetcommand.in | Password: Admin@12345`);
  console.log(`✓ Fleet Owner: Mobile: 9822233344 | Email: owner@apexlogistics.in | Password: Demo@12345`);
  console.log(`✓ Driver User: Mobile: 9811122233 | Email: driver@fleetcommand.in | Password: Driver@12345`);
  console.log(`✓ Test Operator 1: Mobile: 9876543210 | Password: Demo@12345`);
  console.log(`✓ Test Operator 2: Mobile: 9999999999 | Password: Demo@12345`);

  // 5. Basic Master Data: States (Bihar, Uttar Pradesh, Rajasthan)
  const stateBihar = await prisma.state.upsert({
    where: { code: 'BR' },
    update: { name: 'Bihar' },
    create: { name: 'Bihar', code: 'BR' },
  });

  const stateUP = await prisma.state.upsert({
    where: { code: 'UP' },
    update: { name: 'Uttar Pradesh' },
    create: { name: 'Uttar Pradesh', code: 'UP' },
  });

  const stateRajasthan = await prisma.state.upsert({
    where: { code: 'RJ' },
    update: { name: 'Rajasthan' },
    create: { name: 'Rajasthan', code: 'RJ' },
  });

  // Departments: Transport and Mines in all states
  const deptTransport = await prisma.department.upsert({
    where: { code: 'TRANSPORT' },
    update: { name: 'Transport Department (RTO)' },
    create: { name: 'Transport Department (RTO)', code: 'TRANSPORT' },
  });

  const deptMines = await prisma.department.upsert({
    where: { code: 'MINES' },
    update: { name: 'Department of Mines & Geology' },
    create: { name: 'Department of Mines & Geology', code: 'MINES' },
  });

  // Backward-compatible RTO alias
  const deptRTO = await prisma.department.upsert({
    where: { code: 'RTO' },
    update: { name: 'Motor Vehicles Department (RTO)' },
    create: { name: 'Motor Vehicles Department (RTO)', code: 'RTO' },
  });

  // State-Department Associations (Transport and Mines in Bihar, UP, and Rajasthan)
  const assocBiharTransport = await prisma.stateDepartmentAssociation.upsert({
    where: { stateId_departmentId: { stateId: stateBihar.id, departmentId: deptTransport.id } },
    update: {},
    create: { stateId: stateBihar.id, departmentId: deptTransport.id, compliancePortalUrl: 'https://transport.bihar.gov.in/vltd' },
  });

  const assocBiharMines = await prisma.stateDepartmentAssociation.upsert({
    where: { stateId_departmentId: { stateId: stateBihar.id, departmentId: deptMines.id } },
    update: {},
    create: { stateId: stateBihar.id, departmentId: deptMines.id, compliancePortalUrl: 'https://mines.bihar.gov.in/telematics' },
  });

  const assocUPTransport = await prisma.stateDepartmentAssociation.upsert({
    where: { stateId_departmentId: { stateId: stateUP.id, departmentId: deptTransport.id } },
    update: {},
    create: { stateId: stateUP.id, departmentId: deptTransport.id, compliancePortalUrl: 'https://uptransport.upsdc.gov.in/vltd' },
  });

  const assocUPMines = await prisma.stateDepartmentAssociation.upsert({
    where: { stateId_departmentId: { stateId: stateUP.id, departmentId: deptMines.id } },
    update: {},
    create: { stateId: stateUP.id, departmentId: deptMines.id, compliancePortalUrl: 'https://upmines.gov.in/tracking' },
  });

  const assocRajasthanTransport = await prisma.stateDepartmentAssociation.upsert({
    where: { stateId_departmentId: { stateId: stateRajasthan.id, departmentId: deptTransport.id } },
    update: {},
    create: { stateId: stateRajasthan.id, departmentId: deptTransport.id, compliancePortalUrl: 'https://transport.rajasthan.gov.in/vltd' },
  });

  const assocRajasthanMines = await prisma.stateDepartmentAssociation.upsert({
    where: { stateId_departmentId: { stateId: stateRajasthan.id, departmentId: deptMines.id } },
    update: {},
    create: { stateId: stateRajasthan.id, departmentId: deptMines.id, compliancePortalUrl: 'https://mines.rajasthan.gov.in/tracking' },
  });

  console.log(`✓ Master States: Bihar (BR), Uttar Pradesh (UP), Rajasthan (RJ)`);
  console.log(`✓ Master Departments: Transport & Mines associated across all 3 states`);

  // 6. Basic Master Data: Manufacturers (OEMs) and their models (only basic & needed)
  // OEM 1: Teltonika Telematics
  const oemTeltonika = await prisma.oem.upsert({
    where: { organizationId_code: { organizationId: org.id, code: 'TELTONIKA' } },
    update: { name: 'Teltonika Telematics' },
    create: {
      organizationId: org.id,
      name: 'Teltonika Telematics',
      code: 'TELTONIKA',
      supportContact: 'support@teltonika.lt',
    },
  });

  const modelFMC130 = await prisma.deviceModel.upsert({
    where: { oemId_modelName: { oemId: oemTeltonika.id, modelName: 'FMC130' } },
    update: {},
    create: {
      oemId: oemTeltonika.id,
      modelName: 'FMC130',
      protocolType: 'AIS140',
      certificationNumber: 'ARAI/AIS140/2024/1102',
    },
  });

  // OEM 2: Jimi IoT / Concox
  const oemConcox = await prisma.oem.upsert({
    where: { organizationId_code: { organizationId: org.id, code: 'CONCOX' } },
    update: { name: 'Jimi IoT / Concox' },
    create: {
      organizationId: org.id,
      name: 'Jimi IoT / Concox',
      code: 'CONCOX',
      supportContact: 'support@jimilab.com',
    },
  });

  const modelVL02 = await prisma.deviceModel.upsert({
    where: { oemId_modelName: { oemId: oemConcox.id, modelName: 'VL02' } },
    update: {},
    create: {
      oemId: oemConcox.id,
      modelName: 'VL02',
      protocolType: 'AIS140',
      certificationNumber: 'ICAT/AIS140/2024/4521',
    },
  });

  // OEM 3: Mentation Technologies
  const oemMentation = await prisma.oem.upsert({
    where: { organizationId_code: { organizationId: org.id, code: 'MENTATION' } },
    update: { name: 'Mentation Technologies' },
    create: {
      organizationId: org.id,
      name: 'Mentation Technologies',
      code: 'MENTATION',
      supportContact: 'support@mentationtech.com',
    },
  });

  const modelMT140 = await prisma.deviceModel.upsert({
    where: { oemId_modelName: { oemId: oemMentation.id, modelName: 'MT-AIS140' } },
    update: {},
    create: {
      oemId: oemMentation.id,
      modelName: 'MT-AIS140',
      protocolType: 'AIS140',
      certificationNumber: 'ARAI/AIS140/2024/7810',
    },
  });

  console.log(`✓ Master Manufacturers & Models:`);
  console.log(`  - Teltonika Telematics: FMC130 (AIS-140)`);
  console.log(`  - Jimi IoT / Concox:    VL02 (AIS-140)`);
  console.log(`  - Mentation Technologies: MT-AIS140 (AIS-140)`);

  // 7. Approved Vendor Registrations
  const vendorTeltonikaBR = await prisma.vendorRegistration.upsert({
    where: { oemId_vendorId: { oemId: oemTeltonika.id, vendorId: 'VR-BR-2024-TEL' } },
    update: {},
    create: { oemId: oemTeltonika.id, vendorId: 'VR-BR-2024-TEL', stateId: stateBihar.id, certificateRef: 'CERT-BR-8821' },
  });

  const vendorConcoxUP = await prisma.vendorRegistration.upsert({
    where: { oemId_vendorId: { oemId: oemConcox.id, vendorId: 'VR-UP-2024-CONCOX' } },
    update: {},
    create: { oemId: oemConcox.id, vendorId: 'VR-UP-2024-CONCOX', stateId: stateUP.id, certificateRef: 'CERT-UP-4412' },
  });

  // 8. Basic M2M eSIM Provider & 1-Year National Plan
  const providerAirtel = await prisma.esimProvider.upsert({
    where: { organizationId_code: { organizationId: org.id, code: 'AIRTEL_IOT' } },
    update: {},
    create: { organizationId: org.id, name: 'Airtel IoT Solutions', code: 'AIRTEL_IOT', supportEmail: 'iot@airtel.in' },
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

  // 9. Customer (Owner) Attached Directly to 2 Whitelisted Devices
  const customer = await prisma.customer.upsert({
    where: { id: 'cust_apex_logistics_01' },
    update: {
      accountOwnerId: ownerUser.id,
      companyName: 'Apex Fleet Logistics India Pvt Ltd',
      primaryContactName: 'Rajesh Sharma',
      phone: '9822233344',
      whatsappNumber: '9822233344',
      email: 'owner@apexlogistics.in',
    },
    create: {
      id: 'cust_apex_logistics_01',
      organizationId: org.id,
      accountOwnerId: ownerUser.id,
      type: 'BUSINESS',
      companyName: 'Apex Fleet Logistics India Pvt Ltd',
      primaryContactName: 'Rajesh Sharma',
      phone: '9822233344',
      whatsappNumber: '9822233344',
      email: 'owner@apexlogistics.in',
      billingAddress: 'Transport Nagar, Patna, Bihar & Jaipur, Rajasthan',
      tags: 'KEY_ACCOUNT,COMMERCIAL_FLEET',
    },
  });

  // 10. 2 Vehicles for the Customer
  // Vehicle 1: Bihar Registered Commercial Heavy Truck
  const vehicle1 = await prisma.customerVehicle.upsert({
    where: { customerId_registrationNumber: { customerId: customer.id, registrationNumber: 'BR 01 GB 4582' } },
    update: {},
    create: {
      customerId: customer.id,
      registrationNumber: 'BR 01 GB 4582',
      chassisNumber: 'MAT628100N5F12345',
      engineNumber: 'ENG89230192',
      vehicleType: 'TRUCK',
      makeModel: 'Tata Prima 5530.S',
      year: 2024,
    },
  });

  // Vehicle 2: UP Registered Commercial Mining Tipper
  const vehicle2 = await prisma.customerVehicle.upsert({
    where: { customerId_registrationNumber: { customerId: customer.id, registrationNumber: 'UP 32 CD 9921' } },
    update: {},
    create: {
      customerId: customer.id,
      registrationNumber: 'UP 32 CD 9921',
      chassisNumber: 'MB1HFD700M9A67890',
      engineNumber: 'ENG48190311',
      vehicleType: 'TIPPER',
      makeModel: 'Ashok Leyland 4220',
      year: 2023,
    },
  });

  // Vehicle 3: Bihar Registered Hardware Test Truck (TRAXINA AIS-140)
  const vehicle3 = await prisma.customerVehicle.upsert({
    where: { customerId_registrationNumber: { customerId: customer.id, registrationNumber: 'BR24GA1732' } },
    update: {},
    create: {
      customerId: customer.id,
      registrationNumber: 'BR24GA1732',
      chassisNumber: 'MAT628100N5F58580',
      engineNumber: 'ENG8683290877',
      vehicleType: 'TRUCK',
      makeModel: 'Tata Signa 4825.TK (TRAXINA)',
      year: 2026,
    },
  });

  // 11. 2 Certified & Whitelisted Devices (Valid 15-Digit Luhn IMEIs)
  const imei1 = generateLuhnImei('86024005123456'); // 860240051234566
  const imei2 = generateLuhnImei('86024005765432'); // 860240057654320

  // Device 1: Teltonika FMC130 (Assigned to Vehicle 1 - Moving)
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
      vendorRegistrationId: vendorTeltonikaBR.id,
      status: 'INSTALLED',
      inventoryLocationId: mainBranch.id,
      batchNumber: 'BATCH-2024-BR',
      supplierName: 'Teltonika Direct India',
      notes: 'Whitelisted & Installed on Tata Prima 5530.S (BR 01 GB 4582)',
    },
  });

  // Device 2: Concox VL02 (Assigned to Vehicle 2 - Stopped)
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
      vendorRegistrationId: vendorConcoxUP.id,
      status: 'INSTALLED',
      inventoryLocationId: mainBranch.id,
      batchNumber: 'BATCH-2024-UP',
      supplierName: 'Concox India Distributors',
      notes: 'Whitelisted & Installed on Ashok Leyland Tipper (UP 32 CD 9921)',
    },
  });

  // Device 3: Real Hardware Test Tracker (TRAXINA AIS-140 - Assigned to Vehicle 3 BR24GA1732)
  const imei3 = '868329087775858';
  const device3 = await prisma.device.upsert({
    where: { imei: imei3 },
    update: {
      status: 'INSTALLED',
    },
    create: {
      imei: imei3,
      serialNumber: 'SN-TRX-5858',
      oemId: oemMentation.id,
      modelId: modelMT140.id,
      vendorRegistrationId: vendorTeltonikaBR.id,
      status: 'INSTALLED',
      inventoryLocationId: mainBranch.id,
      batchNumber: 'BATCH-2026-BR',
      supplierName: 'Traxina Electronics India',
      notes: 'Live Whitelisted Tracker on Tata Signa (BR24GA1732)',
    },
  });

  // 12. Approved Whitelist Requests & Official MoRTH Certificates
  await prisma.whitelistRequest.upsert({
    where: { idempotencyKey: `WL_REQ_${device1.id}` },
    update: {},
    create: {
      deviceId: device1.id,
      step: 5,
      status: 'APPROVED',
      redisSyncStatus: 'SYNCHRONIZED',
      idempotencyKey: `WL_REQ_${device1.id}`,
      stateDepartmentAssociationId: assocBiharTransport.id,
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
      stateDepartmentAssociationId: assocUPMines.id,
      submittedByUserId: adminUser.id,
      reviewedByUserId: adminUser.id,
      approvalReason: 'MoRTH AIS-140 CMVR Rule 125H Mining Telematics Passed',
      draftData: JSON.stringify({ certificateNo: 'MORTH/AIS140/2026/009921', tacNo: 'ICAT/TAC/2024/4412' }),
    },
  });

  await prisma.whitelistRequest.upsert({
    where: { idempotencyKey: `WL_REQ_${device3.id}` },
    update: {},
    create: {
      deviceId: device3.id,
      step: 5,
      status: 'APPROVED',
      redisSyncStatus: 'SYNCHRONIZED',
      idempotencyKey: `WL_REQ_${device3.id}`,
      stateDepartmentAssociationId: assocBiharTransport.id,
      submittedByUserId: adminUser.id,
      reviewedByUserId: adminUser.id,
      approvalReason: 'MoRTH AIS-140 CMVR Rule 125H Certified - Traxina Hardware Verified',
      draftData: JSON.stringify({ certificateNo: 'MORTH/AIS140/2026/001732', tacNo: 'ARAI/TAC/2026/1732' }),
    },
  });

  // 13. eSIM Profiles and Subscriptions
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
      providerId: providerAirtel.id,
      iccid: '89914500009876543210',
      msisdn: '+91 98110 99210',
      isActive: true,
    },
  });
  await prisma.subscription.create({
    data: {
      profileId: esim2.id,
      planId: planAirtel1Yr.id,
      startDate: new Date(),
      validityExpiry: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
      status: 'ACTIVE',
    },
  });

  const esim3 = await prisma.esimProfile.create({
    data: {
      deviceId: device3.id,
      providerId: providerAirtel.id,
      iccid: '89914500008683290877',
      msisdn: '+91 98012 34567',
      isActive: true,
    },
  });
  await prisma.subscription.create({
    data: {
      profileId: esim3.id,
      planId: planAirtel1Yr.id,
      startDate: new Date(),
      validityExpiry: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
      status: 'ACTIVE',
    },
  });

  // 14. Customer Device Assignments (Linking Customer to Vehicles & Devices)
  await prisma.customerDeviceAssignment.create({
    data: {
      customerId: customer.id,
      vehicleId: vehicle1.id,
      deviceId: device1.id,
      installerName: 'Vikram Joshi (Certified Tech)',
      notes: 'Mounted on dashboard under AIS-140 security seal #BR4582',
    },
  });

  await prisma.customerDeviceAssignment.create({
    data: {
      customerId: customer.id,
      vehicleId: vehicle2.id,
      deviceId: device2.id,
      installerName: 'Sunil Kumar (Certified Tech)',
      notes: 'Mounted on firewall under AIS-140 security seal #UP9921',
    },
  });

  await prisma.customerDeviceAssignment.create({
    data: {
      customerId: customer.id,
      vehicleId: vehicle3.id,
      deviceId: device3.id,
      installerName: 'Ramesh Verma (Certified Tech)',
      notes: 'Active Traxina AIS-140 Unit #BR24GA1732',
    },
  });

  // 15. Real-Time Latest Positions
  // Vehicle 1: Moving near Patna, Bihar (25.5941, 85.1376), 52.5 km/h, Ignition ON
  await prisma.latestDevicePosition.upsert({
    where: { deviceId: device1.id },
    update: {},
    create: {
      deviceId: device1.id,
      latitude: 25.5941,
      longitude: 85.1376,
      speedKph: 52.5,
      headingDeg: 310.0,
      ignition: true,
      batteryVoltage: 12.8,
      satelliteCount: 16,
      eventTime: new Date(),
      connectivityStatus: 'ONLINE',
    },
  });

  // Vehicle 2: Stopped at Mining Yard near Lucknow, UP (26.8467, 80.9462), 0.0 km/h, Ignition OFF
  await prisma.latestDevicePosition.upsert({
    where: { deviceId: device2.id },
    update: {},
    create: {
      deviceId: device2.id,
      latitude: 26.8467,
      longitude: 80.9462,
      speedKph: 0.0,
      headingDeg: 180.0,
      ignition: false,
      batteryVoltage: 12.4,
      satelliteCount: 14,
      eventTime: new Date(),
      connectivityStatus: 'ONLINE',
    },
  });

  // Vehicle 3: Traxina Device at Patna, Bihar (25.616653, 85.109353), 0.2 km/h, Ignition OFF, Battery 24.1V
  await prisma.latestDevicePosition.upsert({
    where: { deviceId: device3.id },
    update: {},
    create: {
      deviceId: device3.id,
      latitude: 25.616653,
      longitude: 85.109353,
      speedKph: 0.2,
      headingDeg: 91.11,
      ignition: false,
      batteryVoltage: 24.1,
      satelliteCount: 24,
      eventTime: new Date('2026-10-06T12:49:51Z'),
      connectivityStatus: 'ONLINE',
    },
  });

  // 16. Historical Waypoints for Immediate Route Playback Testing on Vehicle 1
  const historicalPoints = [
    { lat: 25.4800, lng: 85.3200, spd: 45, ign: true, head: 300 },
    { lat: 25.5120, lng: 85.2800, spd: 55, ign: true, head: 305 },
    { lat: 25.5340, lng: 85.2400, spd: 60, ign: true, head: 310 },
    { lat: 25.5600, lng: 85.1950, spd: 58, ign: true, head: 312 },
    { lat: 25.5780, lng: 85.1600, spd: 54, ign: true, head: 310 },
    { lat: 25.5941, lng: 85.1376, spd: 52, ign: true, head: 310 },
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

  // Historical Waypoints for Vehicle 3 (Traxina Hardware BR24GA1732)
  const traxinaPoints = [
    { lat: 25.612000, lng: 85.105000, spd: 15.0, ign: true, head: 85.0, bat: 24.1, sat: 22 },
    { lat: 25.614500, lng: 85.107200, spd: 8.5, ign: true, head: 88.5, bat: 24.1, sat: 23 },
    { lat: 25.616653, lng: 85.109353, spd: 0.2, ign: false, head: 91.11, bat: 24.1, sat: 24 },
  ];
  for (let idx = 0; idx < traxinaPoints.length; idx++) {
    const pt = traxinaPoints[idx];
    await prisma.telemetryHistory.create({
      data: {
        deviceId: device3.id,
        latitude: pt.lat,
        longitude: pt.lng,
        speedKph: pt.spd,
        headingDeg: pt.head,
        ignition: pt.ign,
        batteryVoltage: pt.bat,
        satelliteCount: pt.sat,
        eventTime: new Date(new Date('2026-10-06T12:49:51Z').getTime() - (traxinaPoints.length - 1 - idx) * 2 * 60 * 1000),
      },
    });
  }

  console.log('==========================================================');
  console.log('✓ SEEDING COMPLETED SUCCESSFULLY');
  console.log('==========================================================');
  console.log('1. BACKEND SUPER ADMIN CREDENTIALS:');
  console.log('   Email:    admin@fleetcommand.in');
  console.log('   Mobile:   9800000000');
  console.log('   Password: Admin@12345');
  console.log('----------------------------------------------------------');
  console.log('2. MOBILE APP OWNER CREDENTIALS (ATTACHED FLEET):');
  console.log('   Mobile:   9822233344 (Mandatory 10-digit login)');
  console.log('   Password: Demo@12345');
  console.log('   Company:  Apex Fleet Logistics India Pvt Ltd');
  console.log('----------------------------------------------------------');
  console.log('3. ATTACHED WHITELISTED VEHICLES:');
  console.log(`   Vehicle 1: BR 01 GB 4582 (Tata Prima 5530.S)`);
  console.log(`              IMEI: ${imei1} | Status: MOVING (52.5 km/h, Ignition ON)`);
  console.log(`              Location: Patna, Bihar (NH31 Corridor)`);
  console.log(`   Vehicle 2: UP 32 CD 9921 (Ashok Leyland 4220)`);
  console.log(`              IMEI: ${imei2} | Status: STOPPED (0.0 km/h, Ignition OFF)`);
  console.log(`              Location: Lucknow, Uttar Pradesh (Mining Yard)`);
  console.log(`   Vehicle 3: BR24GA1732 (Tata Signa 4825.TK)`);
  console.log(`              IMEI: ${imei3} | Status: STOPPED (0.2 km/h, Satellites: 24, Battery: 24.1V)`);
  console.log(`              Location: 25.616653, N, 85.109353, E (Patna, Bihar)`);
  console.log('----------------------------------------------------------');
  console.log('4. BASIC MASTER DATA:');
  console.log('   States:      Bihar (BR), Uttar Pradesh (UP), Rajasthan (RJ)');
  console.log('   Departments: Transport & Mines in all 3 states');
  console.log('   OEMs:        Teltonika (FMC130), Concox (VL02), Mentation (MT-AIS140)');
  console.log('==========================================================');
}

main()
  .catch((e) => {
    console.error('Seed Error:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
