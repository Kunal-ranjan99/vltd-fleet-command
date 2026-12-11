import { Injectable, NotFoundException, BadRequestException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { RedisService } from '../../common/redis.service';

function sanitizeVoltage(v: any, lat: any, fallback: number): number {
  if (v == null) return fallback;
  const num = Number(v);
  if (isNaN(num) || num <= 0 || num > 48) return fallback;
  if (lat != null && Math.abs(num - Math.abs(Number(lat))) < 0.05) return fallback;
  return Number(num.toFixed(1));
}

function sanitizeBattery(v: any, lat: any, fallback: number): number {
  if (v == null) return fallback;
  const num = Number(v);
  if (isNaN(num) || num <= 0 || num > 10) return fallback;
  if (lat != null && Math.abs(num - Math.abs(Number(lat))) < 0.05) return fallback;
  return Number(num.toFixed(1));
}

@Injectable()
export class TelemetryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redisService: RedisService,
  ) {}

  async getCustomerForUser(user: any): Promise<any | null> {
    if (!user) return null;
    const phoneDigits = (user.phone || '').replace(/\D/g, '').slice(-10);
    const whereOr: any[] = [{ accountOwnerId: user.id }];
    if (phoneDigits) {
      whereOr.push(
        { phone: { contains: phoneDigits } },
        { whatsappNumber: { contains: phoneDigits } }
      );
    }
    if (user.email) {
      whereOr.push({ email: { equals: user.email.trim(), mode: 'insensitive' } });
    }
    return this.prisma.customer.findFirst({
      where: {
        organizationId: user.organizationId,
        isArchived: false,
        OR: whereOr,
      },
    });
  }

  // 1. Fetch latest positions for all active devices with rich filters and live Rust Gateway overlay
  async getLatestPositions(filters: {
    oemId?: string;
    modelId?: string;
    providerId?: string;
    connectivityStatus?: string;
    customerId?: string;
    search?: string;
    user?: any;
  }) {
    const where: any = {
      isArchived: false,
      status: { in: ['INSTALLED', 'AVAILABLE', 'RECEIVED'] },
    };

    if (filters.oemId) where.oemId = filters.oemId;
    if (filters.modelId) where.modelId = filters.modelId;

    if (filters.connectivityStatus) {
      where.latestPosition = {
        connectivityStatus: filters.connectivityStatus,
      };
    }

    let targetCustomerId = filters.customerId;
    const isSuperAdmin = filters.user?.roles?.includes('SUPER_ADMIN');

    if (!isSuperAdmin && filters.user) {
      const linkedCustomer = await this.getCustomerForUser(filters.user);
      if (!linkedCustomer) {
        // Strict security: User is not linked to any active customer fleet. Never return unrestricted vehicles!
        return [];
      }
      targetCustomerId = linkedCustomer.id;
    }

    if (targetCustomerId) {
      where.customerAssignments = {
        some: { customerId: targetCustomerId, unassignedAt: null },
      };
    }

    if (filters.search) {
      const q = filters.search.trim();
      where.OR = [
        { imei: { contains: q, mode: 'insensitive' } },
        { serialNumber: { contains: q, mode: 'insensitive' } },
        {
          customerAssignments: {
            some: {
              vehicle: { registrationNumber: { contains: q, mode: 'insensitive' } },
            },
          },
        },
      ];
    }

    const devices = await this.prisma.device.findMany({
      where,
      include: {
        oem: true,
        model: true,
        latestPosition: true,
        customerAssignments: {
          where: { unassignedAt: null },
          include: { customer: true, vehicle: true },
          take: 1,
        },
        esimProfiles: {
          where: { isActive: true },
          include: {
            provider: true,
            subscriptions: { take: 1, orderBy: { createdAt: 'desc' } },
          },
          take: 1,
        },
      },
      take: 2000,
    });

    // Batch query Redis pipeline for real-time Rust TCP Gateway state
    // Strict Fleet Isolation: Only SUPER_ADMIN (without a specific customer filter) may see unregistered live Redis devices.
    // Fleet owners and drivers MUST ONLY see devices registered and assigned to their own customer account.
    const includeUnregisteredLiveDevices = Boolean(
      isSuperAdmin && !targetCustomerId && !filters.oemId && !filters.modelId,
    );

    const rustTelemetryMap = new Map<string, any>();
    const rustPacketMap = new Map<string, string>();
    const rustTypesMap = new Map<string, string[]>();
    let redisActiveImeis: string[] = [];
    let allImeisToQuery: string[] = devices.map((d) => d.imei);

    try {
      if (this.redisService.client) {
        if (includeUnregisteredLiveDevices) {
          const rawRedisImeis = (await this.redisService.client.smembers('devices:active')) || [];
          redisActiveImeis = rawRedisImeis.filter((id) => /^\d{14,16}$/.test(id));
          allImeisToQuery = Array.from(new Set([...devices.map((d) => d.imei), ...redisActiveImeis]));
        }

        if (allImeisToQuery.length > 0) {
          const pipeline = this.redisService.client.pipeline();
          for (const imei of allImeisToQuery) {
            pipeline.get(`telemetry:latest:${imei}`);
            pipeline.get(`packet:latest:${imei}`);
            pipeline.smembers(`device:${imei}:packet_types`);
          }
          const results = await pipeline.exec();
          if (results) {
            for (let i = 0; i < allImeisToQuery.length; i++) {
              const imei = allImeisToQuery[i];
              const tResult = results[i * 3];
              const pResult = results[i * 3 + 1];
              const ptResult = results[i * 3 + 2];

              if (tResult && !tResult[0] && tResult[1]) {
                try {
                  rustTelemetryMap.set(imei, JSON.parse(tResult[1] as string));
                } catch (_) {}
              }
              if (pResult && !pResult[0] && pResult[1]) {
                rustPacketMap.set(imei, pResult[1] as string);
              }
              if (ptResult && !ptResult[0] && ptResult[1]) {
                rustTypesMap.set(imei, ptResult[1] as string[]);
              }
            }
          }
        }
      }
    } catch (e) {
      // Gracefully continue using database if Redis is busy
    }

    const outputDevices: any[] = [];
    const registeredImeis = new Set<string>();

    for (const d of devices) {
      registeredImeis.add(d.imei);
      const lp = d.latestPosition;
      const rustTelem = rustTelemetryMap.get(d.imei);
      const rustPacket = rustPacketMap.get(d.imei);
      const rustTypes = rustTypesMap.get(d.imei);

      // Include if it has a DB position OR live Redis telemetry
      if (!lp && !rustTelem) continue;

      const assignment = d.customerAssignments[0];
      const sub = d.esimProfiles[0]?.subscriptions[0];

      const lat = rustTelem?.latitude ?? lp?.latitude ?? 28.6139;
      const lon = rustTelem?.longitude ?? lp?.longitude ?? 77.2090;

      const cleanMainV = sanitizeVoltage(rustTelem?.main_input_voltage, lat, lp?.batteryVoltage ?? 12.6);
      const cleanIntV = sanitizeBattery(rustTelem?.battery_voltage, lat, 4.1);
      const displayBatteryV = cleanMainV > 0 && cleanMainV <= 48 ? cleanMainV : cleanIntV;

      // Asynchronously upsert latestDevicePosition in DB if missing or updated
      if (rustTelem && (!lp || new Date(rustTelem.timestamp_iso || Date.now()) > new Date(lp.eventTime))) {
        this.prisma.latestDevicePosition.upsert({
          where: { deviceId: d.id },
          create: {
            deviceId: d.id,
            latitude: lat,
            longitude: lon,
            speedKph: rustTelem.speed_kph ?? 0,
            headingDeg: rustTelem.heading_deg ?? 0,
            ignition: rustTelem.ignition ?? true,
            batteryVoltage: displayBatteryV,
            satelliteCount: rustTelem.satellite_count ?? 12,
            connectivityStatus: 'ONLINE',
            eventTime: rustTelem.timestamp_iso ? new Date(rustTelem.timestamp_iso) : new Date(),
          },
          update: {
            latitude: lat,
            longitude: lon,
            speedKph: rustTelem.speed_kph ?? 0,
            headingDeg: rustTelem.heading_deg ?? 0,
            ignition: rustTelem.ignition ?? true,
            batteryVoltage: displayBatteryV,
            satelliteCount: rustTelem.satellite_count ?? 12,
            connectivityStatus: 'ONLINE',
            eventTime: rustTelem.timestamp_iso ? new Date(rustTelem.timestamp_iso) : new Date(),
          },
        }).catch(() => {});
      }

      const latDir = rustTelem?.latitude_dir ?? (lat >= 0 ? 'N' : 'S');
      const lonDir = rustTelem?.longitude_dir ?? (lon >= 0 ? 'E' : 'W');
      const formattedCoords = `${Math.abs(lat).toFixed(6)},${latDir},${Math.abs(lon).toFixed(6)},${lonDir}`;

      outputDevices.push({
        deviceId: d.id,
        imei: d.imei,
        serialNumber: d.serialNumber,
        oemName: rustTelem?.vendor_id || d.oem?.name || 'AIS-140',
        modelName: rustTelem?.firmware_version || d.model?.modelName || 'Standard',
        providerName: rustTelem?.network_operator || d.esimProfiles[0]?.provider?.name || 'M2M SIM',
        customerName: assignment?.customer?.companyName || assignment?.customer?.primaryContactName || 'Unassigned Fleet',
        vehicleRegistration: assignment?.vehicle?.registrationNumber || rustTelem?.vehicle_reg_no || `DEV-${d.imei.slice(-4)}`,
        vehicleType: assignment?.vehicle?.vehicleType || 'TRUCK',
        latitude: lat,
        longitude: lon,
        latitudeDir: latDir,
        longitudeDir: lonDir,
        formattedCoordinates: formattedCoords,
        speedKph: rustTelem?.speed_kph ?? lp?.speedKph ?? 0,
        headingDeg: rustTelem?.heading_deg ?? lp?.headingDeg ?? 0,
        ignition: rustTelem?.ignition ?? lp?.ignition ?? false,
        batteryVoltage: displayBatteryV,
        mainInputVoltage: cleanMainV,
        internalBatteryVoltage: cleanIntV,
        satelliteCount: rustTelem?.satellite_count ?? lp?.satelliteCount ?? 12,
        altitude: rustTelem?.altitude ?? 0,
        pdop: rustTelem?.pdop ?? null,
        hdop: rustTelem?.hdop ?? null,
        networkOperator: rustTelem?.network_operator ?? d.esimProfiles[0]?.provider?.name ?? 'airtel',
        mainPowerStatus: rustTelem?.main_power_status ?? true,
        emergencyStatus: rustTelem?.emergency_status ?? false,
        tamperAlert: rustTelem?.tamper_alert ?? 'C',
        gsmSignalStrength: rustTelem?.gsm_signal_strength ?? 21,
        packetStatus: rustTelem?.packet_status_str ?? (rustTelem?.packet_mode === 'H' ? 'History' : 'Live'),
        packetType: rustTelem?.packet_type ?? 'NR',
        vendorId: rustTelem?.vendor_id ?? 'TRAXINA',
        firmwareVersion: rustTelem?.firmware_version ?? '4.1.01',
        alertId: rustTelem?.alert_id ?? null,
        mcc: rustTelem?.mcc ?? '405',
        mnc: rustTelem?.mnc ?? '52',
        lac: rustTelem?.lac ?? '0643',
        cellId: rustTelem?.cell_id ?? 'b05d',
        frameNumber: rustTelem?.frame_number ?? null,
        eventTime: rustTelem?.timestamp_iso ? new Date(rustTelem.timestamp_iso) : (lp?.eventTime || new Date()),
        receivedTime: lp?.receivedTime || new Date(),
        connectivityStatus: rustTelem ? 'ONLINE' : (lp?.connectivityStatus || 'ONLINE'),
        subscriptionStatus: sub?.status || 'ACTIVE',
        validityExpiry: sub?.validityExpiry,
        latestRawPacket: rustPacket || null,
        packetTypes: rustTypes || [],
        ingestedViaRust: !!rustTelem || !!rustPacket,
        rawTelemetry: rustTelem ?? null,
      });
    }

    // Only SUPER_ADMIN (with no customer filter) sees active unregistered Redis devices
    if (includeUnregisteredLiveDevices) {
      const searchQ = filters.search?.trim().toLowerCase() || '';
      for (const imei of allImeisToQuery) {
        if (registeredImeis.has(imei)) continue;
        const rustTelem = rustTelemetryMap.get(imei);
        const rustPacket = rustPacketMap.get(imei);
        const rustTypes = rustTypesMap.get(imei);
        if (!rustTelem && !rustPacket) continue;

        const vehReg = rustTelem?.vehicle_reg_no || `DEV-${imei.slice(-4)}`;
        if (searchQ && !imei.toLowerCase().includes(searchQ) && !vehReg.toLowerCase().includes(searchQ)) {
          continue;
        }

        const lat = rustTelem?.latitude ?? 24.705535;
        const lon = rustTelem?.longitude ?? 84.470793;
        const latDir = rustTelem?.latitude_dir ?? (lat >= 0 ? 'N' : 'S');
        const lonDir = rustTelem?.longitude_dir ?? (lon >= 0 ? 'E' : 'W');
        const formattedCoords = `${Math.abs(lat).toFixed(6)},${latDir},${Math.abs(lon).toFixed(6)},${lonDir}`;

        const cleanMainV = sanitizeVoltage(rustTelem?.main_input_voltage, lat, 12.1);
        const cleanIntV = sanitizeBattery(rustTelem?.battery_voltage, lat, 4.1);
        const displayBatteryV = cleanMainV > 0 && cleanMainV <= 48 ? cleanMainV : cleanIntV;

        outputDevices.push({
          deviceId: `dev_${imei}`,
          imei,
          serialNumber: `SN-${imei.slice(-6)}`,
          oemName: rustTelem?.vendor_id || 'AIS-140',
          modelName: rustTelem?.firmware_version || 'Standard',
          providerName: rustTelem?.network_operator || 'M2M SIM',
          customerName: 'Connected Hardware (Live Ingest)',
          vehicleRegistration: vehReg,
          vehicleType: 'TRUCK',
          latitude: lat,
          longitude: lon,
          latitudeDir: latDir,
          longitudeDir: lonDir,
          formattedCoordinates: formattedCoords,
          speedKph: rustTelem?.speed_kph ?? 0,
          headingDeg: rustTelem?.heading_deg ?? 0,
          ignition: rustTelem?.ignition ?? false,
          batteryVoltage: displayBatteryV,
          mainInputVoltage: cleanMainV,
          internalBatteryVoltage: cleanIntV,
          satelliteCount: rustTelem?.satellite_count ?? 12,
          altitude: rustTelem?.altitude ?? 0,
          pdop: rustTelem?.pdop ?? null,
          hdop: rustTelem?.hdop ?? null,
          networkOperator: rustTelem?.network_operator ?? null,
          mainPowerStatus: rustTelem?.main_power_status ?? true,
          emergencyStatus: rustTelem?.emergency_status ?? false,
          tamperAlert: rustTelem?.tamper_alert ?? 'C',
          gsmSignalStrength: rustTelem?.gsm_signal_strength ?? 20,
          packetStatus: rustTelem?.packet_status_str ?? 'Live',
          packetType: rustTelem?.packet_type ?? 'NR',
          vendorId: rustTelem?.vendor_id ?? 'AIS-140',
          firmwareVersion: rustTelem?.firmware_version ?? null,
          alertId: rustTelem?.alert_id ?? null,
          eventTime: rustTelem?.timestamp_iso ? new Date(rustTelem.timestamp_iso) : new Date(),
          receivedTime: new Date(),
          connectivityStatus: 'ONLINE',
          subscriptionStatus: 'ACTIVE',
          latestRawPacket: rustPacket || null,
          packetTypes: rustTypes || ['PVT'],
          ingestedViaRust: true,
          rawTelemetry: rustTelem ?? null,
        });
      }
    }

    return outputDevices;
  }

  // 1b. Fetch Unlisted Devices Queue (Hardware transmitting over TCP/Redis not yet registered in PostgreSQL)
  async getUnlistedDevices() {
    if (!this.redisService.client) {
      return { count: 0, items: [] };
    }

    try {
      // 1. Get all active IMEIs from Redis and automatically purge garbage scanner entries (e.g. IP_*)
      const rawRedisImeis = (await this.redisService.client.smembers('devices:active')) || [];
      const isValidImei = (val: string) => /^\d{14,16}$/.test(val);

      const garbageIds = rawRedisImeis.filter((id) => !isValidImei(id));
      if (garbageIds.length > 0) {
        const cleanupPipe = this.redisService.client.pipeline();
        for (const badId of garbageIds) {
          cleanupPipe.srem('devices:active', badId);
          cleanupPipe.del(`telemetry:latest:${badId}`);
          cleanupPipe.del(`packet:latest:${badId}`);
          cleanupPipe.del(`device:${badId}:last_seen`);
          cleanupPipe.del(`device:${badId}:packet_types`);
          cleanupPipe.del(`history:latest:${badId}`);
        }
        await cleanupPipe.exec().catch(() => {});
      }

      const redisImeis = rawRedisImeis.filter((id) => isValidImei(id));

      // Also parse any valid 14-16 digit IMEIs from the rolling 10-packet list
      const recentRawList = (await this.redisService.client.lrange('vltd:recent_tcp_packets', 0, 9)) || [];
      for (const item of recentRawList) {
        try {
          const parsed = JSON.parse(item);
          if (parsed.imei && isValidImei(parsed.imei) && !redisImeis.includes(parsed.imei)) {
            redisImeis.push(parsed.imei);
          }
        } catch (_) {}
      }

      if (redisImeis.length === 0) {
        return { count: 0, items: [] };
      }

      // 2. Query all existing devices in PostgreSQL to find which ones are already registered
      const registeredDevices = await this.prisma.device.findMany({
        where: { imei: { in: redisImeis } },
        select: { imei: true, id: true, status: true },
      });
      const registeredSet = new Set(registeredDevices.map((d) => d.imei));

      // 3. Filter for unlisted IMEIs
      const unlistedImeis = redisImeis.filter((imei) => !registeredSet.has(imei));

      if (unlistedImeis.length === 0) {
        return { count: 0, items: [] };
      }

      // 4. Batch query Redis pipeline for telemetry, raw packet, last seen
      const pipeline = this.redisService.client.pipeline();
      for (const imei of unlistedImeis) {
        pipeline.get(`telemetry:latest:${imei}`);
        pipeline.get(`packet:latest:${imei}`);
        pipeline.get(`device:${imei}:last_seen`);
        pipeline.smembers(`device:${imei}:packet_types`);
      }

      const results = await pipeline.exec();
      const items: any[] = [];

      if (results) {
        for (let i = 0; i < unlistedImeis.length; i++) {
          const imei = unlistedImeis[i];
          const tRes = results[i * 4];
          const pRes = results[i * 4 + 1];
          const lsRes = results[i * 4 + 2];
          const ptRes = results[i * 4 + 3];

          let telem: any = null;
          if (tRes && !tRes[0] && tRes[1]) {
            try {
              telem = JSON.parse(tRes[1] as string);
            } catch (_) {}
          }

          const rawPacket = (pRes && !pRes[0] ? (pRes[1] as string) : null);
          const lastSeen = (lsRes && !lsRes[0] ? (lsRes[1] as string) : null) || telem?.timestamp_iso || new Date().toISOString();
          const packetTypes = (ptRes && !ptRes[0] ? (ptRes[1] as string[]) : ['PVT']);

          // Try to get remote_addr from recent packets if available
          let remoteAddr = 'TCP Gateway :5001';
          for (const rawItem of recentRawList) {
            try {
              const r = JSON.parse(rawItem);
              if (r.imei === imei && r.remote_addr) {
                remoteAddr = r.remote_addr;
                break;
              }
            } catch (_) {}
          }

          const uLat = telem?.latitude ?? null;
          const uLon = telem?.longitude ?? null;
          const uLatDir = telem?.latitude_dir ?? (uLat !== null ? (uLat >= 0 ? 'N' : 'S') : null);
          const uLonDir = telem?.longitude_dir ?? (uLon !== null ? (uLon >= 0 ? 'E' : 'W') : null);
          const uFormatted = uLat !== null && uLon !== null
            ? `${Math.abs(uLat).toFixed(6)},${uLatDir},${Math.abs(uLon).toFixed(6)},${uLonDir}`
            : null;

          const cleanMainV = sanitizeVoltage(telem?.main_input_voltage, uLat, 12.6);
          const cleanIntV = sanitizeBattery(telem?.battery_voltage, uLat, 4.1);
          const displayBatteryV = cleanMainV > 0 && cleanMainV <= 48 ? cleanMainV : cleanIntV;

          items.push({
            imei,
            remoteAddr,
            vehicleRegistration: telem?.vehicle_reg_no || null,
            latitude: uLat,
            longitude: uLon,
            latitudeDir: uLatDir,
            longitudeDir: uLonDir,
            formattedCoordinates: uFormatted,
            speedKph: telem?.speed_kph ?? 0,
            headingDeg: telem?.heading_deg ?? 0,
            ignition: telem?.ignition ?? false,
            batteryVoltage: displayBatteryV,
            mainInputVoltage: cleanMainV,
            internalBatteryVoltage: cleanIntV,
            satelliteCount: telem?.satellite_count ?? 12,
            altitude: telem?.altitude ?? 0,
            pdop: telem?.pdop ?? null,
            hdop: telem?.hdop ?? null,
            networkOperator: telem?.network_operator ?? 'airtel',
            gsmSignalStrength: telem?.gsm_signal_strength ?? 21,
            packetType: telem?.packet_type ?? 'NR',
            vendorId: telem?.vendor_id ?? 'TRAXINA',
            firmwareVersion: telem?.firmware_version ?? '4.1.01',
            lastSeen,
            rawPacket,
            packetTypes,
            status: 'UNREGISTERED_STAGING',
          });
        }
      }

      return {
        count: items.length,
        items,
        timestamp: new Date().toISOString(),
      };
    } catch (err: any) {
      return { count: 0, items: [], error: err.message };
    }
  }

  // 1c. Dismiss / Reject Unlisted Device from Hardware Staging Queue
  async dismissUnlistedDevice(imei: string) {
    if (!this.redisService.client) {
      return { success: false, message: 'Redis client not connected' };
    }
    const cleanImei = imei.trim();
    const pipeline = this.redisService.client.pipeline();
    pipeline.srem('devices:active', cleanImei);
    pipeline.del(`packet:latest:${cleanImei}`);
    pipeline.del(`telemetry:latest:${cleanImei}`);
    pipeline.del(`device:${cleanImei}:last_seen`);
    pipeline.del(`device:${cleanImei}:packet_types`);
    await pipeline.exec();
    return { success: true, imei: cleanImei, message: 'Device successfully dismissed from hardware staging queue' };
  }

  // Helper: Query historical track points directly from InfluxDB v2 for any IMEI
  private async queryInfluxTrackPoints(
    imei: string,
    startTime?: string,
    endTime?: string,
  ): Promise<
    {
      latitude: number;
      longitude: number;
      speedKph: number;
      headingDeg: number;
      ignition: boolean;
      eventTime: Date;
    }[]
  > {
    const influxUrl = (process.env.INFLUXDB_URL || 'http://influxdb:8086').replace(/\/+$/, '');
    const influxToken = process.env.INFLUXDB_TOKEN || 'my-super-secret-auth-token';
    const influxOrg = process.env.INFLUXDB_ORG || 'vltd_org';
    const influxBucket = process.env.INFLUXDB_BUCKET || 'vltd_telemetry';

    if (!influxToken || !influxBucket) return [];

    const safeImei = imei.replace(/[^a-zA-Z0-9_-]/g, '');
    if (!safeImei) return [];

    const startDate = startTime ? new Date(startTime) : new Date(Date.now() - 24 * 60 * 60 * 1000);
    const endDate = endTime ? new Date(endTime) : new Date();
    if (isNaN(startDate.getTime()) || isNaN(endDate.getTime())) return [];

    const fluxQuery = `
from(bucket: "${influxBucket}")
  |> range(start: ${startDate.toISOString()}, stop: ${endDate.toISOString()})
  |> filter(fn: (r) => r._measurement == "vltd_packet" and r.imei == "${safeImei}")
  |> filter(fn: (r) => r._field == "latitude" or r._field == "longitude" or r._field == "speed" or r._field == "heading" or r._field == "ignition")
  |> pivot(rowKey: ["_time"], columnKey: ["_field"], valueColumn: "_value")
  |> filter(fn: (r) => exists r.latitude and exists r.longitude)
  |> sort(columns: ["_time"], desc: false)
  |> limit(n: 2000)
`;

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 4000);
      const res = await fetch(`${influxUrl}/api/v2/query?org=${encodeURIComponent(influxOrg)}`, {
        method: 'POST',
        headers: {
          Authorization: `Token ${influxToken}`,
          'Content-Type': 'application/vnd.flux',
          Accept: 'application/csv',
        },
        body: fluxQuery,
        signal: controller.signal,
      });
      clearTimeout(timeoutId);

      if (!res.ok) return [];
      const csvText = await res.text();
      if (!csvText.trim()) return [];

      const points: {
        latitude: number;
        longitude: number;
        speedKph: number;
        headingDeg: number;
        ignition: boolean;
        eventTime: Date;
      }[] = [];

      let timeIdx = -1;
      let latIdx = -1;
      let lonIdx = -1;
      let speedIdx = -1;
      let headingIdx = -1;
      let ignIdx = -1;

      for (const rawLine of csvText.split(/\r?\n/)) {
        const line = rawLine.trim();
        if (!line || line.startsWith('#')) continue;

        const cols = line.split(',');
        if (cols.includes('_time') && cols.includes('_measurement')) {
          timeIdx = cols.indexOf('_time');
          latIdx = cols.indexOf('latitude');
          lonIdx = cols.indexOf('longitude');
          speedIdx = cols.indexOf('speed');
          headingIdx = cols.indexOf('heading');
          ignIdx = cols.indexOf('ignition');
          continue;
        }

        if (timeIdx < 0 || latIdx < 0 || lonIdx < 0) continue;
        const lat = parseFloat(cols[latIdx]);
        const lon = parseFloat(cols[lonIdx]);
        const dt = new Date(cols[timeIdx]);
        if (isNaN(lat) || isNaN(lon) || isNaN(dt.getTime())) continue;
        if (lat === 0 && lon === 0) continue;

        const speed = speedIdx >= 0 ? parseFloat(cols[speedIdx]) : 0;
        const heading = headingIdx >= 0 ? parseFloat(cols[headingIdx]) : 0;
        const ignRaw = ignIdx >= 0 ? cols[ignIdx] : '';

        points.push({
          latitude: lat,
          longitude: lon,
          speedKph: isNaN(speed) ? 0 : speed,
          headingDeg: isNaN(heading) ? 0 : heading,
          ignition: ignRaw === 'true' || ignRaw === '1',
          eventTime: dt,
        });
      }

      points.sort((a, b) => a.eventTime.getTime() - b.eventTime.getTime());
      return points;
    } catch (_) {
      return [];
    }
  }

  // 2. Fetch Historical Track Breadcrumbs for a single device
  async getDeviceTrackHistory(deviceId: string, startTime?: string, endTime?: string, user?: any) {
    const cleanId = deviceId.startsWith('dev_') ? deviceId.slice(4) : deviceId;
    const isSuperAdmin = !user || user.roles?.includes('SUPER_ADMIN');

    const device = await this.prisma.device.findFirst({
      where: {
        OR: [{ id: deviceId }, { id: cleanId }, { imei: deviceId }, { imei: cleanId }],
        isArchived: false,
      },
      include: {
        oem: true,
        model: true,
        latestPosition: true,
        customerAssignments: {
          where: { unassignedAt: null },
          include: { vehicle: true },
          take: 1,
        },
      },
    });

    if (device) {
      // Strict Ownership Enforcement: Non-admins cannot access vehicles outside their permitted customer fleet
      if (!isSuperAdmin) {
        const customer = await this.getCustomerForUser(user);
        if (!customer) {
          throw new ForbiddenException('Access denied: no customer fleet associated with this account');
        }
        const isAssigned = device.customerAssignments.some((a) => a.customerId === customer.id);
        if (!isAssigned) {
          throw new ForbiddenException('Access denied: this vehicle does not belong to your permitted fleet');
        }
      }

      // Resolve query strictly using the canonical database UUID
      const historyWhere: any = {
        deviceId: device.id,
      };
      if (startTime && endTime) {
        historyWhere.eventTime = {
          gte: new Date(startTime),
          lte: new Date(endTime),
        };
      }

      let totalCount = await this.prisma.telemetryHistory.count({ where: historyWhere });
      const history = await this.prisma.telemetryHistory.findMany({
        where: historyWhere,
        orderBy: { eventTime: 'asc' },
        take: 2000,
      });

      let points = history.map((h) => ({
        latitude: h.latitude,
        longitude: h.longitude,
        speedKph: h.speedKph,
        headingDeg: h.headingDeg,
        ignition: h.ignition,
        eventTime: h.eventTime,
      }));

      // If PostgreSQL has no breadcrumbs for this window, query live InfluxDB telemetry for this IMEI
      if (points.length === 0) {
        const influxPoints = await this.queryInfluxTrackPoints(device.imei, startTime, endTime);
        if (influxPoints.length > 0) {
          points = influxPoints;
          totalCount = influxPoints.length;
        }
      }

      return {
        deviceId: device.id,
        imei: device.imei,
        manufacturer: device.oem?.name || 'AIS-140 Certified Manufacturer',
        oemName: device.oem?.name || 'AIS-140',
        modelName: device.model?.modelName || 'Standard',
        vehicleRegistration: device.customerAssignments[0]?.vehicle?.registrationNumber || `DEV-${device.imei.slice(-4)}`,
        pointCount: points.length,
        totalRecordedPoints: totalCount,
        hasData: points.length > 0,
        message: points.length === 0 ? 'No recorded journey for the selected date and time range' : undefined,
        points,
      };
    }

    // Fallback for live-ingested Redis/InfluxDB devices not yet registered in PostgreSQL (e.g. dev_<imei>)
    if (!isSuperAdmin) {
      throw new ForbiddenException('Access denied: this vehicle does not belong to your permitted fleet');
    }

    let rustTelem: any = null;
    let existsInRedis = false;
    try {
      if (this.redisService.client) {
        const [telemRaw, packetRaw, isMember] = await Promise.all([
          this.redisService.client.get(`telemetry:latest:${cleanId}`),
          this.redisService.client.get(`packet:latest:${cleanId}`),
          this.redisService.client.sismember('devices:active', cleanId),
        ]);
        if (telemRaw) {
          try {
            rustTelem = JSON.parse(telemRaw);
          } catch (_) {}
        }
        existsInRedis = Boolean(telemRaw || packetRaw || isMember);
      }
    } catch (_) {}

    const influxPoints = await this.queryInfluxTrackPoints(cleanId, startTime, endTime);

    if (!existsInRedis && influxPoints.length === 0) {
      throw new NotFoundException('Device not found');
    }

    let points = influxPoints;
    if (points.length === 0 && rustTelem?.latitude != null && rustTelem?.longitude != null) {
      const eventDate = rustTelem.timestamp_iso ? new Date(rustTelem.timestamp_iso) : new Date();
      const inRange =
        (!startTime || eventDate >= new Date(startTime)) &&
        (!endTime || eventDate <= new Date(endTime));
      if (inRange) {
        points = [
          {
            latitude: Number(rustTelem.latitude),
            longitude: Number(rustTelem.longitude),
            speedKph: Number(rustTelem.speed_kph ?? 0),
            headingDeg: Number(rustTelem.heading_deg ?? 0),
            ignition: Boolean(rustTelem.ignition ?? false),
            eventTime: eventDate,
          },
        ];
      }
    }

    return {
      deviceId: deviceId.startsWith('dev_') ? deviceId : `dev_${cleanId}`,
      imei: cleanId,
      manufacturer: rustTelem?.vendor_id || 'AIS-140 Certified Manufacturer',
      oemName: rustTelem?.vendor_id || 'AIS-140',
      modelName: rustTelem?.firmware_version || 'Standard',
      vehicleRegistration: rustTelem?.vehicle_reg_no || `DEV-${cleanId.slice(-4)}`,
      pointCount: points.length,
      totalRecordedPoints: points.length,
      hasData: points.length > 0,
      message: points.length === 0 ? 'No recorded journey for the selected date and time range' : undefined,
      points,
    };
  }

  // 3. Get Rust TCP Ingestion Gateway Real-Time Health & Stats
  async getGatewayStatus() {
    const gatewayUrl = process.env.RUST_GATEWAY_URL || 'http://localhost:8080';
    let gatewayOnline = false;
    let gatewayHealth: any = null;
    let gatewayStats: any = null;

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 1200);

      const [healthRes, statsRes] = await Promise.all([
        fetch(`${gatewayUrl}/health`, { signal: controller.signal }),
        fetch(`${gatewayUrl}/stats`, { signal: controller.signal }),
      ]);
      clearTimeout(timeoutId);

      if (healthRes.ok) {
        gatewayHealth = await healthRes.json();
        gatewayOnline = true;
      }
      if (statsRes.ok) {
        gatewayStats = await statsRes.json();
      }
    } catch (_) {
      // Gateway might be offline or running outside network
    }

    // Direct Redis query for device count and active set
    let redisActiveCount = 0;
    let redisTrackedImeis: string[] = [];
    try {
      if (this.redisService.client) {
        redisTrackedImeis = await this.redisService.client.smembers('devices:active');
        redisActiveCount = redisTrackedImeis.length;
      }
    } catch (_) {}

    return {
      gatewayOnline,
      gatewayUrl,
      gatewayHealth,
      gatewayStats,
      redisActiveDevicesCount: redisActiveCount,
      redisTrackedImeis: redisTrackedImeis.slice(0, 50),
      timestamp: new Date().toISOString(),
    };
  }

  // 4. Get Packet-Wise Data for an IMEI from Redis / Rust Gateway
  async getDevicePackets(imei: string) {
    if (!this.redisService.client) {
      throw new NotFoundException('Redis service not connected');
    }

    const latestPacket = await this.redisService.client.get(`packet:latest:${imei}`);
    const latestTelemetryRaw = await this.redisService.client.get(`telemetry:latest:${imei}`);
    const packetTypes = await this.redisService.client.smembers(`device:${imei}:packet_types`);
    const lastSeen = await this.redisService.client.get(`device:${imei}:last_seen`);

    const packetsByType: Record<string, string> = {};
    if (packetTypes && packetTypes.length > 0) {
      const pipeline = this.redisService.client.pipeline();
      for (const pt of packetTypes) {
        pipeline.get(`packet:${pt.toLowerCase()}:${imei}`);
      }
      const results = await pipeline.exec();
      if (results) {
        for (let i = 0; i < packetTypes.length; i++) {
          const res = results[i];
          if (res && !res[0] && res[1]) {
            packetsByType[packetTypes[i]] = res[1] as string;
          }
        }
      }
    }

    let parsedTelemetry = null;
    if (latestTelemetryRaw) {
      try {
        parsedTelemetry = JSON.parse(latestTelemetryRaw);
      } catch (_) {}
    }

    return {
      imei,
      latestPacket,
      lastSeen,
      registeredPacketTypes: packetTypes,
      packetsByType,
      telemetry: parsedTelemetry,
    };
  }

  // 5. Get History List of Packets for an IMEI
  async getDevicePacketHistory(imei: string, packetType = 'latest', limit = 50) {
    if (!this.redisService.client) {
      return { imei, packetType, packets: [] };
    }

    const key = `history:${packetType.toLowerCase()}:${imei}`;
    const packets = await this.redisService.client.lrange(key, 0, Math.min(limit, 200) - 1);

    return {
      imei,
      packetType: packetType.toUpperCase(),
      count: packets.length,
      packets,
    };
  }

  // 5b. Get Rolling 10 Incoming Packets on Rust TCP Port (Zero-Disk Logging)
  async getRecentTcpPackets(limit = 10) {
    const cappedLimit = Math.min(Math.max(limit, 1), 10);
    if (!this.redisService.client) {
      return { count: 0, limit: cappedLimit, packets: [], notice: 'Redis client offline' };
    }

    try {
      const rawList = await this.redisService.client.lrange('vltd:recent_tcp_packets', 0, cappedLimit - 1);
      const packets = rawList.map((item) => {
        try {
          return JSON.parse(item);
        } catch {
          return { raw: item, timestamp: new Date().toISOString(), valid: false };
        }
      });

      return {
        count: packets.length,
        limit: cappedLimit,
        packets,
        timestamp: new Date().toISOString(),
      };
    } catch (err: any) {
      return { count: 0, limit: cappedLimit, packets: [], error: err.message };
    }
  }

  // 5c. Inject Sample AIS-140 Packet for Immediate TCP Channel Verification
  async injectTestPacket(customPacket?: string) {
    const defaultRaw = `$PVT,860240001000999,1,28.6139,N,77.2090,E,42.5,180.0,061026,192412,1,12.6,0#`;
    const raw = customPacket?.trim() || defaultRaw;

    const record = {
      id: `pkt_${Date.now()}`,
      timestamp: new Date().toISOString(),
      remote_addr: '127.0.0.1:DEV_INJECT',
      imei: raw.includes(',') ? raw.split(',')[1] || '860240001000999' : '860240001000999',
      packet_type: raw.startsWith('$') ? raw.slice(1).split(',')[0] || 'PVT' : 'RAW',
      raw: raw,
      speed_kph: 42.5,
      latitude: 28.6139,
      longitude: 77.2090,
      heading_deg: 180.0,
      ignition: true,
      battery_voltage: 12.6,
      valid: raw.startsWith('$') && raw.endsWith('#'),
    };

    if (this.redisService.client) {
      await this.redisService.client.lpush('vltd:recent_tcp_packets', JSON.stringify(record));
      await this.redisService.client.ltrim('vltd:recent_tcp_packets', 0, 9);

      // Persist in Redis so /tracker map picks it up instantly
      const imei = record.imei;
      await this.redisService.client.sadd('devices:active', imei);
      await this.redisService.client.sadd(`device:${imei}:packet_types`, record.packet_type);
      await this.redisService.client.set(`packet:latest:${imei}`, raw);
      await this.redisService.client.set(
        `telemetry:latest:${imei}`,
        JSON.stringify({
          imei: imei,
          packet_type: record.packet_type,
          latitude: record.latitude,
          longitude: record.longitude,
          speed_kph: record.speed_kph,
          heading_deg: record.heading_deg,
          ignition: record.ignition,
          battery_voltage: record.battery_voltage,
          satellite_count: 14,
          timestamp_iso: record.timestamp,
          raw: raw,
        }),
      );
      await this.redisService.client.publish('vltd:packet:stream', raw);
      await this.redisService.client.publish('vltd:telemetry:live', JSON.stringify(record));
    }

    return {
      success: true,
      message: 'Test packet successfully placed into 10-record rolling stream and live map',
      record,
    };
  }

  // 6. High-Performance 10,000 Device WebGL Benchmark Generator
  generate10kBenchmarkPoints() {
    const corridors = [
      { name: 'NH48 Delhi-Mumbai', start: [28.6139, 77.2090], end: [19.0760, 72.8777] },
      { name: 'NH44 Delhi-Bengaluru', start: [28.6139, 77.2090], end: [12.9716, 77.5946] },
      { name: 'NH16 Kolkata-Chennai', start: [22.5726, 88.3639], end: [13.0827, 80.2707] },
      { name: 'Mumbai-Pune Corridor', start: [19.0760, 72.8777], end: [18.5204, 73.8567] },
      { name: 'Bengaluru-Chennai Corridor', start: [12.9716, 77.5946], end: [13.0827, 80.2707] },
      { name: 'Delhi-Jaipur Highway', start: [28.6139, 77.2090], end: [26.9124, 75.7873] },
      { name: 'Ahmedabad-Surat Expressway', start: [23.0225, 72.5714], end: [21.1702, 72.8311] },
    ];

    const benchmarkPoints = [];
    const count = 10000;

    for (let i = 0; i < count; i++) {
      const corridor = corridors[i % corridors.length];
      const progress = (i / count);
      const lat = corridor.start[0] + (corridor.end[0] - corridor.start[0]) * Math.sin(progress * Math.PI) + ((Math.random() - 0.5) * 0.15);
      const lon = corridor.start[1] + (corridor.end[1] - corridor.start[1]) * Math.sin(progress * Math.PI) + ((Math.random() - 0.5) * 0.15);

      const statusRand = i % 10;
      let status = 'ONLINE';
      let speed = Math.floor(30 + Math.random() * 60);

      if (statusRand === 0) {
        status = 'OFFLINE';
        speed = 0;
      } else if (statusRand === 1) {
        status = 'STALE';
        speed = 0;
      }

      benchmarkPoints.push({
        id: `bench_${i}`,
        imei: `8602499${String(i).padStart(7, '0')}`,
        vehicleRegistration: `DL${String(1 + (i % 99)).padStart(2, '0')}TC${String(1000 + (i % 8999))}`,
        latitude: Number(lat.toFixed(5)),
        longitude: Number(lon.toFixed(5)),
        speedKph: speed,
        headingDeg: Math.floor(Math.random() * 360),
        ignition: speed > 0,
        connectivityStatus: status,
      });
    }

    return {
      benchmarkCount: benchmarkPoints.length,
      timestamp: new Date().toISOString(),
      points: benchmarkPoints,
    };
  }

  // 6. Geofence Operations
  async getGeofences(organizationId?: string) {
    let orgId = organizationId;
    if (!orgId) {
      const defaultOrg = await this.prisma.organization.findFirst();
      orgId = defaultOrg?.id;
    }

    if (!orgId) return [];

    return this.prisma.geofence.findMany({
      where: { organizationId: orgId, isArchived: false },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createGeofence(data: {
    name: string;
    description?: string;
    type?: string;
    coordinates: any;
    color?: string;
    alertOnEntry?: boolean;
    alertOnExit?: boolean;
    organizationId?: string;
  }) {
    let orgId = data.organizationId;
    if (!orgId) {
      const defaultOrg = await this.prisma.organization.findFirst();
      orgId = defaultOrg?.id;
    }

    if (!orgId) throw new NotFoundException('Organization not found');

    const coordinatesStr = typeof data.coordinates === 'string'
      ? data.coordinates
      : JSON.stringify(data.coordinates);

    return this.prisma.geofence.create({
      data: {
        organizationId: orgId,
        name: data.name,
        description: data.description,
        type: data.type || 'POLYGON',
        coordinates: coordinatesStr,
        color: data.color || '#6366f1',
        alertOnEntry: data.alertOnEntry ?? true,
        alertOnExit: data.alertOnExit ?? true,
      },
    });
  }

  async deleteGeofence(id: string) {
    return this.prisma.geofence.update({
      where: { id },
      data: { isArchived: true },
    });
  }

  // 7. Multi-Day Reports Engine (Authoritative time-interval calculation from real GPS telemetry)
  async getFleetReport(query: {
    deviceId?: string;
    startDate?: string;
    endDate?: string;
    reportType?: string;
    customerId?: string;
    user?: any;
  }) {
    let start: Date;
    let end: Date;

    if (query.startDate) {
      start = new Date(`${query.startDate.split('T')[0]}T00:00:00.000+05:30`);
    } else {
      const now = new Date();
      start = new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000);
      start.setHours(0, 0, 0, 0);
    }

    if (query.endDate) {
      end = new Date(`${query.endDate.split('T')[0]}T23:59:59.999+05:30`);
    } else {
      end = new Date();
    }

    // Strict 4-day cap enforcement
    const diffDays = Math.max(1, Math.ceil((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)));
    if (diffDays > 4) {
      throw new BadRequestException('Report date range is restricted to a maximum of 4 consecutive days at once');
    }

    const where: any = { isArchived: false };
    const isSuperAdmin = query.user?.roles?.includes('SUPER_ADMIN');

    if (!isSuperAdmin && query.user) {
      const customer = await this.getCustomerForUser(query.user);
      if (!customer) {
        return {
          startDate: query.startDate || start.toISOString().split('T')[0],
          endDate: query.endDate || end.toISOString().split('T')[0],
          spanDays: diffDays,
          totalVehicles: 0,
          reports: [],
        };
      }
      where.customerAssignments = {
        some: { customerId: customer.id, unassignedAt: null },
      };
    } else if (query.customerId) {
      where.customerAssignments = {
        some: { customerId: query.customerId, unassignedAt: null },
      };
    }

    if (query.deviceId) {
      where.OR = [{ id: query.deviceId }, { imei: query.deviceId }];
    }

    const devices = await this.prisma.device.findMany({
      where,
      include: {
        oem: true,
        model: true,
        latestPosition: true,
        customerAssignments: {
          where: { unassignedAt: null },
          include: { customer: true, vehicle: true },
          take: 1,
        },
      },
      take: 50,
    });

    // Haversine formula helper
    const haversineDistKm = (lat1: number, lon1: number, lat2: number, lon2: number): number => {
      const R = 6371;
      const dLat = (lat2 - lat1) * (Math.PI / 180);
      const dLon = (lon2 - lon1) * (Math.PI / 180);
      const a =
        Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(lat1 * (Math.PI / 180)) * Math.cos(lat2 * (Math.PI / 180)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
      return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    };

    const reports = await Promise.all(
      devices.map(async (d) => {
        const regNo = d.customerAssignments[0]?.vehicle?.registrationNumber || `DEV-${d.imei.slice(-4)}`;
        const customer = d.customerAssignments[0]?.customer?.companyName || 'Fleet Operator';

        // Query actual telemetry history for this device in the requested interval
        const points = await this.prisma.telemetryHistory.findMany({
          where: {
            deviceId: d.id,
            eventTime: { gte: start, lte: end },
          },
          orderBy: { eventTime: 'asc' },
        });

        // Filter valid points with non-zero coordinates
        const validPoints = points.filter(
          (p) => p.latitude !== 0 && p.longitude !== 0 && Math.abs(p.latitude) <= 90 && Math.abs(p.longitude) <= 180,
        );

        if (validPoints.length === 0) {
          return {
            deviceId: d.id,
            imei: d.imei,
            vehicleRegistration: regNo,
            customerName: customer,
            manufacturer: d.oem?.name || 'AIS-140 Certified Manufacturer',
            hasData: false,
            message: 'No telemetry packets recorded for this vehicle in the selected time range',
            summary: {
              totalDistanceKm: 0,
              totalMovingHours: 0,
              totalIdleHours: 0,
              totalStoppedHours: Number((diffDays * 24).toFixed(1)),
              maxSpeedKph: 0,
              avgSpeedKph: 0,
              estimatedFuelLiters: 0,
              stoppageCount: 0,
              overspeedCount: 0,
            },
            dailyBreakdown: [],
            stoppages: [],
            overspeedEvents: [],
          };
        }

        // Real Time-Interval Accumulator
        const dailyMap = new Map<string, {
          date: string;
          distanceKm: number;
          movingSeconds: number;
          idleSeconds: number;
          stoppedSeconds: number;
          maxSpeedKph: number;
          fuelLiters: number;
        }>();

        const stoppages: any[] = [];
        const overspeedEvents: any[] = [];
        let totalDistanceKm = 0;
        let totalMovingSec = 0;
        let totalIdleSec = 0;
        let totalStoppedSec = 0;
        let maxOverallSpeed = 0;

        let currentStopStart: Date | null = null;
        let currentStopLat = validPoints[0].latitude;
        let currentStopLon = validPoints[0].longitude;

        for (let i = 0; i < validPoints.length - 1; i++) {
          const p1 = validPoints[i];
          const p2 = validPoints[i + 1];

          const t1 = new Date(p1.eventTime).getTime();
          const t2 = new Date(p2.eventTime).getTime();
          const dtSec = Math.max(0, (t2 - t1) / 1000);

          // Ignore corrupt negative or identical timestamps
          if (dtSec <= 0) continue;

          // If gap between packets is greater than 2 hours (7200s), treat as untracked offline gap
          const intervalSec = dtSec > 7200 ? 0 : dtSec;

          const stepDist = haversineDistKm(p1.latitude, p1.longitude, p2.latitude, p2.longitude);
          // Filter GPS telemetry jump: speed over 160 km/h is impossible for commercial fleet
          const stepSpeedKph = p2.speedKph;
          const calculatedSpeed = intervalSec > 0 ? (stepDist / (intervalSec / 3600)) : 0;
          const validDist = calculatedSpeed <= 160 ? stepDist : 0;

          if (stepSpeedKph > maxOverallSpeed) maxOverallSpeed = stepSpeedKph;

          const dateKey = new Date(p1.eventTime).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
          if (!dailyMap.has(dateKey)) {
            dailyMap.set(dateKey, {
              date: dateKey,
              distanceKm: 0,
              movingSeconds: 0,
              idleSeconds: 0,
              stoppedSeconds: 0,
              maxSpeedKph: 0,
              fuelLiters: 0,
            });
          }
          const dayStat = dailyMap.get(dateKey)!;

          if (stepSpeedKph > dayStat.maxSpeedKph) dayStat.maxSpeedKph = stepSpeedKph;

          // Movement state rules
          if (stepSpeedKph > 3) {
            // Moving
            dayStat.distanceKm += validDist;
            dayStat.movingSeconds += intervalSec;
            totalDistanceKm += validDist;
            totalMovingSec += intervalSec;

            // Check if a stoppage just ended
            if (currentStopStart) {
              const stopDurationMin = Math.round((t1 - currentStopStart.getTime()) / (60 * 1000));
              if (stopDurationMin >= 5) {
                stoppages.push({
                  id: `stp_${d.imei}_${stoppages.length + 1}`,
                  location: `Halt at ${currentStopLat.toFixed(4)}, ${currentStopLon.toFixed(4)}`,
                  startTime: currentStopStart.toISOString(),
                  endTime: new Date(t1).toISOString(),
                  durationMinutes: stopDurationMin,
                  latitude: currentStopLat,
                  longitude: currentStopLon,
                });
              }
              currentStopStart = null;
            }

            // Detect overspeeding (> 60 km/h)
            if (stepSpeedKph > 60 && overspeedEvents.length < 20) {
              overspeedEvents.push({
                id: `osp_${d.imei}_${overspeedEvents.length + 1}`,
                location: `Over-speed at ${p2.latitude.toFixed(4)}, ${p2.longitude.toFixed(4)}`,
                timestamp: new Date(p2.eventTime).toISOString(),
                topSpeedKph: stepSpeedKph,
                speedLimitKph: 60,
                durationSeconds: Math.round(intervalSec),
              });
            }
          } else if (stepSpeedKph <= 3 && p2.ignition) {
            // Idle (Engine ON, Speed 0)
            dayStat.idleSeconds += intervalSec;
            totalIdleSec += intervalSec;
          } else {
            // Stopped (Engine OFF, Speed 0)
            dayStat.stoppedSeconds += intervalSec;
            totalStoppedSec += intervalSec;

            if (!currentStopStart) {
              currentStopStart = new Date(p1.eventTime);
              currentStopLat = p1.latitude;
              currentStopLon = p1.longitude;
            }
          }
        }

        const dailyBreakdown = Array.from(dailyMap.values()).map((ds) => {
          const movingHrs = Number((ds.movingSeconds / 3600).toFixed(2));
          const idleHrs = Number((ds.idleSeconds / 3600).toFixed(2));
          const stoppedHrs = Number((ds.stoppedSeconds / 3600).toFixed(2));
          const dKm = Number(ds.distanceKm.toFixed(1));
          return {
            date: ds.date,
            distanceKm: dKm,
            movingHours: movingHrs,
            idleHours: idleHrs,
            stoppedHours: stoppedHrs,
            maxSpeedKph: ds.maxSpeedKph,
            avgSpeedKph: movingHrs > 0 ? Math.round(dKm / movingHrs) : 0,
            fuelEstimateLiters: Number((dKm / 4.2).toFixed(1)),
          };
        });

        const totalMovingHours = Number((totalMovingSec / 3600).toFixed(2));
        const totalIdleHours = Number((totalIdleSec / 3600).toFixed(2));
        const totalStoppedHours = Number((totalStoppedSec / 3600).toFixed(2));
        const finalDistance = Number(totalDistanceKm.toFixed(1));
        const finalAvgSpeed = totalMovingHours > 0 ? Math.round(finalDistance / totalMovingHours) : 0;

        return {
          deviceId: d.id,
          imei: d.imei,
          vehicleRegistration: regNo,
          customerName: customer,
          manufacturer: d.oem?.name || 'AIS-140 Certified Manufacturer',
          hasData: true,
          summary: {
            totalDistanceKm: finalDistance,
            totalMovingHours,
            totalIdleHours,
            totalStoppedHours,
            maxSpeedKph: maxOverallSpeed,
            avgSpeedKph: finalAvgSpeed,
            estimatedFuelLiters: Number((finalDistance / 4.2).toFixed(1)),
            stoppageCount: stoppages.length,
            overspeedCount: overspeedEvents.length,
          },
          dailyBreakdown,
          stoppages,
          overspeedEvents,
        };
      }),
    );

    return {
      startDate: start.toISOString().split('T')[0],
      endDate: end.toISOString().split('T')[0],
      spanDays: diffDays,
      totalVehicles: reports.length,
      reports,
    };
  }
}
