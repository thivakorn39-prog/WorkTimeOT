import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  Calendar,
  Check,
  Plus,
  RotateCcw,
  Sparkles,
  SunMedium,
  Trash2,
} from 'lucide-react';
import type { OTEntry, OTRate, OTSlotDraft } from '../types/ot';
import {
  addMinutesToTime,
  calcDuration,
  checkSlotOverlap,
  formatDateThai,
  formatDurationThai,
  formatHours,
  getTodayISO,
  isValidTime24,
  round2,
  shiftDateISO,
  timeToMinutes,
} from '../utils/time';
import { TimePicker24 } from './TimePicker24';
import { RateSelector } from './RateSelector';

interface OTEntryFormProps {
  selectedDate: string;
  onDateChange: (date: string) => void;
  existingEntriesForDate: OTEntry[];
  defaultRate: OTRate;
  defaultStartTime: string;
  defaultEndTime: string;
  onSaveSlots: (
    slots: Array<Omit<OTEntry, 'id' | 'incentiveHours' | 'createdAt' | 'updatedAt'>>
  ) => Promise<void>;
  hourlyWage?: number;
  highlightKey?: number;
}

const PRESET_SLOTS = [
  { label: 'ช่วงแรก 12:00–12:30', startTime: '12:00', endTime: '12:30' },
  { label: 'ช่วงที่ 2 17:30–20:00', startTime: '17:30', endTime: '20:00' },
] as const;

const SECOND_SLOT_DEFAULT = { startTime: '17:30', endTime: '20:00' };

const QUICK_DURATIONS = [
  { label: '+0.5 ชม.', minutes: 30 },
  { label: '+1 ชม.', minutes: 60 },
  { label: '+1.5 ชม.', minutes: 90 },
  { label: '+2 ชม.', minutes: 120 },
  { label: '+2.5 ชม.', minutes: 150 },
  { label: '+3 ชม.', minutes: 180 },
];

const HOLIDAY_BREAK_OPTIONS = [0, 0.5, 1, 1.5] as const;
const HOLIDAY_END_PRESETS = ['17:00', '20:00', '21:00', '22:00', '23:00'] as const;

type EntryMode = 'normal' | 'holiday';

function calcHolidaySplit(
  slot1: { startTime: string; endTime: string },
  slot2: { startTime: string; endTime: string } | null,
  breakHours: number
) {
  if (!isValidTime24(slot1.startTime) || !isValidTime24(slot1.endTime)) {
    return { valid: false, spanHours: 0, netHours: 0, ot1Hours: 0, ot3Hours: 0, start: '08:00', splitTime: '17:00', end: '20:00' };
  }

  const s1Start = timeToMinutes(slot1.startTime);
  const s1EndRaw = timeToMinutes(slot1.endTime);
  const s1End = s1EndRaw <= s1Start ? s1EndRaw + 1440 : s1EndRaw;

  let earliest = s1Start;
  let latest = s1End;

  if (slot2 && isValidTime24(slot2.startTime) && isValidTime24(slot2.endTime)) {
    let s2Start = timeToMinutes(slot2.startTime);
    let s2End = timeToMinutes(slot2.endTime);
    if (s2Start < s1Start - 360) s2Start += 1440;
    if (s2End <= s2Start) s2End += 1440;
    earliest = Math.min(earliest, s2Start);
    latest = Math.max(latest, s2End);
  }

  const spanHours = round2(Math.max(0, (latest - earliest) / 60));
  const netHours = round2(Math.max(0, spanHours - breakHours));
  const ot1Hours = round2(Math.min(netHours, 8));
  const ot3Hours = round2(Math.max(0, netHours - 8));
  const start = addMinutesToTime('00:00', earliest);
  const end = addMinutesToTime('00:00', latest);
  const splitTime = addMinutesToTime(start, Math.round((ot1Hours + breakHours) * 60));

  return {
    valid: netHours > 0 && netHours <= 24,
    spanHours,
    netHours,
    ot1Hours,
    ot3Hours,
    start,
    splitTime,
    end,
  };
}

function createDraft(
  startTime: string,
  endTime: string,
  otRate: OTRate,
  tempId?: string
): OTSlotDraft {
  const { hours } = calcDuration(startTime, endTime);
  return {
    tempId: tempId ?? `draft-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    startTime,
    endTime,
    otRate,
    hours,
    manualHours: false,
    note: '',
  };
}

export function OTEntryForm({
  selectedDate,
  onDateChange,
  existingEntriesForDate,
  defaultRate,
  defaultStartTime,
  defaultEndTime,
  onSaveSlots,
  hourlyWage = 0,
  highlightKey = 0,
}: OTEntryFormProps) {
  const [entryMode, setEntryMode] = useState<EntryMode>('normal');
  const [slots, setSlots] = useState<OTSlotDraft[]>(() => [
    createDraft(defaultStartTime, defaultEndTime, defaultRate),
  ]);
  const [holidaySlot1, setHolidaySlot1] = useState({ startTime: '08:00', endTime: '12:30' });
  const [holidaySlot2, setHolidaySlot2] = useState({ startTime: '12:00', endTime: '20:00' });
  const [holidayUseSlot2, setHolidayUseSlot2] = useState(true);
  const [holidayBreakHours, setHolidayBreakHours] = useState<number>(1);
  const [holidayNote, setHolidayNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [savedFlash, setSavedFlash] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Gently update default draft times if defaults change and form has single untouched draft
  useEffect(() => {
    setSlots((prev) => {
      if (prev.length === 1 && !prev[0].note && !prev[0].manualHours) {
        return [createDraft(defaultStartTime, defaultEndTime, defaultRate, prev[0].tempId)];
      }
      return prev;
    });
  }, [defaultRate, defaultStartTime, defaultEndTime]);

  const updateSlot = (tempId: string, updater: (slot: OTSlotDraft) => OTSlotDraft) => {
    setFormError(null);
    setSlots((prev) => prev.map((s) => (s.tempId === tempId ? updater(s) : s)));
  };

  const handleTimeChange = (tempId: string, field: 'startTime' | 'endTime', value: string) => {
    updateSlot(tempId, (slot) => {
      const next = { ...slot, [field]: value };
      if (!slot.manualHours) {
        next.hours = calcDuration(next.startTime, next.endTime).hours;
      }
      return next;
    });
  };

  const handleQuickDuration = (tempId: string, minutes: number) => {
    updateSlot(tempId, (slot) => {
      const endTime = addMinutesToTime(slot.startTime, minutes);
      return {
        ...slot,
        endTime,
        hours: round2(minutes / 60),
        manualHours: false,
      };
    });
  };

  const addAnotherSlot = () => {
    setSlots((prev) => {
      const last = prev[prev.length - 1];
      if (prev.length === 1) {
        return [
          ...prev,
          createDraft(
            SECOND_SLOT_DEFAULT.startTime,
            SECOND_SLOT_DEFAULT.endTime,
            last?.otRate ?? defaultRate
          ),
        ];
      }
      const nextStart = last ? addMinutesToTime(last.endTime, 60) : defaultStartTime;
      const nextEnd = addMinutesToTime(nextStart, 120);
      return [...prev, createDraft(nextStart, nextEnd, last?.otRate ?? defaultRate)];
    });
  };

  const removeSlot = (tempId: string) => {
    setSlots((prev) => (prev.length > 1 ? prev.filter((s) => s.tempId !== tempId) : prev));
  };

  const resetForm = () => {
    setSlots([createDraft(defaultStartTime, defaultEndTime, defaultRate)]);
    setFormError(null);
  };

  // Detect overlaps against existing entries on same date or within current drafts
  const overlapWarnings: string[] = [];
  for (let i = 0; i < slots.length; i++) {
    const a = slots[i];
    if (a.startTime === a.endTime && a.hours <= 0) continue;
    for (let j = i + 1; j < slots.length; j++) {
      if (checkSlotOverlap(a, slots[j])) {
        overlapWarnings.push(`ช่วงที่ ${i + 1} และช่วงที่ ${j + 1} มีเวลาซ้อนทับกัน`);
      }
    }
    for (const ex of existingEntriesForDate) {
      if (checkSlotOverlap(a, ex)) {
        overlapWarnings.push(
          `ช่วงที่ ${i + 1} (${a.startTime}–${a.endTime}) ซ้อนทับกับรายการที่บันทึกแล้ว (${ex.startTime}–${ex.endTime})`
        );
        break;
      }
    }
  }

  const holidayCalc = calcHolidaySplit(
    holidaySlot1,
    holidayUseSlot2 ? holidaySlot2 : null,
    holidayBreakHours
  );

  // Detect if user entered a full-day holiday pattern in normal mode (any end time beyond 8h)
  const normalHolidayPreview =
    entryMode === 'normal' && slots.length >= 2
      ? calcHolidaySplit(slots[0], slots[1], 1)
      : null;
  const matchesHolidayPatternInNormal = Boolean(
    normalHolidayPreview &&
      normalHolidayPreview.valid &&
      timeToMinutes(slots[0].startTime) <= 10 * 60 &&
      normalHolidayPreview.spanHours >= 9 &&
      normalHolidayPreview.ot3Hours > 0
  );

  const totalActualHours =
    entryMode === 'holiday'
      ? holidayCalc.netHours
      : round2(slots.reduce((acc, s) => acc + (Number(s.hours) || 0), 0));
  const totalIncentiveHours =
    entryMode === 'holiday'
      ? round2(holidayCalc.ot1Hours * 1 + holidayCalc.ot3Hours * 3)
      : round2(slots.reduce((acc, s) => acc + (Number(s.hours) || 0) * s.otRate, 0));

  const switchToHolidayWithCurrentSlots = () => {
    setFormError(null);
    if (slots[0]) {
      setHolidaySlot1({ startTime: slots[0].startTime, endTime: slots[0].endTime });
    }
    if (slots[1]) {
      setHolidaySlot2({ startTime: slots[1].startTime, endTime: slots[1].endTime });
      setHolidayUseSlot2(true);
    }
    setHolidayBreakHours(1);
    setEntryMode('holiday');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (entryMode === 'holiday') {
      if (!holidayCalc.valid) {
        setFormError('กรุณาตรวจสอบเวลาทำงานวันหยุด จำนวนชั่วโมงสุทธิต้องมากกว่า 0 และไม่เกิน 24 ชม.');
        return;
      }
      setSaving(true);
      try {
        const rangeText = holidayUseSlot2
          ? `${holidaySlot1.startTime}–${holidaySlot1.endTime}, ${holidaySlot2.startTime}–${holidaySlot2.endTime}`
          : `${holidaySlot1.startTime}–${holidaySlot1.endTime}`;
        const extraNote = holidayNote.trim();
        const note1 = (extraNote ? `${extraNote} · วันหยุด 8 ชม.แรก (${rangeText})` : `วันหยุด (8 ชม.แรก) · ${rangeText}`).slice(0, 120);
        const note3 = (extraNote ? `${extraNote} · วันหยุดเกิน 8 ชม.` : 'วันหยุด (เกิน 8 ชม.)').slice(0, 120);

        const payload: Array<Omit<OTEntry, 'id' | 'incentiveHours' | 'createdAt' | 'updatedAt'>> = [];

        if (holidayCalc.ot1Hours > 0) {
          const end1 = holidayCalc.ot3Hours > 0 ? holidayCalc.splitTime : holidayCalc.end;
          payload.push({
            date: selectedDate,
            startTime: holidayCalc.start,
            endTime: end1,
            overnight: calcDuration(holidayCalc.start, end1).overnight,
            otRate: 1,
            hours: holidayCalc.ot1Hours,
            manualHours: true,
            note: note1,
          });
        }
        if (holidayCalc.ot3Hours > 0) {
          payload.push({
            date: selectedDate,
            startTime: holidayCalc.splitTime,
            endTime: holidayCalc.end,
            overnight: calcDuration(holidayCalc.splitTime, holidayCalc.end).overnight,
            otRate: 3,
            hours: holidayCalc.ot3Hours,
            manualHours: false,
            note: note3,
          });
        }

        await onSaveSlots(payload);
        setSavedFlash(true);
        setTimeout(() => setSavedFlash(false), 1600);
        setHolidayNote('');
      } catch (err) {
        setFormError(err instanceof Error ? err.message : 'บันทึกไม่สำเร็จ กรุณาลองใหม่อีกครั้ง');
      } finally {
        setSaving(false);
      }
      return;
    }

    const invalidIndex = slots.findIndex((s) => (Number(s.hours) || 0) <= 0);
    if (invalidIndex !== -1) {
      setFormError(`กรุณาตรวจสอบช่วงที่ ${invalidIndex + 1} จำนวนชั่วโมงต้องมากกว่า 0`);
      return;
    }

    setSaving(true);
    try {
      const payload = slots.map((s) => {
        const { overnight } = calcDuration(s.startTime, s.endTime);
        return {
          date: selectedDate,
          startTime: s.startTime,
          endTime: s.endTime,
          overnight,
          otRate: s.otRate,
          hours: round2(Number(s.hours) || 0),
          manualHours: s.manualHours,
          note: s.note.trim(),
        };
      });
      await onSaveSlots(payload);
      setSavedFlash(true);
      setTimeout(() => setSavedFlash(false), 1600);
      // Prepare next slot smartly for quick multi-slot logging
      setSlots([createDraft(defaultStartTime, defaultEndTime, slots[0]?.otRate ?? defaultRate)]);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'บันทึกไม่สำเร็จ กรุณาลองใหม่อีกครั้ง');
    } finally {
      setSaving(false);
    }
  };

  const today = getTodayISO();
  const yesterday = shiftDateISO(today, -1);

  return (
    <motion.form
      key={highlightKey}
      initial={highlightKey > 0 ? { scale: 0.985, boxShadow: '0 0 0 4px rgba(37,99,235,0.28)' } : false}
      animate={{ scale: 1, boxShadow: '0 10px 30px -12px rgba(15,23,42,0.12)' }}
      transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
      onSubmit={handleSubmit}
      className="relative overflow-hidden rounded-3xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-[#111a2d] sm:p-6"
    >
      {/* Header */}
      <div className="mb-5 flex items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900 dark:text-white">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm shadow-blue-600/30">
              <Plus className="h-4 w-4 stroke-[2.6]" />
            </span>
            บันทึกโอที
          </h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            บันทึกได้หลายช่วงเวลาในวันเดียว · เวลา 24 ชั่วโมง
          </p>
        </div>
        {slots.length > 1 && (
          <button
            type="button"
            onClick={resetForm}
            className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-slate-500 transition hover:bg-slate-100 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-800"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            รีเซ็ต
          </button>
        )}
      </div>

      {/* Date Selector */}
      <div className="mb-5">
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <label
            htmlFor="ot-date-input"
            className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300"
          >
            <Calendar className="h-3.5 w-3.5 text-blue-600 dark:text-sky-400" />
            เลือกวันที่
          </label>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onDateChange(yesterday)}
              className={`rounded-lg px-2 py-0.5 text-[11px] font-semibold transition active:scale-95 ${
                selectedDate === yesterday
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
              }`}
            >
              เมื่อวาน
            </button>
            <button
              type="button"
              onClick={() => onDateChange(today)}
              className={`rounded-lg px-2 py-0.5 text-[11px] font-semibold transition active:scale-95 ${
                selectedDate === today
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
              }`}
            >
              วันนี้
            </button>
          </div>
        </div>
        <div className="relative">
          <input
            id="ot-date-input"
            type="date"
            value={selectedDate}
            onChange={(e) => e.target.value && onDateChange(e.target.value)}
            required
            className="font-num w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm font-semibold text-slate-900 outline-none transition focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-500/15 dark:border-slate-700/80 dark:bg-slate-900/70 dark:text-white dark:focus:border-sky-400 dark:focus:bg-slate-900"
          />
          <p className="mt-1.5 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>{formatDateThai(selectedDate, 'full')}</span>
            {existingEntriesForDate.length > 0 && (
              <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700 dark:bg-sky-500/15 dark:text-sky-300">
                มีแล้ว {existingEntriesForDate.length} ช่วง
              </span>
            )}
          </p>
        </div>
      </div>

      {/* Entry Mode Switcher: Normal vs Holiday */}
      <div className="mb-4 grid grid-cols-2 gap-1.5 rounded-2xl border border-slate-200 bg-slate-100/80 p-1 dark:border-slate-700/80 dark:bg-slate-900/90">
        {(
          [
            { id: 'normal' as const, label: 'วันทำงานปกติ' },
            { id: 'holiday' as const, label: 'วันหยุด (OT 1× / 3×)' },
          ] as const
        ).map((m) => {
          const active = entryMode === m.id;
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => {
                setEntryMode(m.id);
                setFormError(null);
              }}
              className={`relative z-0 flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition-colors ${
                active
                  ? 'text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="entry-mode-pill"
                  transition={{ type: 'spring', stiffness: 460, damping: 32 }}
                  className={`absolute inset-0 -z-10 rounded-xl shadow-sm ${
                    m.id === 'holiday'
                      ? 'bg-gradient-to-r from-rose-600 to-amber-500 shadow-rose-500/30'
                      : 'bg-blue-600 shadow-blue-600/30 dark:bg-sky-500'
                  }`}
                />
              )}
              {m.id === 'holiday' && <SunMedium className="h-3.5 w-3.5" />}
              <span>{m.label}</span>
            </button>
          );
        })}
      </div>

      {/* Holiday Mode Form */}
      {entryMode === 'holiday' ? (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="space-y-3.5"
        >
          {/* Holiday Slot 1 */}
          <div className="rounded-2xl border border-rose-200/80 bg-rose-50/40 p-3.5 dark:border-rose-500/30 dark:bg-slate-900/60 sm:p-4">
            <div className="mb-2.5 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="font-num flex h-6 w-6 items-center justify-center rounded-lg bg-rose-600 text-[11px] font-bold text-white">
                  1
                </span>
                <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  ช่วงแรก (เช้า–เที่ยง)
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setHolidaySlot1({ startTime: '08:00', endTime: '12:30' });
                  setHolidaySlot2({ startTime: '12:00', endTime: '20:00' });
                  setHolidayUseSlot2(true);
                  setHolidayBreakHours(1);
                }}
                className="rounded-lg bg-white px-2 py-0.5 text-[10px] font-bold text-rose-600 ring-1 ring-rose-200 transition hover:bg-rose-50 dark:bg-slate-800 dark:text-rose-300 dark:ring-rose-500/30"
              >
                รีเซ็ต 08:00–20:00
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <TimePicker24
                id="holiday-s1-start"
                label="เวลาเริ่ม"
                value={holidaySlot1.startTime}
                onChange={(val) => setHolidaySlot1((p) => ({ ...p, startTime: val }))}
              />
              <TimePicker24
                id="holiday-s1-end"
                label="เวลาสิ้นสุด"
                value={holidaySlot1.endTime}
                onChange={(val) => setHolidaySlot1((p) => ({ ...p, endTime: val }))}
              />
            </div>
          </div>

          {/* Holiday Slot 2 */}
          {holidayUseSlot2 ? (
            <div className="rounded-2xl border border-amber-200/80 bg-amber-50/40 p-3.5 dark:border-amber-500/30 dark:bg-slate-900/60 sm:p-4">
              <div className="mb-2.5 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="font-num flex h-6 w-6 items-center justify-center rounded-lg bg-amber-500 text-[11px] font-bold text-white">
                    2
                  </span>
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    ช่วงที่สอง (บ่าย–เย็น)
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setHolidayUseSlot2(false)}
                  aria-label="ลบช่วงที่สอง"
                  className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/15 dark:hover:text-rose-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <TimePicker24
                  id="holiday-s2-start"
                  label="เวลาเริ่ม"
                  value={holidaySlot2.startTime}
                  onChange={(val) => setHolidaySlot2((p) => ({ ...p, startTime: val }))}
                />
                <TimePicker24
                  id="holiday-s2-end"
                  label="เวลาสิ้นสุด (เลือกได้อิสระ)"
                  value={holidaySlot2.endTime}
                  onChange={(val) => setHolidaySlot2((p) => ({ ...p, endTime: val }))}
                />
              </div>

              {/* Quick end-time presets (not fixed — any 24h time works including 22:00 or overnight) */}
              <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                {HOLIDAY_END_PRESETS.map((t) => {
                  const active = holidaySlot2.endTime === t;
                  return (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setHolidaySlot2((p) => ({ ...p, endTime: t }))}
                      className={`font-num rounded-lg px-2 py-1 text-[11px] font-semibold transition active:scale-95 ${
                        active
                          ? 'bg-amber-500 text-white shadow-sm shadow-amber-500/25'
                          : 'bg-white text-slate-600 ring-1 ring-amber-200/80 hover:bg-amber-50 dark:bg-slate-800 dark:text-slate-300 dark:ring-amber-500/30 dark:hover:bg-slate-700'
                      }`}
                    >
                      เลิก {t}
                    </button>
                  );
                })}
                {calcDuration(holidaySlot1.startTime, holidaySlot2.endTime).overnight && (
                  <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-bold text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300">
                    ข้ามวัน +1
                  </span>
                )}
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setHolidayUseSlot2(true)}
              className="flex w-full items-center justify-center gap-1.5 rounded-2xl border border-dashed border-amber-300 bg-amber-50/40 py-2.5 text-xs font-bold text-amber-700 transition hover:bg-amber-50 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-300"
            >
              <Plus className="h-4 w-4" />
              เพิ่มช่วงที่สอง (เช่น 12:00–20:00)
            </button>
          )}

          {/* Lunch break deduction */}
          <div className="rounded-2xl border border-slate-200/80 bg-slate-50/70 px-3.5 py-3 dark:border-slate-700/80 dark:bg-slate-900/50">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                หักเวลาพักกลางวัน
              </span>
              <span className="font-num text-xs font-bold text-slate-700 dark:text-slate-200">
                ช่วงรวม {formatHours(holidayCalc.spanHours)} ชม. − พัก {formatHours(holidayBreakHours)} ชม. ={' '}
                {formatHours(holidayCalc.netHours)} ชม.
              </span>
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {HOLIDAY_BREAK_OPTIONS.map((b) => (
                <button
                  key={b}
                  type="button"
                  onClick={() => setHolidayBreakHours(b)}
                  className={`font-num rounded-xl py-1.5 text-xs font-bold transition active:scale-95 ${
                    holidayBreakHours === b
                      ? 'bg-slate-900 text-white dark:bg-sky-500'
                      : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700 dark:hover:bg-slate-700'
                  }`}
                >
                  {b === 0 ? 'ไม่หัก' : `${b} ชม.`}
                </button>
              ))}
            </div>
          </div>

          {/* Automatic OT 1x / OT 3x Split Preview */}
          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-2xl border border-sky-200 bg-sky-50 p-3 dark:border-sky-500/30 dark:bg-sky-950/40">
              <div className="flex items-center justify-between">
                <span className="rounded-full bg-sky-600 px-2 py-0.5 text-[10px] font-bold text-white">
                  OT 1×
                </span>
                <span className="font-num text-[10px] font-semibold text-sky-700 dark:text-sky-300">
                  {holidayCalc.start}–{holidayCalc.ot3Hours > 0 ? holidayCalc.splitTime : holidayCalc.end}
                </span>
              </div>
              <div className="mt-2 flex items-baseline gap-1">
                <span className="font-num text-2xl font-extrabold text-sky-700 dark:text-sky-300">
                  {formatHours(holidayCalc.ot1Hours)}
                </span>
                <span className="text-xs font-semibold text-sky-600/80 dark:text-sky-400/80">
                  ชม.
                </span>
              </div>
              <div className="text-[10px] text-sky-700/80 dark:text-sky-300/80">
                8 ชม.แรกของวันหยุด
              </div>
            </div>

            <div className="rounded-2xl border border-rose-200 bg-rose-50 p-3 dark:border-rose-500/30 dark:bg-rose-950/40">
              <div className="flex items-center justify-between">
                <span className="rounded-full bg-rose-600 px-2 py-0.5 text-[10px] font-bold text-white">
                  OT 3×
                </span>
                <span className="font-num text-[10px] font-semibold text-rose-700 dark:text-rose-300">
                  {holidayCalc.ot3Hours > 0 ? `${holidayCalc.splitTime}–${holidayCalc.end}` : '—'}
                </span>
              </div>
              <div className="mt-2 flex items-baseline gap-1">
                <span className="font-num text-2xl font-extrabold text-rose-700 dark:text-rose-300">
                  {formatHours(holidayCalc.ot3Hours)}
                </span>
                <span className="text-xs font-semibold text-rose-600/80 dark:text-rose-400/80">
                  ชม.
                </span>
              </div>
              <div className="text-[10px] text-rose-700/80 dark:text-rose-300/80">
                ส่วนที่เกิน 8 ชม.
              </div>
            </div>
          </div>

          {/* Holiday note */}
          <input
            type="text"
            value={holidayNote}
            onChange={(e) => setHolidayNote(e.target.value)}
            placeholder="หมายเหตุวันหยุด (ไม่บังคับ) เช่น วันหยุดประจำสัปดาห์..."
            maxLength={60}
            className="w-full rounded-xl border border-slate-200/80 bg-white px-3 py-2 text-xs text-slate-700 outline-none transition placeholder:text-slate-400 focus:border-blue-400 dark:border-slate-700/70 dark:bg-slate-900/60 dark:text-slate-200 dark:placeholder:text-slate-500 dark:focus:border-sky-500"
          />
        </motion.div>
      ) : (
        <>
          {/* Time Slot Cards */}
      <div className="space-y-3.5">
        <AnimatePresence initial={false}>
          {slots.map((slot, index) => {
            const durInfo = calcDuration(slot.startTime, slot.endTime);
            const incentiveHours = round2((Number(slot.hours) || 0) * slot.otRate);
            return (
              <motion.div
                key={slot.tempId}
                layout
                initial={{ opacity: 0, y: 12, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, height: 0, marginTop: 0, overflow: 'hidden', scale: 0.96 }}
                transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                className="rounded-2xl border border-slate-200/90 bg-slate-50/70 p-3.5 dark:border-slate-700/80 dark:bg-slate-900/50 sm:p-4"
              >
                {/* Slot header */}
                <div className="mb-3 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="font-num flex h-6 w-6 items-center justify-center rounded-lg bg-slate-900 text-[11px] font-bold text-white dark:bg-sky-500">
                      {index + 1}
                    </span>
                    <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                      ช่วงเวลาที่ {index + 1}
                    </span>
                    {durInfo.overnight && (
                      <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-bold text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300">
                        ข้ามวัน +1
                      </span>
                    )}
                  </div>
                  {slots.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeSlot(slot.tempId)}
                      aria-label={`ลบช่วงเวลาที่ ${index + 1}`}
                      className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 active:scale-90 dark:hover:bg-rose-500/15 dark:hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                {/* Start & End Time (24h) */}
                <div className="grid grid-cols-2 gap-2.5">
                  <TimePicker24
                    id={`start-${slot.tempId}`}
                    label="เวลาเริ่ม"
                    value={slot.startTime}
                    onChange={(val) => handleTimeChange(slot.tempId, 'startTime', val)}
                  />
                  <TimePicker24
                    id={`end-${slot.tempId}`}
                    label="เวลาสิ้นสุด"
                    value={slot.endTime}
                    onChange={(val) => handleTimeChange(slot.tempId, 'endTime', val)}
                  />
                </div>

                {/* Preset slot chips */}
                <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                  {PRESET_SLOTS.map((preset) => {
                    const active =
                      slot.startTime === preset.startTime && slot.endTime === preset.endTime;
                    return (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() =>
                          updateSlot(slot.tempId, (s) => ({
                            ...s,
                            startTime: preset.startTime,
                            endTime: preset.endTime,
                            hours: calcDuration(preset.startTime, preset.endTime).hours,
                            manualHours: false,
                          }))
                        }
                        className={`font-num rounded-lg px-2.5 py-1 text-[11px] font-bold transition active:scale-95 ${
                          active
                            ? 'bg-blue-600 text-white shadow-sm shadow-blue-600/25 dark:bg-sky-500'
                            : 'bg-blue-50 text-blue-700 ring-1 ring-blue-200/80 hover:bg-blue-100 dark:bg-sky-500/10 dark:text-sky-300 dark:ring-sky-500/30 dark:hover:bg-sky-500/20'
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>

                {/* Quick duration chips */}
                <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                  {QUICK_DURATIONS.map((chip) => {
                    const active =
                      !slot.manualHours && Math.round(durInfo.minutes) === chip.minutes;
                    return (
                      <button
                        key={chip.minutes}
                        type="button"
                        onClick={() => handleQuickDuration(slot.tempId, chip.minutes)}
                        className={`font-num rounded-lg px-2 py-1 text-[11px] font-semibold transition active:scale-95 ${
                          active
                            ? 'bg-slate-900 text-white dark:bg-sky-500'
                            : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700 dark:hover:bg-slate-700'
                        }`}
                      >
                        {chip.label}
                      </button>
                    );
                  })}
                </div>

                {/* OT Incentive Rate */}
                <div className="mt-3.5">
                  <div className="mb-1.5 flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                      OT Incentive
                    </span>
                    <span className="text-[11px] text-slate-400">
                      เลือกตัวคูณ 1 / 1.5 / 3
                    </span>
                  </div>
                  <RateSelector
                    value={slot.otRate}
                    onChange={(rate) => updateSlot(slot.tempId, (s) => ({ ...s, otRate: rate }))}
                    layoutId={`form-rate-${slot.tempId}`}
                  />
                </div>

                {/* Hours & Calculated Incentive Hours */}
                <div className="mt-3.5 grid grid-cols-2 gap-2.5">
                  <div className="rounded-xl border border-slate-200 bg-white px-3 py-2 dark:border-slate-700/80 dark:bg-slate-900/80">
                    <div className="flex items-center justify-between">
                      <label
                        htmlFor={`hours-${slot.tempId}`}
                        className="text-[11px] font-semibold text-slate-500 dark:text-slate-400"
                      >
                        จำนวนชั่วโมง
                      </label>
                      {slot.manualHours && (
                        <button
                          type="button"
                          onClick={() =>
                            updateSlot(slot.tempId, (s) => ({
                              ...s,
                              manualHours: false,
                              hours: calcDuration(s.startTime, s.endTime).hours,
                            }))
                          }
                          className="text-[10px] font-semibold text-blue-600 hover:underline dark:text-sky-400"
                        >
                          คำนวณอัตโนมัติ
                        </button>
                      )}
                    </div>
                    <div className="mt-0.5 flex items-baseline gap-1">
                      <input
                        id={`hours-${slot.tempId}`}
                        type="number"
                        step="0.25"
                        min="0"
                        max="24"
                        value={slot.hours}
                        onChange={(e) => {
                          const val = parseFloat(e.target.value);
                          updateSlot(slot.tempId, (s) => ({
                            ...s,
                            hours: Number.isNaN(val) ? 0 : Math.min(24, Math.max(0, val)),
                            manualHours: true,
                          }));
                        }}
                        className="font-num w-full min-w-0 bg-transparent text-lg font-extrabold text-slate-900 outline-none dark:text-white"
                      />
                      <span className="shrink-0 text-xs font-medium text-slate-400">ชม.</span>
                    </div>
                    <div className="text-[10px] text-slate-400">
                      {formatDurationThai(slot.hours)}
                    </div>
                  </div>

                  <div className="flex flex-col justify-between rounded-xl border border-blue-200/80 bg-gradient-to-br from-blue-50 to-sky-50 px-3 py-2 dark:border-sky-500/30 dark:from-sky-950/50 dark:to-blue-950/40">
                    <span className="text-[11px] font-semibold text-blue-700 dark:text-sky-300">
                      ชั่วโมง Incentive
                    </span>
                    <div className="mt-0.5 flex items-baseline gap-1">
                      <span className="font-num text-lg font-extrabold text-blue-700 dark:text-sky-300">
                        {formatHours(incentiveHours)}
                      </span>
                      <span className="text-xs font-semibold text-blue-600/80 dark:text-sky-400/80">
                        ชม.
                      </span>
                    </div>
                    <span className="font-num text-[10px] text-blue-600/80 dark:text-sky-400/80">
                      {formatHours(slot.hours)} × {slot.otRate}
                    </span>
                  </div>
                </div>

                {/* Optional note */}
                <input
                  type="text"
                  value={slot.note}
                  onChange={(e) =>
                    updateSlot(slot.tempId, (s) => ({ ...s, note: e.target.value }))
                  }
                  placeholder="หมายเหตุ (ไม่บังคับ) เช่น ปิดงานโปรเจกต์..."
                  maxLength={120}
                  className="mt-2.5 w-full rounded-xl border border-slate-200/80 bg-white px-3 py-2 text-xs text-slate-700 outline-none transition placeholder:text-slate-400 focus:border-blue-400 dark:border-slate-700/70 dark:bg-slate-900/60 dark:text-slate-200 dark:placeholder:text-slate-500 dark:focus:border-sky-500"
                />
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>

      {/* Add another slot button */}
      <button
        type="button"
        onClick={addAnotherSlot}
        className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-2xl border border-dashed border-blue-300 bg-blue-50/50 py-2.5 text-xs font-bold text-blue-700 transition hover:border-blue-400 hover:bg-blue-50 active:scale-[0.98] dark:border-sky-500/40 dark:bg-sky-500/10 dark:text-sky-300 dark:hover:bg-sky-500/20"
      >
        <Plus className="h-4 w-4" />
        เพิ่มช่วงเวลาอีกช่วงในวันนี้
      </button>

      {/* Smart 1-click holiday conversion suggestion when normal slots span > 8h */}
      {matchesHolidayPatternInNormal && normalHolidayPreview && (
        <button
          type="button"
          onClick={switchToHolidayWithCurrentSlots}
          className="mt-3 flex w-full items-center justify-between gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-left text-xs font-bold text-rose-700 transition hover:bg-rose-100 dark:border-rose-500/30 dark:bg-rose-950/40 dark:text-rose-200"
        >
          <span>
            ตรวจพบเวลาวันหยุด — แปลงเป็น OT 1× ({formatHours(normalHolidayPreview.ot1Hours)} ชม.) + OT 3× ({formatHours(normalHolidayPreview.ot3Hours)} ชม.)
          </span>
          <span className="shrink-0 rounded-lg bg-rose-600 px-2 py-1 text-[10px] text-white">
            คำนวณอัตโนมัติ
          </span>
        </button>
      )}

      {/* Overlap warnings */}
      <AnimatePresence>
        {overlapWarnings.length > 0 && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="mt-3 overflow-hidden"
          >
            <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-500/30 dark:bg-amber-950/40 dark:text-amber-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
              <div className="space-y-0.5">
                {overlapWarnings.map((w, idx) => (
                  <p key={idx}>{w}</p>
                ))}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
        </>
      )}

      {/* Error */}
      <AnimatePresence>
        {formError && (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:border-rose-500/30 dark:bg-rose-950/40 dark:text-rose-300"
          >
            {formError}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Live Total Summary Bar */}
      <div className="mt-4 flex items-center justify-between rounded-2xl bg-slate-900 px-4 py-3 text-white dark:bg-slate-800/90">
        <div>
          <div className="text-[11px] font-medium text-slate-300">
            {entryMode === 'holiday'
              ? `สรุปวันหยุด (OT 1× ${formatHours(holidayCalc.ot1Hours)} + OT 3× ${formatHours(holidayCalc.ot3Hours)} ชม.)`
              : `รวมที่จะบันทึก (${slots.length} ช่วง)`}
          </div>
          <div className="font-num text-sm font-bold text-white">
            {formatHours(totalActualHours)} ชม. จริง
            {hourlyWage > 0 && (
              <span className="ml-2 text-xs font-semibold text-emerald-300">
                ≈ ฿{Math.round(totalIncentiveHours * hourlyWage).toLocaleString('th-TH')}
              </span>
            )}
          </div>
        </div>
        <div className="text-right">
          <div className="flex items-center justify-end gap-1 text-[10px] font-semibold text-sky-300">
            <Sparkles className="h-3 w-3" />
            OT Incentive
          </div>
          <div className="font-num text-xl font-extrabold leading-none text-amber-300">
            {formatHours(totalIncentiveHours)}
            <span className="ml-1 text-xs font-semibold text-slate-300">ชม.</span>
          </div>
        </div>
      </div>

      {/* Save Button */}
      <motion.button
        type="submit"
        disabled={saving}
        whileTap={{ scale: 0.98 }}
        className={`mt-3 flex w-full items-center justify-center gap-2 rounded-2xl py-3.5 text-sm font-bold text-white shadow-lg transition disabled:opacity-60 ${
          savedFlash
            ? 'bg-emerald-600 shadow-emerald-600/30'
            : entryMode === 'holiday'
            ? 'bg-gradient-to-r from-rose-600 to-amber-500 shadow-rose-600/30 hover:from-rose-700 hover:to-amber-600'
            : 'bg-gradient-to-r from-blue-600 to-sky-500 shadow-blue-600/30 hover:from-blue-700 hover:to-sky-600'
        }`}
      >
        {savedFlash ? (
          <>
            <Check className="h-4.5 w-4.5 stroke-[2.8]" />
            บันทึกเรียบร้อยแล้ว!
          </>
        ) : saving ? (
          <>
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
            กำลังบันทึก...
          </>
        ) : (
          <>
            <Check className="h-4.5 w-4.5 stroke-[2.5]" />
            {entryMode === 'holiday'
              ? `บันทึกวันหยุด (OT 1× ${formatHours(holidayCalc.ot1Hours)} ชม.${holidayCalc.ot3Hours > 0 ? ` + OT 3× ${formatHours(holidayCalc.ot3Hours)} ชม.` : ''})`
              : slots.length > 1
              ? `บันทึกทั้งหมด ${slots.length} ช่วงเวลา`
              : 'บันทึกโอที'}
          </>
        )}
      </motion.button>
    </motion.form>
  );
}
