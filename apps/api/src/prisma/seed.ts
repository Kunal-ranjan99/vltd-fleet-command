import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { calculateImeiCheckDigit } from '@vltd/shared';

const prisma = new PrismaClient();

async function main() {
  console.log('--- Starting FleetCommand Database Seeding ---');

  // 1. Organization
  const org = await prisma.organization.upsert({
    where: { id: 'org_fleetcommand_root' },
    update: {},
    create: {
      id: 'org_fleetcommand_root',
      name: 'FleetCommand India Pvt Ltd',
      currency: 'INR',
      timezone: 'Asia/Kolkata',
      language: 'en',
      expiryReminderWindowDays: 15,
      onlineThresholdSeconds: 120,
      staleThresholdSeconds: 600,
    },
  });
  console.log(`Created Organization: ${org.name}`);

  // 2. Branches
  const delhiBranch = await prisma.branch.upsert({
    where: { organizationId_code: { organizationId: org.id, code: 'DL-HUB' } },
    update: {},
    create: {
      organizationId: org.id,
      name: 'Delhi Regional Operations Hub',
      code: 'DL-HUB',
      address: 'Plot 42, Okhla Industrial Area Phase-III, New Delhi 110020',
      phone: '+91 11 4567 8901',
    },
  });

  const mumbaiBranch = await prisma.branch.upsert({
    where: { organizationId_code: { organizationId: org.id, code: 'MH-HUB' } },
    update: {},
    create: {
      organizationId: org.id,
      name: 'Mumbai Central Logistics Center',
      code: 'MH-HUB',
      address: 'Logistics Park, Sector 19, Vashi, Navi Mumbai 400703',
      phone: '+91 22 6789 0123',
    },
  });

  const blrBranch = await prisma.branch.upsert({
    where: { organizationId_code: { organizationId: org.id, code: 'KA-HUB' } },
    update: {},
    create: {
      organizationId: org.id,
      name: 'Bengaluru Tech Fleet Depo',
      code: 'KA-HUB',
      address: 'Outer Ring Road, Marathahalli, Bengaluru 560037',
      phone: '+91 80 2345 6789',
    },
  });

  // 3. Roles & Permissions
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
    update: {},
    create: {
      organizationId: org.id,
      branchId: delhiBranch.id,
      email: 'admin@fleetcommand.in',
      passwordHash: passwordHash,
      fullName: 'Vikramaditya Sharma',
      phone: '+91 98110 12345',
      isActive: true,
    },
  });

  await prisma.userRole.upsert({
    where: { userId_roleId: { userId: adminUser.id, roleId: superAdminRole.id } },
    update: {},
    create: { userId: adminUser.id, roleId: superAdminRole.id },
  });

  // 5. OEMs & Device Models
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

  // 6. States & Departments
  const stateMH = await prisma.state.upsert({ where: { code: 'MH' }, update: {}, create: { name: 'Maharashtra', code: 'MH' } });
  const stateKA = await prisma.state.upsert({ where: { code: 'KA' }, update: {}, create: { name: 'Karnataka', code: 'KA' } });
  const stateDL = await prisma.state.upsert({ where: { code: 'DL' }, update: {}, create: { name: 'Delhi NCR', code: 'DL' } });
  const stateTN = await prisma.state.upsert({ where: { code: 'TN' }, update: {}, create: { name: 'Tamil Nadu', code: 'TN' } });
  const stateGJ = await prisma.state.upsert({ where: { code: 'GJ' }, update: {}, create: { name: 'Gujarat', code: 'GJ' } });

  const deptRTO = await prisma.department.upsert({ where: { code: 'RTO' }, update: {}, create: { name: 'Motor Vehicles Department (RTO)', code: 'RTO' } });
  const deptPolice = await prisma.department.upsert({ where: { code: 'POLICE' }, update: {}, create: { name: 'State Police Control Center', code: 'POLICE' } });
  const deptMining = await prisma.department.upsert({ where: { code: 'MINING' }, update: {}, create: { name: 'Department of Mines & Geology', code: 'MINING' } });

  const assocMhRto = await prisma.stateDepartmentAssociation.upsert({
    where: { stateId_departmentId: { stateId: stateMH.id, departmentId: deptRTO.id } },
    update: {},
    create: { stateId: stateMH.id, departmentId: deptRTO.id, compliancePortalUrl: 'https://transport.maharashtra.gov.in/vltd' },
  });

  const assocKaRto = await prisma.stateDepartmentAssociation.upsert({
    where: { stateId_departmentId: { stateId: stateKA.id, departmentId: deptRTO.id } },
    update: {},
    create: { stateId: stateKA.id, departmentId: deptRTO.id, compliancePortalUrl: 'https://transport.karnataka.gov.in/vltd' },
  });

  const assocDlRto = await prisma.stateDepartmentAssociation.upsert({
    where: { stateId_departmentId: { stateId: stateDL.id, departmentId: deptRTO.id } },
    update: {},
    create: { stateId: stateDL.id, departmentId: deptRTO.id, compliancePortalUrl: 'https://transport.delhi.gov.in/vltd' },
  });

  // 7. Vendor Registrations
  const vrTelMh = await prisma.vendorRegistration.upsert({
    where: { oemId_vendorId: { oemId: oemTeltonika.id, vendorId: 'VR-MH-2024-TEL' } },
    update: {},
    create: { oemId: oemTeltonika.id, vendorId: 'VR-MH-2024-TEL', stateId: stateMH.id, certificateRef: 'CERT-MH-8821' },
  });

  const vrJimiKa = await prisma.vendorRegistration.upsert({
    where: { oemId_vendorId: { oemId: oemConcox.id, vendorId: 'VR-KA-2024-JIMI' } },
    update: {},
    create: { oemId: oemConcox.id, vendorId: 'VR-KA-2024-JIMI', stateId: stateKA.id, certificateRef: 'CERT-KA-4412' },
  });

  const vrQuecDl = await prisma.vendorRegistration.upsert({
    where: { oemId_vendorId: { oemId: oemQueclink.id, vendorId: 'VR-DL-2024-QUEC' } },
    update: {},
    create: { oemId: oemQueclink.id, vendorId: 'VR-DL-2024-QUEC', stateId: stateDL.id, certificateRef: 'CERT-DL-1109' },
  });

  const vrRpMh = await prisma.vendorRegistration.upsert({
    where: { oemId_vendorId: { oemId: oemRoadpoint.id, vendorId: 'VR-MH-2024-RP' } },
    update: {},
    create: { oemId: oemRoadpoint.id, vendorId: 'VR-MH-2024-RP', stateId: stateMH.id, certificateRef: 'CERT-MH-9943' },
  });

  // 8. eSIM Providers & Recharge Plans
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

  // Recharge Plans (prices in paise: 120000 = Rs. 1,200)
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

  const planAirtel2Yr = await prisma.rechargePlan.upsert({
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
    where: { oemId_modelId_providerId: { oemId: oemConcox.id, modelId: modelVL02.id, providerId: providerVi.id } },
    update: {},
    create: { oemId: oemConcox.id, modelId: modelVL02.id, providerId: providerVi.id },
  });
  await prisma.providerCompatibility.upsert({
    where: { oemId_modelId_providerId: { oemId: oemRoadpoint.id, modelId: modelRP140.id, providerId: providerBsnl.id } },
    update: {},
    create: { oemId: oemRoadpoint.id, modelId: modelRP140.id, providerId: providerBsnl.id },
  });

  // 10. Service Categories
  const scInstall = await prisma.serviceCategory.upsert({
    where: { organizationId_name: { organizationId: org.id, name: 'Standard Installation' } },
    update: {},
    create: { organizationId: org.id, name: 'Standard Installation', type: 'INSTALLATION', defaultPricePaise: 50000 },
  });
  const scCalibration = await prisma.serviceCategory.upsert({
    where: { organizationId_name: { organizationId: org.id, name: 'Sensor & Panic Calibration' } },
    update: {},
    create: { organizationId: org.id, name: 'Sensor & Panic Calibration', type: 'MAINTENANCE', defaultPricePaise: 35000 },
  });
  const scRepair = await prisma.serviceCategory.upsert({
    where: { organizationId_name: { organizationId: org.id, name: 'Wiring & Fuse Repair' } },
    update: {},
    create: { organizationId: org.id, name: 'Wiring & Fuse Repair', type: 'REPAIR', defaultPricePaise: 40000 },
  });

  // 11. Sample Customers
  const customerNames = [
    { company: 'VRL Express Logistics Pvt Ltd', contact: 'Vijay Sankeshwar', phone: '9845012345', email: 'operations@vrlgroup.in', gst: '29AABCV1234F1Z8', city: 'Hubballi, Karnataka' },
    { company: 'SafeXpress Supply Chain Ltd', contact: 'Pawan Jain', phone: '9810023456', email: 'fleet@safexpress.com', gst: '07AAACS5678K1Z2', city: 'Gurugram, Haryana' },
    { company: 'Delhi Cargo Transporters', contact: 'Harpreet Singh', phone: '9811134567', email: 'harpreet@delhicargo.com', gst: '07AABPD9012N1Z4', city: 'Sanjay Gandhi Transport Nagar, Delhi' },
    { company: 'TCI Freight Network', contact: 'Vineet Agarwal', phone: '9820045678', email: 'mumbai@tcifreight.com', gst: '27AAACT3456H1Z1', city: 'Bhiwandi, Maharashtra' },
    { company: 'Bengaluru Metrolink Cabs', contact: 'Naveen Kumar', phone: '9900056789', email: 'support@metrolink.in', gst: '29AABBM7890P1Z6', city: 'Bengaluru, Karnataka' },
    { company: 'Gujarat Chemical Freightways', contact: 'Kirit Patel', phone: '9825067890', email: 'dispatch@gujchemfleet.com', gst: '24AABCG1234Q1Z5', city: 'Ahmedabad, Gujarat' },
    { company: 'Southern Bulk Tankers', contact: 'M. S. Sundaram', phone: '9840078901', email: 'sundaram@southerntankers.in', gst: '33AABCS4567R1Z3', city: 'Chennai, Tamil Nadu' },
    { company: 'Navi Mumbai Cold Chain Express', contact: 'Ramesh Sawant', phone: '9833089012', email: 'coldchain@navimumbai.com', gst: '27AABCN8901S1Z7', city: 'Navi Mumbai, Maharashtra' }
  ];

  const createdCustomers: any[] = [];
  for (const c of customerNames) {
    const cust = await prisma.customer.create({
      data: {
        organizationId: org.id,
        type: 'BUSINESS',
        companyName: c.company,
        primaryContactName: c.contact,
        phone: c.phone,
        whatsappNumber: c.phone,
        email: c.email,
        gstin: c.gst,
        billingAddress: c.city,
        accountOwnerId: adminUser.id,
      },
    });
    createdCustomers.push(cust);

    // Create 3-5 vehicles per customer
    for (let v = 1; v <= 4; v++) {
      const stateCode = c.gst.substring(0, 2) === '27' ? 'MH' : c.gst.substring(0, 2) === '29' ? 'KA' : 'DL';
      const reg = `${stateCode}${String(10 + v).padStart(2, '0')}AB${String(1000 + Math.floor(Math.random() * 8999))}`;
      await prisma.customerVehicle.create({
        data: {
          customerId: cust.id,
          registrationNumber: reg,
          vehicleType: v % 2 === 0 ? 'TRUCK' : 'TANKER',
          makeModel: v % 2 === 0 ? 'Tata Prima 4028' : 'BharatBenz 2823R',
          year: 2022 + (v % 3),
        },
      });
    }
  }
  console.log(`Created ${createdCustomers.length} Customers and vehicles`);

  // 12. Generate 1,000 Devices across statuses and varied eSIM expiries
  console.log('Generating 1,000 devices with valid Luhn IMEIs, SIM subscriptions, and positions...');
  
  const now = new Date();
  const oneDayMs = 24 * 60 * 60 * 1000;
  const models = [modelFMC130, modelVL02, modelGV300, modelRP140];
  const oems = [oemTeltonika, oemConcox, oemQueclink, oemRoadpoint];
  const vrs = [vrTelMh, vrJimiKa, vrQuecDl, vrRpMh];
  const providers = [providerAirtel, providerVi, providerBsnl];
  const branches = [delhiBranch, mumbaiBranch, blrBranch];

  // Base coordinates around Indian highway corridors (Delhi-Jaipur, Mumbai-Pune, Bengaluru-Hosur)
  const waypoints = [
    { lat: 28.6139, lon: 77.2090, label: 'Delhi Central' },
    { lat: 28.4595, lon: 77.0266, label: 'Gurugram NH48' },
    { lat: 27.8974, lon: 76.2812, label: 'Kotputli NH48' },
    { lat: 26.9124, lon: 75.7873, label: 'Jaipur Bypass' },
    { lat: 19.0760, lon: 72.8777, label: 'Mumbai Port' },
    { lat: 18.9894, lon: 73.1175, label: 'Navi Mumbai Hub' },
    { lat: 18.7557, lon: 73.4091, label: 'Lonavala Expressway' },
    { lat: 18.5204, lon: 73.8567, label: 'Pune Ring Road' },
    { lat: 12.9716, lon: 77.5946, label: 'Bengaluru Central' },
    { lat: 12.8399, lon: 77.6770, label: 'Electronic City Flyover' },
    { lat: 12.7409, lon: 77.8253, label: 'Hosur Border NH44' },
  ];

  const devicesBatch = [];
  const activeImeisForRedis: string[] = [];

  for (let i = 1; i <= 1000; i++) {
    // Generate valid 15-digit Luhn IMEI preserving leading zeros
    // e.g. "86024" + 9 digits + 1 check digit
    const seqStr = String(i).padStart(7, '0');
    const first14 = `86024${seqStr}01`;
    const checkDigit = calculateImeiCheckDigit(first14);
    const imei = first14 + checkDigit;

    const serialNumber = `SN-2026-${String(i).padStart(6, '0')}`;
    const modelIdx = i % models.length;
    const model = models[modelIdx];
    const oem = oems[modelIdx];
    const vr = vrs[modelIdx];
    const branch = branches[i % branches.length];
    const provider = providers[i % providers.length];

    // Determine status:
    // 1-700: INSTALLED & APPROVED (active fleet)
    // 701-850: AVAILABLE & APPROVED (in inventory, ready to dispatch)
    // 851-950: RECEIVED (pending whitelist stepper)
    // 951-1000: FAULTY / RETURNED
    let deviceStatus = 'INSTALLED';
    let whitelistStatus = 'APPROVED';
    let redisSyncStatus = 'SYNCHRONIZED';

    if (i > 950) {
      deviceStatus = i % 2 === 0 ? 'FAULTY' : 'RETURNED';
      whitelistStatus = 'REVOKED';
      redisSyncStatus = 'SYNCHRONIZED';
    } else if (i > 850) {
      deviceStatus = 'RECEIVED';
      whitelistStatus = 'PENDING_REVIEW';
      redisSyncStatus = 'PENDING';
    } else if (i > 700) {
      deviceStatus = 'AVAILABLE';
      whitelistStatus = 'APPROVED';
      redisSyncStatus = 'SYNCHRONIZED';
    }

    if (whitelistStatus === 'APPROVED') {
      activeImeisForRedis.push(imei);
    }

    // Determine varied eSIM expiry distribution:
    // Group 1: Expired (past 2 to 30 days)
    // Group 2: Expiring Today (current day 18:00 IST)
    // Group 3: Expiring in 1-7 days
    // Group 4: Expiring in 8-15 days (the reminder window)
    // Group 5: Active > 15 days (30 to 300 days ahead)
    // Group 6: Unknown (null)
    let validityExpiry: Date | null = null;
    let subStatus = 'ACTIVE';

    if (i % 10 === 1) {
      // Expired
      validityExpiry = new Date(now.getTime() - ((i % 20) + 1) * oneDayMs);
      subStatus = 'EXPIRED';
    } else if (i % 25 === 0) {
      // Expiring Today
      const endOfToday = new Date(now);
      endOfToday.setHours(23, 59, 0, 0);
      validityExpiry = endOfToday;
      subStatus = 'EXPIRING_SOON';
    } else if (i % 8 === 2) {
      // Within 7 days
      validityExpiry = new Date(now.getTime() + ((i % 6) + 1) * oneDayMs);
      subStatus = 'EXPIRING_SOON';
    } else if (i % 7 === 3) {
      // Within 15 days
      validityExpiry = new Date(now.getTime() + ((i % 7) + 8) * oneDayMs);
      subStatus = 'EXPIRING_SOON';
    } else if (i % 30 === 0) {
      // Unknown validity
      validityExpiry = null;
      subStatus = 'UNKNOWN';
    } else {
      // Active beyond
      validityExpiry = new Date(now.getTime() + (30 + (i % 250)) * oneDayMs);
      subStatus = 'ACTIVE';
    }

    // Location waypoint
    const wp = waypoints[i % waypoints.length];
    const jitterLat = (Math.random() - 0.5) * 0.08;
    const jitterLon = (Math.random() - 0.5) * 0.08;
    const lat = wp.lat + jitterLat;
    const lon = wp.lon + jitterLon;
    const speed = deviceStatus === 'INSTALLED' && i % 3 !== 0 ? Math.floor(25 + Math.random() * 55) : 0;
    const ignition = speed > 0;
    const heading = Math.floor(Math.random() * 360);

    let connStatus = 'ONLINE';
    if (deviceStatus !== 'INSTALLED') {
      connStatus = 'NEVER_SEEN';
    } else if (i % 15 === 0) {
      connStatus = 'OFFLINE';
    } else if (i % 8 === 0) {
      connStatus = 'STALE';
    }

    // Create Device
    const dev = await prisma.device.create({
      data: {
        imei,
        serialNumber,
        oemId: oem.id,
        modelId: model.id,
        vendorRegistrationId: vr.id,
        status: deviceStatus,
        inventoryLocationId: branch.id,
        batchNumber: `BATCH-2026-Q${(i % 4) + 1}`,
        supplierName: oem.name,
        warrantyExpiryDate: new Date(now.getTime() + 365 * oneDayMs),
      },
    });

    // Whitelist Request
    await prisma.whitelistRequest.create({
      data: {
        deviceId: dev.id,
        step: 5,
        status: whitelistStatus,
        redisSyncStatus: redisSyncStatus,
        idempotencyKey: `whitelist-seed-${dev.id}`,
        stateDepartmentAssociationId: assocMhRto.id,
        submittedByUserId: adminUser.id,
        reviewedByUserId: whitelistStatus === 'APPROVED' ? adminUser.id : null,
        reviewedAt: whitelistStatus === 'APPROVED' ? now : null,
        approvalReason: whitelistStatus === 'APPROVED' ? 'Initial verified inventory batch' : null,
      },
    });

    // eSIM Profile & Subscription
    const esim = await prisma.esimProfile.create({
      data: {
        deviceId: dev.id,
        providerId: provider.id,
        iccid: `8991${String(i).padStart(14, '0')}`,
        eid: `89049032${String(i).padStart(20, '0')}`,
        msisdn: `98${String(10000000 + i).slice(0, 8)}`,
        providerRef: `REF-${provider.code}-${i}`,
        isActive: true,
      },
    });

    const sub = await prisma.subscription.create({
      data: {
        profileId: esim.id,
        planId: planAirtel1Yr.id,
        startDate: new Date(now.getTime() - 60 * oneDayMs),
        validityExpiry: validityExpiry,
        status: subStatus,
        lastSyncAt: new Date(now.getTime() - 2 * 60 * 60 * 1000),
      },
    });

    // Assign Customer for INSTALLED devices
    if (deviceStatus === 'INSTALLED') {
      const assignedCust = createdCustomers[i % createdCustomers.length];
      await prisma.customerDeviceAssignment.create({
        data: {
          customerId: assignedCust.id,
          deviceId: dev.id,
          assignedAt: new Date(now.getTime() - 30 * oneDayMs),
          installerName: 'Ramesh Technician (DL Hub)',
        },
      });

      // Latest Position
      await prisma.latestDevicePosition.create({
        data: {
          deviceId: dev.id,
          latitude: lat,
          longitude: lon,
          speedKph: speed,
          headingDeg: heading,
          ignition: ignition,
          batteryVoltage: 12.6,
          satelliteCount: 12,
          eventTime: new Date(now.getTime() - (connStatus === 'ONLINE' ? 30 * 1000 : 3600 * 1000)),
          connectivityStatus: connStatus,
        },
      });

      // Initial Payment Receipt & Recharge Order for first 50 devices
      if (i <= 50) {
        const rcpt = await prisma.paymentReceipt.create({
          data: {
            receiptNumber: `RCP-2026-${String(i).padStart(4, '0')}`,
            customerId: assignedCust.id,
            deviceId: dev.id,
            amountPaise: BigInt(120000), // Rs. 1,200
            paymentDate: new Date(now.getTime() - 10 * oneDayMs),
            paymentMethod: i % 2 === 0 ? 'UPI' : 'BANK_TRANSFER',
            referenceNumber: `UTR202609${String(100000 + i)}`,
            status: 'POSTED',
            postedByUserId: adminUser.id,
          },
        });

        await prisma.rechargeOrder.create({
          data: {
            orderNumber: `RCH-2026-${String(i).padStart(4, '0')}`,
            deviceId: dev.id,
            subscriptionId: sub.id,
            planId: planAirtel1Yr.id,
            paymentReceiptId: rcpt.id,
            amountPaise: BigInt(120000),
            orderStatus: 'SUCCESSFUL',
            providerTransactionRef: `TXN-AIR-${String(800000 + i)}`,
          },
        });
      }
    }

    if (i % 200 === 0) {
      console.log(`Seeded ${i}/1000 devices...`);
    }
  }

  console.log(`--- Seed Complete: Successfully seeded 1,000 devices, ${activeImeisForRedis.length} approved for Redis whitelist ---`);
}

main()
  .catch((e) => {
    console.error('Seed Error:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
