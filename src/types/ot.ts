export type OTRate = 1 | 1.5 | 3;

export const OT_RATES: readonly OTRate[] = [1, 1.5, 3] as const;

export interface Employee {
  /** Normalized digits-only phone number (also used as Firestore doc ID) */
  id: string;
  name: string;
  phone: string;
  /** Bound email for OTP verification and recovery (lowercase) */
  email?: string;
  /** True once verified via Email OTP */
  emailVerified?: boolean;
  /** Synced salted SHA-256 hash of 6-digit PIN for OTP-free login on a new device */
  pinHash?: string;
  /** Epoch ms when the synced PIN hash was last updated */
  pinUpdatedAt?: number;
  createdAt: number;
  updatedAt: number;
}

export interface OTEntry {
  id: string;
  /** Date string in YYYY-MM-DD */
  date: string;
  /** 24-hour format HH:mm */
  startTime: string;
  /** 24-hour format HH:mm */
  endTime: string;
  /** True when endTime is on the following day */
  overnight: boolean;
  /** OT Incentive multiplier: 1, 1.5, or 3 */
  otRate: OTRate;
  /** Actual hours worked (e.g. 2.5) */
  hours: number;
  /** Whether hours were manually overridden instead of strictly end - start */
  manualHours?: boolean;
  /** Weighted OT Incentive hours = hours * otRate */
  incentiveHours: number;
  /** Optional short note */
  note?: string;
  /** Owner employee normalized phone number */
  employeePhone?: string;
  /** Snapshot of owner employee name */
  employeeName?: string;
  createdAt: number;
  updatedAt: number;
}

export interface OTSlotDraft {
  tempId: string;
  startTime: string;
  endTime: string;
  otRate: OTRate;
  hours: number;
  manualHours: boolean;
  note: string;
}

export interface AppSettings {
  displayName: string;
  hourlyWage: number; // Optional, 0 means hidden in summary
  theme: 'light' | 'dark' | 'system';
  defaultRate: OTRate;
  defaultStartTime: string;
  defaultEndTime: string;
  /** SHA-256 hex digest of admin password (salted) */
  adminPasswordHash?: string;
  /** Optional EmailJS settings for real Email OTP delivery */
  emailjsServiceId?: string;
  emailjsTemplateId?: string;
  emailjsPublicKey?: string;
}

export interface FirebaseConfigInput {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
}

export type SyncMode = 'firebase' | 'local';
export type SyncStatus = 'connecting' | 'connected' | 'offline' | 'error' | 'local';

export const RATE_META: Record<
  OTRate,
  {
    label: string;
    shortLabel: string;
    description: string;
    badgeClass: string;
    pillActiveClass: string;
    barColor: string;
    dotColor: string;
    softBg: string;
    textAccent: string;
    ringColor: string;
  }
> = {
  1: {
    label: '1 เท่า',
    shortLabel: '1×',
    description: 'OT ปกติ / วันหยุด (1x)',
    badgeClass:
      'bg-sky-100 text-sky-800 border-sky-200 dark:bg-sky-500/20 dark:text-sky-200 dark:border-sky-400/30',
    pillActiveClass: 'bg-sky-600 text-white shadow-md shadow-sky-600/30',
    barColor: 'bg-sky-500',
    dotColor: 'bg-sky-500',
    softBg: 'bg-sky-50 dark:bg-sky-950/40',
    textAccent: 'text-sky-600 dark:text-sky-400',
    ringColor: 'ring-sky-500/30',
  },
  1.5: {
    label: '1.5 เท่า',
    shortLabel: '1.5×',
    description: 'OT หลังเลิกงานปกติ',
    badgeClass:
      'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-500/20 dark:text-amber-200 dark:border-amber-400/30',
    pillActiveClass: 'bg-amber-500 text-white shadow-md shadow-amber-500/30',
    barColor: 'bg-amber-500',
    dotColor: 'bg-amber-500',
    softBg: 'bg-amber-50 dark:bg-amber-950/40',
    textAccent: 'text-amber-600 dark:text-amber-400',
    ringColor: 'ring-amber-500/30',
  },
  3: {
    label: '3 เท่า',
    shortLabel: '3×',
    description: 'OT วันหยุดนักขัตฤกษ์',
    badgeClass:
      'bg-rose-100 text-rose-800 border-rose-200 dark:bg-rose-500/20 dark:text-rose-200 dark:border-rose-400/30',
    pillActiveClass: 'bg-rose-600 text-white shadow-md shadow-rose-600/30',
    barColor: 'bg-rose-500',
    dotColor: 'bg-rose-500',
    softBg: 'bg-rose-50 dark:bg-rose-950/40',
    textAccent: 'text-rose-600 dark:text-rose-400',
    ringColor: 'ring-rose-500/30',
  },
};
