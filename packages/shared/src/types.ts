/**
 * Shared Domain Types and Enums for VLTD Fleet Command
 */

export enum DeviceStatus {
  RECEIVED = 'RECEIVED',
  AVAILABLE = 'AVAILABLE',
  ASSIGNED = 'ASSIGNED',
  INSTALLED = 'INSTALLED',
  RETURNED = 'RETURNED',
  FAULTY = 'FAULTY',
  RETIRED = 'RETIRED'
}

export enum WhitelistStatus {
  DRAFT = 'DRAFT',
  PENDING_REVIEW = 'PENDING_REVIEW',
  APPROVED = 'APPROVED',
  REJECTED = 'REJECTED',
  REVOKED = 'REVOKED'
}

export enum RedisSyncStatus {
  PENDING = 'PENDING',
  SYNCHRONIZED = 'SYNCHRONIZED',
  FAILED = 'FAILED'
}

export enum ConnectivityStatus {
  ONLINE = 'ONLINE',
  STALE = 'STALE',
  OFFLINE = 'OFFLINE',
  NEVER_SEEN = 'NEVER_SEEN'
}

export enum SubscriptionStatus {
  ACTIVE = 'ACTIVE',
  EXPIRING_SOON = 'EXPIRING_SOON',
  EXPIRED = 'EXPIRED',
  UNKNOWN = 'UNKNOWN'
}

export enum ExpiryCategory {
  EXPIRED = 'EXPIRED',
  TODAY = 'TODAY',
  WITHIN_7_DAYS = 'WITHIN_7_DAYS',
  WITHIN_15_DAYS = 'WITHIN_15_DAYS',
  ACTIVE_BEYOND = 'ACTIVE_BEYOND',
  UNKNOWN = 'UNKNOWN'
}

export enum CallDisposition {
  CALL_AGAIN = 'CALL_AGAIN',
  NO_ANSWER = 'NO_ANSWER',
  PROMISED_TO_PAY = 'PROMISED_TO_PAY',
  RECHARGED = 'RECHARGED',
  NOT_INTERESTED = 'NOT_INTERESTED',
  BUSY = 'BUSY',
  WRONG_NUMBER = 'WRONG_NUMBER'
}

export interface RechargeCallLogDto {
  id?: string;
  customerId: string;
  subscriptionId?: string;
  deviceId?: string;
  vehicleRegNo?: string;
  operatorId?: string;
  operatorName?: string;
  disposition: CallDisposition | string;
  dispositionLabel?: string;
  notes?: string;
  callbackDate?: string | Date | null;
  callbackSlot?: string | null;
  promiseAmount?: number | null;
  promiseDate?: string | Date | null;
  createdAt?: string | Date;
}

export enum PaymentStatus {
  DRAFT = 'DRAFT',
  POSTED = 'POSTED',
  REVERSED = 'REVERSED'
}

export enum PaymentMethod {
  CASH = 'CASH',
  UPI = 'UPI',
  BANK_TRANSFER = 'BANK_TRANSFER',
  CHEQUE = 'CHEQUE',
  GATEWAY = 'GATEWAY'
}

export enum PaymentCategory {
  RECHARGE = 'RECHARGE',
  SERVICE = 'SERVICE'
}

export enum RechargeOrderStatus {
  REQUESTED = 'REQUESTED',
  PENDING_PROVIDER = 'PENDING_PROVIDER',
  SUCCESSFUL = 'SUCCESSFUL',
  FAILED = 'FAILED',
  CANCELLED = 'CANCELLED'
}

export enum ServiceCategoryType {
  INSTALLATION = 'INSTALLATION',
  MAINTENANCE = 'MAINTENANCE',
  REPAIR = 'REPAIR',
  REPLACEMENT = 'REPLACEMENT',
  CUSTOM = 'CUSTOM'
}

export enum CustomerType {
  INDIVIDUAL = 'INDIVIDUAL',
  BUSINESS = 'BUSINESS'
}

export enum LeadStage {
  NEW_LEAD = 'NEW_LEAD',
  PROPOSAL = 'PROPOSAL',
  NEGOTIATION = 'NEGOTIATION',
  WON = 'WON',
  LOST = 'LOST',
  RENEWAL_DUE = 'RENEWAL_DUE'
}

export enum TicketStatus {
  OPEN = 'OPEN',
  IN_PROGRESS = 'IN_PROGRESS',
  RESOLVED = 'RESOLVED',
  CLOSED = 'CLOSED'
}

export enum TicketPriority {
  LOW = 'LOW',
  MEDIUM = 'MEDIUM',
  HIGH = 'HIGH',
  URGENT = 'URGENT'
}

export enum UserRoleName {
  SUPER_ADMIN = 'SUPER_ADMIN',
  ADMINISTRATOR = 'ADMINISTRATOR',
  INVENTORY_OPERATIONS = 'INVENTORY_OPERATIONS',
  SALES_CRM = 'SALES_CRM',
  ACCOUNTS = 'ACCOUNTS',
  SUPPORT = 'SUPPORT',
  VIEWER = 'VIEWER'
}

export interface PermissionDefinition {
  resource: string;
  action: 'view' | 'create' | 'edit' | 'archive' | 'delete' | 'export' | 'import' | 'approve' | 'revoke' | 'post' | 'reverse' | 'admin';
}

export interface SystemDefaults {
  operatingCompany: string;
  currency: 'INR';
  timezone: 'Asia/Kolkata';
  language: 'en';
  expiryReminderWindowDays: number;
  onlineThresholdSeconds: number;
  staleThresholdSeconds: number;
}

export const DEFAULT_SYSTEM_SETTINGS: SystemDefaults = {
  operatingCompany: 'FleetCommand India Pvt Ltd',
  currency: 'INR',
  timezone: 'Asia/Kolkata',
  language: 'en',
  expiryReminderWindowDays: 15,
  onlineThresholdSeconds: 120, // 2 minutes
  staleThresholdSeconds: 600   // 10 minutes
};
