import { isValidTime24, pad2 } from './time';
import { speakThai, type VoicePrefs } from './voice';
import {
  clearNativeScheduledReminders,
  getNativeNotificationPermission,
  isNativeApp,
  requestNativeNotificationPermission,
  showNativeInstantNotification,
  syncNativeScheduledReminders,
} from './nativeReminders';

export const DEFAULT_REMINDER_MESSAGE = 'อย่าลืมลงบันทึกOTการทำงานด้วยนะ';
const REMINDER_PREFS_KEY = 'worktime_ot_reminders_v1';
const REMINDER_FIRED_KEY = 'worktime_ot_reminders_fired_v1';

export interface ReminderItem {
  id: string;
  /** 24-hour format HH:mm */
  time: string;
  label: string;
  /** Days of week 0 (Sun) - 6 (Sat) */
  days: number[];
  enabled: boolean;
}

export interface ReminderPrefs {
  enabled: boolean;
  speakEnabled: boolean;
  skipIfLoggedToday: boolean;
  message: string;
  items: ReminderItem[];
}

export const DAY_LABELS_SHORT = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'] as const;

export const DEFAULT_REMINDER_PREFS: ReminderPrefs = {
  enabled: true,
  speakEnabled: true,
  skipIfLoggedToday: false,
  message: DEFAULT_REMINDER_MESSAGE,
  items: [
    {
      id: 'rem-lunch',
      time: '12:30',
      label: 'แจ้งเตือนช่วงพักเที่ยง',
      days: [1, 2, 3, 4, 5],
      enabled: true,
    },
    {
      id: 'rem-evening',
      time: '20:00',
      label: 'แจ้งเตือนหลังเลิกโอทีเย็น',
      days: [1, 2, 3, 4, 5, 6],
      enabled: true,
    },
  ],
};

function storageKeyForPhone(phone?: string | null): string {
  const clean = phone ? phone.replace(/\D/g, '') : '';
  return clean ? `${REMINDER_PREFS_KEY}_${clean}` : REMINDER_PREFS_KEY;
}

export function loadReminderPrefs(phone?: string | null): ReminderPrefs {
  try {
    const raw =
      localStorage.getItem(storageKeyForPhone(phone)) ??
      localStorage.getItem(REMINDER_PREFS_KEY);
    if (!raw) return DEFAULT_REMINDER_PREFS;
    const parsed = JSON.parse(raw) as Partial<ReminderPrefs>;
    const items = Array.isArray(parsed.items)
      ? parsed.items
          .filter((it) => it && typeof it.id === 'string' && isValidTime24(String(it.time ?? '')))
          .map((it) => ({
            id: it.id,
            time: String(it.time),
            label: typeof it.label === 'string' ? it.label.slice(0, 60) : 'แจ้งเตือนลงเวลา OT',
            days: Array.isArray(it.days)
              ? it.days.filter((d) => typeof d === 'number' && d >= 0 && d <= 6)
              : [0, 1, 2, 3, 4, 5, 6],
            enabled: Boolean(it.enabled),
          }))
      : DEFAULT_REMINDER_PREFS.items;

    return {
      enabled: typeof parsed.enabled === 'boolean' ? parsed.enabled : true,
      speakEnabled: typeof parsed.speakEnabled === 'boolean' ? parsed.speakEnabled : true,
      skipIfLoggedToday: Boolean(parsed.skipIfLoggedToday),
      message:
        typeof parsed.message === 'string' && parsed.message.trim()
          ? parsed.message.trim().slice(0, 160)
          : DEFAULT_REMINDER_MESSAGE,
      items,
    };
  } catch {
    return DEFAULT_REMINDER_PREFS;
  }
}

export function saveReminderPrefs(prefs: ReminderPrefs, phone?: string | null): void {
  try {
    localStorage.setItem(storageKeyForPhone(phone), JSON.stringify(prefs));
  } catch {
    // ignore storage errors
  }
}

export type NotificationPermissionState = NotificationPermission | 'unsupported';

export function getNotificationPermission(): NotificationPermissionState {
  if (isNativeApp()) {
    // Synchronous fallback for initial render; components should refresh via refreshNotificationPermission()
    return 'default';
  }
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export async function refreshNotificationPermission(): Promise<NotificationPermissionState> {
  if (isNativeApp()) {
    return await getNativeNotificationPermission();
  }
  return getNotificationPermission();
}

export async function requestNotificationPermission(): Promise<NotificationPermissionState> {
  if (isNativeApp()) {
    return await requestNativeNotificationPermission();
  }
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

export async function syncPlatformReminders(
  prefs: ReminderPrefs,
  active: boolean
): Promise<void> {
  if (!isNativeApp()) return;
  if (!active) {
    await clearNativeScheduledReminders();
    return;
  }
  await syncNativeScheduledReminders(prefs);
}

/** Display a native phone/desktop notification (uses Capacitor LocalNotifications on APK, SW on web) */
export async function showDeviceNotification(params: {
  title: string;
  body: string;
  tag?: string;
}): Promise<boolean> {
  if (isNativeApp()) {
    return await showNativeInstantNotification({
      title: params.title,
      body: params.body,
    });
  }

  if (getNotificationPermission() !== 'granted') return false;

  const options: NotificationOptions & {
    vibrate?: number[];
    renotify?: boolean;
  } = {
    body: params.body,
    icon: '/icons/icon-192x192.png',
    badge: '/icons/icon-192x192.png',
    tag: params.tag ?? `worktime-ot-reminder-${Date.now()}`,
    renotify: true,
    vibrate: [200, 100, 200],
    data: { url: '/?tab=record' },
  };

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(params.title, options);
        return true;
      }
    }
  } catch {
    // fall through to window Notification
  }

  try {
    new Notification(params.title, options);
    return true;
  } catch {
    return false;
  }
}

/** Check if a specific reminder already fired for YYYY-MM-DD HH:mm */
function getFiredMap(): Record<string, number> {
  try {
    const raw = localStorage.getItem(REMINDER_FIRED_KEY);
    return raw ? (JSON.parse(raw) as Record<string, number>) : {};
  } catch {
    return {};
  }
}

function markFired(key: string): void {
  try {
    const now = Date.now();
    const map = getFiredMap();
    // Prune entries older than 2 days
    const cleaned: Record<string, number> = {};
    for (const [k, ts] of Object.entries(map)) {
      if (now - ts < 2 * 86400 * 1000) cleaned[k] = ts;
    }
    cleaned[key] = now;
    localStorage.setItem(REMINDER_FIRED_KEY, JSON.stringify(cleaned));
  } catch {
    // ignore storage errors
  }
}

export function getDueReminders(
  prefs: ReminderPrefs,
  now: Date = new Date()
): ReminderItem[] {
  if (!prefs.enabled || prefs.items.length === 0) return [];
  const day = now.getDay();
  const hhmm = `${pad2(now.getHours())}:${pad2(now.getMinutes())}`;
  const dateISO = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
  const fired = getFiredMap();

  const due: ReminderItem[] = [];
  for (const item of prefs.items) {
    if (!item.enabled) continue;
    if (item.time !== hhmm) continue;
    if (!item.days.includes(day)) continue;
    const key = `${item.id}:${dateISO}:${hhmm}`;
    if (fired[key]) continue;
    markFired(key);
    due.push(item);
  }
  return due;
}

/** Format selected days nicely in Thai */
export function formatReminderDaysThai(days: number[]): string {
  const uniq = Array.from(new Set(days)).sort((a, b) => a - b);
  if (uniq.length === 0) return 'ยังไม่เลือกวัน';
  if (uniq.length === 7) return 'ทุกวัน';
  if (uniq.join(',') === '1,2,3,4,5') return 'จันทร์–ศุกร์';
  if (uniq.join(',') === '1,2,3,4,5,6') return 'จันทร์–เสาร์';
  if (uniq.join(',') === '0,6') return 'เสาร์–อาทิตย์';
  return uniq.map((d) => DAY_LABELS_SHORT[d]).join(' ');
}

/** Trigger both phone notification AND spoken Thai reminder */
export async function fireReminderAlert(params: {
  title: string;
  message: string;
  speakEnabled: boolean;
  voicePrefs: VoicePrefs;
  tag?: string;
}): Promise<{ notified: boolean; spoke: boolean }> {
  const notified = await showDeviceNotification({
    title: params.title,
    body: params.message,
    tag: params.tag,
  });

  // Gentle audio cue fallback via Web Audio API is optional; main alert is spoken Thai
  let spoke = false;
  if (params.speakEnabled) {
    spoke = speakThai(params.message, { ...params.voicePrefs, enabled: true });
  }
  return { notified, spoke };
}
