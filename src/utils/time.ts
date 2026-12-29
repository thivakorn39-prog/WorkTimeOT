import type { OTEntry } from '../types/ot';

export function pad2(n: number): string {
  return String(Math.floor(Math.max(0, n))).padStart(2, '0');
}

/** Validate strict 24-hour HH:mm string */
export function isValidTime24(value: string): boolean {
  const match = /^(\d{2}):(\d{2})$/.exec(value);
  if (!match) return false;
  const h = Number(match[1]);
  const m = Number(match[2]);
  return h >= 0 && h <= 23 && m >= 0 && m <= 59;
}

/** Convert HH:mm (24h) to minutes since midnight */
export function timeToMinutes(value: string): number {
  const [hStr = '0', mStr = '0'] = value.split(':');
  const h = Math.min(23, Math.max(0, parseInt(hStr, 10) || 0));
  const m = Math.min(59, Math.max(0, parseInt(mStr, 10) || 0));
  return h * 60 + m;
}

/** Convert total minutes (wrapping 0..1439) to 24-hour HH:mm */
export function minutesToTime(totalMinutes: number): string {
  const normalized = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  const h = Math.floor(normalized / 60);
  const m = normalized % 60;
  return `${pad2(h)}:${pad2(m)}`;
}

/** Add minutes to HH:mm and return new 24-hour HH:mm */
export function addMinutesToTime(startTime: string, minutes: number): string {
  return minutesToTime(timeToMinutes(startTime) + minutes);
}

/** Round hours to 2 decimal places cleanly */
export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/** Format hours cleanly without trailing .00 (e.g. 2, 2.5, 3.75) */
export function formatHours(value: number): string {
  const rounded = round2(value);
  return rounded.toLocaleString('th-TH', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
}

/** Format currency in THB with 2 decimal places when needed */
export function formatTHB(value: number): string {
  return value.toLocaleString('th-TH', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  });
}

export function formatTHBExact(value: number): string {
  return value.toLocaleString('th-TH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

/** Return 21st-to-20th payroll cycle range containing dateISO (shifted by cycleOffset) */
export function getPayrollCycleRange(
  dateISO: string = getTodayISO(),
  cycleOffset = 0
): { startDate: string; endDate: string } {
  const [y, m, d] = dateISO.split('-').map(Number);
  const year = y || new Date().getFullYear();
  const month = m || 1;
  const day = d || 1;

  // Cycle starts on 21st of current month if day >= 21, else 21st of previous month
  const startBase = new Date(year, month - 1 + (day >= 21 ? 0 : -1) + cycleOffset, 21);
  const endBase = new Date(startBase.getFullYear(), startBase.getMonth() + 1, 20);

  return {
    startDate: `${startBase.getFullYear()}-${pad2(startBase.getMonth() + 1)}-${pad2(startBase.getDate())}`,
    endDate: `${endBase.getFullYear()}-${pad2(endBase.getMonth() + 1)}-${pad2(endBase.getDate())}`,
  };
}

/** Return 1st-to-last-day range for a given YYYY-MM */
export function getCalendarMonthRange(monthISO: string = getCurrentMonthISO()): {
  startDate: string;
  endDate: string;
} {
  const [y, m] = monthISO.split('-').map(Number);
  const lastDay = new Date(y, m || 1, 0).getDate();
  return {
    startDate: `${y}-${pad2(m || 1)}-01`,
    endDate: `${y}-${pad2(m || 1)}-${pad2(lastDay)}`,
  };
}

/** Format YYYY-MM-DD as DD/MM/YYYY for compact range labels */
export function formatDateSlash(dateISO: string): string {
  const [y, m, d] = dateISO.split('-');
  if (!y || !m || !d) return dateISO;
  return `${d}/${m}/${y}`;
}

/** Calculate duration in hours between two 24h times, handling overnight */
export function calcDuration(startTime: string, endTime: string): {
  hours: number;
  minutes: number;
  overnight: boolean;
} {
  if (!isValidTime24(startTime) || !isValidTime24(endTime)) {
    return { hours: 0, minutes: 0, overnight: false };
  }
  const s = timeToMinutes(startTime);
  const e = timeToMinutes(endTime);
  if (e === s) {
    return { hours: 0, minutes: 0, overnight: false };
  }
  const overnight = e < s;
  const diff = overnight ? 1440 - s + e : e - s;
  return {
    hours: round2(diff / 60),
    minutes: diff,
    overnight,
  };
}

/** Format minutes into Thai readable duration e.g. "2 ชม. 30 นาที" */
export function formatDurationThai(hours: number): string {
  const totalMin = Math.round(hours * 60);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (h === 0 && m === 0) return '0 นาที';
  if (m === 0) return `${h} ชม.`;
  if (h === 0) return `${m} นาที`;
  return `${h} ชม. ${m} นาที`;
}

/** Today's date in local timezone as YYYY-MM-DD */
export function getTodayISO(): string {
  const now = new Date();
  return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
}

/** Current month as YYYY-MM */
export function getCurrentMonthISO(): string {
  const now = new Date();
  return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}`;
}

/** Shift YYYY-MM-DD by delta days */
export function shiftDateISO(dateISO: string, deltaDays: number): string {
  const [y, m, d] = dateISO.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() + deltaDays);
  return `${dt.getFullYear()}-${pad2(dt.getMonth() + 1)}-${pad2(dt.getDate())}`;
}

/** Shift YYYY-MM by delta months */
export function shiftMonthISO(monthISO: string, deltaMonths: number): string {
  const [y, m] = monthISO.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1 + deltaMonths, 1);
  return `${dt.getFullYear()}-${pad2(dt.getMonth() + 1)}`;
}

const THAI_DAYS_SHORT = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'];
const THAI_DAYS_FULL = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์'];
const THAI_MONTHS_SHORT = [
  'ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.',
  'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.',
];
const THAI_MONTHS_FULL = [
  'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
  'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม',
];

export function formatDateThai(dateISO: string, style: 'full' | 'medium' | 'short' = 'full'): string {
  const [y, m, d] = dateISO.split('-').map(Number);
  if (!y || !m || !d) return dateISO;
  const dt = new Date(y, m - 1, d);
  const beYear = y + 543;
  if (style === 'short') {
    return `${d} ${THAI_MONTHS_SHORT[m - 1]}`;
  }
  if (style === 'medium') {
    return `${THAI_DAYS_SHORT[dt.getDay()]} ${d} ${THAI_MONTHS_SHORT[m - 1]} ${beYear}`;
  }
  return `วัน${THAI_DAYS_FULL[dt.getDay()]}ที่ ${d} ${THAI_MONTHS_FULL[m - 1]} ${beYear}`;
}

export function formatMonthThai(monthISO: string): string {
  const [y, m] = monthISO.split('-').map(Number);
  if (!y || !m) return monthISO;
  return `${THAI_MONTHS_FULL[m - 1]} ${y + 543}`;
}

export function isWeekendISO(dateISO: string): boolean {
  const [y, m, d] = dateISO.split('-').map(Number);
  const day = new Date(y, (m || 1) - 1, d || 1).getDay();
  return day === 0 || day === 6;
}

export function getRelativeDateLabel(dateISO: string): string | null {
  const today = getTodayISO();
  if (dateISO === today) return 'วันนี้';
  if (dateISO === shiftDateISO(today, -1)) return 'เมื่อวาน';
  if (dateISO === shiftDateISO(today, 1)) return 'พรุ่งนี้';
  return null;
}

/** Check if two time slots on the same date overlap */
export function checkSlotOverlap(
  a: { startTime: string; endTime: string },
  b: { startTime: string; endTime: string }
): boolean {
  const toSegments = (s: string, e: string): Array<[number, number]> => {
    const start = timeToMinutes(s);
    const end = timeToMinutes(e);
    if (start === end) return [];
    if (end > start) return [[start, end]];
    return [
      [start, 1440],
      [0, end],
    ];
  };
  const segA = toSegments(a.startTime, a.endTime);
  const segB = toSegments(b.startTime, b.endTime);
  for (const [a1, a2] of segA) {
    for (const [b1, b2] of segB) {
      if (a1 < b2 && b1 < a2) return true;
    }
  }
  return false;
}

/** Return overlapping entry IDs for a list of entries on the same day */
export function findOverlappingIds(
  entries: Array<{ id: string; startTime: string; endTime: string }>
): Set<string> {
  const overlapping = new Set<string>();
  for (let i = 0; i < entries.length; i++) {
    for (let j = i + 1; j < entries.length; j++) {
      if (checkSlotOverlap(entries[i], entries[j])) {
        overlapping.add(entries[i].id);
        overlapping.add(entries[j].id);
      }
    }
  }
  return overlapping;
}

/** Export entries to Excel-friendly UTF-8 BOM CSV */
export function exportEntriesToCSV(entries: OTEntry[], filename: string): void {
  const headers = [
    'ชื่อพนักงาน',
    'เบอร์โทรศัพท์',
    'วันที่',
    'เวลาเริ่ม (24ชม.)',
    'เวลาสิ้นสุด (24ชม.)',
    'ข้ามวัน',
    'อัตรา OT Incentive',
    'จำนวนชั่วโมงจริง',
    'ชั่วโมง OT Incentive',
    'หมายเหตุ',
  ];
  const sorted = [...entries].sort((a, b) =>
    a.date === b.date ? a.startTime.localeCompare(b.startTime) : a.date.localeCompare(b.date)
  );
  const escape = (val: string | number) => {
    const str = String(val ?? '');
    if (/[",\n]/.test(str)) return `"${str.replace(/"/g, '""')}"`;
    return str;
  };
  const rows = sorted.map((e) => [
    e.employeeName ?? '',
    e.employeePhone ?? '',
    e.date,
    e.startTime,
    e.endTime,
    e.overnight ? 'ใช่' : 'ไม่',
    e.otRate,
    round2(e.hours),
    round2(e.incentiveHours),
    e.note ?? '',
  ]);
  const csv = '\uFEFF' + [headers, ...rows].map((row) => row.map(escape).join(',')).join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/** Build calendar grid (6 weeks or 5 weeks, Monday-first or Sunday-first; Sunday-first suits Thai calendars) */
export function buildCalendarDays(monthISO: string): Array<{
  date: string;
  day: number;
  inMonth: boolean;
}> {
  const [y, m] = monthISO.split('-').map(Number);
  const firstDay = new Date(y, (m || 1) - 1, 1);
  const startOffset = firstDay.getDay(); // 0 = Sunday
  const daysInMonth = new Date(y, m || 1, 0).getDate();
  const totalCells = Math.ceil((startOffset + daysInMonth) / 7) * 7;
  const cells: Array<{ date: string; day: number; inMonth: boolean }> = [];

  for (let i = 0; i < totalCells; i++) {
    const dt = new Date(y, (m || 1) - 1, 1 - startOffset + i);
    const iso = `${dt.getFullYear()}-${pad2(dt.getMonth() + 1)}-${pad2(dt.getDate())}`;
    cells.push({
      date: iso,
      day: dt.getDate(),
      inMonth: dt.getMonth() === (m || 1) - 1,
    });
  }
  return cells;
}

/** Parse pasted Firebase config snippet (supports JS object or JSON) */
export function parseFirebaseConfigSnippet(raw: string): Record<string, string> | null {
  const keys = [
    'apiKey',
    'authDomain',
    'projectId',
    'storageBucket',
    'messagingSenderId',
    'appId',
  ];
  // Try JSON first
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && parsed.apiKey && parsed.projectId && parsed.appId) {
      const out: Record<string, string> = {};
      for (const k of keys) out[k] = String(parsed[k] ?? '').trim();
      return out;
    }
  } catch {
    // Fallback to regex extraction from JS snippet
  }
  const out: Record<string, string> = {};
  for (const k of keys) {
    const match = new RegExp(`["']?${k}["']?\\s*[:=]\\s*["'\`]([^"'\`]+)["'\`]`).exec(raw);
    if (match?.[1]) out[k] = match[1].trim();
  }
  if (out.apiKey && out.projectId && out.appId) {
    return out;
  }
  return null;
}

/** Build timeline segment positioning (0-100%) on a 24h bar */
export function getTimelineSegments(startTime: string, endTime: string): Array<{
  leftPct: number;
  widthPct: number;
}> {
  const start = timeToMinutes(startTime);
  const end = timeToMinutes(endTime);
  if (start === end) return [];
  if (end > start) {
    return [
      {
        leftPct: (start / 1440) * 100,
        widthPct: Math.max(2, ((end - start) / 1440) * 100),
      },
    ];
  }
  return [
    {
      leftPct: (start / 1440) * 100,
      widthPct: Math.max(2, ((1440 - start) / 1440) * 100),
    },
    {
      leftPct: 0,
      widthPct: Math.max(2, (end / 1440) * 100),
    },
  ];
}
