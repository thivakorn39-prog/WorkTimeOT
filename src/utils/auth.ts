const ADMIN_HASH_SALT = 'worktime-ot-admin-v1:';
export const DEFAULT_ADMIN_PASSWORD = '1234';

/** Normalize phone number to digits only (e.g. "081-234-5678" -> "0812345678") */
export function normalizePhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  // Convert +66 prefix (e.g. 66812345678) to leading 0
  if (digits.startsWith('66') && digits.length >= 11) {
    return `0${digits.slice(2)}`;
  }
  return digits;
}

/** Validate Thai/general phone number (9 to 12 digits) */
export function isValidPhone(raw: string): boolean {
  const digits = normalizePhone(raw);
  return /^\d{9,12}$/.test(digits);
}

/** Format 10-digit Thai phone number nicely (081-234-5678) */
export function formatPhoneDisplay(raw: string): string {
  const d = normalizePhone(raw);
  if (d.length === 10) {
    return `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}`;
  }
  if (d.length === 9) {
    return `${d.slice(0, 2)}-${d.slice(2, 5)}-${d.slice(5)}`;
  }
  return d;
}

/** Hash admin password using SHA-256 via Web Crypto API */
export async function hashAdminPassword(password: string): Promise<string> {
  const data = new TextEncoder().encode(ADMIN_HASH_SALT + password);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Verify entered admin password against stored hash (falls back to default "1234" if unset) */
export async function verifyAdminPassword(
  input: string,
  storedHash?: string
): Promise<boolean> {
  const inputHash = await hashAdminPassword(input);
  if (storedHash && /^[a-f0-9]{64}$/i.test(storedHash)) {
    return inputHash.toLowerCase() === storedHash.toLowerCase();
  }
  const defaultHash = await hashAdminPassword(DEFAULT_ADMIN_PASSWORD);
  return inputHash === defaultHash;
}
