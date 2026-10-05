/**
 * Telemetry Ingestion Contract Definition
 * Shared between Rust TCP Server, Redis Streams, NestJS Worker, and WebSockets.
 */

export interface TelemetryCoordinates {
  latitude: number;
  longitude: number;
  altitude?: number | null;
}

export interface TelemetryMetrics {
  speedKph?: number | null;
  headingDeg?: number | null;
  ignition?: boolean | null;
  batteryVoltage?: number | null;
  satelliteCount?: number | null;
  gsmSignalDbm?: number | null;
  odometerKm?: number | null;
}

export interface TelemetryPacket {
  schemaVersion: '1.0';
  eventId: string;
  imei: string;
  eventTime: string; // ISO 8601 UTC
  receivedTime: string; // ISO 8601 UTC
  coordinates: TelemetryCoordinates;
  metrics: TelemetryMetrics;
  metadata?: {
    protocol?: string;
    firmware?: string;
    sourceIp?: string;
  };
}

export interface LatestPositionSnapshot {
  imei: string;
  latitude: number;
  longitude: number;
  speedKph: number;
  headingDeg: number;
  ignition: boolean;
  batteryVoltage: number | null;
  satelliteCount: number | null;
  eventTime: string;
  receivedTime: string;
  connectivityStatus: 'ONLINE' | 'STALE' | 'OFFLINE' | 'NEVER_SEEN';
  vehicleRegistration?: string | null;
  customerName?: string | null;
  oemName?: string | null;
  modelName?: string | null;
}

/**
 * Validates a telemetry packet.
 */
export function validateTelemetryPacket(data: any): { valid: boolean; error?: string } {
  if (!data || typeof data !== 'object') {
    return { valid: false, error: 'Packet must be an object' };
  }
  if (data.schemaVersion !== '1.0') {
    return { valid: false, error: `Unsupported schema version: ${data.schemaVersion}` };
  }
  if (!data.eventId || typeof data.eventId !== 'string') {
    return { valid: false, error: 'Missing or invalid eventId' };
  }
  if (!data.imei || typeof data.imei !== 'string' || !/^\d{15}$/.test(data.imei)) {
    return { valid: false, error: 'Invalid IMEI in packet' };
  }
  if (!data.eventTime || isNaN(Date.parse(data.eventTime))) {
    return { valid: false, error: 'Invalid or missing eventTime' };
  }
  if (!data.coordinates || typeof data.coordinates !== 'object') {
    return { valid: false, error: 'Missing coordinates object' };
  }

  const { latitude, longitude } = data.coordinates;
  if (typeof latitude !== 'number' || latitude < -90 || latitude > 90) {
    return { valid: false, error: `Invalid latitude: ${latitude}` };
  }
  if (typeof longitude !== 'number' || longitude < -180 || longitude > 180) {
    return { valid: false, error: `Invalid longitude: ${longitude}` };
  }

  return { valid: true };
}
