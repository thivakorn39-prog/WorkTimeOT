import { motion } from 'framer-motion';
import { RATE_META, type OTEntry, type OTRate } from '../types/ot';
import { buildCalendarDays, formatHours, getTodayISO, round2 } from '../utils/time';

interface MonthlyCalendarProps {
  monthISO: string;
  entries: OTEntry[];
  selectedDate: string;
  onSelectDate: (date: string) => void;
}

const WEEKDAYS = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'];

export function MonthlyCalendar({
  monthISO,
  entries,
  selectedDate,
  onSelectDate,
}: MonthlyCalendarProps) {
  const days = buildCalendarDays(monthISO);
  const today = getTodayISO();

  // Map date -> entries
  const byDate = new Map<string, OTEntry[]>();
  for (const e of entries) {
    const arr = byDate.get(e.date) ?? [];
    arr.push(e);
    byDate.set(e.date, arr);
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
      className="overflow-hidden rounded-3xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-[#111a2d] sm:p-5"
    >
      {/* Weekday Header */}
      <div className="mb-2 grid grid-cols-7 gap-1 text-center">
        {WEEKDAYS.map((dayLabel, idx) => (
          <div
            key={dayLabel}
            className={`py-1.5 text-xs font-bold ${
              idx === 0
                ? 'text-rose-500'
                : idx === 6
                ? 'text-indigo-500 dark:text-indigo-400'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            {dayLabel}
          </div>
        ))}
      </div>

      {/* Days Grid */}
      <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
        {days.map((cell) => {
          const dayEntries = byDate.get(cell.date) ?? [];
          const totalHours = round2(dayEntries.reduce((s, e) => s + e.hours, 0));
          const uniqueRates = Array.from(new Set(dayEntries.map((e) => e.otRate))).sort() as OTRate[];
          const isToday = cell.date === today;
          const isSelected = cell.date === selectedDate;
          const hasOT = dayEntries.length > 0;

          return (
            <motion.button
              key={cell.date}
              type="button"
              whileTap={{ scale: 0.94 }}
              onClick={() => onSelectDate(cell.date)}
              className={`relative flex min-h-[58px] flex-col items-center justify-between rounded-2xl border p-1.5 text-left transition sm:min-h-[78px] sm:p-2 ${
                isSelected
                  ? 'border-blue-600 bg-blue-50/90 ring-2 ring-blue-600/20 dark:border-sky-400 dark:bg-sky-500/15 dark:ring-sky-400/20'
                  : hasOT
                  ? 'border-slate-200 bg-slate-50/80 hover:border-blue-300 dark:border-slate-700/80 dark:bg-slate-800/60 dark:hover:border-sky-500/50'
                  : 'border-transparent hover:border-slate-200 hover:bg-slate-50/60 dark:hover:border-slate-800 dark:hover:bg-slate-800/30'
              } ${!cell.inMonth ? 'opacity-35' : ''}`}
            >
              <div className="flex w-full items-center justify-between">
                <span
                  className={`font-num flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${
                    isToday
                      ? 'bg-blue-600 text-white shadow-sm shadow-blue-600/30'
                      : isSelected
                      ? 'text-blue-700 dark:text-sky-300'
                      : 'text-slate-700 dark:text-slate-200'
                  }`}
                >
                  {cell.day}
                </span>
                {dayEntries.length > 1 && (
                  <span className="font-num hidden rounded-full bg-slate-200/80 px-1.5 text-[9px] font-bold text-slate-600 dark:bg-slate-700 dark:text-slate-300 sm:inline">
                    {dayEntries.length}
                  </span>
                )}
              </div>

              {hasOT && (
                <div className="w-full space-y-1 text-center">
                  <div className="font-num text-[11px] font-extrabold leading-none text-slate-900 dark:text-white sm:text-xs">
                    {formatHours(totalHours)}
                    <span className="hidden text-[9px] font-medium text-slate-500 sm:inline"> ชม.</span>
                  </div>
                  <div className="flex items-center justify-center gap-0.5">
                    {uniqueRates.map((rate) => (
                      <span
                        key={rate}
                        className={`h-1.5 w-3 rounded-full sm:w-4 ${RATE_META[rate].barColor}`}
                        title={`OT ${rate}×`}
                      />
                    ))}
                  </div>
                </div>
              )}
            </motion.button>
          );
        })}
      </div>

      {/* Legend */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
        <div className="flex flex-wrap items-center gap-3">
          {([1, 1.5, 3] as OTRate[]).map((rate) => (
            <span key={rate} className="flex items-center gap-1.5">
              <span className={`h-2.5 w-2.5 rounded-full ${RATE_META[rate].dotColor}`} />
              <span>OT {rate}×</span>
            </span>
          ))}
        </div>
        <span>แตะวันที่เพื่อดูหรือเพิ่มช่วงเวลา</span>
      </div>
    </motion.div>
  );
}
