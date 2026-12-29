import { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Delete, Fingerprint, KeyRound, LogOut, ShieldCheck } from 'lucide-react';
import type { AppSettings, Employee } from '../types/ot';
import {
  PIN_LENGTH,
  isBiometricAvailable,
  maskPhoneDisplay,
  registerBiometricCredential,
  saveQuickLockConfig,
  verifyBiometricCredential,
  verifyPin,
  type QuickLockConfig,
} from '../utils/quickLock';
import { maskEmailHint, sendEmailOtp, type SendOtpResult } from '../services/otpService';
import { OtpVerifyModal } from './OtpVerifyModal';

interface AppLockScreenProps {
  employee: Employee;
  settings: AppSettings;
  lockConfig: QuickLockConfig;
  autoBiometricReady?: boolean;
  onUnlock: (updatedConfig?: QuickLockConfig) => void;
  onForgotPinReset: () => void;
  onLogout: () => void;
}

const KEYPAD_ROWS = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
] as const;

export function AppLockScreen({
  employee,
  settings,
  lockConfig,
  autoBiometricReady = true,
  onUnlock,
  onForgotPinReset,
  onLogout,
}: AppLockScreenProps) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [enrollAfterUnlock, setEnrollAfterUnlock] = useState(false);
  const [biometricSupported, setBiometricSupported] = useState<boolean | null>(null);
  const [shakeKey, setShakeKey] = useState(0);
  const [attempts, setAttempts] = useState(0);
  const [verifying, setVerifying] = useState(false);
  const [otpSend, setOtpSend] = useState<SendOtpResult | null>(null);
  const autoTriedRef = useRef(false);

  const hasBiometric = Boolean(lockConfig.biometricEnabled && lockConfig.credentialId);

  useEffect(() => {
    isBiometricAvailable().then(setBiometricSupported);
  }, []);

  const handleBiometric = useCallback(async () => {
    if (verifying) return;
    setError(null);
    setInfoMsg(null);

    // Case 1: Already enrolled -> trigger scan immediately
    if (hasBiometric && lockConfig.credentialId) {
      setVerifying(true);
      try {
        const ok = await verifyBiometricCredential(lockConfig.credentialId);
        if (ok) {
          onUnlock();
        } else {
          setError('ยืนยันตัวตนไม่สำเร็จ กรุณาลองใหม่หรือใส่ PIN');
        }
      } catch {
        setError('ยกเลิกหรือไม่สามารถสแกนได้ กรุณาใส่รหัส PIN 6 หลัก');
      } finally {
        setVerifying(false);
      }
      return;
    }

    // Case 2: Device supports biometrics, just not enabled yet -> let user verify PIN once to enroll!
    if (biometricSupported) {
      setEnrollAfterUnlock(true);
      setInfoMsg('ใส่ PIN 6 หลักเพื่อปลดล็อกและเปิดใช้สแกนลายนิ้วมือ / ใบหน้าทันที');
      return;
    }

    // Case 3: Not supported on this browser / non-HTTPS context
    setError(
      window.isSecureContext
        ? 'อุปกรณ์หรือเบราว์เซอร์นี้ยังไม่รองรับการสแกนลายนิ้วมือ/ใบหน้า (ตรวจสอบการตั้งค่าเครื่อง)'
        : 'ต้องเปิดเว็บผ่าน HTTPS (เช่นลิงก์ Render) จึงจะใช้งานสแกนลายนิ้วมือ / ใบหน้าได้'
    );
  }, [biometricSupported, hasBiometric, lockConfig.credentialId, onUnlock, verifying]);

  // Try biometric once automatically after splash finishes (just like a banking app)
  useEffect(() => {
    if (!hasBiometric || !autoBiometricReady || autoTriedRef.current) return;
    autoTriedRef.current = true;
    const t = window.setTimeout(() => {
      handleBiometric();
    }, 300);
    return () => window.clearTimeout(t);
  }, [hasBiometric, autoBiometricReady, handleBiometric]);

  const checkPin = useCallback(
    async (candidate: string) => {
      setVerifying(true);
      setError(null);
      try {
        const ok = await verifyPin(candidate, employee.phone, lockConfig.pinHash);
        if (ok) {
          if (enrollAfterUnlock) {
            try {
              setInfoMsg('กรุณาสแกนลายนิ้วมือ / ใบหน้าเพื่อเปิดใช้งาน...');
              const credId = await registerBiometricCredential(employee.phone, employee.name);
              const next: QuickLockConfig = {
                ...lockConfig,
                biometricEnabled: true,
                credentialId: credId,
                updatedAt: Date.now(),
              };
              saveQuickLockConfig(next);
              onUnlock(next);
              return;
            } catch {
              // Still unlock cleanly even if user cancels biometric enrollment
              onUnlock();
              return;
            }
          }
          onUnlock();
          return;
        }
        const nextAttempts = attempts + 1;
        setAttempts(nextAttempts);
        setShakeKey((k) => k + 1);
        setPin('');
        if (nextAttempts >= 5) {
          setError('ใส่ PIN ผิดหลายครั้ง กรุณาลองใหม่หรือออกจากระบบเพื่อเข้าด้วยเบอร์โทร');
        } else {
          setError(`รหัส PIN ไม่ถูกต้อง (${nextAttempts}/5)`);
        }
      } finally {
        setVerifying(false);
      }
    },
    [attempts, employee.name, employee.phone, enrollAfterUnlock, lockConfig, onUnlock]
  );

  const appendDigit = useCallback(
    (digit: string) => {
      if (verifying || pin.length >= PIN_LENGTH) return;
      setError(null);
      const next = pin + digit;
      setPin(next);
      if (next.length === PIN_LENGTH) {
        window.setTimeout(() => checkPin(next), 90);
      }
    },
    [checkPin, pin, verifying]
  );

  const backspace = useCallback(() => {
    if (verifying || pin.length === 0) return;
    setError(null);
    setPin((prev) => prev.slice(0, -1));
  }, [pin.length, verifying]);

  // Support physical keyboard typing on desktop
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) {
        appendDigit(e.key);
      } else if (e.key === 'Backspace') {
        backspace();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [appendDigit, backspace]);

  return (
    <div className="hero-mesh relative flex min-h-dvh flex-col items-center justify-between overflow-hidden px-4 py-8 text-white">
      {/* Soft animated orbs */}
      <motion.div
        aria-hidden
        animate={{ scale: [1, 1.12, 1], opacity: [0.18, 0.3, 0.18] }}
        transition={{ duration: 8, repeat: Infinity, ease: 'easeInOut' }}
        className="pointer-events-none absolute -left-20 top-10 h-72 w-72 rounded-full bg-sky-300/30 blur-3xl"
      />
      <motion.div
        aria-hidden
        animate={{ scale: [1, 1.1, 1], opacity: [0.16, 0.28, 0.16] }}
        transition={{ duration: 9, repeat: Infinity, ease: 'easeInOut', delay: 1 }}
        className="pointer-events-none absolute -right-20 bottom-10 h-72 w-72 rounded-full bg-emerald-300/20 blur-3xl"
      />

      {/* Top branding */}
      <div className="relative z-10 flex items-center gap-2.5 pt-2">
        <img
          src="/icons/icon-192x192.png"
          alt="WorkTime OT"
          className="h-9 w-9 rounded-xl shadow-lg shadow-slate-950/30"
        />
        <div className="leading-tight">
          <div className="text-sm font-extrabold tracking-tight">WorkTime OT</div>
          <div className="flex items-center gap-1 text-[10px] font-medium text-sky-200">
            <ShieldCheck className="h-3 w-3 text-emerald-300" />
            ปลดล็อกด่วนเพื่อเข้าใช้งาน
          </div>
        </div>
      </div>

      {/* User & PIN Dots */}
      <div className="relative z-10 my-6 flex w-full max-w-xs flex-col items-center text-center">
        <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-white/25 bg-white/15 text-2xl font-extrabold shadow-xl backdrop-blur-md">
          {employee.name.slice(0, 1).toUpperCase()}
        </div>
        <h1 className="mt-3 text-xl font-extrabold tracking-tight">{employee.name}</h1>
        <p className="font-num text-xs font-medium text-sky-100/80">
          {maskPhoneDisplay(employee.phone)}
        </p>

        <p className="mt-5 text-xs font-semibold text-white/90">
          {verifying ? 'กำลังตรวจสอบ...' : 'ใส่รหัส PIN 6 หลัก'}
        </p>

        {/* 6 PIN indicator dots */}
        <motion.div
          key={shakeKey}
          animate={shakeKey > 0 ? { x: [0, -10, 10, -7, 7, 0] } : { x: 0 }}
          transition={{ duration: 0.35 }}
          className="mt-4 flex items-center gap-4"
        >
          {Array.from({ length: PIN_LENGTH }).map((_, i) => {
            const filled = i < pin.length;
            return (
              <motion.span
                key={i}
                animate={{ scale: filled ? 1.18 : 1 }}
                transition={{ type: 'spring', stiffness: 520, damping: 24 }}
                className={`h-4 w-4 rounded-full border-2 transition-colors ${
                  filled
                    ? 'border-white bg-white shadow-[0_0_12px_rgba(255,255,255,0.7)]'
                    : 'border-white/55 bg-transparent'
                }`}
              />
            );
          })}
        </motion.div>

        <div className="mt-3 min-h-[28px] px-1">
          {error ? (
            <motion.p
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              className="rounded-xl bg-rose-500/25 px-3 py-1 text-[11px] font-bold text-rose-100 ring-1 ring-rose-300/40"
            >
              {error}
            </motion.p>
          ) : infoMsg ? (
            <motion.p
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              className="rounded-xl bg-emerald-500/25 px-3 py-1 text-[11px] font-bold text-emerald-100 ring-1 ring-emerald-300/40"
            >
              {infoMsg}
            </motion.p>
          ) : null}
        </div>
      </div>

      {/* Numeric Keypad (Bank-app circular style) */}
      <div className="relative z-10 w-full max-w-[290px] space-y-3.5">
        {KEYPAD_ROWS.map((row, rIdx) => (
          <div key={rIdx} className="grid grid-cols-3 place-items-center gap-4">
            {row.map((digit) => (
              <motion.button
                key={digit}
                type="button"
                whileTap={{ scale: 0.9 }}
                disabled={verifying}
                onClick={() => appendDigit(digit)}
                className="font-num flex h-[70px] w-[70px] items-center justify-center rounded-full border border-white/20 bg-white/12 text-2xl font-bold text-white shadow-lg backdrop-blur-md transition hover:bg-white/25 active:bg-white/35 disabled:opacity-50"
              >
                {digit}
              </motion.button>
            ))}
          </div>
        ))}

        {/* Bottom row: Fingerprint (ALWAYS visible!) | 0 | Delete */}
        <div className="grid grid-cols-3 place-items-center gap-4">
          <motion.button
            type="button"
            whileTap={{ scale: 0.9 }}
            disabled={verifying}
            onClick={handleBiometric}
            title={
              hasBiometric
                ? 'สแกนลายนิ้วมือ / ใบหน้า'
                : 'เปิดใช้สแกนลายนิ้วมือ / ใบหน้า'
            }
            aria-label="สแกนลายนิ้วมือหรือใบหน้า"
            className={`flex h-[70px] w-[70px] flex-col items-center justify-center rounded-full border shadow-lg backdrop-blur-md transition disabled:opacity-50 ${
              hasBiometric
                ? 'border-emerald-300/60 bg-emerald-400/25 text-emerald-100 hover:bg-emerald-400/35'
                : biometricSupported
                ? 'border-sky-300/50 bg-sky-400/20 text-sky-100 hover:bg-sky-400/30'
                : 'border-white/20 bg-white/10 text-white/60 hover:bg-white/15'
            }`}
          >
            <Fingerprint className="h-7 w-7" />
            <span className="mt-0.5 text-[9px] font-bold">
              {hasBiometric ? 'สแกน' : biometricSupported ? 'เปิดสแกน' : 'สแกน'}
            </span>
          </motion.button>

          <motion.button
            type="button"
            whileTap={{ scale: 0.9 }}
            disabled={verifying}
            onClick={() => appendDigit('0')}
            className="font-num flex h-[70px] w-[70px] items-center justify-center rounded-full border border-white/20 bg-white/12 text-2xl font-bold text-white shadow-lg backdrop-blur-md transition hover:bg-white/25 active:bg-white/35 disabled:opacity-50"
          >
            0
          </motion.button>

          <motion.button
            type="button"
            whileTap={{ scale: 0.9 }}
            disabled={verifying || pin.length === 0}
            onClick={backspace}
            aria-label="ลบตัวเลข"
            className="flex h-[70px] w-[70px] items-center justify-center rounded-full text-white/90 transition hover:bg-white/15 active:bg-white/25 disabled:opacity-35"
          >
            <Delete className="h-6 w-6" />
          </motion.button>
        </div>

        {/* Footer: Forgot PIN (OTP) & Switch account */}
        <div className="space-y-1.5 pt-3 text-center">
          {employee.email && (
            <button
              type="button"
              disabled={verifying}
              onClick={async () => {
                setError(null);
                setVerifying(true);
                try {
                  const res = await sendEmailOtp({
                    email: employee.email!,
                    recipientName: employee.name,
                    purpose: 'reset-pin',
                    settings,
                  });
                  setOtpSend(res);
                } catch (err) {
                  setError(err instanceof Error ? err.message : 'ส่งรหัส OTP ไม่สำเร็จ');
                } finally {
                  setVerifying(false);
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/12 px-3.5 py-2 text-xs font-bold text-amber-200 transition hover:bg-white/20"
            >
              <KeyRound className="h-3.5 w-3.5" />
              ลืม PIN? ส่ง OTP ไปที่ {maskEmailHint(employee.email)}
            </button>
          )}
          <div>
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold text-sky-100/85 transition hover:bg-white/10 hover:text-white"
            >
              <LogOut className="h-3.5 w-3.5" />
              เข้าด้วยเบอร์โทรศัพท์ / เปลี่ยนผู้ใช้
            </button>
          </div>
        </div>
      </div>

      {/* Email OTP Reset PIN Modal */}
      {employee.email && (
        <OtpVerifyModal
          open={Boolean(otpSend)}
          email={employee.email}
          purpose="reset-pin"
          sendResult={otpSend}
          onResend={async () => {
            const next = await sendEmailOtp({
              email: employee.email!,
              recipientName: employee.name,
              purpose: 'reset-pin',
              settings,
            });
            setOtpSend(next);
            return next;
          }}
          onVerified={() => {
            setOtpSend(null);
            onForgotPinReset();
          }}
          onClose={() => setOtpSend(null)}
        />
      )}
    </div>
  );
}
