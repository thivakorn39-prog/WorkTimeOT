import { useState } from 'react';
import { motion } from 'framer-motion';
import { Check, Clock3, LayoutGrid, SunMedium, Zap } from 'lucide-react';
import type { OTEntry } from '../types/ot';
import { formatHours, getTodayISO, round2 } from '../utils/time';

export type QuickWidgetAction = 'slot1' | 'slot2' | 'holiday';

interface QuickWidgetCardProps {
  todayEntries: OTEntry[];
  onQuickLog: (action: QuickWidgetAction) => Promise<void>;
  onOpenGuide: () => void;
}

export function QuickWidgetCard({
  todayEntries,
  onQuickLog,
  onOpenGuide,
}: QuickWidgetCardProps) {
  const [busyAction, setBusyAction] = useState<QuickWidgetAction | null>(null);
  const [doneAction, setDoneAction] = useState<QuickWidgetAction | null>(null);

  const todayISO = getTodayISO();
  const todayHours = round2(todayEntries.reduce((sum, e) => sum + e.hours, 0));

  const hasSlot1 = todayEntries.some(
    (e) => e.startTime === '12:00' && e.endTime === '12:30'
  );
  const hasSlot2 = todayEntries.some(
    (e) => e.startTime === '17:30' && e.endTime === '20:00'
  );
  const hasHoliday =
    todayEntries.some((e) => e.otRate === 1 && e.hours >= 8) &&
    todayEntries.some((e) => e.otRate === 3 && e.hours > 0);

  const handleTap = async (action: QuickWidgetAction) => {
    if (busyAction) return;
    setBusyAction(action);
    try {
      await onQuickLog(action);
      setDoneAction(action);
      window.setTimeout(() => setDoneAction((prev) => (prev === action ? null : prev)), 1500);
    } finally {
      setBusyAction(null);
    }
  };

  const buttons: Array<{
    id: QuickWidgetAction;
    title: string;
    time: string;
    meta: string;
    logged: boolean;
    activeClass: string;
    iconBg: string;
    isHoliday?: boolean;
  }> = [
    {
      id: 'slot1',
      title: 'ช่วงแรก',
      time: '12:00–12:30',
      meta: '0.5 ชม. · 1.5×',
      logged: hasSlot1,
      activeClass:
        'border-sky-200 bg-gradient-to-br from-sky-50 to-blue-50 hover:border-sky-300 dark:border-sky-500/30 dark:from-sky-950/50 dark:to-blue-950/40 dark:hover:border-sky-400/60',
      iconBg: 'bg-sky-600 text-white shadow-sky-600/30',
    },
    {
      id: 'slot2',
      title: 'ช่วงที่ 2',
      time: '17:30–20:00',
      meta: '2.5 ชม. · 1.5×',
      logged: hasSlot2,
      activeClass:
        'border-amber-200 bg-gradient-to-br from-amber-50 to-orange-50 hover:border-amber-300 dark:border-amber-500/30 dark:from-amber-950/40 dark:to-orange-950/30 dark:hover:border-amber-400/60',
      iconBg: 'bg-amber-500 text-white shadow-amber-500/30',
    },
    {
      id: 'holiday',
      title: 'OT วันหยุด',
      time: '08:00–20:00',
      meta: '2 ช่วง: 1× 8 ชม. + 3× 3 ชม.',
      logged: hasHoliday,
      activeClass:
        'border-rose-200 bg-gradient-to-br from-rose-50 to-amber-50 hover:border-rose-300 dark:border-rose-500/30 dark:from-rose-950/45 dark:to-amber-950/30 dark:hover:border-rose-400/60',
      iconBg: 'bg-gradient-to-br from-rose-600 to-amber-500 text-white shadow-rose-500/30',
      isHoliday: true,
    },
  ];

  return (
    <motion.section
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
      className="rounded-3xl border border-slate-200/80 bg-white/95 p-4 shadow-sm shadow-slate-900/[0.04] backdrop-blur-md dark:border-slate-800 dark:bg-[#111a2d] sm:p-5"
      aria-label="วิดเจ็ตบันทึกด่วนวันนี้"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm shadow-blue-600/25">
            <Zap className="h-3.5 w-3.5 fill-current" />
          </span>
          <div>
            <h3 className="text-xs font-extrabold text-slate-900 dark:text-white sm:text-sm">
              วิดเจ็ตบันทึกด่วน (แตะเดียว)
            </h3>
            <p className="font-num text-[10px] font-medium text-slate-500 dark:text-slate-400">
              วันนี้ ({todayISO}) · บันทึกแล้ว {formatHours(todayHours)} ชม.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenGuide}
          className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-bold text-slate-700 transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 active:scale-95 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:border-sky-500/40 dark:hover:text-sky-300"
        >
          <LayoutGrid className="h-3.5 w-3.5" />
          วางบนหน้าจอ
        </button>
      </div>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        {buttons.map((btn) => {
          const isBusy = busyAction === btn.id;
          const isDone = doneAction === btn.id;
          return (
            <motion.button
              key={btn.id}
              type="button"
              whileTap={{ scale: 0.96 }}
              disabled={busyAction !== null}
              onClick={() => handleTap(btn.id)}
              className={`relative flex items-center gap-3 rounded-2xl border p-3 text-left transition disabled:opacity-65 ${btn.activeClass}`}
            >
              <span
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl shadow-md transition ${
                  isDone ? 'bg-emerald-600 text-white shadow-emerald-600/30' : btn.iconBg
                }`}
              >
                {isBusy ? (
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                ) : isDone ? (
                  <Check className="h-5 w-5 stroke-[2.8]" />
                ) : btn.isHoliday ? (
                  <SunMedium className="h-5 w-5" />
                ) : (
                  <Clock3 className="h-5 w-5" />
                )}
              </span>

              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-1">
                  <span className="truncate text-xs font-extrabold text-slate-900 dark:text-white">
                    {btn.title}
                  </span>
                  {btn.logged && (
                    <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-emerald-100 px-1.5 py-0.5 text-[9px] font-bold text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
                      <Check className="h-2.5 w-2.5 stroke-[3]" />
                      ลงแล้ว
                    </span>
                  )}
                </div>
                <div className="font-num text-sm font-extrabold leading-tight text-slate-900 dark:text-white">
                  {btn.time}
                </div>
                <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                  {isDone ? 'บันทึกสำเร็จแล้ว!' : btn.meta}
                </div>
              </div>
            </motion.button>
          );
        })}
      </div>
    </motion.section>
  );
}
