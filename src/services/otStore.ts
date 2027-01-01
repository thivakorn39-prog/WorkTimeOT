import {
  collection,
  doc,
  addDoc,
  updateDoc,
  deleteDoc,
  deleteField,
  writeBatch,
  onSnapshot,
  setDoc,
  query,
  orderBy,
  type Firestore,
} from 'firebase/firestore';
import type { AppSettings, Employee, OTEntry, OTRate } from '../types/ot';
import { getTodayISO, round2, shiftDateISO } from '../utils/time';
import { normalizePhone } from '../utils/auth';

const LOCAL_ENTRIES_KEY = 'worktime_ot_entries_v1';
const LOCAL_SETTINGS_KEY = 'worktime_ot_settings_v1';
const LOCAL_EMPLOYEES_KEY = 'worktime_ot_employees_v1';
const LOCAL_SEEDED_KEY = 'worktime_ot_seeded_v1';
const SESSION_PHONE_KEY = 'worktime_ot_session_phone_v1';
const ADMIN_SESSION_KEY = 'worktime_ot_admin_session_v1';
const DEVICE_REGISTERED_KEY = 'worktime_ot_device_registered_v1';
const PIN_PROMPT_DISMISSED_KEY = 'worktime_ot_pin_prompt_dismissed_v1';

export const ENTRIES_COLLECTION = 'otEntries';
export const EMPLOYEES_COLLECTION = 'employees';
export const SETTINGS_COLLECTION = 'appSettings';
export const SETTINGS_DOC_ID = 'default';

export const SAMPLE_EMPLOYEE_PHONE = '0812345678';

export const DEFAULT_SETTINGS: AppSettings = {
  displayName: 'ฉัน',
  hourlyWage: 0,
  theme: 'light',
  defaultRate: 1.5,
  defaultStartTime: '12:00',
  defaultEndTime: '12:30',
};

function createSampleEmployees(): Employee[] {
  const now = Date.now();
  return [
    {
      id: SAMPLE_EMPLOYEE_PHONE,
      name: 'สมชาย ใจดี (ตัวอย่าง)',
      phone: SAMPLE_EMPLOYEE_PHONE,
      createdAt: now,
      updatedAt: now,
    },
  ];
}

function createSampleEntries(): OTEntry[] {
  const today = getTodayISO();
  const yesterday = shiftDateISO(today, -1);
  const threeDaysAgo = shiftDateISO(today, -3);
  const now = Date.now();

  return [
    {
      id: `sample-${now}-1`,
      date: today,
      startTime: '12:00',
      endTime: '12:30',
      overnight: false,
      otRate: 1.5,
      hours: 0.5,
      incentiveHours: 0.75,
      note: 'โอทีช่วงพักเที่ยง (ข้อมูลตัวอย่าง)',
      employeePhone: SAMPLE_EMPLOYEE_PHONE,
      employeeName: 'สมชาย ใจดี (ตัวอย่าง)',
      createdAt: now - 3600 * 1000,
      updatedAt: now - 3600 * 1000,
    },
    {
      id: `sample-${now}-2`,
      date: today,
      startTime: '17:30',
      endTime: '20:00',
      overnight: false,
      otRate: 1.5,
      hours: 2.5,
      incentiveHours: 3.75,
      note: 'โอทีช่วงเย็น (ข้อมูลตัวอย่าง)',
      employeePhone: SAMPLE_EMPLOYEE_PHONE,
      employeeName: 'สมชาย ใจดี (ตัวอย่าง)',
      createdAt: now - 1800 * 1000,
      updatedAt: now - 1800 * 1000,
    },
    {
      id: `sample-${now}-3`,
      date: yesterday,
      startTime: '09:00',
      endTime: '12:00',
      overnight: false,
      otRate: 1,
      hours: 3,
      incentiveHours: 3,
      note: 'เข้างานช่วงเช้าเสริมทีม',
      employeePhone: SAMPLE_EMPLOYEE_PHONE,
      employeeName: 'สมชาย ใจดี (ตัวอย่าง)',
      createdAt: now - 86400 * 1000,
      updatedAt: now - 86400 * 1000,
    },
    {
      id: `sample-${now}-4`,
      date: threeDaysAgo,
      startTime: '08:30',
      endTime: '16:30',
      overnight: false,
      otRate: 3,
      hours: 8,
      incentiveHours: 24,
      note: 'ทำงานวันหยุดพิเศษ',
      employeePhone: SAMPLE_EMPLOYEE_PHONE,
      employeeName: 'สมชาย ใจดี (ตัวอย่าง)',
      createdAt: now - 3 * 86400 * 1000,
      updatedAt: now - 3 * 86400 * 1000,
    },
  ];
}

// Session helpers
export function loadSessionPhone(): string | null {
  try {
    const val = localStorage.getItem(SESSION_PHONE_KEY);
    return val ? normalizePhone(val) : null;
  } catch {
    return null;
  }
}

export function saveSessionPhone(phone: string): void {
  localStorage.setItem(SESSION_PHONE_KEY, normalizePhone(phone));
}

export function clearSessionPhone(): void {
  localStorage.removeItem(SESSION_PHONE_KEY);
}

// Admin session helpers (sessionStorage so closing the browser logs admin out cleanly)
export function loadAdminSession(): boolean {
  try {
    return sessionStorage.getItem(ADMIN_SESSION_KEY) === '1';
  } catch {
    return false;
  }
}

export function saveAdminSession(): void {
  try {
    sessionStorage.setItem(ADMIN_SESSION_KEY, '1');
  } catch {
    // ignore storage errors
  }
}

export function clearAdminSession(): void {
  try {
    sessionStorage.removeItem(ADMIN_SESSION_KEY);
  } catch {
    // ignore storage errors
  }
}

export function clearAllDeviceAuthData(): void {
  try {
    localStorage.removeItem(DEVICE_REGISTERED_KEY);
    localStorage.removeItem(PIN_PROMPT_DISMISSED_KEY);
    localStorage.removeItem(SESSION_PHONE_KEY);
    sessionStorage.removeItem('worktime_ot_otp_challenges_v1');
  } catch {
    // ignore storage errors
  }
}

// Device registration & PIN prompt markers
export function getDeviceRegisteredPhone(): string | null {
  try {
    const val = localStorage.getItem(DEVICE_REGISTERED_KEY);
    return val ? normalizePhone(val) : null;
  } catch {
    return null;
  }
}

export function markDeviceRegistered(phone: string): void {
  try {
    localStorage.setItem(DEVICE_REGISTERED_KEY, normalizePhone(phone));
  } catch {
    // ignore storage errors
  }
}

export function hasDismissedPinPrompt(phone: string): boolean {
  try {
    const raw = localStorage.getItem(PIN_PROMPT_DISMISSED_KEY);
    if (!raw) return false;
    const map = JSON.parse(raw) as Record<string, boolean>;
    return Boolean(map[normalizePhone(phone)]);
  } catch {
    return false;
  }
}

export function markDismissedPinPrompt(phone: string): void {
  try {
    const raw = localStorage.getItem(PIN_PROMPT_DISMISSED_KEY);
    const map: Record<string, boolean> = raw ? JSON.parse(raw) : {};
    map[normalizePhone(phone)] = true;
    localStorage.setItem(PIN_PROMPT_DISMISSED_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

// Local Employees
export function loadLocalEmployees(): Employee[] {
  try {
    const raw = localStorage.getItem(LOCAL_EMPLOYEES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
    const sample = createSampleEmployees();
    localStorage.setItem(LOCAL_EMPLOYEES_KEY, JSON.stringify(sample));
    return sample;
  } catch {
    return [];
  }
}

export function saveLocalEmployees(employees: Employee[]): void {
  localStorage.setItem(LOCAL_EMPLOYEES_KEY, JSON.stringify(employees));
}

// Local Entries
export function loadLocalEntries(): OTEntry[] {
  try {
    const raw = localStorage.getItem(LOCAL_ENTRIES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
    const alreadySeeded = localStorage.getItem(LOCAL_SEEDED_KEY);
    if (!alreadySeeded) {
      const sample = createSampleEntries();
      localStorage.setItem(LOCAL_ENTRIES_KEY, JSON.stringify(sample));
      localStorage.setItem(LOCAL_SEEDED_KEY, '1');
      return sample;
    }
    return [];
  } catch {
    return [];
  }
}

export function saveLocalEntries(entries: OTEntry[]): void {
  localStorage.setItem(LOCAL_ENTRIES_KEY, JSON.stringify(entries));
}

// Local Settings
export function loadLocalSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(LOCAL_SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveLocalSettings(settings: AppSettings): void {
  localStorage.setItem(LOCAL_SETTINGS_KEY, JSON.stringify(settings));
}

export function normalizeEntryInput(
  input: Omit<OTEntry, 'id' | 'incentiveHours' | 'createdAt' | 'updatedAt'>
): Omit<OTEntry, 'id' | 'createdAt' | 'updatedAt'> {
  const hours = round2(Math.max(0, Number(input.hours) || 0));
  const otRate: OTRate = input.otRate === 1 || input.otRate === 3 ? input.otRate : 1.5;
  const out: Omit<OTEntry, 'id' | 'createdAt' | 'updatedAt'> = {
    date: input.date,
    startTime: input.startTime,
    endTime: input.endTime,
    overnight: Boolean(input.overnight),
    otRate,
    hours,
    manualHours: Boolean(input.manualHours),
    incentiveHours: round2(hours * otRate),
    note: (input.note ?? '').trim(),
  };
  if (input.employeePhone) {
    out.employeePhone = normalizePhone(input.employeePhone);
  }
  if (input.employeeName) {
    out.employeeName = input.employeeName.trim().slice(0, 80);
  }
  return out;
}

/** Firestore real-time subscription: OT Entries */
export function subscribeFirestoreEntries(
  db: Firestore,
  onData: (entries: OTEntry[], fromCache: boolean) => void,
  onError: (err: Error) => void
): () => void {
  const q = query(collection(db, ENTRIES_COLLECTION), orderBy('date', 'desc'));
  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snapshot) => {
      const items: OTEntry[] = snapshot.docs.map((d) => {
        const data = d.data() as Partial<OTEntry>;
        const hours = round2(Number(data.hours ?? 0));
        const otRate: OTRate =
          data.otRate === 1 || data.otRate === 1.5 || data.otRate === 3 ? data.otRate : 1.5;
        return {
          id: d.id,
          date: String(data.date ?? getTodayISO()),
          startTime: String(data.startTime ?? '17:30'),
          endTime: String(data.endTime ?? '20:30'),
          overnight: Boolean(data.overnight),
          otRate,
          hours,
          manualHours: Boolean(data.manualHours),
          incentiveHours: round2(Number(data.incentiveHours ?? hours * otRate)),
          note: typeof data.note === 'string' ? data.note : '',
          employeePhone: typeof data.employeePhone === 'string' ? normalizePhone(data.employeePhone) : undefined,
          employeeName: typeof data.employeeName === 'string' ? data.employeeName : undefined,
          createdAt: Number(data.createdAt ?? Date.now()),
          updatedAt: Number(data.updatedAt ?? Date.now()),
        };
      });
      onData(items, snapshot.metadata.fromCache);
    },
    (err) => onError(err)
  );
}

/** Firestore real-time subscription: Employees */
export function subscribeFirestoreEmployees(
  db: Firestore,
  onData: (employees: Employee[]) => void,
  onError?: (err: Error) => void
): () => void {
  const q = query(collection(db, EMPLOYEES_COLLECTION), orderBy('name', 'asc'));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: Employee[] = snapshot.docs.map((d) => {
        const data = d.data() as Partial<Employee>;
        const phone = normalizePhone(String(data.phone ?? d.id));
        return {
          id: d.id,
          name: String(data.name ?? '').trim(),
          phone,
          email: typeof data.email === 'string' && data.email.trim() ? data.email.trim().toLowerCase() : undefined,
          emailVerified: Boolean(data.emailVerified),
          pinHash:
            typeof data.pinHash === 'string' && /^[a-f0-9]{64}$/i.test(data.pinHash)
              ? data.pinHash.toLowerCase()
              : undefined,
          pinUpdatedAt:
            typeof data.pinUpdatedAt === 'number' && Number.isFinite(data.pinUpdatedAt)
              ? data.pinUpdatedAt
              : undefined,
          createdAt: Number(data.createdAt ?? Date.now()),
          updatedAt: Number(data.updatedAt ?? Date.now()),
        };
      });
      onData(items);
    },
    (err) => onError?.(err)
  );
}

export async function firestoreUpsertEmployee(
  db: Firestore,
  name: string,
  phone: string,
  existingCreatedAt?: number,
  options?: { email?: string; emailVerified?: boolean; pinHash?: string; pinUpdatedAt?: number }
): Promise<Employee> {
  const cleanPhone = normalizePhone(phone);
  const cleanName = name.trim().slice(0, 80);
  const now = Date.now();
  const payload: Record<string, unknown> = {
    name: cleanName,
    phone: cleanPhone,
    createdAt: existingCreatedAt ?? now,
    updatedAt: Math.max(now, existingCreatedAt ?? now),
  };
  const cleanEmail = options?.email?.trim().toLowerCase();
  if (cleanEmail) {
    payload.email = cleanEmail;
    payload.emailVerified = Boolean(options?.emailVerified);
  }
  const cleanPinHash =
    options?.pinHash && /^[a-f0-9]{64}$/i.test(options.pinHash)
      ? options.pinHash.toLowerCase()
      : undefined;
  if (cleanPinHash) {
    payload.pinHash = cleanPinHash;
    payload.pinUpdatedAt = Math.max(0, options?.pinUpdatedAt ?? now);
  }
  await setDoc(doc(db, EMPLOYEES_COLLECTION, cleanPhone), payload);
  return {
    id: cleanPhone,
    name: cleanName,
    phone: cleanPhone,
    ...(cleanEmail ? { email: cleanEmail, emailVerified: Boolean(options?.emailVerified) } : {}),
    ...(cleanPinHash ? { pinHash: cleanPinHash, pinUpdatedAt: Number(payload.pinUpdatedAt) } : {}),
    createdAt: Number(payload.createdAt),
    updatedAt: Number(payload.updatedAt),
  };
}

export async function firestoreUpdateEmployeePin(
  db: Firestore,
  phone: string,
  pinHash: string
): Promise<void> {
  if (!/^[a-f0-9]{64}$/i.test(pinHash)) return;
  const cleanPhone = normalizePhone(phone);
  const now = Date.now();
  await updateDoc(doc(db, EMPLOYEES_COLLECTION, cleanPhone), {
    pinHash: pinHash.toLowerCase(),
    pinUpdatedAt: now,
    updatedAt: now,
  });
}

export async function firestoreClearEmployeePin(
  db: Firestore,
  phone: string
): Promise<void> {
  const cleanPhone = normalizePhone(phone);
  await updateDoc(doc(db, EMPLOYEES_COLLECTION, cleanPhone), {
    pinHash: deleteField(),
    pinUpdatedAt: deleteField(),
    updatedAt: Date.now(),
  });
}

export async function firestoreDeleteEmployee(db: Firestore, phone: string): Promise<void> {
  const cleanPhone = normalizePhone(phone);
  await deleteDoc(doc(db, EMPLOYEES_COLLECTION, cleanPhone));
}

export function subscribeFirestoreSettings(
  db: Firestore,
  onData: (settings: AppSettings) => void
): () => void {
  return onSnapshot(
    doc(db, SETTINGS_COLLECTION, SETTINGS_DOC_ID),
    (snap) => {
      if (snap.exists()) {
        onData({ ...DEFAULT_SETTINGS, ...(snap.data() as Partial<AppSettings>) });
      }
    },
    () => {
      // Fall back quietly if settings doc cannot be read yet
    }
  );
}

export async function firestoreAddEntries(
  db: Firestore,
  items: Array<Omit<OTEntry, 'id' | 'incentiveHours' | 'createdAt' | 'updatedAt'>>
): Promise<string[]> {
  const now = Date.now();
  if (items.length === 1) {
    const clean = normalizeEntryInput(items[0]);
    const ref = await addDoc(collection(db, ENTRIES_COLLECTION), {
      ...clean,
      createdAt: now,
      updatedAt: now,
    });
    return [ref.id];
  }
  const batch = writeBatch(db);
  const ids: string[] = [];
  for (let i = 0; i < items.length; i++) {
    const clean = normalizeEntryInput(items[i]);
    const ref = doc(collection(db, ENTRIES_COLLECTION));
    ids.push(ref.id);
    batch.set(ref, {
      ...clean,
      createdAt: now + i,
      updatedAt: now + i,
    });
  }
  await batch.commit();
  return ids;
}

export async function firestoreUpdateEntry(
  db: Firestore,
  id: string,
  patch: Omit<OTEntry, 'id' | 'incentiveHours' | 'createdAt' | 'updatedAt'>
): Promise<void> {
  const clean = normalizeEntryInput(patch);
  await updateDoc(doc(db, ENTRIES_COLLECTION, id), {
    ...clean,
    updatedAt: Date.now(),
  });
}

export async function firestoreDeleteEntry(db: Firestore, id: string): Promise<void> {
  await deleteDoc(doc(db, ENTRIES_COLLECTION, id));
}

export async function firestoreRestoreEntry(db: Firestore, entry: OTEntry): Promise<void> {
  const { id, ...rest } = entry;
  const clean = normalizeEntryInput(rest);
  await setDoc(doc(db, ENTRIES_COLLECTION, id), {
    ...clean,
    createdAt: Number(rest.createdAt ?? Date.now()),
    updatedAt: Math.max(Date.now(), Number(rest.createdAt ?? 0)),
  });
}

export async function firestoreSaveSettings(db: Firestore, settings: AppSettings): Promise<void> {
  // Replace document cleanly (without merge) so removed optional fields like
  // adminPasswordHash / emailjs* are actually deleted from Firestore when reset.
  const clean: Record<string, unknown> = {
    displayName: settings.displayName.slice(0, 60),
    hourlyWage: Math.min(100000, Math.max(0, Number(settings.hourlyWage) || 0)),
    theme: settings.theme,
    defaultRate: settings.defaultRate,
    defaultStartTime: settings.defaultStartTime,
    defaultEndTime: settings.defaultEndTime,
  };
  if (settings.adminPasswordHash) {
    clean.adminPasswordHash = settings.adminPasswordHash;
  }
  if (settings.emailjsServiceId?.trim()) {
    clean.emailjsServiceId = settings.emailjsServiceId.trim().slice(0, 120);
  }
  if (settings.emailjsTemplateId?.trim()) {
    clean.emailjsTemplateId = settings.emailjsTemplateId.trim().slice(0, 120);
  }
  if (settings.emailjsPublicKey?.trim()) {
    clean.emailjsPublicKey = settings.emailjsPublicKey.trim().slice(0, 120);
  }
  await setDoc(doc(db, SETTINGS_COLLECTION, SETTINGS_DOC_ID), clean);
}

/** Delete all OT entries belonging to a specific employee phone (batched) */
export async function firestoreDeleteEntriesByIds(db: Firestore, ids: string[]): Promise<void> {
  const CHUNK = 400;
  for (let i = 0; i < ids.length; i += CHUNK) {
    const batch = writeBatch(db);
    for (const id of ids.slice(i, i + CHUNK)) {
      batch.delete(doc(db, ENTRIES_COLLECTION, id));
    }
    await batch.commit();
  }
}
