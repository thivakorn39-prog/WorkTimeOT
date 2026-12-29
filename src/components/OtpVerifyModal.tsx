import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, Mail, RefreshCw, ShieldCheck, X } from 'lucide-react';
import {
  OTP_LENGTH,
  OTP_PURPOSE_TEXT,
  OTP_RESEND_COOLDOWN_SEC,
  verifyEmailOtp,
  type OtpPurpose,
  type SendOtpResult,
} from '../services/otpService';

interface OtpVerifyModalProps {
  open: boolean;
  email: string;
  purpose: OtpPurpose;
  sendResult: SendOtpResult | null;
  onResend: () => Promise<SendOtpResult>;
  onVerified: () => Promise<void> | void;
  onClose: () => void;
}

export function OtpVerifyModal({
  open,
  email,
  purpose,
  sendResult,
  onResend,
  onVerified,
  onClose,
}: OtpVerifyModalProps) {
  const [digits, setDigits] = useState<string[]>(Array(OTP_LENGTH).fill(''));
  const [activeSend, setActiveSend] = useState<SendOtpResult | null>(sendResult);
  const [secondsLeft, setSecondsLeft] = useState(300);
  const [resendCooldown, setResendCooldown] = useState(OTP_RESEND_COOLDOWN_SEC);
  const [busy, setBusy] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shakeKey, setShakeKey] = useState(0);
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);

  useEffect(() => {
    if (!open) return;
    setActiveSend(sendResult);
    setDigits(Array(OTP_LENGTH).fill(''));
    setError(null);
    setResendCooldown(OTP_RESEND_COOLDOWN_SEC);
    if (sendResult) {
      setSecondsLeft(Math.max(0, Math.round((sendResult.expiresAt - Date.now()) / 1000)));
    }
    window.setTimeout(() => inputRefs.current[0]?.focus(), 120);
  }, [open, sendResult]);

  // Countdown timers
  useEffect(() => {
    if (!open) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((s) => (s > 0 ? s - 1 : 0));
      setResendCooldown((c) => (c > 0 ? c - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [open]);

  const submitCode = async (code: string) => {
    if (code.length !== OTP_LENGTH || busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await verifyEmailOtp({ email, purpose, inputCode: code });
      if (!res.ok) {
        setError(res.message);
        setShakeKey((k) => k + 1);
        setDigits(Array(OTP_LENGTH).fill(''));
        window.setTimeout(() => inputRefs.current[0]?.focus(), 50);
        return;
      }
      await onVerified();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ตรวจสอบรหัส OTP ไม่สำเร็จ');
    } finally {
      setBusy(false);
    }
  };

  const handleChange = (index: number, raw: string) => {
    setError(null);
    const onlyDigits = raw.replace(/\D/g, '');
    if (!onlyDigits) {
      setDigits((prev) => {
        const next = [...prev];
        next[index] = '';
        return next;
      });
      return;
    }

    // Handle paste / autocomplete of multiple digits
    if (onlyDigits.length > 1) {
      const next = Array(OTP_LENGTH).fill('');
      for (let i = 0; i < Math.min(OTP_LENGTH, onlyDigits.length); i++) {
        next[i] = onlyDigits[i];
      }
      setDigits(next);
      const focusIdx = Math.min(OTP_LENGTH - 1, onlyDigits.length);
      inputRefs.current[focusIdx]?.focus();
      if (onlyDigits.length >= OTP_LENGTH) {
        window.setTimeout(() => submitCode(next.join('')), 60);
      }
      return;
    }

    const next = [...digits];
    next[index] = onlyDigits[0];
    setDigits(next);

    if (index < OTP_LENGTH - 1) {
      inputRefs.current[index + 1]?.focus();
    }
    const combined = next.join('');
    if (combined.length === OTP_LENGTH) {
      window.setTimeout(() => submitCode(combined), 60);
    }
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !digits[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const text = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, OTP_LENGTH);
    if (!text) return;
    e.preventDefault();
    const next = Array(OTP_LENGTH).fill('');
    for (let i = 0; i < text.length; i++) next[i] = text[i];
    setDigits(next);
    if (text.length === OTP_LENGTH) {
      window.setTimeout(() => submitCode(next.join('')), 60);
    } else {
      inputRefs.current[text.length]?.focus();
    }
  };

  const handleResend = async () => {
    if (resendCooldown > 0 || resending) return;
    setResending(true);
    setError(null);
    try {
      const next = await onResend();
      setActiveSend(next);
      setDigits(Array(OTP_LENGTH).fill(''));
      setSecondsLeft(Math.max(0, Math.round((next.expiresAt - Date.now()) / 1000)));
      setResendCooldown(OTP_RESEND_COOLDOWN_SEC);
      window.setTimeout(() => inputRefs.current[0]?.focus(), 80);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ส่งรหัส OTP ใหม่ไม่สำเร็จ');
    } finally {
      setResending(false);
    }
  };

  const mins = Math.floor(secondsLeft / 60);
  const secs = String(secondsLeft % 60).padStart(2, '0');
  const fullCode = digits.join('');

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[90] flex items-end justify-center p-0 sm:items-center sm:p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-slate-950/65 backdrop-blur-sm"
          />

          <motion.div
            key={shakeKey}
            initial={{ opacity: 0, y: 36, scale: 0.95 }}
            animate={
              shakeKey > 0
                ? { opacity: 1, y: 0, scale: 1, x: [0, -8, 8, -5, 5, 0] }
                : { opacity: 1, y: 0, scale: 1 }
            }
            exit={{ opacity: 0, y: 24, scale: 0.96 }}
            transition={{ duration: shakeKey > 0 ? 0.34 : 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="pb-safe relative z-10 w-full max-w-md overflow-hidden rounded-t-[28px] border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-700/90 dark:bg-[#111a2d] sm:rounded-[28px]"
          >
            <button
              type="button"
              onClick={onClose}
              aria-label="ปิด"
              className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-xl bg-slate-100 text-slate-500 transition hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="flex flex-col items-center text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-600 to-sky-500 text-white shadow-lg shadow-blue-600/25">
                <Mail className="h-7 w-7" />
              </div>
              <h2 className="mt-4 text-lg font-extrabold text-slate-900 dark:text-white">
                ยืนยันรหัส OTP ทางอีเมล
              </h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {OTP_PURPOSE_TEXT[purpose]}
              </p>
              <div className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-blue-700 dark:bg-sky-500/15 dark:text-sky-300">
                <ShieldCheck className="h-3.5 w-3.5" />
                <span className="font-num">{activeSend?.maskedEmail ?? '***'}</span>
              </div>
            </div>

            {/* Demo fallback banner when EmailJS hasn't been configured by admin yet */}
            {activeSend?.mode === 'demo' && activeSend.demoCode && (
              <div className="mt-4 rounded-2xl border border-amber-300/80 bg-amber-50 px-3.5 py-2.5 text-center text-xs text-amber-900 dark:border-amber-500/30 dark:bg-amber-950/40 dark:text-amber-200">
                <div className="font-bold">โหมดทดสอบ OTP (ยังไม่ได้ตั้งค่า EmailJS)</div>
                <div className="mt-1 flex items-center justify-center gap-2">
                  <span>รหัสทดสอบของคุณคือ:</span>
                  <button
                    type="button"
                    onClick={() => {
                      const c = activeSend.demoCode!;
                      setDigits(c.split(''));
                      window.setTimeout(() => submitCode(c), 80);
                    }}
                    className="font-num rounded-lg bg-amber-500 px-2.5 py-0.5 text-sm font-extrabold tracking-widest text-white shadow-sm hover:bg-amber-600"
                    title="แตะเพื่อเติมรหัสอัตโนมัติ"
                  >
                    {activeSend.demoCode}
                  </button>
                </div>
                <div className="mt-1 text-[10px] opacity-80">
                  แอดมินตั้งค่าส่งเมลจริงได้ที่ ตั้งค่า → แท็บ ทั่วไป/รหัส → EmailJS
                </div>
              </div>
            )}

            {/* 6-digit OTP inputs */}
            <div className="mt-5 grid grid-cols-6 gap-2 sm:gap-2.5">
              {digits.map((digit, idx) => (
                <input
                  key={idx}
                  ref={(el) => {
                    inputRefs.current[idx] = el;
                  }}
                  type="text"
                  inputMode="numeric"
                  autoComplete={idx === 0 ? 'one-time-code' : 'off'}
                  maxLength={6}
                  value={digit}
                  onChange={(e) => handleChange(idx, e.target.value)}
                  onKeyDown={(e) => handleKeyDown(idx, e)}
                  onPaste={handlePaste}
                  onFocus={(e) => e.target.select()}
                  aria-label={`รหัส OTP หลักที่ ${idx + 1}`}
                  className="font-num aspect-square w-full rounded-2xl border-2 border-slate-200 bg-slate-50 text-center text-2xl font-extrabold text-slate-900 outline-none transition focus:border-blue-600 focus:bg-white focus:ring-4 focus:ring-blue-600/15 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:focus:border-sky-400 dark:focus:bg-slate-900"
                />
              ))}
            </div>

            {error && (
              <p className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-center text-xs font-semibold text-rose-600 dark:bg-rose-950/40 dark:text-rose-300">
                {error}
              </p>
            )}

            {/* Timer & Resend */}
            <div className="mt-4 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span className="font-num">
                {secondsLeft > 0 ? `หมดอายุใน ${mins}:${secs}` : 'รหัส OTP หมดอายุแล้ว'}
              </span>
              <button
                type="button"
                disabled={resendCooldown > 0 || resending}
                onClick={handleResend}
                className="flex items-center gap-1 font-bold text-blue-600 transition hover:underline disabled:text-slate-400 disabled:no-underline dark:text-sky-400"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${resending ? 'animate-spin' : ''}`} />
                {resendCooldown > 0 ? `ส่งใหม่ได้ใน ${resendCooldown} วิ` : 'ส่งรหัส OTP ใหม่'}
              </button>
            </div>

            <button
              type="button"
              disabled={busy || fullCode.length !== OTP_LENGTH}
              onClick={() => submitCode(fullCode)}
              className="mt-5 flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-blue-600 to-sky-500 py-3.5 text-sm font-bold text-white shadow-lg shadow-blue-600/25 transition hover:from-blue-700 hover:to-sky-600 active:scale-[0.98] disabled:opacity-50"
            >
              <CheckCircle2 className="h-4.5 w-4.5" />
              {busy ? 'กำลังตรวจสอบ...' : 'ยืนยันรหัส OTP'}
            </button>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
