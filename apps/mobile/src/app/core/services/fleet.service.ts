import { Injectable, inject, signal } from '@angular/core';
import { Observable, of, tap } from 'rxjs';
import { ApiService } from './api.service';

export interface MobileDevicePosition {
  deviceId: string;
  imei: string;
  serialNumber?: string;
  vehicleRegistration?: string;
  customerName?: string;
  oemName?: string;
  modelName?: string;
  providerName?: string;
  latitude: number;
  longitude: number;
  latitudeDir?: string;
  longitudeDir?: string;
  formattedCoordinates?: string;
  speedKph: number;
  headingDeg: number;
  ignition: boolean | null;
  batteryVoltage?: number;
  mainInputVoltage?: number;
  internalBatteryVoltage?: number;
  satelliteCount?: number;
  altitude?: number;
  pdop?: number;
  hdop?: number;
  networkOperator?: string;
  mainPowerStatus?: boolean;
  emergencyStatus?: boolean;
  tamperAlert?: string;
  gsmSignalStrength?: number;
  packetStatus?: string;
  packetType?: string;
  vendorId?: string;
  firmwareVersion?: string;
  connectivityStatus: 'ONLINE' | 'STALE' | 'OFFLINE';
  movementStatus: 'MOVING' | 'IDLE' | 'STOPPED';
  category: 'MOVING' | 'IDLE' | 'STOPPED' | 'OFFLINE';
  statusSummary: string;
  lastSeenText: string;
  eventTime: string | Date;
  vehicleType?: string;
}

export interface ServiceTicketItem {
  id: string;
  ticketNumber: string;
  customerId?: string;
  deviceId?: string;
  title: string;
  description: string;
  status: 'OPEN' | 'IN_PROGRESS' | 'RESOLVED' | 'CLOSED';
  priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
  resolutionNotes?: string;
  createdAt: string;
  updatedAt?: string;
  device?: {
    imei: string;
    serialNumber?: string;
    oem?: { name: string };
    model?: { modelName: string };
    customerAssignments?: { vehicle?: { registrationNumber?: string } }[];
  };
}

@Injectable({
  providedIn: 'root',
})
export class FleetService {
  private api = inject(ApiService);

  readonly helplinePhone = '+91 1800 890 1400';
  readonly helplineMobile = '+91 91234 56789';

  devices = signal<MobileDevicePosition[]>([]);
  isLoading = signal<boolean>(false);
  selectedDevice = signal<MobileDevicePosition | null>(null);

  // Status counts
  totalCount = signal<number>(0);
  movingCount = signal<number>(0);
  idleCount = signal<number>(0);
  stoppedCount = signal<number>(0);
  offlineCount = signal<number>(0);

  ensureDevicesLoaded(): Observable<any[]> {
    if (this.devices().length > 0) {
      return of(this.devices());
    }
    return this.loadLatestPositions();
  }

  loadLatestPositions(): Observable<any[]> {
    this.isLoading.set(true);
    return this.api.get<any[]>('telemetry/latest').pipe(
      tap({
        next: (items) => {
          const processed = (items || []).map((d) => this.decorateDevice(d));
          this.devices.set(processed);
          this.computeMetrics(processed);
          this.isLoading.set(false);
        },
        error: () => {
          this.isLoading.set(false);
        },
      })
    );
  }

  private decorateDevice(raw: any): MobileDevicePosition {
    // Preserve valid 0 reading; null/undefined means unavailable
    const speed = raw.speedKph !== undefined && raw.speedKph !== null ? Number(raw.speedKph) : 0;
    const ignition = raw.ignition !== undefined && raw.ignition !== null ? !!raw.ignition : null;

    // Derive connection freshness from packet timestamp
    const eventDate = raw.eventTime ? new Date(raw.eventTime) : null;
    const now = Date.now();
    let diffMinutes = 999999;
    if (eventDate && !isNaN(eventDate.getTime())) {
      diffMinutes = Math.max(0, (now - eventDate.getTime()) / (1000 * 60));
    }

    let connectivityStatus: 'ONLINE' | 'STALE' | 'OFFLINE' = 'OFFLINE';
    if (diffMinutes <= 5) {
      connectivityStatus = 'ONLINE';
    } else if (diffMinutes <= 30) {
      connectivityStatus = 'STALE';
    } else {
      connectivityStatus = 'OFFLINE';
    }

    // Determine movement classification (>3 km/h = MOVING)
    let movementStatus: 'MOVING' | 'IDLE' | 'STOPPED' = 'STOPPED';
    if (speed > 3) {
      movementStatus = 'MOVING';
    } else if (ignition === true) {
      movementStatus = 'IDLE';
    } else {
      movementStatus = 'STOPPED';
    }

    // Category for filter tabs (offline takes precedence for tab grouping)
    let category: 'MOVING' | 'IDLE' | 'STOPPED' | 'OFFLINE' = movementStatus;
    if (connectivityStatus === 'OFFLINE') {
      category = 'OFFLINE';
    }

    // Human readable freshness and composite status summary
    let lastSeenText = 'Never';
    if (diffMinutes < 1) {
      lastSeenText = 'just now';
    } else if (diffMinutes < 60) {
      lastSeenText = `${Math.round(diffMinutes)}m ago`;
    } else if (diffMinutes < 1440) {
      lastSeenText = `${Math.floor(diffMinutes / 60)}h ago`;
    } else if (diffMinutes < 999990) {
      lastSeenText = `${Math.floor(diffMinutes / 1440)}d ago`;
    }

    let statusSummary = '';
    if (connectivityStatus === 'OFFLINE') {
      statusSummary = `Offline · last reported ${movementStatus.toLowerCase()} · ${lastSeenText}`;
    } else if (connectivityStatus === 'STALE') {
      statusSummary = `Stale · last reported ${movementStatus.toLowerCase()} · ${lastSeenText}`;
    } else {
      statusSummary = `Online · ${movementStatus === 'MOVING' ? speed + ' km/h' : movementStatus}`;
    }

    const lat = raw.latitude !== undefined && raw.latitude !== null ? Number(raw.latitude) : 0;
    const lon = raw.longitude !== undefined && raw.longitude !== null ? Number(raw.longitude) : 0;
    const latDir = raw.latitudeDir || (lat >= 0 ? 'N' : 'S');
    const lonDir = raw.longitudeDir || (lon >= 0 ? 'E' : 'W');
    const formattedCoords = raw.formattedCoordinates || `${Math.abs(lat).toFixed(6)},${latDir},${Math.abs(lon).toFixed(6)},${lonDir}`;

    return {
      deviceId: raw.deviceId || raw.id,
      imei: raw.imei,
      serialNumber: raw.serialNumber,
      vehicleRegistration: raw.vehicleRegistration || `DEV-${raw.imei?.slice(-4)}`,
      customerName: raw.customerName || 'Fleet Operator',
      oemName: raw.oemName || 'AIS-140 OEM',
      modelName: raw.modelName || 'Standard',
      providerName: raw.providerName || 'M2M SIM',
      latitude: lat,
      longitude: lon,
      latitudeDir: latDir,
      longitudeDir: lonDir,
      formattedCoordinates: formattedCoords,
      speedKph: speed,
      headingDeg: raw.headingDeg !== undefined && raw.headingDeg !== null ? Number(raw.headingDeg) : 0,
      ignition,
      batteryVoltage: raw.batteryVoltage !== undefined && raw.batteryVoltage !== null ? Number(raw.batteryVoltage) : undefined,
      mainInputVoltage: raw.mainInputVoltage !== undefined && raw.mainInputVoltage !== null ? Number(raw.mainInputVoltage) : undefined,
      internalBatteryVoltage: raw.internalBatteryVoltage !== undefined && raw.internalBatteryVoltage !== null ? Number(raw.internalBatteryVoltage) : raw.batteryVoltage,
      satelliteCount: raw.satelliteCount !== undefined && raw.satelliteCount !== null ? Number(raw.satelliteCount) : undefined,
      altitude: raw.altitude !== undefined && raw.altitude !== null ? Number(raw.altitude) : undefined,
      pdop: raw.pdop !== undefined && raw.pdop !== null ? Number(raw.pdop) : undefined,
      hdop: raw.hdop !== undefined && raw.hdop !== null ? Number(raw.hdop) : undefined,
      networkOperator: raw.networkOperator || raw.providerName,
      mainPowerStatus: raw.mainPowerStatus,
      emergencyStatus: raw.emergencyStatus,
      tamperAlert: raw.tamperAlert,
      gsmSignalStrength: raw.gsmSignalStrength !== undefined && raw.gsmSignalStrength !== null ? Number(raw.gsmSignalStrength) : undefined,
      packetStatus: raw.packetStatus,
      packetType: raw.packetType,
      vendorId: raw.vendorId,
      firmwareVersion: raw.firmwareVersion,
      connectivityStatus,
      movementStatus,
      category,
      statusSummary,
      lastSeenText,
      eventTime: raw.eventTime || new Date(),
      vehicleType: raw.vehicleType || 'TRUCK',
    };
  }

  private computeMetrics(list: MobileDevicePosition[]) {
    this.totalCount.set(list.length);
    this.movingCount.set(list.filter((d) => d.movementStatus === 'MOVING' && d.connectivityStatus !== 'OFFLINE').length);
    this.idleCount.set(list.filter((d) => d.movementStatus === 'IDLE' && d.connectivityStatus !== 'OFFLINE').length);
    this.stoppedCount.set(list.filter((d) => d.movementStatus === 'STOPPED' && d.connectivityStatus !== 'OFFLINE').length);
    this.offlineCount.set(list.filter((d) => d.connectivityStatus === 'OFFLINE').length);
  }

  getDeviceTrackHistory(deviceId: string, startTime?: string, endTime?: string): Observable<any> {
    const params: any = {};
    if (startTime) params.startTime = startTime;
    if (endTime) params.endTime = endTime;
    return this.api.get<any>(`telemetry/track/${deviceId}`, params);
  }

  getReports(query: { deviceId?: string; startDate: string; endDate: string; reportType?: string }): Observable<any> {
    return this.api.get<any>('telemetry/reports', query);
  }

  // Service Request / Tickets API
  getTickets(query?: { status?: string; deviceId?: string }): Observable<{ items: ServiceTicketItem[]; meta: any }> {
    return this.api.get<{ items: ServiceTicketItem[]; meta: any }>('customers/tickets', query);
  }

  createTicket(payload: {
    deviceId?: string;
    title: string;
    description: string;
    priority?: string;
  }): Observable<ServiceTicketItem> {
    return this.api.post<ServiceTicketItem>('customers/tickets', payload);
  }
}
