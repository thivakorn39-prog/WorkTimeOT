import { Capacitor } from '@capacitor/core';
import {
  LocalNotifications,
  type LocalNotificationSchema,
  type Weekday,
} from '@capacitor/local-notifications';
import type { NotificationPermissionState, ReminderPrefs } from './reminders';

const CHANNEL_ID = 'worktime-ot-reminders';
const NATIVE_IDS_KEY = 'worktime_ot_native_ids_v1';
const TEST_NOTIFICATION_ID = 990001;

let channelReady = false;
let listenersAttached = false;

export function isNativeApp(): boolean {
  return typeof window !== 'undefined' && Capacitor.isNativePlatform();
}

function mapPermission(display?: string): NotificationPermissionState {
  if (display === 'granted') return 'granted';
  if (display === 'denied') return 'denied';
  return 'default';
}

async function ensureChannel(): Promise<void> {
  if (!isNativeApp() || channelReady) return;
  try {
    if (Capacitor.getPlatform() === 'android') {
      await LocalNotifications.createChannel({
        id: CHANNEL_ID,
        name: 'แจ้งเตือนลงเวลา OT',
        description: 'แจ้งเตือนตามช่วงเวลาที่พนักงานตั้งไว้',
        importance: 4, // HIGH - shows heads-up popup & plays sound
        visibility: 1, // PUBLIC - visible on lock screen
        vibration: true,
      });
    }
    channelReady = true;
  } catch {
    // ignore channel errors on unsupported platforms
  }
}

export async function getNativeNotificationPermission(): Promise<NotificationPermissionState> {
  if (!isNativeApp()) return 'unsupported';
  try {
    const status = await LocalNotifications.checkPermissions();
    return mapPermission(status.display);
  } catch {
    return 'unsupported';
  }
}

export async function requestNativeNotificationPermission(): Promise<NotificationPermissionState> {
  if (!isNativeApp()) return 'unsupported';
  try {
    await ensureChannel();
    const status = await LocalNotifications.requestPermissions();
    return mapPermission(status.display);
  } catch {
    return 'denied';
  }
}

function loadScheduledIds(): number[] {
  try {
    const raw = localStorage.getItem(NATIVE_IDS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((n) => typeof n === 'number') : [];
  } catch {
    return [];
  }
}

function saveScheduledIds(ids: number[]): void {
  try {
    localStorage.setItem(NATIVE_IDS_KEY, JSON.stringify(ids));
  } catch {
    // ignore storage errors
  }
}

function deterministicId(itemIndex: number, day: number): number {
  return 10000 + itemIndex * 10 + day;
}

/** Sync all enabled OT reminder slots to Android/iOS OS AlarmManager (works even when app is closed) */
export async function syncNativeScheduledReminders(prefs: ReminderPrefs): Promise<void> {
  if (!isNativeApp()) return;
  try {
    await ensureChannel();

    const prevIds = loadScheduledIds();
    if (prevIds.length > 0) {
      await LocalNotifications.cancel({
        notifications: prevIds.map((id) => ({ id })),
      });
    }

    if (!prefs.enabled || prefs.items.length === 0) {
      saveScheduledIds([]);
      return;
    }

    const perm = await getNativeNotificationPermission();
    if (perm !== 'granted') {
      saveScheduledIds([]);
      return;
    }

    const message = prefs.message.trim() || 'อย่าลืมลงบันทึกOTการทำงานด้วยนะ';
    const notifications: LocalNotificationSchema[] = [];
    const nextIds: number[] = [];

    prefs.items.forEach((item, idx) => {
      if (!item.enabled) return;
      const [hStr, mStr] = item.time.split(':');
      const hour = Number(hStr);
      const minute = Number(mStr);
      if (!Number.isFinite(hour) || !Number.isFinite(minute)) return;

      for (const jsDay of item.days) {
        if (jsDay < 0 || jsDay > 6) continue;
        const id = deterministicId(idx, jsDay);
        nextIds.push(id);
        notifications.push({
          id,
          title: item.label.trim() || 'แจ้งเตือนลงเวลา OT',
          body: message,
          channelId: CHANNEL_ID,
          schedule: {
            // Capacitor Weekday: Sunday=1 ... Saturday=7 (JS getDay() + 1)
            on: {
              weekday: (jsDay + 1) as Weekday,
              hour,
              minute,
            },
            allowWhileIdle: true,
          },
          extra: {
            url: '/?tab=record',
            reminderId: item.id,
            speakEnabled: prefs.speakEnabled,
            message,
          },
        });
      }
    });

    if (notifications.length > 0) {
      await LocalNotifications.schedule({ notifications });
    }
    saveScheduledIds(nextIds);
  } catch {
    // ignore scheduling errors gracefully
  }
}

export async function clearNativeScheduledReminders(): Promise<void> {
  if (!isNativeApp()) return;
  try {
    const prevIds = loadScheduledIds();
    if (prevIds.length > 0) {
      await LocalNotifications.cancel({
        notifications: prevIds.map((id) => ({ id })),
      });
    }
    saveScheduledIds([]);
  } catch {
    // ignore errors
  }
}

export async function showNativeInstantNotification(params: {
  title: string;
  body: string;
}): Promise<boolean> {
  if (!isNativeApp()) return false;
  try {
    await ensureChannel();
    const perm = await getNativeNotificationPermission();
    if (perm !== 'granted') return false;

    await LocalNotifications.schedule({
      notifications: [
        {
          id: TEST_NOTIFICATION_ID,
          title: params.title,
          body: params.body,
          channelId: CHANNEL_ID,
          schedule: { at: new Date(Date.now() + 800), allowWhileIdle: true },
          extra: { url: '/?tab=record' },
        },
      ],
    });
    return true;
  } catch {
    return false;
  }
}

export function registerNativeNotificationListeners(handlers: {
  onTap: () => void;
  onForegroundReceive?: (title: string, body: string) => void;
}): void {
  if (!isNativeApp() || listenersAttached) return;
  listenersAttached = true;

  void LocalNotifications.addListener('localNotificationActionPerformed', () => {
    handlers.onTap();
  }).catch(() => {});

  void LocalNotifications.addListener('localNotificationReceived', (notification) => {
    if (handlers.onForegroundReceive) {
      handlers.onForegroundReceive(
        notification.title ?? 'แจ้งเตือนลงเวลา OT',
        notification.body ?? 'อย่าลืมลงบันทึกOTการทำงานด้วยนะ'
      );
    }
  }).catch(() => {});
}
