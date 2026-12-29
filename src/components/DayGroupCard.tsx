import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  Check,
  Edit3,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { RATE_META, type OTEntry, type OTRate } from '../types/ot';
import {
  calcDuration,
  findOverlappingIds,
  formatDateThai,
  formatHours,
  getRelativeDateLabel,
  getTimelineSegments,
  isWeekendISO,
  round2,
} from '../utils/time';
import { TimePicker24 } from './TimePicker24';
import { RateSelector } from './RateSelector';

interface DayGroupCardProps {
  date: string;
  entries: OTEntry[];
  hourlyWage: number;
  showOwnerBadge?: boolean;
  onAddForDate: (date: string) => void;
  onUpdateEntry: (
    id: string,
    patch: Omit<OTEntry, 'id' | 'incentiveHours' | 'createdAt' | 'updatedAt'>
  ) => Promise<void>;
  onDeleteEntry: (entry: OTEntry) => Promise<void>;
}

interface InlineEditState {
  date: string;
  startTime: string;
  endTime: string;
  otRate: OTRate;
  hours: number;
  manualHours: boolean;
  note: string;
}

export function DayGroupCard({
  date,
  entries,
  hourlyWage,
  showOwnerBadge = false,
  onAddForDate,
  onUpdateEntry,
  onDeleteEntry,
}: DayGroupCardProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<InlineEditState | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [editError, setEditError] = useState<string | null>(null);

  const sorted = [...entries].sort((a, b) => a.startTime.localeCompare(b.startTime));
  const overlappingIds = findOverlappingIds(sorted);

  const dayHours = round2(sorted.reduce((sum, e) => sum + e.hours, 0));
  const dayIncentive = round2(sorted.reduce((sum, e) => sum + e.incentiveHours, 0));
  const relative = getRelativeDateLabel(date);
  const weekend = isWeekendISO(date);

  const startEdit = (entry: OTEntry) => {
    setEditError(null);
    setEditingId(entry.id);
    setDraft({
      date: entry.date,
      startTime: entry.startTime,
      endTime: entry.endTime,
      otRate: entry.otRate,
      hours: entry.hours,
      manualHours: Boolean(entry.manualHours),
      note: entry.note ?? '',
    });
  };

  const cancelEdit = () => {
    setEditingId(null);
    setDraft(null);
    setEditError(null);
  };

  const saveEdit = async (id: string) => {
    if (!draft) return;
    if ((Number(draft.hours) || 0) <= 0) {
      setEditError('จำนวนชั่วโมงต้องมากกว่า 0');
      return;
    }
    setSavingId(id);
    setEditError(null);
    try {
      const { overnight } = calcDuration(draft.startTime, draft.endTime);
      await onUpdateEntry(id, {
        date: draft.date,
        startTime: draft.startTime,
        endTime: draft.endTime,
        overnight,
        otRate: draft.otRate,
        hours: round2(Number(draft.hours) || 0),
        manualHours: draft.manualHours,
        note: draft.note.trim(),
      });
      setEditingId(null);
      setDraft(null);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'แก้ไขไม่สำเร็จ');
    } finally {
      setSavingId(null);
    }
  };

  return (
    <motion.article
      layout
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.96, y: -8 }}
      transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
      className="overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-sm shadow-slate-900/[0.03] transition hover:border-slate-300/90 dark:border-slate-800 dark:bg-[#111a2d] dark:hover:border-slate-700"
    >
      {/* Day Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-4 py-3.5 dark:border-slate-800/80 dark:bg-slate-900/40 sm:px-5">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white sm:text-base">
            {formatDateThai(date, 'medium')}
          </h3>
          {relative && (
            <span className="rounded-full bg-blue-600 px-2 py-0.5 text-[10px] font-bold text-white">
              {relative}
            </span>
          )}
          {weekend && (
            <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-700 dark:bg-rose-500/20 dark:text-rose-300">
              วันหยุดสุดสัปดาห์
            </span>
          )}
          <span className="rounded-full bg-slate-200/70 px-2 py-0.5 text-[11px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
            {sorted.length} ช่วง
          </span>
        </div>

        <div className="flex items-center gap-2">
          <div className="text-right leading-tight">
            <div className="font-num text-xs font-extrabold text-slate-900 dark:text-white">
              {formatHours(dayHours)} ชม.
              <span className="ml-1.5 font-semibold text-blue-600 dark:text-sky-400">
                (OT {formatHours(dayIncentive)})
              </span>
            </div>
            {hourlyWage > 0 && (
              <div className="font-num text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                ≈ ฿{Math.round(dayIncentive * hourlyWage).toLocaleString('th-TH')}
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => onAddForDate(date)}
            title="เพิ่มช่วงเวลาในวันนี้"
            className="flex h-8 items-center gap-1 rounded-xl bg-blue-50 px-2.5 text-xs font-bold text-blue-700 transition hover:bg-blue-100 active:scale-95 dark:bg-sky-500/15 dark:text-sky-300 dark:hover:bg-sky-500/25"
          >
            <Plus className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">เพิ่มช่วง</span>
          </button>
        </div>
      </div>

      {/* 24-hour visual mini-timeline bar */}
      <div className="px-4 pt-3 sm:px-5">
        <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800/90">
          {/* Quarter-day ticks */}
          {[25, 50, 75].map((pct) => (
            <span
              key={pct}
              style={{ left: `${pct}%` }}
              className="absolute bottom-0 top-0 w-px bg-white/80 dark:bg-slate-900/80"
            />
          ))}
          {sorted.map((entry) => {
            const meta = RATE_META[entry.otRate];
            return getTimelineSegments(entry.startTime, entry.endTime).map((seg, i) => (
              <motion.span
                key={`${entry.id}-${i}`}
                initial={{ scaleX: 0 }}
                animate={{ scaleX: 1 }}
                transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                style={{
                  left: `${seg.leftPct}%`,
                  width: `${seg.widthPct}%`,
                  transformOrigin: 'left',
                }}
                title={`${entry.startTime}–${entry.endTime} (${entry.otRate}×)`}
                className={`absolute bottom-0 top-0 rounded-full opacity-90 ${meta.barColor}`}
              />
            ));
          })}
        </div>
        <div className="font-num mt-1 flex justify-between text-[10px] font-medium text-slate-400">
          <span>00:00</span>
          <span>06:00</span>
          <span>12:00</span>
          <span>18:00</span>
          <span>24:00</span>
        </div>
      </div>

      {/* Entries list */}
      <div className="divide-y divide-slate-100 p-2 dark:divide-slate-800/70 sm:p-2.5">
        <AnimatePresence initial={false}>
          {sorted.map((entry) => {
            const meta = RATE_META[entry.otRate];
            const isEditing = editingId === entry.id && draft !== null;
            const isOverlap = overlappingIds.has(entry.id);

            return (
              <motion.div
                key={entry.id}
                layout
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, height: 0, overflow: 'hidden' }}
                transition={{ duration: 0.22 }}
                className="py-1"
              >
                {!isEditing ? (
                  <div
                    onClick={() => startEdit(entry)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        startEdit(entry);
                      }
                    }}
                    className={`group flex cursor-pointer items-center gap-3 rounded-2xl px-3 py-2.5 transition ${
                      isOverlap
                        ? 'bg-amber-50/70 hover:bg-amber-50 dark:bg-amber-950/25 dark:hover:bg-amber-950/40'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    {/* Color accent dot */}
                    <div className="flex shrink-0 flex-col items-center">
                      <span className={`h-3 w-3 rounded-full ring-4 ${meta.dotColor} ${meta.ringColor}`} />
                    </div>

                    {/* Time range & note */}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="font-num text-sm font-extrabold tracking-wide text-slate-900 dark:text-white sm:text-base">
                          {entry.startTime} – {entry.endTime}
                        </span>
                        {entry.overnight && (
                          <span className="rounded bg-indigo-100 px-1.5 py-0.5 text-[10px] font-bold text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300">
                            +1 วัน
                          </span>
                        )}
                        <span
                          className={`font-num inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-bold ${meta.badgeClass}`}
                        >
                          OT {entry.otRate}×
                        </span>
                        {showOwnerBadge && (entry.employeeName || entry.employeePhone) && (
                          <span className="inline-flex items-center rounded-full bg-violet-100 px-2 py-0.5 text-[10px] font-bold text-violet-700 dark:bg-violet-500/20 dark:text-violet-300">
                            {entry.employeeName ?? entry.employeePhone}
                          </span>
                        )}
                        {isOverlap && (
                          <span
                            title="เวลานี้ซ้อนทับกับช่วงอื่นในวันเดียวกัน"
                            className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-500/20 dark:text-amber-300"
                          >
                            <AlertTriangle className="h-3 w-3" />
                            เวลาซ้อน
                          </span>
                        )}
                      </div>
                      {entry.note && (
                        <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                          {entry.note}
                        </p>
                      )}
                    </div>

                    {/* Hours readout */}
                    <div className="shrink-0 text-right">
                      <div className="font-num text-sm font-extrabold text-slate-900 dark:text-white">
                        {formatHours(entry.hours)}
                        <span className="ml-0.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                          ชม.
                        </span>
                      </div>
                      <div className={`font-num text-[11px] font-bold ${meta.textAccent}`}>
                        = {formatHours(entry.incentiveHours)} OT
                      </div>
                    </div>

                    {/* Actions */}
                    <div
                      className="flex shrink-0 items-center gap-1"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => startEdit(entry)}
                        aria-label="แก้ไขรายการ"
                        title="แก้ไข"
                        className="flex h-8 w-8 items-center justify-center rounded-xl text-slate-400 transition hover:bg-blue-50 hover:text-blue-600 active:scale-90 dark:hover:bg-sky-500/15 dark:hover:text-sky-400"
                      >
                        <Edit3 className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteEntry(entry)}
                        aria-label="ลบรายการ"
                        title="ลบ"
                        className="flex h-8 w-8 items-center justify-center rounded-xl text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 active:scale-90 dark:hover:bg-rose-500/15 dark:hover:text-rose-400"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ) : (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.98 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.98 }}
                    className="rounded-2xl border border-blue-200 bg-blue-50/40 p-3.5 dark:border-sky-500/30 dark:bg-slate-800/70"
                  >
                    <div className="mb-3 flex items-center justify-between">
                      <span className="flex items-center gap-1.5 text-xs font-bold text-blue-700 dark:text-sky-300">
                        <Edit3 className="h-3.5 w-3.5" />
                        แก้ไขช่วงเวลาโดยตรง
                      </span>
                      <button
                        type="button"
                        onClick={cancelEdit}
                        className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-500 hover:bg-white dark:text-slate-400 dark:hover:bg-slate-700"
                        aria-label="ยกเลิกการแก้ไข"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                      <div>
                        <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                          วันที่
                        </label>
                        <input
                          type="date"
                          value={draft.date}
                          onChange={(e) =>
                            e.target.value && setDraft({ ...draft, date: e.target.value })
                          }
                          className="font-num w-full rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-sm font-semibold text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                        />
                      </div>
                      <TimePicker24
                        compact
                        label="เริ่ม"
                        value={draft.startTime}
                        onChange={(val) => {
                          setDraft((prev) => {
                            if (!prev) return prev;
                            return {
                              ...prev,
                              startTime: val,
                              hours: prev.manualHours
                                ? prev.hours
                                : calcDuration(val, prev.endTime).hours,
                            };
                          });
                        }}
                      />
                      <TimePicker24
                        compact
                        label="สิ้นสุด"
                        value={draft.endTime}
                        onChange={(val) => {
                          setDraft((prev) => {
                            if (!prev) return prev;
                            return {
                              ...prev,
                              endTime: val,
                              hours: prev.manualHours
                                ? prev.hours
                                : calcDuration(prev.startTime, val).hours,
                            };
                          });
                        }}
                      />
                    </div>

                    <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <div>
                        <span className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                          OT Incentive
                        </span>
                        <RateSelector
                          compact
                          value={draft.otRate}
                          onChange={(rate) => setDraft({ ...draft, otRate: rate })}
                          layoutId={`inline-rate-${entry.id}`}
                        />
                      </div>
                      <div>
                        <div className="mb-1 flex items-center justify-between">
                          <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                            จำนวนชั่วโมง
                          </span>
                          {draft.manualHours && (
                            <button
                              type="button"
                              onClick={() =>
                                setDraft({
                                  ...draft,
                                  manualHours: false,
                                  hours: calcDuration(draft.startTime, draft.endTime).hours,
                                })
                              }
                              className="text-[10px] font-semibold text-blue-600 hover:underline dark:text-sky-400"
                            >
                              รีเซ็ตอัตโนมัติ
                            </button>
                          )}
                        </div>
                        <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-1.5 dark:border-slate-700 dark:bg-slate-900">
                          <input
                            type="number"
                            step="0.25"
                            min="0"
                            max="24"
                            value={draft.hours}
                            onChange={(e) => {
                              const val = parseFloat(e.target.value);
                              setDraft({
                                ...draft,
                                hours: Number.isNaN(val) ? 0 : Math.min(24, Math.max(0, val)),
                                manualHours: true,
                              });
                            }}
                            className="font-num w-full min-w-0 bg-transparent text-sm font-extrabold text-slate-900 outline-none dark:text-white"
                          />
                          <span className="font-num shrink-0 whitespace-nowrap text-xs font-bold text-blue-600 dark:text-sky-400">
                            → {formatHours(draft.hours * draft.otRate)} OT
                          </span>
                        </div>
                      </div>
                    </div>

                    <input
                      type="text"
                      value={draft.note}
                      onChange={(e) => setDraft({ ...draft, note: e.target.value })}
                      placeholder="หมายเหตุ..."
                      maxLength={120}
                      className="mt-2.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                    />

                    {editError && (
                      <p className="mt-2 text-xs font-semibold text-rose-600 dark:text-rose-400">
                        {editError}
                      </p>
                    )}

                    <div className="mt-3 flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={cancelEdit}
                        className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-600 transition hover:bg-slate-100 active:scale-95 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                      >
                        ยกเลิก
                      </button>
                      <button
                        type="button"
                        disabled={savingId === entry.id}
                        onClick={() => saveEdit(entry.id)}
                        className="flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white shadow-sm shadow-blue-600/30 transition hover:bg-blue-700 active:scale-95 disabled:opacity-60"
                      >
                        <Check className="h-3.5 w-3.5 stroke-[2.6]" />
                        {savingId === entry.id ? 'กำลังบันทึก...' : 'บันทึกการแก้ไข'}
                      </button>
                    </div>
                  </motion.div>
                )}
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </motion.article>
  );
}
