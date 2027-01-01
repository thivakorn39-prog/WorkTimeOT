import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Bell,
  BellOff,
  BellRing,
  CheckCircle2,
  Plus,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import {
  DAY_LABELS_SHORT,
  DEFAULT_REMINDER_MESSAGE,
  fireReminderAlert,
  formatReminderDaysThai,
  getNotificationPermission,
  refreshNotificationPermission,
  requestNotificationPermission,
  saveReminderPrefs,
  syncPlatformReminders,
  type NotificationPermissionState,
  type ReminderItem,
  type ReminderPrefs,
} from '../utils/reminders';
import { isNativeApp } from '../utils/nativeReminders';
import type { VoicePrefs } from '../utils/voice';
import { TimePicker24 } from './TimePicker24';

interface ReminderSettingsModalProps {
  open: boolean;
  onClose: () => void;
  prefs: ReminderPrefs;
  onChange: (next: ReminderPrefs) => void;
  voicePrefs: VoicePrefs;
  employeePhone?: string | null;
  onNotifyToast?: (msg: string, tone: 'ok' | 'info' | 'err') => void;
}

export function ReminderSettingsModal({
  open,
  onClose,
  prefs,
  onChange,
  voicePrefs,
  employeePhone,
  onNotifyToast,
}: ReminderSettingsModalProps) {
  const [permission, setPermission] = useState<NotificationPermissionState>(() =>
    getNotificationPermission()
  );
  const [newTime, setNewTime] = useState('17:30');
  const [newLabel, setNewLabel] = useState('');
  const [newDays, setNewDays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [testing, setTesting] = useState(false);

  useEffect(() => {
    if (open) {
      void refreshNotificationPermission().then(setPermission);
    }
  }, [open]);

  const update = (patch: Partial<ReminderPrefs>) => {
    const next: ReminderPrefs = { ...prefs, ...patch };
    saveReminderPrefs(next, employeePhone);
    void syncPlatformReminders(next, true);
    onChange(next);
  };

  const handleRequestPermission = async () => {
    const res = await requestNotificationPermission();
    setPermission(res);
    if (res === 'granted') {
      void syncPlatformReminders(prefs, true);
      onNotifyToast?.('เปิดสิทธิ์แจ้งเตือนบนหน้าจอโทรศัพท์เรียบร้อยแล้ว!', 'ok');
    } else if (res === 'denied') {
      onNotifyToast?.('สิทธิ์แจ้งเตือนถูกบล็อก กรุณาเปิดในตั้งค่าแอป/เบราว์เซอร์', 'err');
    }
  };

  const toggleNewDay = (d: number) => {
    setNewDays((prev) =>
      prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d].sort((a, b) => a - b)
    );
  };

  const addReminder = () => {
    if (newDays.length === 0) {
      onNotifyToast?.('กรุณาเลือกอย่างน้อย 1 วันสำหรับแจ้งเตือน', 'err');
      return;
    }
    const item: ReminderItem = {
      id: `rem-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      time: newTime,
      label: newLabel.trim() || `แจ้งเตือนเวลา ${newTime} น.`,
      days: newDays,
      enabled: true,
    };
    const nextItems = [...prefs.items, item].sort((a, b) => a.time.localeCompare(b.time));
    update({ items: nextItems });
    setNewLabel('');
    onNotifyToast?.(`เพิ่มแจ้งเตือนเวลา ${newTime} น. แล้ว`, 'ok');
  };

  const toggleItemEnabled = (id: string) => {
    update({
      items: prefs.items.map((it) => (it.id === id ? { ...it, enabled: !it.enabled } : it)),
    });
  };

  const updateItemTime = (id: string, nextTime: string) => {
    update({
      items: prefs.items
        .map((it) => (it.id === id ? { ...it, time: nextTime } : it))
        .sort((a, b) => a.time.localeCompare(b.time)),
    });
  };

  const deleteItem = (id: string) => {
    update({ items: prefs.items.filter((it) => it.id !== id) });
  };

  const handleTestNow = async () => {
    setTesting(true);
    try {
      if (permission === 'default') {
        const res = await requestNotificationPermission();
        setPermission(res);
      }
      const message = prefs.message.trim() || DEFAULT_REMINDER_MESSAGE;
      const { notified, spoke } = await fireReminderAlert({
        title: 'WorkTime OT — แจ้งเตือนลงเวลา (ทดสอบ)',
        message,
        speakEnabled: prefs.speakEnabled,
        voicePrefs,
        tag: 'worktime-ot-test',
      });
      if (notified && spoke) {
        onNotifyToast?.('ส่งข้อความแจ้งเตือนและเสียงพูดทดสอบแล้ว!', 'ok');
      } else if (spoke) {
        onNotifyToast?.('เล่นเสียงพูดแล้ว (เปิดสิทธิ์แจ้งเตือนเพื่อแสดงบนหน้าจอ)', 'info');
      } else if (notified) {
        onNotifyToast?.('ส่งข้อความแจ้งเตือนบนหน้าจอแล้ว', 'ok');
      } else {
        onNotifyToast?.(message, 'info');
      }
    } finally {
      window.setTimeout(() => setTesting(false), 600);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm"
          />

          <motion.div
            initial={{ opacity: 0, y: 40, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 30, scale: 0.96 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="pb-safe relative z-10 flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-[28px] border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-[#111a2d] sm:rounded-[28px]"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 dark:border-slate-800">
              <div className="flex items-center gap-3">
                <div
                  className={`flex h-11 w-11 items-center justify-center rounded-2xl text-white shadow-lg transition ${
                    prefs.enabled
                      ? 'bg-gradient-to-br from-amber-500 to-orange-500 shadow-amber-500/25'
                      : 'bg-slate-400 dark:bg-slate-700'
                  }`}
                >
                  {prefs.enabled ? (
                    <BellRing className="h-5.5 w-5.5" />
                  ) : (
                    <BellOff className="h-5.5 w-5.5" />
                  )}
                </div>
                <div>
                  <h2 className="text-base font-extrabold text-slate-900 dark:text-white sm:text-lg">
                    การแจ้งเตือนลงเวลา OT
                  </h2>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    ตั้งได้หลายช่วงเวลา พร้อมเสียงพูดและข้อความแจ้งเตือน
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="ปิด"
                className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-500 transition hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>

            {/* Body */}
            <div className="slim-scroll flex-1 space-y-4 overflow-y-auto p-5">
              {/* Master Toggle */}
              <button
                type="button"
                role="switch"
                aria-checked={prefs.enabled}
                onClick={() => update({ enabled: !prefs.enabled })}
                className={`flex w-full items-center justify-between rounded-2xl border p-3.5 text-left transition ${
                  prefs.enabled
                    ? 'border-amber-200 bg-amber-50/70 dark:border-amber-500/30 dark:bg-amber-950/25'
                    : 'border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-900/60'
                }`}
              >
                <div>
                  <div className="text-sm font-bold text-slate-900 dark:text-white">
                    {prefs.enabled ? 'เปิดการแจ้งเตือนลงเวลาอยู่' : 'ปิดการแจ้งเตือนลงเวลาอยู่'}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    เตือนตามช่วงเวลาที่กำหนดด้านล่าง (ระบบ 24 ชม.)
                  </div>
                </div>
                <span
                  className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors ${
                    prefs.enabled ? 'bg-amber-500' : 'bg-slate-300 dark:bg-slate-700'
                  }`}
                >
                  <motion.span
                    layout
                    transition={{ type: 'spring', stiffness: 500, damping: 32 }}
                    className={`inline-block h-5 w-5 rounded-full bg-white shadow ${
                      prefs.enabled ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </span>
              </button>

              {/* Phone Notification Permission Card */}
              <div
                className={`flex flex-wrap items-center justify-between gap-2 rounded-2xl border p-3.5 ${
                  permission === 'granted'
                    ? 'border-emerald-200 bg-emerald-50/70 dark:border-emerald-500/30 dark:bg-emerald-950/25'
                    : permission === 'denied'
                    ? 'border-rose-200 bg-rose-50/70 dark:border-rose-500/30 dark:bg-rose-950/25'
                    : 'border-blue-200 bg-blue-50/70 dark:border-sky-500/30 dark:bg-sky-950/25'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  {permission === 'granted' ? (
                    <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <Bell className="h-5 w-5 shrink-0 text-blue-600 dark:text-sky-400" />
                  )}
                  <div>
                    <div className="text-xs font-extrabold text-slate-900 dark:text-white">
                      {permission === 'granted'
                        ? 'อนุญาตแจ้งเตือนบนหน้าจอแล้ว'
                        : permission === 'denied'
                        ? 'สิทธิ์แจ้งเตือนถูกบล็อก'
                        : permission === 'unsupported'
                        ? 'อุปกรณ์นี้ไม่รองรับการแจ้งเตือนเว็บ'
                        : 'ยังไม่ได้อนุญาตแจ้งเตือนบนหน้าจอโทรศัพท์'}
                    </div>
                    <div className="text-[10.5px] text-slate-600 dark:text-slate-300">
                      {permission === 'granted'
                        ? 'เมื่อถึงเวลาจะเด้งข้อความแจ้งเตือนพร้อมไอคอนแอป'
                        : permission === 'denied'
                        ? 'เปิดได้ที่ การตั้งค่าเบราว์เซอร์ → การแจ้งเตือน → อนุญาต'
                        : 'กดปุ่มเพื่ออนุญาตให้แสดงข้อความแจ้งเตือนบนหน้าจอ'}
                    </div>
                  </div>
                </div>
                {permission === 'default' && (
                  <button
                    type="button"
                    onClick={handleRequestPermission}
                    className="rounded-xl bg-blue-600 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-blue-700 active:scale-95"
                  >
                    อนุญาตแจ้งเตือน
                  </button>
                )}
              </div>

              {/* Reminder Message & Voice Toggle */}
              <div className="space-y-2.5 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3.5 dark:border-slate-700/80 dark:bg-slate-900/50">
                <label
                  htmlFor="reminder-message-input"
                  className="block text-xs font-bold text-slate-700 dark:text-slate-200"
                >
                  ข้อความและเสียงพูดแจ้งเตือน
                </label>
                <input
                  id="reminder-message-input"
                  type="text"
                  maxLength={160}
                  value={prefs.message}
                  onChange={(e) => update({ message: e.target.value })}
                  placeholder={DEFAULT_REMINDER_MESSAGE}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-900 outline-none focus:border-amber-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:focus:bg-slate-900"
                />
                <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                  <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
                    <input
                      type="checkbox"
                      checked={prefs.speakEnabled}
                      onChange={(e) => update({ speakEnabled: e.target.checked })}
                      className="h-4 w-4 rounded accent-amber-500"
                    />
                    <Volume2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                    ส่งเสียงพูดด้วย
                  </label>
                  <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
                    <input
                      type="checkbox"
                      checked={prefs.skipIfLoggedToday}
                      onChange={(e) => update({ skipIfLoggedToday: e.target.checked })}
                      className="h-4 w-4 rounded accent-blue-600"
                    />
                    ข้ามถ้าวันนี้ลง OT แล้ว
                  </label>
                </div>
              </div>

              {/* Scheduled Reminders List */}
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    ช่วงเวลาที่ตั้งแจ้งเตือนไว้ ({prefs.items.length} รายการ)
                  </span>
                  <button
                    type="button"
                    disabled={testing}
                    onClick={handleTestNow}
                    className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-[11px] font-bold text-white shadow-sm shadow-emerald-600/25 transition hover:bg-emerald-700 active:scale-95 disabled:opacity-60"
                  >
                    <BellRing className="h-3.5 w-3.5" />
                    {testing ? 'กำลังทดสอบ...' : 'ทดสอบแจ้งเตือนตอนนี้'}
                  </button>
                </div>

                {prefs.items.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-slate-300 py-6 text-center text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
                    ยังไม่มีรายการแจ้งเตือน — เพิ่มเวลาด้านล่างได้เลย
                  </div>
                ) : (
                  <div className="space-y-2">
                    {prefs.items.map((item) => (
                      <div
                        key={item.id}
                        className={`flex flex-wrap items-center justify-between gap-2 rounded-2xl border p-3 transition ${
                          item.enabled
                            ? 'border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900/60'
                            : 'border-slate-200/70 bg-slate-50/70 opacity-60 dark:border-slate-800 dark:bg-slate-900/30'
                        }`}
                      >
                        <div className="flex min-w-0 flex-1 items-center gap-3">
                          <div className="w-[104px] shrink-0">
                            <TimePicker24
                              compact
                              value={item.time}
                              onChange={(val) => updateItemTime(item.id, val)}
                            />
                          </div>
                          <div className="min-w-0">
                            <div className="truncate text-xs font-bold text-slate-900 dark:text-white">
                              {item.label}
                            </div>
                            <div className="text-[10.5px] font-medium text-slate-500 dark:text-slate-400">
                              {formatReminderDaysThai(item.days)}
                            </div>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-2">
                          <button
                            type="button"
                            role="switch"
                            aria-checked={item.enabled}
                            onClick={() => toggleItemEnabled(item.id)}
                            className={`relative inline-flex h-6 w-10 items-center rounded-full transition-colors ${
                              item.enabled ? 'bg-amber-500' : 'bg-slate-300 dark:bg-slate-700'
                            }`}
                          >
                            <span
                              className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${
                                item.enabled ? 'translate-x-5' : 'translate-x-1'
                              }`}
                            />
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteItem(item.id)}
                            aria-label="ลบแจ้งเตือน"
                            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/15 dark:hover:text-rose-400"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Add New Reminder Form */}
              <div className="rounded-2xl border border-dashed border-amber-300 bg-amber-50/40 p-3.5 dark:border-amber-500/35 dark:bg-amber-950/15">
                <div className="mb-2.5 text-xs font-extrabold text-amber-900 dark:text-amber-200">
                  + เพิ่มเวลาแจ้งเตือนใหม่
                </div>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <TimePicker24
                    compact
                    label="เวลาแจ้งเตือน (24 ชม.)"
                    value={newTime}
                    onChange={setNewTime}
                  />
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                      ชื่อการแจ้งเตือน
                    </label>
                    <input
                      type="text"
                      maxLength={60}
                      value={newLabel}
                      onChange={(e) => setNewLabel(e.target.value)}
                      placeholder="เช่น เลิกงานเย็น / ช่วงเที่ยง"
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-900 outline-none focus:border-amber-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:focus:bg-slate-900"
                    />
                  </div>
                </div>

                {/* Day selector chips */}
                <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                  {DAY_LABELS_SHORT.map((label, idx) => {
                    const active = newDays.includes(idx);
                    return (
                      <button
                        key={label}
                        type="button"
                        onClick={() => toggleNewDay(idx)}
                        className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition active:scale-95 ${
                          active
                            ? 'bg-amber-500 text-white shadow-sm shadow-amber-500/25'
                            : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => setNewDays([0, 1, 2, 3, 4, 5, 6])}
                    className="ml-auto rounded-lg px-2 py-1 text-[10px] font-bold text-amber-700 hover:bg-amber-100 dark:text-amber-300"
                  >
                    ทุกวัน
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewDays([1, 2, 3, 4, 5])}
                    className="rounded-lg px-2 py-1 text-[10px] font-bold text-amber-700 hover:bg-amber-100 dark:text-amber-300"
                  >
                    จ–ศ
                  </button>
                </div>

                <button
                  type="button"
                  onClick={addReminder}
                  className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl bg-amber-500 py-2.5 text-xs font-bold text-white shadow-sm shadow-amber-500/25 transition hover:bg-amber-600 active:scale-[0.98]"
                >
                  <Plus className="h-4 w-4" />
                  เพิ่มช่วงเวลาแจ้งเตือน
                </button>
              </div>

              {/* Platform-aware technical note */}
              <p className="rounded-xl bg-slate-100 px-3 py-2 text-[10.5px] leading-relaxed text-slate-500 dark:bg-slate-800/70 dark:text-slate-400">
                {isNativeApp() ? (
                  <>
                    <strong>โหมดแอป Android (APK):</strong> แจ้งเตือนจะถูกตั้งปลุกไว้กับระบบ Android โดยตรง เด้งแจ้งเตือนได้แม่นยำ<strong>แม้ปิดแอปสนิทหรือล็อกหน้าจอ</strong> (เสียงพูดภาษาไทยจะทำงานอัตโนมัติขณะเปิดแอปหรือกดทดสอบ)
                  </>
                ) : (
                  <>
                    <strong>หมายเหตุสำหรับเว็บแอป (PWA):</strong> เสียงพูดและข้อความแจ้งเตือนจะทำงานได้แม่นยำเมื่อเปิดแอปไว้ (หรือย่อหน้าต่างเบราว์เซอร์ทิ้งไว้) — หากปัดปิดแอปทิ้งสนิท มือถือจะหยุดการทำงานของเว็บชั่วคราว (หากต้องการแจ้งเตือนตอนปิดแอปสนิท 100% สามารถติดตั้งเวอร์ชัน Android APK ที่ห่อด้วย Capacitor ได้)
                  </>
                )}
              </p>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
