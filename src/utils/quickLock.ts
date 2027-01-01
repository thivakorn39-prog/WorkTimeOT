import { Capacitor } from '@capacitor/core';
import { NativeBiometric } from '@capgo/capacitor-native-biometric';
import { normalizePhone } from './auth';

const QUICK_LOCK_STORAGE_KEY = 'worktime_ot_quick_lock_v1';
const PIN_HASH_SALT = 'worktime-ot-pin-v1:';
export const PIN_LENGTH = 6;
export const AUTO_LOCK_IDLE_MS = 2 * 60 * 1000; // Re-lock after 2 min in background
export const NATIVE_BIOMETRIC_CREDENTIAL_ID = 'native-biometric';

export interface QuickLockConfig {
  phone: string;
  pinHash: string;
  biometricEnabled: boolean;
  /** Base64url-encoded WebAuthn credential ID for this device */
  credentialId?: string;
  updatedAt: number;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(b64url: string): Uint8Array {
  const padded = b64url.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  const binary = atob(padded + '='.repeat(padLen));
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

/** Mask phone like a bank app: "0812345678" -> "081-xxx-5678" */
export function maskPhoneDisplay(raw: string): string {
  const d = normalizePhone(raw);
  if (d.length === 10) return `${d.slice(0, 3)}-xxx-${d.slice(6)}`;
  if (d.length === 9) return `${d.slice(0, 2)}-xxx-${d.slice(5)}`;
  if (d.length > 4) return `${d.slice(0, 2)}***${d.slice(-2)}`;
  return d;
}

/** Hash 6-digit PIN with phone-scoped salt using SHA-256 (with safe fallback on non-HTTPS LAN HTTP) */
export async function hashPin(pin: string, phone: string): Promise<string> {
  const payload = `${PIN_HASH_SALT}${normalizePhone(phone)}:${pin}`;
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const data = new TextEncoder().encode(payload);
    const buf = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(buf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Fallback deterministic mixing only if crypto.subtle is unavailable (non-HTTPS LAN IP)
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < payload.length; i++) {
    const c = payload.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (c + i), 0x85ebca6b) >>> 0;
  }
  return `fb:${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`;
}

export async function verifyPin(
  inputPin: string,
  phone: string,
  storedHash: string
): Promise<boolean> {
  const inputHash = await hashPin(inputPin, phone);
  return inputHash === storedHash;
}

export function loadQuickLockConfig(phone: string): QuickLockConfig | null {
  try {
    const raw = localStorage.getItem(QUICK_LOCK_STORAGE_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, QuickLockConfig>;
    const cfg = map[normalizePhone(phone)];
    if (!cfg || !cfg.pinHash) return null;
    return cfg;
  } catch {
    return null;
  }
}

export function saveQuickLockConfig(config: QuickLockConfig): void {
  try {
    const raw = localStorage.getItem(QUICK_LOCK_STORAGE_KEY);
    const map: Record<string, QuickLockConfig> = raw ? JSON.parse(raw) : {};
    map[normalizePhone(config.phone)] = config;
    localStorage.setItem(QUICK_LOCK_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

export function deleteQuickLockConfig(phone: string): void {
  try {
    const raw = localStorage.getItem(QUICK_LOCK_STORAGE_KEY);
    if (!raw) return;
    const map = JSON.parse(raw) as Record<string, QuickLockConfig>;
    delete map[normalizePhone(phone)];
    localStorage.setItem(QUICK_LOCK_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

export function clearAllQuickLocks(): number {
  try {
    const raw = localStorage.getItem(QUICK_LOCK_STORAGE_KEY);
    if (!raw) return 0;
    const map = JSON.parse(raw) as Record<string, QuickLockConfig>;
    const count = Object.keys(map).length;
    localStorage.removeItem(QUICK_LOCK_STORAGE_KEY);
    return count;
  } catch {
    localStorage.removeItem(QUICK_LOCK_STORAGE_KEY);
    return 0;
  }
}

export function getQuickLockCount(): number {
  try {
    const raw = localStorage.getItem(QUICK_LOCK_STORAGE_KEY);
    if (!raw) return 0;
    return Object.keys(JSON.parse(raw) as Record<string, QuickLockConfig>).length;
  } catch {
    return 0;
  }
}

/** Check if this device & browser support Fingerprint / Face ID / Windows Hello */
export async function isBiometricAvailable(): Promise<boolean> {
  // Use native Android BiometricPrompt / iOS FaceID inside Capacitor APK
  if (Capacitor.isNativePlatform()) {
    try {
      const result = await NativeBiometric.isAvailable({ useFallback: false });
      return Boolean(result.isAvailable);
    } catch {
      return false;
    }
  }

  if (
    typeof window === 'undefined' ||
    !window.isSecureContext ||
    typeof PublicKeyCredential === 'undefined' ||
    !navigator.credentials?.create ||
    !navigator.credentials?.get
  ) {
    return false;
  }
  try {
    if (typeof PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable === 'function') {
      return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
    }
    return false;
  } catch {
    return false;
  }
}

/** Register platform biometric passkey on this device (Native Biometric on APK, WebAuthn on web) */
export async function registerBiometricCredential(
  phone: string,
  displayName: string
): Promise<string> {
  if (Capacitor.isNativePlatform()) {
    await NativeBiometric.verifyIdentity({
      title: 'เปิดใช้สแกนลายนิ้วมือ / ใบหน้า',
      subtitle: 'ยืนยันตัวตนเพื่อเปิดใช้งานปลดล็อกด่วน',
      description: 'สำหรับเข้าใช้งาน WorkTime OT ครั้งถัดไป',
      negativeButtonText: 'ยกเลิก',
      maxAttempts: 3,
    });
    return NATIVE_BIOMETRIC_CREDENTIAL_ID;
  }

  const challenge = new Uint8Array(32);
  crypto.getRandomValues(challenge);
  const userId = new TextEncoder().encode(`worktime-ot:${normalizePhone(phone)}`);

  const credential = (await navigator.credentials.create({
    publicKey: {
      challenge,
      rp: {
        name: 'WorkTime OT',
        id: window.location.hostname,
      },
      user: {
        id: userId,
        name: normalizePhone(phone),
        displayName: displayName || normalizePhone(phone),
      },
      pubKeyCredParams: [
        { alg: -7, type: 'public-key' }, // ES256
        { alg: -257, type: 'public-key' }, // RS256
      ],
      authenticatorSelection: {
        authenticatorAttachment: 'platform',
        userVerification: 'required',
        residentKey: 'preferred',
      },
      timeout: 60000,
      attestation: 'none',
    },
  })) as PublicKeyCredential | null;

  if (!credential) {
    throw new Error('ยกเลิกการลงทะเบียนลายนิ้วมือ/ใบหน้า');
  }
  return bytesToBase64Url(new Uint8Array(credential.rawId));
}

/** Prompt user to verify Fingerprint / Face ID / Windows Hello */
export async function verifyBiometricCredential(credentialId: string): Promise<boolean> {
  if (Capacitor.isNativePlatform()) {
    await NativeBiometric.verifyIdentity({
      title: 'ปลดล็อก WorkTime OT',
      subtitle: 'สแกนลายนิ้วมือหรือใบหน้าเพื่อเข้าใช้งาน',
      negativeButtonText: 'ใช้รหัส PIN แทน',
      maxAttempts: 3,
    });
    return true;
  }

  const challenge = new Uint8Array(32);
  crypto.getRandomValues(challenge);
  const rawId = base64UrlToBytes(credentialId);

  const assertion = await navigator.credentials.get({
    publicKey: {
      challenge,
      allowCredentials: [
        {
          type: 'public-key',
          id: rawId as BufferSource,
          transports: ['internal'],
        },
      ],
      userVerification: 'required',
      timeout: 60000,
    },
  });

  return Boolean(assertion);
}
