import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  CheckCircle2,
  Fingerprint,
  KeyRound,
  Lock,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import type { Employee } from '../types/ot';
import {
  PIN_LENGTH,
  deleteQuickLockConfig,
  hashPin,
  isBiometricAvailable,
  registerBiometricCredential,
  saveQuickLockConfig,
  verifyBiometricCredential,
  type QuickLockConfig,
} from '../utils/quickLock';

interface QuickLockModalProps {
  open: boolean;
  onClose: () => void;
  employee: Employee;
  currentConfig: QuickLockConfig | null;
  onConfigChange: (next: QuickLockConfig | null) => void;
  onLockNow: () => void;
}

export function QuickLockModal({
  open,
  onClose,
  employee,
  currentConfig,
  onConfigChange,
  onLockNow,
}: QuickLockModalProps) {
  const [biometricSupported, setBiometricSupported] = useState(false);
  const [step, setStep] = useState<'overview' | 'set-pin' | 'confirm-pin'>('overview');
  const [firstPin, setFirstPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (!open) return;
    setStep('overview');
    setFirstPin('');
    setConfirmPin('');
    setMsg(null);
    isBiometricAvailable().then(setBiometricSupported);
  }, [open]);

  const handleSaveNewPin = async () => {
    if (!/^\d{6}$/.test(firstPin)) {
      setMsg({ type: 'err', text: 'กรุณากรอกตัวเลข 6 หลักให้ครบ' });
      return;
    }
    if (firstPin !== confirmPin) {
      setMsg({ type: 'err', text: 'รหัส PIN ทั้ง 2 ครั้งไม่ตรงกัน กรุณาลองใหม่' });
      setConfirmPin('');
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      const pinHash = await hashPin(firstPin, employee.phone);
      const next: QuickLockConfig = {
        phone: employee.phone,
        pinHash,
        biometricEnabled: currentConfig?.biometricEnabled ?? false,
        credentialId: currentConfig?.credentialId,
        updatedAt: Date.now(),
      };
      saveQuickLockConfig(next);
      onConfigChange(next);
      setStep('overview');
      setFirstPin('');
      setConfirmPin('');
      setMsg({ type: 'ok', text: 'ตั้งรหัส PIN 6 หลักเรียบร้อยแล้ว!' });
    } finally {
      setBusy(false);
    }
  };

  const handleToggleBiometric = async () => {
    if (!currentConfig) {
      setMsg({ type: 'err', text: 'กรุณาตั้งรหัส PIN 6 หลักก่อนเปิดใช้ลายนิ้วมือ / ใบหน้า' });
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      if (currentConfig.biometricEnabled) {
        const next: QuickLockConfig = {
          ...currentConfig,
          biometricEnabled: false,
          credentialId: undefined,
          updatedAt: Date.now(),
        };
        saveQuickLockConfig(next);
        onConfigChange(next);
        setMsg({ type: 'ok', text: 'ปิดใช้งานลายนิ้วมือ / ใบหน้าแล้ว' });
      } else {
        const credId = await registerBiometricCredential(employee.phone, employee.name);
        // Verify once to confirm smooth flow (just like banking app enrollment)
        const verified = await verifyBiometricCredential(credId);
        if (!verified) throw new Error('ยืนยันลายนิ้วมือ/ใบหน้าไม่สำเร็จ');

        const next: QuickLockConfig = {
          ...currentConfig,
          biometricEnabled: true,
          credentialId: credId,
          updatedAt: Date.now(),
        };
        saveQuickLockConfig(next);
        onConfigChange(next);
        setMsg({ type: 'ok', text: 'เปิดใช้งานลายนิ้วมือ / สแกนใบหน้าเรียบร้อยแล้ว!' });
      }
    } catch (err) {
      setMsg({
        type: 'err',
        text:
          err instanceof Error
            ? err.message
            : 'ไม่สามารถเปิดใช้งานลายนิ้วมือ/ใบหน้าบนอุปกรณ์นี้ได้',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleDisableAll = () => {
    if (!window.confirm('ต้องการปิดการล็อกด้วย PIN และลายนิ้วมือ/ใบหน้าหรือไม่?')) return;
    deleteQuickLockConfig(employee.phone);
    onConfigChange(null);
    setMsg({ type: 'ok', text: 'ปิดระบบล็อกแอปบนเครื่องนี้แล้ว' });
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
            initial={{ opacity: 0, y: 36, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.96 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="pb-safe relative z-10 w-full max-w-md overflow-hidden rounded-t-[28px] border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-[#111a2d] sm:rounded-[28px]"
          >
            <button
              type="button"
              onClick={onClose}
              aria-label="ปิด"
              className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-xl bg-slate-100 text-slate-500 transition hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-600 to-emerald-500 text-white shadow-lg shadow-blue-600/20">
                <ShieldCheck className="h-6 w-6" />
              </div>
              <div>
                <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
                  ล็อกแอปด่วน (PIN / สแกน)
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  เปิดใช้งานรวดเร็วเหมือนแอปธนาคารบนเครื่องนี้
                </p>
              </div>
            </div>

            {step === 'overview' && (
              <div className="mt-5 space-y-3">
                {/* PIN Card */}
                <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700/80 dark:bg-slate-900/60">
                  <div className="flex items-center gap-3">
                    <span
                      className={`flex h-10 w-10 items-center justify-center rounded-xl ${
                        currentConfig
                          ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
                          : 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      <KeyRound className="h-5 w-5" />
                    </span>
                    <div>
                      <div className="text-sm font-bold text-slate-900 dark:text-white">
                        รหัส PIN 6 หลัก
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {currentConfig ? 'เปิดใช้งานอยู่' : 'ยังไม่ได้ตั้งค่า'}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setMsg(null);
                      setFirstPin('');
                      setConfirmPin('');
                      setStep('set-pin');
                    }}
                    className="rounded-xl bg-blue-600 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-blue-700 active:scale-95"
                  >
                    {currentConfig ? 'เปลี่ยน PIN' : 'ตั้งค่า PIN'}
                  </button>
                </div>

                {/* Biometric Card */}
                <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700/80 dark:bg-slate-900/60">
                  <div className="flex items-center gap-3">
                    <span
                      className={`flex h-10 w-10 items-center justify-center rounded-xl ${
                        currentConfig?.biometricEnabled
                          ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
                          : 'bg-blue-100 text-blue-700 dark:bg-sky-500/20 dark:text-sky-300'
                      }`}
                    >
                      <Fingerprint className="h-5 w-5" />
                    </span>
                    <div>
                      <div className="text-sm font-bold text-slate-900 dark:text-white">
                        ลายนิ้วมือ / สแกนใบหน้า
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {!biometricSupported
                          ? 'อุปกรณ์นี้ไม่รองรับ (หรือไม่ได้เปิดผ่าน HTTPS)'
                          : currentConfig?.biometricEnabled
                          ? 'เปิดใช้งาน Face ID / Touch ID / ลายนิ้วมือแล้ว'
                          : 'แตะเพื่อเปิดใช้งานผ่าน WebAuthn'}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={busy || !biometricSupported || !currentConfig}
                    onClick={handleToggleBiometric}
                    className={`rounded-xl px-3 py-1.5 text-xs font-bold transition active:scale-95 disabled:opacity-40 ${
                      currentConfig?.biometricEnabled
                        ? 'bg-rose-100 text-rose-700 hover:bg-rose-200 dark:bg-rose-500/20 dark:text-rose-300'
                        : 'bg-emerald-600 text-white hover:bg-emerald-700'
                    }`}
                  >
                    {currentConfig?.biometricEnabled ? 'ปิด' : 'เปิดใช้'}
                  </button>
                </div>

                {currentConfig && (
                  <div className="grid grid-cols-2 gap-2.5 pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onLockNow();
                      }}
                      className="flex items-center justify-center gap-1.5 rounded-2xl bg-slate-900 py-3 text-xs font-bold text-white transition hover:bg-slate-800 active:scale-95 dark:bg-sky-600 dark:hover:bg-sky-500"
                    >
                      <Lock className="h-4 w-4" />
                      ล็อกแอปทันที
                    </button>
                    <button
                      type="button"
                      onClick={handleDisableAll}
                      className="flex items-center justify-center gap-1.5 rounded-2xl border border-rose-200 bg-rose-50 py-3 text-xs font-bold text-rose-700 transition hover:bg-rose-100 active:scale-95 dark:border-rose-500/30 dark:bg-rose-950/30 dark:text-rose-300"
                    >
                      <Trash2 className="h-4 w-4" />
                      ปิดล็อกทั้งหมด
                    </button>
                  </div>
                )}

                <p className="text-center text-[11px] text-slate-400">
                  เมื่อเปิดแอปใหม่หรือสลับไปแอปอื่นเกิน 2 นาที ระบบจะถาม PIN / สแกนอัตโนมัติ (ผูกเฉพาะอุปกรณ์นี้)
                </p>
              </div>
            )}

            {step === 'set-pin' && (
              <div className="mt-5 space-y-4">
                <div>
                  <label className="mb-1.5 block text-center text-xs font-bold text-slate-700 dark:text-slate-200">
                    ตั้งรหัส PIN 6 หลักใหม่
                  </label>
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={PIN_LENGTH}
                    autoFocus
                    value={firstPin}
                    onChange={(e) => {
                      const d = e.target.value.replace(/\D/g, '').slice(0, PIN_LENGTH);
                      setFirstPin(d);
                      setMsg(null);
                    }}
                    placeholder="••••••"
                    className="font-num w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3.5 text-center text-2xl font-extrabold tracking-[0.6em] text-slate-900 outline-none focus:border-blue-600 focus:bg-white focus:ring-4 focus:ring-blue-600/15 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:focus:border-sky-400 dark:focus:bg-slate-900"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setStep('overview')}
                    className="rounded-2xl border border-slate-200 py-3 text-xs font-bold text-slate-600 dark:border-slate-700 dark:text-slate-300"
                  >
                    ย้อนกลับ
                  </button>
                  <button
                    type="button"
                    disabled={firstPin.length !== PIN_LENGTH}
                    onClick={() => {
                      setConfirmPin('');
                      setMsg(null);
                      setStep('confirm-pin');
                    }}
                    className="rounded-2xl bg-blue-600 py-3 text-xs font-bold text-white shadow-sm shadow-blue-600/25 disabled:opacity-40"
                  >
                    ถัดไป
                  </button>
                </div>
              </div>
            )}

            {step === 'confirm-pin' && (
              <div className="mt-5 space-y-4">
                <div>
                  <label className="mb-1.5 block text-center text-xs font-bold text-slate-700 dark:text-slate-200">
                    ยืนยันรหัส PIN 6 หลักอีกครั้ง
                  </label>
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={PIN_LENGTH}
                    autoFocus
                    value={confirmPin}
                    onChange={(e) => {
                      const d = e.target.value.replace(/\D/g, '').slice(0, PIN_LENGTH);
                      setConfirmPin(d);
                      setMsg(null);
                    }}
                    placeholder="••••••"
                    className="font-num w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3.5 text-center text-2xl font-extrabold tracking-[0.6em] text-slate-900 outline-none focus:border-blue-600 focus:bg-white focus:ring-4 focus:ring-blue-600/15 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:focus:border-sky-400 dark:focus:bg-slate-900"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setStep('set-pin')}
                    className="rounded-2xl border border-slate-200 py-3 text-xs font-bold text-slate-600 dark:border-slate-700 dark:text-slate-300"
                  >
                    ย้อนกลับ
                  </button>
                  <button
                    type="button"
                    disabled={busy || confirmPin.length !== PIN_LENGTH}
                    onClick={handleSaveNewPin}
                    className="flex items-center justify-center gap-1.5 rounded-2xl bg-emerald-600 py-3 text-xs font-bold text-white shadow-sm shadow-emerald-600/25 disabled:opacity-40"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    {busy ? 'กำลังบันทึก...' : 'บันทึกรหัส PIN'}
                  </button>
                </div>
              </div>
            )}

            {msg && (
              <div
                className={`mt-4 rounded-xl px-3.5 py-2.5 text-center text-xs font-semibold ${
                  msg.type === 'ok'
                    ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                    : 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300'
                }`}
              >
                {msg.text}
              </div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
