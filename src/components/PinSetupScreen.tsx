import { useCallback, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { CheckCircle2, Delete, Fingerprint, ShieldCheck } from 'lucide-react';
import type { Employee } from '../types/ot';
import {
  PIN_LENGTH,
  hashPin,
  isBiometricAvailable,
  registerBiometricCredential,
  saveQuickLockConfig,
  verifyBiometricCredential,
  type QuickLockConfig,
} from '../utils/quickLock';

interface PinSetupScreenProps {
  employee: Employee;
  onComplete: (config: QuickLockConfig) => void;
  onSkip: () => void;
}

const KEYPAD_ROWS = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
] as const;

export function PinSetupScreen({ employee, onComplete, onSkip }: PinSetupScreenProps) {
  const [step, setStep] = useState<'create' | 'confirm' | 'biometric'>('create');
  const [firstPin, setFirstPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [savedConfig, setSavedConfig] = useState<QuickLockConfig | null>(null);
  const [biometricSupported, setBiometricSupported] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shakeKey, setShakeKey] = useState(0);

  useEffect(() => {
    isBiometricAvailable().then(setBiometricSupported);
  }, []);

  const currentPin = step === 'create' ? firstPin : confirmPin;

  const commitPin = useCallback(
    async (finalPin: string) => {
      if (finalPin !== firstPin) {
        setError('รหัส PIN ทั้ง 2 ครั้งไม่ตรงกัน กรุณาลองใหม่');
        setShakeKey((k) => k + 1);
        setConfirmPin('');
        return;
      }
      setBusy(true);
      setError(null);
      try {
        const pinHash = await hashPin(finalPin, employee.phone);
        const cfg: QuickLockConfig = {
          phone: employee.phone,
          pinHash,
          biometricEnabled: false,
          updatedAt: Date.now(),
        };
        saveQuickLockConfig(cfg);
        setSavedConfig(cfg);

        const supported = await isBiometricAvailable();
        setBiometricSupported(supported);
        if (supported) {
          setStep('biometric');
        } else {
          onComplete(cfg);
        }
      } finally {
        setBusy(false);
      }
    },
    [employee.phone, firstPin, onComplete]
  );

  const appendDigit = useCallback(
    (digit: string) => {
      if (busy || step === 'biometric') return;
      setError(null);
      if (step === 'create') {
        if (firstPin.length >= PIN_LENGTH) return;
        const next = firstPin + digit;
        setFirstPin(next);
        if (next.length === PIN_LENGTH) {
          window.setTimeout(() => {
            setConfirmPin('');
            setStep('confirm');
          }, 140);
        }
      } else {
        if (confirmPin.length >= PIN_LENGTH) return;
        const next = confirmPin + digit;
        setConfirmPin(next);
        if (next.length === PIN_LENGTH) {
          window.setTimeout(() => commitPin(next), 120);
        }
      }
    },
    [busy, step, firstPin, confirmPin, commitPin]
  );

  const backspace = useCallback(() => {
    if (busy || step === 'biometric') return;
    setError(null);
    if (step === 'create') {
      setFirstPin((p) => p.slice(0, -1));
    } else {
      setConfirmPin((p) => p.slice(0, -1));
    }
  }, [busy, step]);

  // Keyboard support for desktop users
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) appendDigit(e.key);
      else if (e.key === 'Backspace') backspace();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [appendDigit, backspace]);

  const handleEnableBiometric = async () => {
    if (!savedConfig) return;
    setBusy(true);
    setError(null);
    try {
      const credId = await registerBiometricCredential(employee.phone, employee.name);
      const verified = await verifyBiometricCredential(credId);
      if (!verified) throw new Error('ยืนยันไม่สำเร็จ');
      const next: QuickLockConfig = {
        ...savedConfig,
        biometricEnabled: true,
        credentialId: credId,
        updatedAt: Date.now(),
      };
      saveQuickLockConfig(next);
      onComplete(next);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'ไม่สามารถเปิดใช้สแกนลายนิ้วมือ/ใบหน้าได้ กดข้ามไปเข้าแอปก่อนได้ครับ'
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="hero-mesh relative flex min-h-dvh flex-col items-center justify-between overflow-hidden px-4 py-8 text-white">
      <motion.div
        aria-hidden
        animate={{ scale: [1, 1.15, 1], opacity: [0.18, 0.3, 0.18] }}
        transition={{ duration: 8, repeat: Infinity, ease: 'easeInOut' }}
        className="pointer-events-none absolute -left-20 top-12 h-72 w-72 rounded-full bg-sky-300/30 blur-3xl"
      />

      {/* Header */}
      <div className="relative z-10 flex w-full max-w-sm items-center justify-between pt-1">
        <div className="flex items-center gap-2">
          <img
            src="/icons/icon-192x192.png"
            alt="WorkTime OT"
            className="h-8 w-8 rounded-xl shadow-md"
          />
          <span className="text-sm font-extrabold">WorkTime OT</span>
        </div>
        <button
          type="button"
          onClick={() => (savedConfig ? onComplete(savedConfig) : onSkip())}
          className="rounded-xl bg-white/15 px-3 py-1.5 text-xs font-bold text-white backdrop-blur-md transition hover:bg-white/25 active:scale-95"
        >
          ไว้คราวหลัง
        </button>
      </div>

      {step !== 'biometric' ? (
        <>
          <div className="relative z-10 my-5 flex w-full max-w-xs flex-col items-center text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-white/25 bg-white/15 shadow-xl backdrop-blur-md">
              <ShieldCheck className="h-7 w-7 text-amber-300" />
            </div>
            <h1 className="mt-4 text-xl font-extrabold">
              {step === 'create'
                ? 'กำหนดรหัส PIN ส่วนตัว'
                : 'ยืนยันรหัส PIN อีกครั้ง'}
            </h1>
            <p className="mt-1 text-xs text-sky-100/90">
              {step === 'create'
                ? `สวัสดี ${employee.name}! ตั้ง PIN 6 หลักของคุณเองเพื่อเข้าแอปไวขึ้น`
                : 'กรอกรหัส PIN 6 หลักเดิมเพื่อยืนยัน'}
            </p>

            {/* Step dots */}
            <div className="mt-3 flex items-center gap-1.5">
              <span className={`h-1.5 rounded-full transition-all ${step === 'create' ? 'w-6 bg-amber-300' : 'w-2 bg-white/40'}`} />
              <span className={`h-1.5 rounded-full transition-all ${step === 'confirm' ? 'w-6 bg-amber-300' : 'w-2 bg-white/40'}`} />
              {biometricSupported && <span className="h-1.5 w-2 rounded-full bg-white/40" />}
            </div>

            {/* 6 PIN dots */}
            <motion.div
              key={shakeKey}
              animate={shakeKey > 0 ? { x: [0, -10, 10, -7, 7, 0] } : { x: 0 }}
              transition={{ duration: 0.35 }}
              className="mt-6 flex items-center gap-4"
            >
              {Array.from({ length: PIN_LENGTH }).map((_, i) => {
                const filled = i < currentPin.length;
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

            <div className="mt-3 min-h-[22px]">
              {error && (
                <motion.p
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="rounded-full bg-rose-500/25 px-3 py-1 text-[11px] font-bold text-rose-100 ring-1 ring-rose-300/40"
                >
                  {error}
                </motion.p>
              )}
            </div>
          </div>

          <div className="relative z-10 w-full max-w-[290px] space-y-3.5">
            {KEYPAD_ROWS.map((row, rIdx) => (
              <div key={rIdx} className="grid grid-cols-3 place-items-center gap-4">
                {row.map((digit) => (
                  <motion.button
                    key={digit}
                    type="button"
                    whileTap={{ scale: 0.9 }}
                    disabled={busy}
                    onClick={() => appendDigit(digit)}
                    className="font-num flex h-[70px] w-[70px] items-center justify-center rounded-full border border-white/20 bg-white/12 text-2xl font-bold text-white shadow-lg backdrop-blur-md transition hover:bg-white/25 active:bg-white/35"
                  >
                    {digit}
                  </motion.button>
                ))}
              </div>
            ))}

            <div className="grid grid-cols-3 place-items-center gap-4">
              {step === 'confirm' ? (
                <button
                  type="button"
                  onClick={() => {
                    setConfirmPin('');
                    setError(null);
                    setStep('create');
                  }}
                  className="text-xs font-bold text-sky-100 hover:text-white"
                >
                  ตั้งใหม่
                </button>
              ) : (
                <div className="h-[70px] w-[70px]" />
              )}

              <motion.button
                type="button"
                whileTap={{ scale: 0.9 }}
                disabled={busy}
                onClick={() => appendDigit('0')}
                className="font-num flex h-[70px] w-[70px] items-center justify-center rounded-full border border-white/20 bg-white/12 text-2xl font-bold text-white shadow-lg backdrop-blur-md transition hover:bg-white/25 active:bg-white/35"
              >
                0
              </motion.button>

              <motion.button
                type="button"
                whileTap={{ scale: 0.9 }}
                disabled={busy || currentPin.length === 0}
                onClick={backspace}
                aria-label="ลบตัวเลข"
                className="flex h-[70px] w-[70px] items-center justify-center rounded-full text-white/90 transition hover:bg-white/15 disabled:opacity-35"
              >
                <Delete className="h-6 w-6" />
              </motion.button>
            </div>
          </div>
        </>
      ) : (
        <motion.div
          initial={{ opacity: 0, scale: 0.94, y: 16 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          className="relative z-10 my-auto flex w-full max-w-sm flex-col items-center rounded-[32px] border border-white/25 bg-white/95 p-7 text-center text-slate-900 shadow-2xl backdrop-blur-xl dark:border-slate-700 dark:bg-[#111a2d]/95 dark:text-white"
        >
          <div className="flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
            <CheckCircle2 className="h-3.5 w-3.5" />
            ตั้งรหัส PIN 6 หลักสำเร็จ!
          </div>

          <motion.div
            animate={{ scale: [1, 1.06, 1] }}
            transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut' }}
            className="mt-5 flex h-20 w-20 items-center justify-center rounded-full bg-gradient-to-br from-blue-600 to-emerald-500 text-white shadow-xl shadow-emerald-500/30"
          >
            <Fingerprint className="h-10 w-10" />
          </motion.div>

          <h2 className="mt-5 text-xl font-extrabold">
            เปิดใช้ลายนิ้วมือ / สแกนใบหน้าไหม?
          </h2>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
            เข้าใช้งานได้ทันทีไม่ต้องกดรหัส PIN เหมือนแอปธนาคาร (สามารถเปิด/ปิดทีหลังได้ที่ปุ่มโล่มุมขวาบน)
          </p>

          {error && (
            <p className="mt-3 w-full rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-600 dark:bg-rose-950/40 dark:text-rose-300">
              {error}
            </p>
          )}

          <button
            type="button"
            disabled={busy}
            onClick={handleEnableBiometric}
            className="mt-5 flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-500 py-3.5 text-sm font-bold text-white shadow-lg shadow-emerald-600/25 transition hover:from-emerald-700 hover:to-teal-600 active:scale-[0.98] disabled:opacity-60"
          >
            <Fingerprint className="h-5 w-5" />
            {busy ? 'กำลังลงทะเบียน...' : 'เปิดใช้สแกนลายนิ้วมือ / ใบหน้า'}
          </button>

          <button
            type="button"
            onClick={() => savedConfig && onComplete(savedConfig)}
            className="mt-2.5 w-full rounded-2xl py-2.5 text-xs font-bold text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800"
          >
            ไว้คราวหลัง (เข้าใช้งานเลย)
          </button>
        </motion.div>
      )}
    </div>
  );
}
