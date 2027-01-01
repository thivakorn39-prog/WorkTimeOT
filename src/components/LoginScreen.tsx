import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  Phone,
  ShieldAlert,
  User,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import type { AppSettings, Employee, SyncMode } from '../types/ot';
import {
  formatPhoneDisplay,
  isValidPhone,
  normalizePhone,
  verifyAdminPassword,
} from '../utils/auth';
import {
  isValidEmail,
  maskEmailHint,
  maskPhoneHint,
  normalizeEmail,
  sendEmailOtp,
  type OtpPurpose,
  type SendOtpResult,
} from '../services/otpService';
import {
  loadQuickLockConfig,
  saveQuickLockConfig,
  verifyPin,
  type QuickLockConfig,
} from '../utils/quickLock';
import { OtpVerifyModal } from './OtpVerifyModal';

interface LoginScreenProps {
  employees: Employee[];
  settings: AppSettings;
  syncMode: SyncMode;
  samplePhone?: string;
  deviceRegisteredPhone: string | null;
  firebaseError?: string | null;
  onLogin: (employee: Employee) => void;
  onLoginWithPin: (employee: Employee, config: QuickLockConfig) => void;
  onRegister: (name: string, phone: string, email: string) => Promise<void>;
  onBindEmailAndLogin: (employee: Employee, email: string) => Promise<void>;
  onRecoverSuccess: (employee: Employee) => void;
  onAdminLoginSuccess: () => void;
  onOpenInstall?: () => void;
  isInstalled: boolean;
}

type AuthMode = 'register' | 'login' | 'admin' | 'recover';

interface PendingOtpState {
  email: string;
  name: string;
  phone: string;
  purpose: OtpPurpose;
  sendResult: SendOtpResult;
  targetEmployee?: Employee;
}

export function LoginScreen({
  employees,
  settings,
  syncMode,
  samplePhone,
  deviceRegisteredPhone,
  firebaseError,
  onLogin,
  onLoginWithPin,
  onRegister,
  onBindEmailAndLogin,
  onRecoverSuccess,
  onAdminLoginSuccess,
  onOpenInstall,
  isInstalled,
}: LoginScreenProps) {
  const [mode, setMode] = useState<AuthMode>(() =>
    deviceRegisteredPhone ? 'login' : 'register'
  );
  const [nameInput, setNameInput] = useState('');
  const [phoneInput, setPhoneInput] = useState(() =>
    deviceRegisteredPhone ? formatPhoneDisplay(deviceRegisteredPhone) : ''
  );
  const [emailInput, setEmailInput] = useState('');
  const [recoverInput, setRecoverInput] = useState('');
  const [pinEmployee, setPinEmployee] = useState<Employee | null>(null);
  const [pinLoginInput, setPinLoginInput] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [showAdminPwd, setShowAdminPwd] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hintBanner, setHintBanner] = useState<string | null>(null);
  const [shakeKey, setShakeKey] = useState(0);
  const [pendingOtp, setPendingOtp] = useState<PendingOtpState | null>(null);

  useEffect(() => {
    if (deviceRegisteredPhone && !phoneInput && !nameInput) {
      setMode('login');
      setPhoneInput(formatPhoneDisplay(deviceRegisteredPhone));
    }
  }, [deviceRegisteredPhone]); // eslint-disable-line react-hooks/exhaustive-deps

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setError(null);
    setHintBanner(null);
    setPinEmployee(null);
    setPinLoginInput('');
    if (next === 'admin') {
      setAdminPassword('');
      setShowAdminPwd(false);
    }
  };

  const handleAdminLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setHintBanner(null);

    if (!adminPassword) {
      setError('กรุณากรอกรหัสผ่านแอดมิน');
      setShakeKey((k) => k + 1);
      return;
    }

    setBusy(true);
    try {
      const ok = await verifyAdminPassword(adminPassword, settings.adminPasswordHash);
      if (!ok) {
        setError('รหัสผ่านแอดมินไม่ถูกต้อง กรุณาลองใหม่อีกครั้ง');
        setAdminPassword('');
        setShakeKey((k) => k + 1);
        return;
      }
      onAdminLoginSuccess();
    } finally {
      setBusy(false);
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setHintBanner(null);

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
      setError('ไม่พบหมายเลขโทรศัพท์นี้ในระบบ — สลับไปแท็บ “สมัครสมาชิก” เพื่อสมัครใช้งานได้เลย');
      setShakeKey((k) => k + 1);
      return;
    }

    // Security check after logout / new device:
    // 1) If this device already has a local 6-digit PIN configured, hand off to AppLockScreen.
    const existingPin = loadQuickLockConfig(normalized);
    if (existingPin) {
      onLogin(found);
      return;
    }

    // 2) New device with NO local PIN, BUT account has a synced PIN hash in Firestore:
    //    Let user enter their existing 6-digit PIN directly WITHOUT sending an Email OTP!
    if (found.pinHash) {
      setPinEmployee(found);
      setPinLoginInput('');
      setHintBanner(
        `พบข้อมูลคุณ ${found.name} — กรอกรหัส PIN 6 หลักที่เคยตั้งไว้ได้เลย (ไม่ต้องใช้ OTP)`
      );
      return;
    }

    // 3) No local PIN and no synced PIN yet, but account has a bound email -> require Email OTP before login
    if (found.email) {
      setBusy(true);
      try {
        const masked = maskEmailHint(found.email);
        setHintBanner(`เพื่อความปลอดภัย กรุณายืนยันรหัส OTP ที่ส่งไปยัง ${masked}`);
        const sendResult = await sendEmailOtp({
          email: found.email,
          recipientName: found.name,
          purpose: 'recover-login',
          settings,
        });
        setPendingOtp({
          email: found.email,
          name: found.name,
          phone: normalized,
          purpose: 'recover-login',
          sendResult,
          targetEmployee: found,
        });
      } catch (err) {
        setError(err instanceof Error ? err.message : 'ส่งรหัส OTP ไม่สำเร็จ กรุณาลองใหม่');
        setShakeKey((k) => k + 1);
      } finally {
        setBusy(false);
      }
      return;
    }

    // 3) Neither local PIN nor bound email exists -> block bare phone-only login
    setError(
      'เพื่อความปลอดภัย บัญชีนี้ยังไม่ได้ตั้ง PIN หรือผูกอีเมล — กรุณาสลับไปแท็บ “สมัครสมาชิก” เพื่อผูกอีเมลยืนยัน OTP หรือติดต่อแอดมิน'
    );
    setShakeKey((k) => k + 1);
  };

  const handleSyncedPinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pinEmployee || !pinEmployee.pinHash) return;
    setError(null);
    const digits = pinLoginInput.replace(/\D/g, '');
    if (digits.length !== 6) {
      setError('กรุณากรอกรหัส PIN 6 หลักให้ครบ');
      setShakeKey((k) => k + 1);
      return;
    }
    setBusy(true);
    try {
      const ok = await verifyPin(digits, pinEmployee.phone, pinEmployee.pinHash);
      if (!ok) {
        setError('รหัส PIN 6 หลักไม่ถูกต้อง กรุณาลองใหม่ หรือกดลืม PIN เพื่อรับ OTP ทางอีเมล');
        setPinLoginInput('');
        setShakeKey((k) => k + 1);
        return;
      }
      const nextCfg: QuickLockConfig = {
        phone: normalizePhone(pinEmployee.phone),
        pinHash: pinEmployee.pinHash,
        biometricEnabled: false,
        updatedAt: Date.now(),
      };
      saveQuickLockConfig(nextCfg);
      onLoginWithPin(pinEmployee, nextCfg);
    } finally {
      setBusy(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setHintBanner(null);

    const cleanName = nameInput.trim();
    const normalizedPhone = normalizePhone(phoneInput);
    const cleanEmail = normalizeEmail(emailInput);

    if (!cleanName) {
      setError('กรุณากรอกชื่อของคุณ');
      setShakeKey((k) => k + 1);
      return;
    }
    if (!isValidPhone(normalizedPhone)) {
      setError('รูปแบบหมายเลขโทรศัพท์ไม่ถูกต้อง (กรุณากรอกตัวเลข 9–12 หลัก)');
      setShakeKey((k) => k + 1);
      return;
    }
    if (!isValidEmail(cleanEmail)) {
      setError('กรุณากรอกอีเมลให้ถูกต้องเพื่อใช้รับรหัส OTP');
      setShakeKey((k) => k + 1);
      return;
    }

    // Check 1: Is this PHONE already bound to an account?
    const existingByPhone = employees.find(
      (emp) => normalizePhone(emp.phone) === normalizedPhone
    );
    if (existingByPhone) {
      if (existingByPhone.email) {
        const masked = maskEmailHint(existingByPhone.email);
        setError(
          `เบอร์นี้เคยสมัครและผูกไว้กับอีเมล ${masked} แล้ว`
        );
        setHintBanner(
          `คำใบ้: อีเมลที่ผูกไว้คือ ${masked} — หากเป็นบัญชีของคุณให้กด “เข้าสู่ระบบ” หรือ “ลืมรหัสเข้าแอป / ลืม PIN”`
        );
        setShakeKey((k) => k + 1);
        return;
      }

      // Legacy employee created earlier without email -> allow binding email via OTP!
      setBusy(true);
      try {
        const sendResult = await sendEmailOtp({
          email: cleanEmail,
          recipientName: existingByPhone.name,
          purpose: 'bind-email',
          settings,
        });
        setPendingOtp({
          email: cleanEmail,
          name: existingByPhone.name,
          phone: normalizedPhone,
          purpose: 'bind-email',
          sendResult,
          targetEmployee: existingByPhone,
        });
      } catch (err) {
        setError(err instanceof Error ? err.message : 'ส่งรหัส OTP ไม่สำเร็จ');
      } finally {
        setBusy(false);
      }
      return;
    }

    // Check 2: Is this EMAIL already bound to another phone number?
    const existingByEmail = employees.find(
      (emp) => emp.email && normalizeEmail(emp.email) === cleanEmail
    );
    if (existingByEmail) {
      const maskedP = maskPhoneHint(existingByEmail.phone);
      setError(`อีเมลนี้เคยผูกไว้กับเบอร์โทรศัพท์ ${maskedP} แล้ว`);
      setHintBanner(
        `คำใบ้: อีเมลนี้ผูกอยู่กับเบอร์ ${maskedP} — หากเป็นบัญชีของคุณให้กด “เข้าสู่ระบบ” หรือ “ลืมรหัสเข้าแอป”`
      );
      setShakeKey((k) => k + 1);
      return;
    }

    // Send real/demo OTP to verify email before creating employee
    setBusy(true);
    try {
      const sendResult = await sendEmailOtp({
        email: cleanEmail,
        recipientName: cleanName,
        purpose: 'register',
        settings,
      });
      setPendingOtp({
        email: cleanEmail,
        name: cleanName,
        phone: normalizedPhone,
        purpose: 'register',
        sendResult,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ส่งรหัส OTP ไม่สำเร็จ กรุณาลองใหม่');
      setShakeKey((k) => k + 1);
    } finally {
      setBusy(false);
    }
  };

  const handleRecoverSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setHintBanner(null);

    const raw = recoverInput.trim();
    if (!raw) {
      setError('กรุณากรอกเบอร์โทรศัพท์ หรือ อีเมล ที่ผูกไว้');
      setShakeKey((k) => k + 1);
      return;
    }

    let found: Employee | undefined;
    if (raw.includes('@')) {
      const cleanEmail = normalizeEmail(raw);
      found = employees.find((emp) => emp.email && normalizeEmail(emp.email) === cleanEmail);
      if (!found) {
        setError('ไม่พบอีเมลนี้ในระบบ');
        setShakeKey((k) => k + 1);
        return;
      }
      setHintBanner(`พบเบอร์ที่ผูกไว้: ${maskPhoneHint(found.phone)}`);
    } else {
      const cleanPhone = normalizePhone(raw);
      if (!isValidPhone(cleanPhone)) {
        setError('กรุณากรอกเบอร์โทรศัพท์ 9–12 หลัก หรืออีเมลให้ถูกต้อง');
        setShakeKey((k) => k + 1);
        return;
      }
      found = employees.find((emp) => normalizePhone(emp.phone) === cleanPhone);
      if (!found) {
        setError('ไม่พบเบอร์โทรศัพท์นี้ในระบบ');
        setShakeKey((k) => k + 1);
        return;
      }
      if (!found.email) {
        setError('บัญชีนี้ยังไม่ได้ผูกอีเมล — กรุณาไปแท็บ “สมัครสมาชิก” เพื่อผูกอีเมลยืนยัน OTP หรือให้แอดมินตรวจสอบ');
        setShakeKey((k) => k + 1);
        return;
      }
      setHintBanner(`ระบบจะส่งรหัส OTP ไปที่อีเมล ${maskEmailHint(found.email)}`);
    }

    if (!found.email) {
      setError('บัญชีนี้ยังไม่มีอีเมลผูกไว้ในระบบ');
      return;
    }

    setBusy(true);
    try {
      const sendResult = await sendEmailOtp({
        email: found.email,
        recipientName: found.name,
        purpose: 'recover-login',
        settings,
      });
      setPendingOtp({
        email: found.email,
        name: found.name,
        phone: found.phone,
        purpose: 'recover-login',
        sendResult,
        targetEmployee: found,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ส่งรหัส OTP ไม่สำเร็จ');
    } finally {
      setBusy(false);
    }
  };

  const handleOtpVerified = async () => {
    if (!pendingOtp) return;
    const target = pendingOtp;
    setPendingOtp(null);

    if (target.purpose === 'register') {
      await onRegister(target.name, target.phone, target.email);
    } else if (target.purpose === 'bind-email' && target.targetEmployee) {
      await onBindEmailAndLogin(target.targetEmployee, target.email);
    } else if (target.purpose === 'recover-login' && target.targetEmployee) {
      onRecoverSuccess(target.targetEmployee);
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
      {!isInstalled && onOpenInstall && (
        <div className="absolute right-4 top-4 z-20 flex items-center gap-2 sm:right-6 sm:top-6">
          <button
            type="button"
            onClick={onOpenInstall}
            className="flex items-center gap-1.5 rounded-xl bg-white/15 px-3 py-2 text-xs font-bold text-white backdrop-blur-md transition hover:bg-white/25 active:scale-95"
          >
            <Download className="h-3.5 w-3.5" />
            <span>ติดตั้งแอป</span>
          </button>
        </div>
      )}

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
        className="relative z-10 w-full max-w-md rounded-[32px] border border-white/25 bg-white/95 p-6 shadow-2xl shadow-slate-950/30 backdrop-blur-xl dark:border-slate-700/80 dark:bg-[#111a2d]/95 sm:p-7"
      >
        <div className="flex flex-col items-center text-center">
          <motion.img
            initial={{ scale: 0.8, rotate: -6 }}
            animate={{ scale: 1, rotate: 0 }}
            transition={{ type: 'spring', stiffness: 320, damping: 20 }}
            src="/icons/icon-192x192.png"
            alt="WorkTime OT"
            className="h-16 w-16 rounded-[18px] shadow-xl shadow-blue-600/30"
          />
          <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            WorkTime OT
          </h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {mode === 'register'
              ? 'สมัครสมาชิกพร้อมยืนยันตัวตนด้วย OTP ทางอีเมล'
              : mode === 'admin'
              ? 'เข้าสู่ระบบผู้ดูแลระบบ (แอดมิน) เพื่อจัดการข้อมูลทั้งหมด'
              : mode === 'recover'
              ? 'กู้คืนบัญชี / ตั้งรหัส PIN ใหม่ด้วย OTP ทางอีเมล'
              : 'กรอกหมายเลขโทรศัพท์ของคุณเพื่อเข้าสู่ระบบ'}
          </p>
        </div>

        {/* Mode Switcher: เข้าสู่ระบบ | สมัครสมาชิก | แอดมิน */}
        {mode !== 'recover' && (
          <div className="mt-5 grid grid-cols-3 gap-1 rounded-2xl border border-slate-200 bg-slate-100/90 p-1 dark:border-slate-700/80 dark:bg-slate-900/90">
            {(
              [
                { id: 'login' as const, label: 'เข้าสู่ระบบ', icon: UserCheck },
                { id: 'register' as const, label: 'สมัครสมาชิก', icon: UserPlus },
                { id: 'admin' as const, label: 'แอดมิน', icon: ShieldAlert },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const active = mode === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => switchMode(item.id)}
                  className={`relative z-0 flex items-center justify-center gap-1 rounded-xl py-2.5 text-[11px] font-bold transition-colors sm:text-xs ${
                    active
                      ? 'text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="auth-mode-pill"
                      transition={{ type: 'spring', stiffness: 460, damping: 32 }}
                      className={`absolute inset-0 -z-10 rounded-xl shadow-md ${
                        item.id === 'admin'
                          ? 'bg-gradient-to-r from-violet-600 to-indigo-600 shadow-violet-600/25'
                          : 'bg-gradient-to-r from-blue-600 to-sky-500 shadow-blue-600/25'
                      }`}
                    />
                  )}
                  <Icon className="h-3.5 w-3.5" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* REGISTER */}
        {mode === 'register' && (
          <form onSubmit={handleRegisterSubmit} className="mt-4 space-y-3">
            <div>
              <label
                htmlFor="register-name-input"
                className="mb-1 flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200"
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
                className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm font-bold text-slate-900 outline-none transition placeholder:font-medium placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:ring-4 focus:ring-blue-600/15 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:focus:border-sky-400 dark:focus:bg-slate-900"
              />
            </div>

            <div>
              <label
                htmlFor="register-phone-input"
                className="mb-1 flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200"
              >
                <Phone className="h-3.5 w-3.5 text-blue-600 dark:text-sky-400" />
                หมายเลขโทรศัพท์ (ผูกกับอีเมล)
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
                  if (hintBanner) setHintBanner(null);
                }}
                className="font-num w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-base font-extrabold tracking-wider text-slate-900 outline-none transition placeholder:font-medium placeholder:tracking-normal placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:ring-4 focus:ring-blue-600/15 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:focus:border-sky-400 dark:focus:bg-slate-900"
              />
            </div>

            <div>
              <label
                htmlFor="register-email-input"
                className="mb-1 flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200"
              >
                <Mail className="h-3.5 w-3.5 text-blue-600 dark:text-sky-400" />
                อีเมล (สำหรับรับรหัส OTP ยืนยันตัวตน)
              </label>
              <input
                id="register-email-input"
                type="email"
                autoComplete="email"
                placeholder="เช่น example@gmail.com"
                value={emailInput}
                onChange={(e) => {
                  setEmailInput(e.target.value);
                  if (error) setError(null);
                  if (hintBanner) setHintBanner(null);
                }}
                className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm font-semibold text-slate-900 outline-none transition placeholder:font-normal placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:ring-4 focus:ring-blue-600/15 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:focus:border-sky-400 dark:focus:bg-slate-900"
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

            {hintBanner && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-center text-[11px] font-semibold text-amber-800 dark:border-amber-500/30 dark:bg-amber-950/40 dark:text-amber-200">
                {hintBanner}
              </div>
            )}

            <motion.button
              type="submit"
              disabled={busy}
              whileTap={{ scale: 0.98 }}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-500 py-3.5 text-sm font-bold text-white shadow-lg shadow-emerald-600/25 transition hover:from-emerald-700 hover:to-teal-600 disabled:opacity-60"
            >
              <Mail className="h-4.5 w-4.5" />
              {busy ? 'กำลังส่งรหัส OTP...' : 'ส่งรหัส OTP เพื่อสมัครสมาชิก'}
              <ArrowRight className="h-4 w-4" />
            </motion.button>
          </form>
        )}

        {/* LOGIN */}
        {mode === 'login' && pinEmployee ? (
          <form onSubmit={handleSyncedPinSubmit} className="mt-5 space-y-4">
            <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/70 px-3.5 py-2.5 text-center text-xs font-semibold text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-950/30 dark:text-emerald-200">
              เข้าสู่ระบบเครื่องใหม่ของคุณ <strong>{pinEmployee.name}</strong> ด้วยรหัส PIN เดิม (ไม่ต้องส่ง OTP)
            </div>

            <div>
              <label
                htmlFor="login-synced-pin"
                className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200"
              >
                <Lock className="h-3.5 w-3.5 text-blue-600 dark:text-sky-400" />
                รหัส PIN 6 หลักที่เคยตั้งไว้
              </label>
              <input
                id="login-synced-pin"
                type="password"
                inputMode="numeric"
                maxLength={6}
                autoFocus
                placeholder="••••••"
                value={pinLoginInput}
                onChange={(e) => {
                  const v = e.target.value.replace(/\D/g, '').slice(0, 6);
                  setPinLoginInput(v);
                  if (error) setError(null);
                }}
                className="font-num w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3.5 text-center text-2xl font-extrabold tracking-[0.55em] text-slate-900 outline-none transition placeholder:tracking-[0.35em] placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:ring-4 focus:ring-blue-600/15 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:focus:border-sky-400 dark:focus:bg-slate-900"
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
              disabled={busy || pinLoginInput.length !== 6}
              whileTap={{ scale: 0.98 }}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-500 py-3.5 text-sm font-bold text-white shadow-lg shadow-emerald-600/25 transition hover:from-emerald-700 hover:to-teal-600 disabled:opacity-60"
            >
              <Lock className="h-4.5 w-4.5" />
              {busy ? 'กำลังตรวจสอบ...' : 'ยืนยัน PIN เพื่อเข้าสู่ระบบ'}
              <ArrowRight className="h-4 w-4" />
            </motion.button>

            <div className="flex flex-col gap-1">
              <button
                type="button"
                onClick={() => {
                  setRecoverInput(pinEmployee.phone);
                  switchMode('recover');
                }}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl py-1.5 text-xs font-bold text-blue-600 transition hover:bg-blue-50 dark:text-sky-400 dark:hover:bg-sky-500/10"
              >
                <KeyRound className="h-3.5 w-3.5" />
                จำ PIN ไม่ได้? ยืนยัน OTP ทางอีเมลแทน
              </button>
              <button
                type="button"
                onClick={() => {
                  setPinEmployee(null);
                  setPinLoginInput('');
                  setError(null);
                  setHintBanner(null);
                }}
                className="w-full rounded-xl py-1.5 text-xs font-bold text-slate-500 transition hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
              >
                ← เปลี่ยนเบอร์โทรศัพท์
              </button>
            </div>
          </form>
        ) : mode === 'login' && (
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

            {hintBanner && (
              <div className="rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2.5 text-center text-xs font-semibold text-blue-700 dark:border-sky-500/30 dark:bg-sky-950/40 dark:text-sky-300">
                {hintBanner}
              </div>
            )}

            <motion.button
              type="submit"
              disabled={busy}
              whileTap={{ scale: 0.98 }}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-blue-600 to-sky-500 py-3.5 text-sm font-bold text-white shadow-lg shadow-blue-600/30 transition hover:from-blue-700 hover:to-sky-600 disabled:opacity-60"
            >
              <UserCheck className="h-4.5 w-4.5" />
              {busy ? 'กำลังตรวจสอบ...' : 'เข้าสู่ระบบ'}
              <ArrowRight className="h-4 w-4" />
            </motion.button>

            <button
              type="button"
              onClick={() => {
                setRecoverInput(phoneInput);
                switchMode('recover');
              }}
              className="flex w-full items-center justify-center gap-1.5 rounded-xl py-1.5 text-xs font-bold text-blue-600 transition hover:bg-blue-50 dark:text-sky-400 dark:hover:bg-sky-500/10"
            >
              <KeyRound className="h-3.5 w-3.5" />
              ลืมรหัสเข้าแอป / ลืมรหัส PIN (ยืนยัน OTP ทางอีเมล)
            </button>
          </form>
        )}

        {/* ADMIN LOGIN */}
        {mode === 'admin' && (
          <form onSubmit={handleAdminLoginSubmit} className="mt-5 space-y-4">
            <div className="rounded-2xl border border-violet-200/80 bg-violet-50/70 px-3.5 py-2.5 text-center text-[11px] font-medium text-violet-800 dark:border-violet-500/30 dark:bg-violet-950/30 dark:text-violet-200">
              สำหรับผู้ดูแลระบบเท่านั้น — หลังเข้าสู่ระบบจะดู/จัดการข้อมูลพนักงานทุกคนและตั้งค่าระบบได้ทั้งหมด
            </div>

            <div>
              <label
                htmlFor="admin-login-password"
                className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200"
              >
                <Lock className="h-3.5 w-3.5 text-violet-600 dark:text-violet-400" />
                รหัสผ่านแอดมิน
              </label>
              <div className="relative">
                <input
                  id="admin-login-password"
                  type={showAdminPwd ? 'text' : 'password'}
                  autoComplete="current-password"
                  autoFocus
                  placeholder="กรอกรหัสผ่านแอดมิน"
                  value={adminPassword}
                  onChange={(e) => {
                    setAdminPassword(e.target.value);
                    if (error) setError(null);
                  }}
                  className="font-num w-full rounded-2xl border border-slate-200 bg-slate-50 py-3.5 pl-4 pr-11 text-center text-lg font-extrabold tracking-widest text-slate-900 outline-none transition placeholder:font-medium placeholder:tracking-normal placeholder:text-slate-400 focus:border-violet-600 focus:bg-white focus:ring-4 focus:ring-violet-600/15 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:focus:border-violet-400 dark:focus:bg-slate-900"
                />
                <button
                  type="button"
                  onClick={() => setShowAdminPwd((v) => !v)}
                  aria-label={showAdminPwd ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                >
                  {showAdminPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {!settings.adminPasswordHash && (
                <p className="mt-1.5 text-center text-[11px] text-slate-400">
                  รหัสผ่านเริ่มต้นครั้งแรก: <strong className="font-num text-slate-600 dark:text-slate-300">1234</strong> (เปลี่ยนได้หลังเข้าสู่ระบบ)
                </p>
              )}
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
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-violet-600 to-indigo-600 py-3.5 text-sm font-bold text-white shadow-lg shadow-violet-600/30 transition hover:from-violet-700 hover:to-indigo-700 disabled:opacity-60"
            >
              <ShieldAlert className="h-4.5 w-4.5" />
              {busy ? 'กำลังตรวจสอบ...' : 'เข้าสู่ระบบแอดมิน'}
              <ArrowRight className="h-4 w-4" />
            </motion.button>
          </form>
        )}

        {/* RECOVER LOGIN / FORGOT PIN VIA EMAIL OTP */}
        {mode === 'recover' && (
          <form onSubmit={handleRecoverSubmit} className="mt-5 space-y-3.5">
            <div>
              <label
                htmlFor="recover-input"
                className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200"
              >
                <KeyRound className="h-3.5 w-3.5 text-amber-500" />
                กรอกเบอร์โทรศัพท์ หรือ อีเมลที่ผูกไว้
              </label>
              <input
                id="recover-input"
                type="text"
                autoFocus
                placeholder="เช่น 081-234-5678 หรือ example@gmail.com"
                value={recoverInput}
                onChange={(e) => {
                  setRecoverInput(e.target.value);
                  if (error) setError(null);
                }}
                className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-bold text-slate-900 outline-none transition placeholder:font-normal placeholder:text-slate-400 focus:border-amber-500 focus:bg-white focus:ring-4 focus:ring-amber-500/15 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:focus:border-amber-400 dark:focus:bg-slate-900"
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

            {hintBanner && (
              <div className="rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2.5 text-center text-xs font-semibold text-blue-700 dark:border-sky-500/30 dark:bg-sky-950/40 dark:text-sky-300">
                {hintBanner}
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 py-3.5 text-sm font-bold text-white shadow-lg shadow-amber-500/25 transition hover:from-amber-600 hover:to-orange-600 disabled:opacity-60"
            >
              <Mail className="h-4.5 w-4.5" />
              {busy ? 'กำลังส่งรหัส OTP...' : 'ส่งรหัส OTP ไปที่อีเมลที่ผูกไว้'}
            </button>

            <button
              type="button"
              onClick={() => switchMode('login')}
              className="w-full rounded-xl py-2 text-xs font-bold text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800"
            >
              ← กลับหน้าเข้าสู่ระบบ
            </button>
          </form>
        )}

        {/* Firebase sync warning */}
        {firebaseError && (
          <div className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-center text-xs font-medium text-rose-700 dark:border-rose-500/30 dark:bg-rose-950/40 dark:text-rose-200">
            {firebaseError}
          </div>
        )}

        {/* Local demo hint */}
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

      </motion.div>

      <p className="relative z-10 mt-5 text-center text-xs font-medium text-white/75">
        {mode === 'admin'
          ? 'โหมดผู้ดูแลระบบ — จัดการข้อมูลพนักงานและตั้งค่าทั้งระบบ'
          : deviceRegisteredPhone
          ? 'ตรวจพบว่าเครื่องนี้เคยลงทะเบียนแล้ว — เข้าสู่ระบบได้เลย'
          : 'ตรวจพบเครื่องใหม่ — กรุณาสมัครสมาชิกพร้อมยืนยัน OTP'}
      </p>

      {/* Reusable Email OTP Modal */}
      <OtpVerifyModal
        open={Boolean(pendingOtp)}
        email={pendingOtp?.email ?? ''}
        purpose={pendingOtp?.purpose ?? 'register'}
        sendResult={pendingOtp?.sendResult ?? null}
        onResend={async () => {
          if (!pendingOtp) throw new Error('ไม่มีคำขอ OTP');
          const next = await sendEmailOtp({
            email: pendingOtp.email,
            recipientName: pendingOtp.name,
            purpose: pendingOtp.purpose,
            settings,
          });
          setPendingOtp((prev) => (prev ? { ...prev, sendResult: next } : null));
          return next;
        }}
        onVerified={handleOtpVerified}
        onClose={() => setPendingOtp(null)}
      />
    </div>
  );
}
