import { Injectable, signal } from '@angular/core';
import { io, Socket } from 'socket.io-client';
import { AuthService } from './auth.service';

export interface LiveTelemetryPosition {
  deviceId?: string;
  imei: string;
  latitude: number;
  longitude: number;
  speedKph: number;
  headingDeg: number;
  ignition: boolean;
  batteryVoltage?: number;
  satelliteCount?: number;
  connectivityStatus: string;
  eventTime: string;
}

@Injectable({
  providedIn: 'root',
})
export class WebSocketService {
  private socket: Socket | null = null;
  isConnected = signal<boolean>(false);
  livePositions = signal<Map<string, LiveTelemetryPosition>>(new Map());

  constructor(private auth: AuthService) {}

  connect() {
    if (this.socket && this.socket.connected) return;

    const token = this.auth.token();
    const wsUrl = typeof window !== 'undefined' && window.location.port && window.location.port !== '3000' && window.location.port !== '80' && window.location.port !== '443'
      ? `${window.location.protocol}//${window.location.hostname}:3000/telemetry`
      : `${typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000'}/telemetry`;

    this.socket = io(wsUrl, {
      auth: { token },
      transports: ['websocket', 'polling'],
      reconnectionAttempts: 10,
      reconnectionDelay: 2000,
    });

    this.socket.on('connect', () => {
      this.isConnected.set(true);
      console.log('[WebSocket] Connected to Telemetry Gateway');
    });

    this.socket.on('disconnect', () => {
      this.isConnected.set(false);
      console.log('[WebSocket] Disconnected from Telemetry Gateway');
    });

    this.socket.on('telemetry_batch', (batch: LiveTelemetryPosition[]) => {
      if (!Array.isArray(batch)) return;
      this.livePositions.update((currentMap) => {
        const next = new Map(currentMap);
        for (const pos of batch) {
          next.set(pos.imei, pos);
        }
        return next;
      });
    });

    this.socket.on('device_position', (pos: LiveTelemetryPosition) => {
      if (!pos?.imei) return;
      this.livePositions.update((currentMap) => {
        const next = new Map(currentMap);
        next.set(pos.imei, pos);
        return next;
      });
    });
  }

  onTelemetryUpdate(callback: (packet: LiveTelemetryPosition) => void) {
    if (this.socket) {
      this.socket.on('device_position', callback);
    }
  }

  subscribeDevice(imei: string) {
    if (this.socket) {
      this.socket.emit('subscribe_device', { imei });
    }
  }

  unsubscribeDevice(imei: string) {
    if (this.socket) {
      this.socket.emit('unsubscribe_device', { imei });
    }
  }

  disconnect() {
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
    }
    this.isConnected.set(false);
  }
}
