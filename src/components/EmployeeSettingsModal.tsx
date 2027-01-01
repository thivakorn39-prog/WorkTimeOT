import { AnimatePresence, motion } from 'framer-motion';
import {
  BellOff,
  BellRing,
  CheckCircle2,
  Download,
  Fingerprint,
  LayoutGrid,
  LogOut,
  Mail,
  Moon,
  Phone,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Sun,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { Employee } from '../types/ot';
import { formatPhoneDisplay } from '../utils/auth';
import { maskEmailHint } from '../services/otpService';
import type { QuickLockConfig } from '../utils/quickLock';
import type { ReminderPrefs } from '../utils/reminders';
import { getInstalledAndroidVersion } from '../utils/appUpdate';
import { isNativeApp } from '../utils/nativeReminders';
import type { VoicePrefs } from '../utils/voice';

interface EmployeeSettingsModalProps {
  open: boolean;
  onClose: () => void;
  employee: Employee;
  theme: 'light' | 'dark' | 'system';
  onSetTheme: (theme: 'light' | 'dark') => void;
  voicePrefs: VoicePrefs;
  onOpenVoiceSettings: () => void;
  reminderPrefs: ReminderPrefs;
  onOpenReminders: () => void;
  onOpenWidgetGuide: () => void;
  quickLockConfig: QuickLockConfig | null;
  onOpenQuickLock: () => void;
  onExportMyCSV: () => void;
  onCheckAppUpdate?: () => void;
  checkingUpdate?: boolean;
  isInstalled: boolean;
  onTriggerInstall: () => void;
  onLogout: () => void;
  entryCount: number;
}

export function EmployeeSettingsModal({
  open,
  onClose,
  employee,
  theme,
  onSetTheme,
  voicePrefs,
  onOpenVoiceSettings,
  reminderPrefs,
  onOpenReminders,
  onOpenWidgetGuide,
  quickLockConfig,
  onOpenQuickLock,
  onExportMyCSV,
  onCheckAppUpdate,
  checkingUpdate = false,
  isInstalled,
  onTriggerInstall,
  onLogout,
  entryCount,
}: EmployeeSettingsModalProps) {
  const activeReminderCount = reminderPrefs.enabled
    ? reminderPrefs.items.filter((i) => i.enabled).length
    : 0;
  const nativeVersion = isNativeApp() ? getInstalledAndroidVersion() : null;
  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-slate-950/55 backdrop-blur-sm"
          />

          <motion.div
            initial={{ opacity: 0, y: 40, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 30, scale: 0.96 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="pb-safe relative z-10 flex max-h-[90dvh] w-full max-w-md flex-col overflow-hidden rounded-t-[28px] border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-[#111a2d] sm:rounded-[28px]"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 dark:border-slate-800">
              <div>
                <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
                  ตั้งค่าของฉัน
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  ปรับแต่งการใช้งานส่วนตัวได้ทันที
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-600 transition hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
                aria-label="ปิดหน้าต่าง"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>

            {/* Body */}
            <div className="slim-scroll flex-1 space-y-4 overflow-y-auto p-5">
              {/* Employee Profile Card */}
              <div className="flex items-center gap-3.5 rounded-2xl border border-blue-200/70 bg-blue-50/60 p-4 dark:border-sky-500/25 dark:bg-sky-950/25">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-600 to-sky-500 text-lg font-extrabold text-white shadow-md shadow-blue-600/25">
                  {employee.name.slice(0, 1).toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-extrabold text-slate-900 dark:text-white">
                    {employee.name}
                  </div>
                  <div className="font-num mt-0.5 flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
                    <Phone className="h-3 w-3 text-blue-600 dark:text-sky-400" />
                    {formatPhoneDisplay(employee.phone)}
                  </div>
                  <div className="mt-0.5 flex items-center gap-1.5 text-[11px]">
                    {employee.email ? (
                      <span className="inline-flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-400">
                        <Mail className="h-3 w-3" />
                        {maskEmailHint(employee.email)}
                        {employee.emailVerified && <CheckCircle2 className="h-3 w-3" />}
                      </span>
                    ) : (
                      <span className="text-slate-400">ยังไม่ผูกอีเมลสำหรับ OTP</span>
                    )}
                  </div>
                </div>
              </div>

              {/* Theme Selector */}
              <div>
                <span className="mb-1.5 block text-xs font-bold text-slate-600 dark:text-slate-300">
                  โหมดหน้าจอ
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => onSetTheme('light')}
                    className={`flex items-center justify-center gap-2 rounded-2xl border py-2.5 text-xs font-bold transition active:scale-[0.98] ${
                      theme !== 'dark'
                        ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-sky-500/20 dark:text-sky-300'
                        : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-300'
                    }`}
                  >
                    <Sun className="h-4 w-4" />
                    โหมดสว่าง
                  </button>
                  <button
                    type="button"
                    onClick={() => onSetTheme('dark')}
                    className={`flex items-center justify-center gap-2 rounded-2xl border py-2.5 text-xs font-bold transition active:scale-[0.98] ${
                      theme === 'dark'
                        ? 'border-blue-600 bg-blue-50 text-blue-700 dark:border-sky-400 dark:bg-sky-500/20 dark:text-sky-300'
                        : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-300'
                    }`}
                  >
                    <Moon className="h-4 w-4" />
                    โหมดมืด
                  </button>
                </div>
              </div>

              {/* Quick Actions */}
              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenQuickLock();
                  }}
                  className="flex w-full items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-3.5 text-left transition hover:border-blue-300 hover:bg-blue-50/50 active:scale-[0.99] dark:border-slate-700/80 dark:bg-slate-900/60 dark:hover:border-sky-500/50"
                >
                  <span
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                      quickLockConfig
                        ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
                        : 'bg-blue-100 text-blue-700 dark:bg-sky-500/20 dark:text-sky-300'
                    }`}
                  >
                    {quickLockConfig?.biometricEnabled ? (
                      <Fingerprint className="h-5 w-5" />
                    ) : (
                      <ShieldCheck className="h-5 w-5" />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-bold text-slate-900 dark:text-white">
                      รหัส PIN และสแกนลายนิ้วมือ / ใบหน้า
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {quickLockConfig
                        ? quickLockConfig.biometricEnabled
                          ? 'เปิดใช้งาน PIN 6 หลัก + สแกนนิ้ว/ใบหน้าแล้ว'
                          : 'เปิดใช้งาน PIN 6 หลักแล้ว (ยังไม่ได้เปิดสแกน)'
                        : 'ยังไม่ได้ตั้งค่า — แตะเพื่อตั้งค่า'}
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenReminders();
                  }}
                  className="flex w-full items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-3.5 text-left transition hover:border-blue-300 hover:bg-blue-50/50 active:scale-[0.99] dark:border-slate-700/80 dark:bg-slate-900/60 dark:hover:border-sky-500/50"
                >
                  <span
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                      activeReminderCount > 0
                        ? 'bg-blue-100 text-blue-700 dark:bg-sky-500/20 dark:text-sky-300'
                        : 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                    }`}
                  >
                    {activeReminderCount > 0 ? (
                      <BellRing className="h-5 w-5" />
                    ) : (
                      <BellOff className="h-5 w-5" />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-bold text-slate-900 dark:text-white">
                      การแจ้งเตือนลงเวลา
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {activeReminderCount > 0
                        ? `เปิดอยู่ ${activeReminderCount} ช่วงเวลา · แจ้งเตือนหน้าจอ + เสียงพูด`
                        : 'ปิดใช้งานอยู่ — แตะเพื่อตั้งเวลาเตือน'}
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenVoiceSettings();
                  }}
                  className="flex w-full items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-3.5 text-left transition hover:border-emerald-300 hover:bg-emerald-50/50 active:scale-[0.99] dark:border-slate-700/80 dark:bg-slate-900/60 dark:hover:border-emerald-500/50"
                >
                  <span
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                      voicePrefs.enabled
                        ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
                        : 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                    }`}
                  >
                    {voicePrefs.enabled ? (
                      <Volume2 className="h-5 w-5" />
                    ) : (
                      <VolumeX className="h-5 w-5" />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-bold text-slate-900 dark:text-white">
                      เสียงพูดเมื่อบันทึก OT
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {voicePrefs.enabled
                        ? 'เปิดใช้งานอยู่ — แตะเพื่อเปลี่ยนเสียง/โทน'
                        : 'ปิดใช้งานอยู่ — แตะเพื่อเปิดใช้'}
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenWidgetGuide();
                  }}
                  className="flex w-full items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-3.5 text-left transition hover:border-blue-300 hover:bg-blue-50/50 active:scale-[0.99] dark:border-slate-700/80 dark:bg-slate-900/60 dark:hover:border-sky-500/50"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-100 text-sky-700 dark:bg-sky-500/20 dark:text-sky-300">
                    <LayoutGrid className="h-5 w-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-bold text-slate-900 dark:text-white">
                      วิดเจ็ต / ทางลัดหน้าจอโฮม
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      เพิ่มปุ่มบันทึก 12:00–12:30, 17:30–20:00 และ OT วันหยุด
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  disabled={entryCount === 0}
                  onClick={() => {
                    onExportMyCSV();
                    onClose();
                  }}
                  className="flex w-full items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-3.5 text-left transition hover:border-blue-300 hover:bg-blue-50/50 active:scale-[0.99] disabled:opacity-50 dark:border-slate-700/80 dark:bg-slate-900/60 dark:hover:border-sky-500/50"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300">
                    <Download className="h-5 w-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-bold text-slate-900 dark:text-white">
                      ส่งออกข้อมูล OT ของฉัน (CSV / Excel)
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {entryCount > 0
                        ? `ดาวน์โหลดสรุปเดือนที่เลือก (${entryCount} รายการ)`
                        : 'ยังไม่มีรายการ OT ในเดือนนี้'}
                    </div>
                  </div>
                </button>

                {nativeVersion && onCheckAppUpdate && (
                  <button
                    type="button"
                    disabled={checkingUpdate}
                    onClick={onCheckAppUpdate}
                    className="flex w-full items-center gap-3 rounded-2xl border border-blue-200/80 bg-blue-50/50 p-3.5 text-left transition hover:border-blue-300 hover:bg-blue-100/60 active:scale-[0.99] disabled:opacity-60 dark:border-sky-500/30 dark:bg-sky-950/30 dark:hover:border-sky-400/50"
                  >
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white">
                      <RefreshCw className={`h-5 w-5 ${checkingUpdate ? 'animate-spin' : ''}`} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-bold text-blue-900 dark:text-sky-100">
                        {checkingUpdate ? 'กำลังตรวจเช็กอัปเดต...' : 'ตรวจเช็กอัปเดตแอป'}
                      </div>
                      <div className="text-[11px] text-blue-700/80 dark:text-sky-300/80">
                        เวอร์ชันปัจจุบัน v{nativeVersion.versionName} · แจ้งเตือนก่อนดาวน์โหลด
                      </div>
                    </div>
                  </button>
                )}

                {!isInstalled && !nativeVersion && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onTriggerInstall();
                    }}
                    className="flex w-full items-center gap-3 rounded-2xl border border-blue-200 bg-blue-50/60 p-3.5 text-left transition hover:bg-blue-100/70 active:scale-[0.99] dark:border-sky-500/30 dark:bg-sky-950/30"
                  >
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white">
                      <Smartphone className="h-5 w-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-bold text-blue-900 dark:text-sky-200">
                        ติดตั้งแอปลงบนหน้าจอมือถือ
                      </div>
                      <div className="text-[11px] text-blue-700/80 dark:text-sky-300/80">
                        เปิดใช้งานเต็มจอได้ไวขึ้น พร้อมไอคอนแอป
                      </div>
                    </div>
                  </button>
                )}
              </div>

              {/* Logout */}
              <div className="border-t border-slate-100 pt-3 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onLogout();
                  }}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 py-3 text-xs font-bold text-rose-700 transition hover:bg-rose-100 active:scale-[0.98] dark:border-rose-500/30 dark:bg-rose-950/30 dark:text-rose-300"
                >
                  <LogOut className="h-4 w-4" />
                  ออกจากระบบ / เปลี่ยนบัญชี
                </button>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
