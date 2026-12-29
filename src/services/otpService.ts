import type { AppSettings } from '../types/ot';
import { normalizePhone } from '../utils/auth';

const OTP_STORAGE_KEY = 'worktime_ot_otp_challenges_v1';
const OTP_SALT = 'worktime-ot-otp-v1:';
export const OTP_LENGTH = 6;
export const OTP_TTL_MS = 5 * 60 * 1000; // 5 minutes
export const OTP_RESEND_COOLDOWN_SEC = 60;
export const OTP_MAX_ATTEMPTS = 5;

export type OtpPurpose = 'register' | 'reset-pin' | 'bind-email' | 'recover-login';

export const OTP_PURPOSE_TEXT: Record<OtpPurpose, string> = {
  register: 'ยืนยันอีเมลสำหรับสมัครสมาชิก WorkTime OT',
  'reset-pin': 'รีเซ็ตรหัส PIN สำหรับเข้าแอป WorkTime OT',
  'bind-email': 'ยืนยันการผูกอีเมลกับเบอร์โทรศัพท์ WorkTime OT',
  'recover-login': 'กู้คืนการเข้าสู่ระบบ WorkTime OT',
};

export interface EmailJsConfig {
  serviceId: string;
  templateId: string;
  publicKey: string;
}

interface StoredOtpChallenge {
  hash: string;
  email: string;
  purpose: OtpPurpose;
  expiresAt: number;
  attempts: number;
}

export interface SendOtpResult {
  mode: 'emailjs' | 'demo';
  maskedEmail: string;
  expiresAt: number;
  /** Populated ONLY when EmailJS is not configured (demo/test mode) */
  demoCode?: string;
}

export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

export function isValidEmail(raw: string): boolean {
  const email = normalizeEmail(raw);
  return /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(email) && email.length <= 120;
}

/**
 * Mask email without revealing the full address.
 * Example: "somchai.dev@gmail.com" -> "so***ev@g***l.com"
 * Example: "ab@yahoo.com" -> "a***@y***o.com"
 */
export function maskEmailHint(raw: string): string {
  const email = normalizeEmail(raw);
  const atIdx = email.indexOf('@');
  if (atIdx <= 0) return '***';

  const local = email.slice(0, atIdx);
  const domain = email.slice(atIdx + 1);
  const dotIdx = domain.lastIndexOf('.');
  const domainName = dotIdx > 0 ? domain.slice(0, dotIdx) : domain;
  const tld = dotIdx > 0 ? domain.slice(dotIdx) : '';

  let maskedLocal: string;
  if (local.length <= 2) {
    maskedLocal = `${local[0]}***`;
  } else if (local.length <= 5) {
    maskedLocal = `${local[0]}***${local[local.length - 1]}`;
  } else {
    maskedLocal = `${local.slice(0, 2)}****${local.slice(-2)}`;
  }

  let maskedDomain: string;
  if (domainName.length <= 2) {
    maskedDomain = `${domainName[0]}***`;
  } else {
    maskedDomain = `${domainName[0]}***${domainName[domainName.length - 1]}`;
  }

  return `${maskedLocal}@${maskedDomain}${tld}`;
}

/** Mask phone number hint (e.g. "0812345678" -> "081-xxx-5678") */
export function maskPhoneHint(raw: string): string {
  const d = normalizePhone(raw);
  if (d.length === 10) return `${d.slice(0, 3)}-xxx-${d.slice(6)}`;
  if (d.length === 9) return `${d.slice(0, 2)}-xxx-${d.slice(5)}`;
  if (d.length > 4) return `${d.slice(0, 2)}***${d.slice(-2)}`;
  return '***';
}

/** Resolve active EmailJS config from env vars or Admin Settings */
export function getActiveEmailJsConfig(settings?: AppSettings): EmailJsConfig | null {
  const envService = import.meta.env.VITE_EMAILJS_SERVICE_ID?.trim() ?? '';
  const envTemplate = import.meta.env.VITE_EMAILJS_TEMPLATE_ID?.trim() ?? '';
  const envPublic = import.meta.env.VITE_EMAILJS_PUBLIC_KEY?.trim() ?? '';

  if (envService && envTemplate && envPublic) {
    return { serviceId: envService, templateId: envTemplate, publicKey: envPublic };
  }

  const sService = settings?.emailjsServiceId?.trim() ?? '';
  const sTemplate = settings?.emailjsTemplateId?.trim() ?? '';
  const sPublic = settings?.emailjsPublicKey?.trim() ?? '';

  if (sService && sTemplate && sPublic) {
    return { serviceId: sService, templateId: sTemplate, publicKey: sPublic };
  }

  return null;
}

function generateSixDigitOtp(): string {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return String(buf[0] % 1000000).padStart(OTP_LENGTH, '0');
}

async function hashOtp(code: string, email: string, purpose: OtpPurpose): Promise<string> {
  const payload = `${OTP_SALT}${purpose}:${normalizeEmail(email)}:${code}`;
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const data = new TextEncoder().encode(payload);
    const digest = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  let h1 = 0x811c9dc5;
  for (let i = 0; i < payload.length; i++) {
    h1 = Math.imul(h1 ^ payload.charCodeAt(i), 0x01000193) >>> 0;
  }
  return `fb:${h1.toString(16).padStart(8, '0')}`;
}

function readChallenges(): Record<string, StoredOtpChallenge> {
  try {
    const raw = sessionStorage.getItem(OTP_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, StoredOtpChallenge>) : {};
  } catch {
    return {};
  }
}

function writeChallenges(map: Record<string, StoredOtpChallenge>): void {
  try {
    sessionStorage.setItem(OTP_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

/** Generate and send a 6-digit Email OTP (via EmailJS if configured, else demo mode) */
export async function sendEmailOtp(params: {
  email: string;
  recipientName: string;
  purpose: OtpPurpose;
  settings?: AppSettings;
}): Promise<SendOtpResult> {
  const cleanEmail = normalizeEmail(params.email);
  if (!isValidEmail(cleanEmail)) {
    throw new Error('รูปแบบอีเมลไม่ถูกต้อง');
  }

  const code = generateSixDigitOtp();
  const expiresAt = Date.now() + OTP_TTL_MS;
  const hash = await hashOtp(code, cleanEmail, params.purpose);

  const challengeKey = `${params.purpose}:${cleanEmail}`;
  const challenges = readChallenges();
  challenges[challengeKey] = {
    hash,
    email: cleanEmail,
    purpose: params.purpose,
    expiresAt,
    attempts: 0,
  };
  writeChallenges(challenges);

  const emailjsCfg = getActiveEmailJsConfig(params.settings);
  const maskedEmail = maskEmailHint(cleanEmail);

  if (!emailjsCfg) {
    return {
      mode: 'demo',
      maskedEmail,
      expiresAt,
      demoCode: code,
    };
  }

  const res = await fetch('https://api.emailjs.com/api/v1.0/email/send', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      service_id: emailjsCfg.serviceId,
      template_id: emailjsCfg.templateId,
      user_id: emailjsCfg.publicKey,
      template_params: {
        to_email: cleanEmail,
        email: cleanEmail,
        to_name: params.recipientName || 'สมาชิก WorkTime OT',
        otp_code: code,
        passcode: code,
        purpose_text: OTP_PURPOSE_TEXT[params.purpose],
        expires_minutes: '5',
        time: '5 นาที',
        app_name: 'WorkTime OT',
      },
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(
      `ส่งอีเมล OTP ไม่สำเร็จ (${res.status}) ${errText ? `- ${errText.slice(0, 80)}` : 'กรุณาตรวจสอบการตั้งค่า EmailJS'}`
    );
  }

  return {
    mode: 'emailjs',
    maskedEmail,
    expiresAt,
  };
}

/** Verify user-entered 6-digit OTP against stored hash */
export async function verifyEmailOtp(params: {
  email: string;
  purpose: OtpPurpose;
  inputCode: string;
}): Promise<{ ok: true } | { ok: false; message: string }> {
  const cleanEmail = normalizeEmail(params.email);
  const cleanCode = params.inputCode.replace(/\D/g, '');
  if (cleanCode.length !== OTP_LENGTH) {
    return { ok: false, message: 'กรุณากรอกรหัส OTP ให้ครบ 6 หลัก' };
  }

  const challengeKey = `${params.purpose}:${cleanEmail}`;
  const challenges = readChallenges();
  const entry = challenges[challengeKey];

  if (!entry) {
    return { ok: false, message: 'ไม่พบรหัส OTP กรุณากดส่งรหัสใหม่อีกครั้ง' };
  }
  if (Date.now() > entry.expiresAt) {
    delete challenges[challengeKey];
    writeChallenges(challenges);
    return { ok: false, message: 'รหัส OTP หมดอายุแล้ว กรุณากดส่งรหัสใหม่' };
  }
  if (entry.attempts >= OTP_MAX_ATTEMPTS) {
    delete challenges[challengeKey];
    writeChallenges(challenges);
    return { ok: false, message: 'กรอกรหัสผิดเกินจำนวนครั้ง กรุณากดส่งรหัส OTP ใหม่' };
  }

  const candidateHash = await hashOtp(cleanCode, cleanEmail, params.purpose);
  if (candidateHash !== entry.hash) {
    entry.attempts += 1;
    challenges[challengeKey] = entry;
    writeChallenges(challenges);
    const remain = OTP_MAX_ATTEMPTS - entry.attempts;
    return {
      ok: false,
      message:
        remain > 0
          ? `รหัส OTP ไม่ถูกต้อง (เหลือโอกาสอีก ${remain} ครั้ง)`
          : 'กรอกรหัสผิดครบ 5 ครั้ง กรุณากดส่งรหัส OTP ใหม่',
    };
  }

  // Success — consume OTP so it cannot be reused
  delete challenges[challengeKey];
  writeChallenges(challenges);
  return { ok: true };
}
