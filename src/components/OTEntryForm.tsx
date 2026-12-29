import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  Calendar,
  Check,
  Plus,
  RotateCcw,
  Sparkles,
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
  round2,
  shiftDateISO,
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
  const [slots, setSlots] = useState<OTSlotDraft[]>(() => [
    createDraft(defaultStartTime, defaultEndTime, defaultRate),
  ]);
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

  const totalActualHours = round2(slots.reduce((acc, s) => acc + (Number(s.hours) || 0), 0));
  const totalIncentiveHours = round2(
    slots.reduce((acc, s) => acc + (Number(s.hours) || 0) * s.otRate, 0)
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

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
            รวมที่จะบันทึก ({slots.length} ช่วง)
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
            {slots.length > 1 ? `บันทึกทั้งหมด ${slots.length} ช่วงเวลา` : 'บันทึกโอที'}
          </>
        )}
      </motion.button>
    </motion.form>
  );
}
