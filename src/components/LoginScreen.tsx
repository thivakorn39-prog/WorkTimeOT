import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  Download,
  Phone,
  Settings,
  ShieldCheck,
  User,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import type { Employee, SyncMode } from '../types/ot';
import { formatPhoneDisplay, isValidPhone, normalizePhone } from '../utils/auth';

interface LoginScreenProps {
  employees: Employee[];
  syncMode: SyncMode;
  samplePhone?: string;
  deviceRegisteredPhone: string | null;
  firebaseError?: string | null;
  onLogin: (employee: Employee) => void;
  onRegister: (name: string, phone: string) => Promise<void>;
  onOpenAdminSettings: () => void;
  onOpenInstall?: () => void;
  isInstalled: boolean;
}

export function LoginScreen({
  employees,
  syncMode,
  samplePhone,
  deviceRegisteredPhone,
  firebaseError,
  onLogin,
  onRegister,
  onOpenAdminSettings,
  onOpenInstall,
  isInstalled,
}: LoginScreenProps) {
  // If this device has NOT registered yet, default straight to "สมัครสมาชิก"
  const [mode, setMode] = useState<'register' | 'login'>(() =>
    deviceRegisteredPhone ? 'login' : 'register'
  );
  const [nameInput, setNameInput] = useState('');
  const [phoneInput, setPhoneInput] = useState(() =>
    deviceRegisteredPhone ? formatPhoneDisplay(deviceRegisteredPhone) : ''
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shakeKey, setShakeKey] = useState(0);

  // If deviceRegisteredPhone resolves later and user hasn't typed, keep smart default
  useEffect(() => {
    if (deviceRegisteredPhone && !phoneInput && !nameInput) {
      setMode('login');
      setPhoneInput(formatPhoneDisplay(deviceRegisteredPhone));
    }
  }, [deviceRegisteredPhone]); // eslint-disable-line react-hooks/exhaustive-deps

  const switchMode = (next: 'register' | 'login') => {
    setMode(next);
    setError(null);
  };

  const handleLoginSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const normalized = normalizePhone(phoneInput);
    if (!normalized) {
      setError('กรุณากรอกหมายเลขโทรศัพท์');
      setShakeKey((k) => k + 1);
      return;
    }
    if (!isValidPhone(normalized)) {
      setError('รูปแบบหมายเลขโทรศัพท์ไม่ถูกต้อง (กรุณากรอกตัวเลข 9–12 หลัก)');
      setShakeKey((k) => k + 1);
      return;
    }

    const found = employees.find((emp) => normalizePhone(emp.phone) === normalized);
    if (!found) {
      setError('ไม่พบหมายเลขโทรศัพท์นี้ในระบบ — สามารถสลับไปแท็บ “สมัครสมาชิก” เพื่อสมัครใช้งานได้เลย');
      setShakeKey((k) => k + 1);
      return;
    }

    onLogin(found);
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanName = nameInput.trim();
    const normalized = normalizePhone(phoneInput);
    if (!cleanName) {
      setError('กรุณากรอกชื่อของคุณ');
      setShakeKey((k) => k + 1);
      return;
    }
    if (!isValidPhone(normalized)) {
      setError('รูปแบบหมายเลขโทรศัพท์ไม่ถูกต้อง (กรุณากรอกตัวเลข 9–12 หลัก)');
      setShakeKey((k) => k + 1);
      return;
    }

    const existing = employees.find((emp) => normalizePhone(emp.phone) === normalized);
    if (existing) {
      // Friendly auto-login hint if already registered
      setError(`เบอร์ ${formatPhoneDisplay(normalized)} สมัครไว้แล้ว (${existing.name}) กำลังสลับไปหน้าเข้าสู่ระบบ`);
      setMode('login');
      return;
    }

    setBusy(true);
    try {
      await onRegister(cleanName, normalized);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'สมัครสมาชิกไม่สำเร็จ กรุณาลองใหม่อีกครั้ง'
      );
      setShakeKey((k) => k + 1);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="hero-mesh relative flex min-h-dvh flex-col items-center justify-center overflow-hidden px-4 py-10">
      {/* Ambient animated shapes */}
      <motion.div
        aria-hidden
        animate={{ scale: [1, 1.15, 1], opacity: [0.22, 0.35, 0.22] }}
        transition={{ duration: 8, repeat: Infinity, ease: 'easeInOut' }}
        className="pointer-events-none absolute -left-24 top-10 h-72 w-72 rounded-full bg-sky-300/30 blur-3xl"
      />
      <motion.div
        aria-hidden
        animate={{ scale: [1, 1.12, 1], opacity: [0.18, 0.3, 0.18] }}
        transition={{ duration: 9, repeat: Infinity, ease: 'easeInOut', delay: 1 }}
        className="pointer-events-none absolute -right-24 bottom-10 h-80 w-80 rounded-full bg-amber-300/25 blur-3xl"
      />

      {/* Top right quick buttons */}
      <div className="absolute right-4 top-4 z-20 flex items-center gap-2 sm:right-6 sm:top-6">
        {!isInstalled && onOpenInstall && (
          <button
            type="button"
            onClick={onOpenInstall}
            className="flex items-center gap-1.5 rounded-xl bg-white/15 px-3 py-2 text-xs font-bold text-white backdrop-blur-md transition hover:bg-white/25 active:scale-95"
          >
            <Download className="h-3.5 w-3.5" />
            <span>ติดตั้งแอป</span>
          </button>
        )}
        <button
          type="button"
          onClick={onOpenAdminSettings}
          className="flex items-center gap-1.5 rounded-xl bg-white/15 px-3 py-2 text-xs font-bold text-white backdrop-blur-md transition hover:bg-white/25 active:scale-95"
        >
          <Settings className="h-3.5 w-3.5" />
          <span>แอดมิน</span>
        </button>
      </div>

      {/* Main Card */}
      <motion.div
        key={shakeKey}
        initial={{ opacity: 0, y: 20, scale: 0.96 }}
        animate={
          shakeKey > 0
            ? { opacity: 1, y: 0, scale: 1, x: [0, -8, 8, -5, 5, 0] }
            : { opacity: 1, y: 0, scale: 1 }
        }
        transition={{ duration: shakeKey > 0 ? 0.38 : 0.45, ease: [0.22, 1, 0.36, 1] }}
        className="relative z-10 w-full max-w-md rounded-[32px] border border-white/25 bg-white/95 p-7 shadow-2xl shadow-slate-950/30 backdrop-blur-xl dark:border-slate-700/80 dark:bg-[#111a2d]/95 sm:p-8"
      >
        <div className="flex flex-col items-center text-center">
          <motion.img
            initial={{ scale: 0.8, rotate: -6 }}
            animate={{ scale: 1, rotate: 0 }}
            transition={{ type: 'spring', stiffness: 320, damping: 20 }}
            src="/icons/icon-192x192.png"
            alt="WorkTime OT"
            className="h-18 w-18 rounded-[20px] shadow-xl shadow-blue-600/30"
          />
          <h1 className="mt-3.5 text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            WorkTime OT
          </h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {mode === 'register'
              ? 'เครื่องนี้ยังไม่เคยลงทะเบียน กรุณาสมัครสมาชิกก่อนเริ่มใช้งาน'
              : 'กรอกหมายเลขโทรศัพท์ของคุณเพื่อเข้าสู่ระบบ'}
          </p>
        </div>

        {/* Mode Switcher: สมัครสมาชิก / เข้าสู่ระบบ */}
        <div className="mt-5 grid grid-cols-2 gap-1.5 rounded-2xl border border-slate-200 bg-slate-100/90 p-1 dark:border-slate-700/80 dark:bg-slate-900/90">
          {(
            [
              { id: 'register' as const, label: 'สมัครสมาชิก', icon: UserPlus },
              { id: 'login' as const, label: 'เข้าสู่ระบบ', icon: UserCheck },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = mode === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => switchMode(item.id)}
                className={`relative z-0 flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-bold transition-colors ${
                  active
                    ? 'text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="auth-mode-pill"
                    transition={{ type: 'spring', stiffness: 460, damping: 32 }}
                    className="absolute inset-0 -z-10 rounded-xl bg-gradient-to-r from-blue-600 to-sky-500 shadow-md shadow-blue-600/25"
                  />
                )}
                <Icon className="h-3.5 w-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {mode === 'register' ? (
          <form onSubmit={handleRegisterSubmit} className="mt-5 space-y-3.5">
            <div>
              <label
                htmlFor="register-name-input"
                className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200"
              >
                <User className="h-3.5 w-3.5 text-blue-600 dark:text-sky-400" />
                ชื่อพนักงาน / ชื่อเล่น
              </label>
              <input
                id="register-name-input"
                type="text"
                maxLength={80}
                autoFocus
                placeholder="เช่น สมชาย ใจดี"
                value={nameInput}
                onChange={(e) => {
                  setNameInput(e.target.value);
                  if (error) setError(null);
                }}
                className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-base font-bold text-slate-900 outline-none transition placeholder:font-medium placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:ring-4 focus:ring-blue-600/15 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:focus:border-sky-400 dark:focus:bg-slate-900"
              />
            </div>

            <div>
              <label
                htmlFor="register-phone-input"
                className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200"
              >
                <Phone className="h-3.5 w-3.5 text-blue-600 dark:text-sky-400" />
                หมายเลขโทรศัพท์ (ใช้เข้าสู่ระบบ)
              </label>
              <input
                id="register-phone-input"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                placeholder="เช่น 081-234-5678"
                value={phoneInput}
                onChange={(e) => {
                  setPhoneInput(e.target.value);
                  if (error) setError(null);
                }}
                className="font-num w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-center text-lg font-extrabold tracking-widest text-slate-900 outline-none transition placeholder:font-medium placeholder:tracking-normal placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:ring-4 focus:ring-blue-600/15 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:focus:border-sky-400 dark:focus:bg-slate-900"
              />
            </div>

            {error && (
              <motion.div
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-center text-xs font-semibold text-rose-700 dark:border-rose-500/30 dark:bg-rose-950/40 dark:text-rose-300"
              >
                {error}
              </motion.div>
            )}

            <motion.button
              type="submit"
              disabled={busy}
              whileTap={{ scale: 0.98 }}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-500 py-3.5 text-sm font-bold text-white shadow-lg shadow-emerald-600/25 transition hover:from-emerald-700 hover:to-teal-600 disabled:opacity-60"
            >
              <UserPlus className="h-4.5 w-4.5" />
              {busy ? 'กำลังสมัครสมาชิก...' : 'สมัครสมาชิกและเริ่มใช้งาน'}
              <ArrowRight className="h-4 w-4" />
            </motion.button>

            <p className="text-center text-[11px] text-slate-400">
              หลังสมัครเสร็จ สามารถตั้งรหัส PIN และสแกนนิ้ว/ใบหน้าของคุณเองได้ทันที (หรือไว้คราวหลังก็ได้)
            </p>
          </form>
        ) : (
          <form onSubmit={handleLoginSubmit} className="mt-5 space-y-4">
            <div>
              <label
                htmlFor="login-phone-input"
                className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200"
              >
                <Phone className="h-3.5 w-3.5 text-blue-600 dark:text-sky-400" />
                หมายเลขโทรศัพท์
              </label>
              <input
                id="login-phone-input"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                autoFocus
                placeholder="เช่น 081-234-5678"
                value={phoneInput}
                onChange={(e) => {
                  setPhoneInput(e.target.value);
                  if (error) setError(null);
                }}
                className="font-num w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3.5 text-center text-lg font-extrabold tracking-widest text-slate-900 outline-none transition placeholder:font-medium placeholder:tracking-normal placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:ring-4 focus:ring-blue-600/15 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:focus:border-sky-400 dark:focus:bg-slate-900"
              />
            </div>

            {error && (
              <motion.div
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-center text-xs font-semibold text-rose-700 dark:border-rose-500/30 dark:bg-rose-950/40 dark:text-rose-300"
              >
                {error}
              </motion.div>
            )}

            <motion.button
              type="submit"
              whileTap={{ scale: 0.98 }}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-blue-600 to-sky-500 py-3.5 text-sm font-bold text-white shadow-lg shadow-blue-600/30 transition hover:from-blue-700 hover:to-sky-600"
            >
              <UserCheck className="h-4.5 w-4.5" />
              เข้าสู่ระบบ
              <ArrowRight className="h-4 w-4" />
            </motion.button>
          </form>
        )}

        {/* Firebase sync warning if rules are missing or connection failed */}
        {firebaseError && (
          <div className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-center text-xs font-medium text-rose-700 dark:border-rose-500/30 dark:bg-rose-950/40 dark:text-rose-200">
            {firebaseError}
          </div>
        )}

        {/* Helpful quick-fill for local demo mode only */}
        {syncMode === 'local' && samplePhone && mode === 'login' && (
          <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50/90 px-3.5 py-2.5 text-center text-xs text-amber-800 dark:border-amber-500/30 dark:bg-amber-950/30 dark:text-amber-200">
            โหมดทดลอง: ลองใช้เบอร์ตัวอย่าง{' '}
            <button
              type="button"
              onClick={() => {
                setPhoneInput(formatPhoneDisplay(samplePhone));
                setError(null);
              }}
              className="font-num font-extrabold underline decoration-amber-500 underline-offset-2 hover:text-amber-950 dark:hover:text-white"
            >
              {formatPhoneDisplay(samplePhone)}
            </button>
          </div>
        )}

        {/* Admin access link */}
        <div className="mt-5 border-t border-slate-100 pt-4 dark:border-slate-800">
          <button
            type="button"
            onClick={onOpenAdminSettings}
            className="flex w-full items-center justify-center gap-2 rounded-xl py-2 text-xs font-bold text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
          >
            <ShieldCheck className="h-4 w-4 text-blue-600 dark:text-sky-400" />
            ตั้งค่าระบบ / จัดการรายชื่อ (เฉพาะแอดมิน)
          </button>
        </div>
      </motion.div>

      <p className="relative z-10 mt-5 text-center text-xs font-medium text-white/75">
        {deviceRegisteredPhone
          ? 'ตรวจพบว่าเครื่องนี้เคยลงทะเบียนแล้ว — เข้าสู่ระบบได้เลย'
          : 'ตรวจพบเครื่องใหม่ — กรุณาสมัครสมาชิกก่อนเข้าใช้งาน'}
      </p>
    </div>
  );
}
