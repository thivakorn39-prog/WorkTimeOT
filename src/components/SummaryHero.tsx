import { motion } from 'framer-motion';
import { CalendarDays, ChevronLeft, ChevronRight, Clock3, Flame, Wallet } from 'lucide-react';
import { OT_RATES, RATE_META, type OTEntry, type OTRate } from '../types/ot';
import { formatHours, formatMonthThai, formatTHB, getCurrentMonthISO, round2 } from '../utils/time';
import { AnimatedNumber } from './AnimatedNumber';

interface SummaryHeroProps {
  monthISO: string;
  entries: OTEntry[];
  hourlyWage: number;
  onPrevMonth: () => void;
  onNextMonth: () => void;
  onResetCurrentMonth: () => void;
}

export function SummaryHero({
  monthISO,
  entries,
  hourlyWage,
  onPrevMonth,
  onNextMonth,
  onResetCurrentMonth,
}: SummaryHeroProps) {
  const isCurrentMonth = monthISO === getCurrentMonthISO();

  const totalHours = round2(entries.reduce((sum, e) => sum + e.hours, 0));
  const totalIncentive = round2(entries.reduce((sum, e) => sum + e.incentiveHours, 0));
  const uniqueDays = new Set(entries.map((e) => e.date)).size;
  const estPay = Math.round(totalIncentive * hourlyWage);

  const hoursByRate: Record<OTRate, number> = { 1: 0, 1.5: 0, 3: 0 };
  for (const e of entries) {
    hoursByRate[e.otRate] = round2(hoursByRate[e.otRate] + e.hours);
  }

  return (
    <motion.section
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
      className="hero-mesh relative overflow-hidden rounded-[28px] p-5 text-white shadow-xl shadow-blue-950/15 sm:p-6"
    >
      {/* Subtle animated ambient orb */}
      <motion.div
        aria-hidden
        animate={{ x: [0, 18, 0], y: [0, -10, 0] }}
        transition={{ duration: 10, repeat: Infinity, ease: 'easeInOut' }}
        className="pointer-events-none absolute -right-12 -top-12 h-48 w-48 rounded-full bg-sky-300/20 blur-3xl"
      />

      {/* Month switcher */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onPrevMonth}
            aria-label="เดือนก่อนหน้า"
            className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15 text-white backdrop-blur-sm transition hover:bg-white/25 active:scale-90"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <div className="min-w-[140px] text-center sm:min-w-[180px]">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-sky-200">
              สรุปโอทีประจำเดือน
            </div>
            <h2 className="text-base font-extrabold sm:text-lg">{formatMonthThai(monthISO)}</h2>
          </div>
          <button
            type="button"
            onClick={onNextMonth}
            aria-label="เดือนถัดไป"
            className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15 text-white backdrop-blur-sm transition hover:bg-white/25 active:scale-90"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        </div>

        {!isCurrentMonth && (
          <button
            type="button"
            onClick={onResetCurrentMonth}
            className="rounded-xl bg-white/20 px-3 py-1.5 text-xs font-bold text-white backdrop-blur-sm transition hover:bg-white/30 active:scale-95"
          >
            กลับเดือนนี้
          </button>
        )}
      </div>

      {/* KPI cards */}
      <div
        className={`relative z-10 mt-5 grid gap-3 ${
          hourlyWage > 0 ? 'grid-cols-2 lg:grid-cols-4' : 'grid-cols-2 sm:grid-cols-3'
        }`}
      >
        <div className="rounded-2xl border border-white/15 bg-white/10 p-3.5 backdrop-blur-md">
          <div className="flex items-center gap-1.5 text-xs font-medium text-sky-100">
            <Clock3 className="h-3.5 w-3.5 text-sky-300" />
            ชั่วโมงทำจริง
          </div>
          <div className="mt-1.5 flex items-baseline gap-1.5">
            <AnimatedNumber
              value={totalHours}
              className="text-2xl font-extrabold tracking-tight sm:text-3xl"
            />
            <span className="text-xs font-semibold text-sky-100/80">ชม.</span>
          </div>
        </div>

        <div className="rounded-2xl border border-amber-300/30 bg-amber-400/15 p-3.5 backdrop-blur-md">
          <div className="flex items-center gap-1.5 text-xs font-medium text-amber-100">
            <Flame className="h-3.5 w-3.5 text-amber-300" />
            OT Incentive รวม
          </div>
          <div className="mt-1.5 flex items-baseline gap-1.5">
            <AnimatedNumber
              value={totalIncentive}
              className="text-2xl font-extrabold tracking-tight text-amber-200 sm:text-3xl"
            />
            <span className="text-xs font-semibold text-amber-100/80">ชม.</span>
          </div>
        </div>

        <div
          className={`rounded-2xl border border-white/15 bg-white/10 p-3.5 backdrop-blur-md ${
            hourlyWage > 0 ? '' : 'col-span-2 sm:col-span-1'
          }`}
        >
          <div className="flex items-center gap-1.5 text-xs font-medium text-sky-100">
            <CalendarDays className="h-3.5 w-3.5 text-emerald-300" />
            วัน / ช่วงเวลา
          </div>
          <div className="mt-1.5 flex items-baseline gap-1.5">
            <AnimatedNumber
              value={uniqueDays}
              decimals={0}
              className="text-2xl font-extrabold tracking-tight sm:text-3xl"
            />
            <span className="text-xs font-semibold text-sky-100/80">
              วัน ({entries.length} ช่วง)
            </span>
          </div>
        </div>

        {hourlyWage > 0 && (
          <div className="rounded-2xl border border-emerald-300/30 bg-emerald-400/15 p-3.5 backdrop-blur-md">
            <div className="flex items-center gap-1.5 text-xs font-medium text-emerald-100">
              <Wallet className="h-3.5 w-3.5 text-emerald-300" />
              ประมาณการค่า OT
            </div>
            <div className="mt-1.5 flex items-baseline gap-1">
              <span className="text-sm font-bold text-emerald-200">฿</span>
              <span className="font-num text-2xl font-extrabold tracking-tight text-emerald-200 sm:text-3xl">
                {formatTHB(estPay)}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Rate breakdown bar */}
      <div className="relative z-10 mt-4">
        <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            {OT_RATES.map((rate) => (
              <span key={rate} className="flex items-center gap-1.5 text-white/90">
                <span className={`h-2 w-2 rounded-full ${RATE_META[rate].barColor}`} />
                <span>OT {rate}×:</span>
                <span className="font-num font-bold">{formatHours(hoursByRate[rate])} ชม.</span>
              </span>
            ))}
          </div>
        </div>
        <div className="flex h-2 w-full overflow-hidden rounded-full bg-white/15">
          {totalHours > 0 ? (
            OT_RATES.map((rate) => {
              const pct = (hoursByRate[rate] / totalHours) * 100;
              if (pct <= 0) return null;
              return (
                <motion.div
                  key={rate}
                  initial={{ width: 0 }}
                  animate={{ width: `${pct}%` }}
                  transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
                  className={RATE_META[rate].barColor}
                />
              );
            })
          ) : (
            <div className="h-full w-0" />
          )}
        </div>
      </div>
    </motion.section>
  );
}
