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
  speedKph: number;
  headingDeg: number;
  ignition: boolean;
  batteryVoltage?: number;
  satelliteCount?: number;
  connectivityStatus: 'ONLINE' | 'STALE' | 'OFFLINE';
  eventTime: string | Date;
  vehicleType?: string;
  category?: 'MOVING' | 'IDLE' | 'STOPPED' | 'OFFLINE';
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
    const speed = raw.speedKph || 0;
    const ignition = !!raw.ignition;
    const isOnline = raw.connectivityStatus === 'ONLINE';

    let category: 'MOVING' | 'IDLE' | 'STOPPED' | 'OFFLINE' = 'STOPPED';
    if (!isOnline) {
      category = 'OFFLINE';
    } else if (speed > 5) {
      category = 'MOVING';
    } else if (ignition) {
      category = 'IDLE';
    } else {
      category = 'STOPPED';
    }

    return {
      deviceId: raw.deviceId || raw.id,
      imei: raw.imei,
      serialNumber: raw.serialNumber,
      vehicleRegistration: raw.vehicleRegistration || `DEV-${raw.imei?.slice(-4)}`,
      customerName: raw.customerName || 'Fleet Operator',
      oemName: raw.oemName || 'AIS-140 OEM',
      modelName: raw.modelName || 'Standard',
      providerName: raw.providerName || 'M2M SIM',
      latitude: raw.latitude,
      longitude: raw.longitude,
      speedKph: speed,
      headingDeg: raw.headingDeg || 0,
      ignition: ignition,
      batteryVoltage: raw.batteryVoltage || 12.6,
      satelliteCount: raw.satelliteCount || 12,
      connectivityStatus: raw.connectivityStatus || 'ONLINE',
      eventTime: raw.eventTime || new Date(),
      vehicleType: raw.vehicleType || 'TRUCK',
      category,
    };
  }

  private computeMetrics(list: MobileDevicePosition[]) {
    this.totalCount.set(list.length);
    this.movingCount.set(list.filter((d) => d.category === 'MOVING').length);
    this.idleCount.set(list.filter((d) => d.category === 'IDLE').length);
    this.stoppedCount.set(list.filter((d) => d.category === 'STOPPED').length);
    this.offlineCount.set(list.filter((d) => d.category === 'OFFLINE').length);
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
