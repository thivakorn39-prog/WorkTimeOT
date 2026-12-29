import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Calculator,
  CalendarRange,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Download,
  Flame,
  Wallet,
} from 'lucide-react';
import { OT_RATES, RATE_META, type OTEntry, type OTRate } from '../types/ot';
import {
  exportEntriesToCSV,
  formatDateSlash,
  formatDateThai,
  formatHours,
  formatTHBExact,
  getCalendarMonthRange,
  getCurrentMonthISO,
  getPayrollCycleRange,
  getTodayISO,
  round2,
} from '../utils/time';

interface ReportViewProps {
  entries: OTEntry[];
  adminHourlyWage: number;
  employeeName?: string;
  employeePhone?: string;
}

const LOCAL_CALC_WAGE_KEY = 'worktime_ot_report_wage_v1';

function loadSavedCalcWage(fallback: number): number {
  if (fallback > 0) return fallback;
  try {
    const raw = localStorage.getItem(LOCAL_CALC_WAGE_KEY);
    if (!raw) return 0;
    const n = Number(raw);
    return Number.isFinite(n) && n >= 0 ? n : 0;
  } catch {
    return 0;
  }
}

export function ReportView({
  entries,
  adminHourlyWage,
  employeeName,
  employeePhone,
}: ReportViewProps) {
  const defaultCycle = useMemo(() => getPayrollCycleRange(getTodayISO(), 0), []);
  const [startDate, setStartDate] = useState(defaultCycle.startDate);
  const [endDate, setEndDate] = useState(defaultCycle.endDate);
  const [cycleOffset, setCycleOffset] = useState(0);

  const [wageInput, setWageInput] = useState<string>(() => {
    const w = loadSavedCalcWage(adminHourlyWage);
    return w > 0 ? String(w) : '';
  });
  const [salaryInput, setSalaryInput] = useState<string>('');
  const [wageMode, setWageMode] = useState<'hourly' | 'monthly'>('hourly');

  const hourlyWage = useMemo(() => {
    const parsed = parseFloat(wageInput);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
    return Math.max(0, adminHourlyWage);
  }, [wageInput, adminHourlyWage]);

  const applyHourlyWage = (raw: string) => {
    setWageInput(raw);
    const num = parseFloat(raw);
    if (Number.isFinite(num) && num >= 0) {
      try {
        localStorage.setItem(LOCAL_CALC_WAGE_KEY, String(num));
      } catch {
        // ignore storage errors
      }
      setSalaryInput(num > 0 ? String(Math.round(num * 30 * 8)) : '');
    } else if (!raw) {
      setSalaryInput('');
    }
  };

  const applyMonthlySalary = (raw: string) => {
    setSalaryInput(raw);
    const sal = parseFloat(raw);
    if (Number.isFinite(sal) && sal > 0) {
      const hr = round2(sal / 30 / 8);
      setWageInput(String(hr));
      try {
        localStorage.setItem(LOCAL_CALC_WAGE_KEY, String(hr));
      } catch {
        // ignore storage errors
      }
    } else if (!raw) {
      setWageInput('');
    }
  };

  const selectCycleOffset = (nextOffset: number) => {
    setCycleOffset(nextOffset);
    const range = getPayrollCycleRange(getTodayISO(), nextOffset);
    setStartDate(range.startDate);
    setEndDate(range.endDate);
  };

  const selectCalendarMonth = () => {
    const range = getCalendarMonthRange(getCurrentMonthISO());
    setStartDate(range.startDate);
    setEndDate(range.endDate);
  };

  // Ensure valid range ordering even if user picks end < start temporarily
  const effectiveStart = startDate <= endDate ? startDate : endDate;
  const effectiveEnd = startDate <= endDate ? endDate : startDate;

  const rangeEntries = useMemo(
    () =>
      entries
        .filter((e) => e.date >= effectiveStart && e.date <= effectiveEnd)
        .sort((a, b) =>
          a.date === b.date ? a.startTime.localeCompare(b.startTime) : a.date.localeCompare(b.date)
        ),
    [entries, effectiveStart, effectiveEnd]
  );

  const summary = useMemo(() => {
    const byRate: Record<OTRate, { hours: number; incentive: number; count: number; pay: number }> = {
      1: { hours: 0, incentive: 0, count: 0, pay: 0 },
      1.5: { hours: 0, incentive: 0, count: 0, pay: 0 },
      3: { hours: 0, incentive: 0, count: 0, pay: 0 },
    };

    let totalHours = 0;
    let totalIncentive = 0;
    const daysSet = new Set<string>();

    for (const e of rangeEntries) {
      const rate = e.otRate;
      byRate[rate].hours = round2(byRate[rate].hours + e.hours);
      byRate[rate].incentive = round2(byRate[rate].incentive + e.incentiveHours);
      byRate[rate].count += 1;
      totalHours = round2(totalHours + e.hours);
      totalIncentive = round2(totalIncentive + e.incentiveHours);
      daysSet.add(e.date);
    }

    for (const r of OT_RATES) {
      byRate[r].pay = round2(byRate[r].incentive * hourlyWage);
    }

    const totalPay = round2(totalIncentive * hourlyWage);

    // Group daily breakdown
    const dailyMap = new Map<
      string,
      {
        date: string;
        slots: string[];
        r1: number;
        r15: number;
        r3: number;
        totalHours: number;
        totalIncentive: number;
        pay: number;
      }
    >();

    for (const e of rangeEntries) {
      const cur = dailyMap.get(e.date) ?? {
        date: e.date,
        slots: [],
        r1: 0,
        r15: 0,
        r3: 0,
        totalHours: 0,
        totalIncentive: 0,
        pay: 0,
      };
      cur.slots.push(`${e.startTime}–${e.endTime}`);
      if (e.otRate === 1) cur.r1 = round2(cur.r1 + e.hours);
      if (e.otRate === 1.5) cur.r15 = round2(cur.r15 + e.hours);
      if (e.otRate === 3) cur.r3 = round2(cur.r3 + e.hours);
      cur.totalHours = round2(cur.totalHours + e.hours);
      cur.totalIncentive = round2(cur.totalIncentive + e.incentiveHours);
      cur.pay = round2(cur.totalIncentive * hourlyWage);
      dailyMap.set(e.date, cur);
    }

    return {
      byRate,
      totalHours,
      totalIncentive,
      totalPay,
      totalDays: daysSet.size,
      totalSlots: rangeEntries.length,
      daily: Array.from(dailyMap.values()).sort((a, b) => a.date.localeCompare(b.date)),
    };
  }, [rangeEntries, hourlyWage]);

  const handleExportRangeCSV = () => {
    const label = employeePhone ? `${employeePhone}-` : '';
    exportEntriesToCSV(
      rangeEntries,
      `WorkTimeOT-Report-${label}${effectiveStart}_to_${effectiveEnd}.csv`
    );
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
      className="space-y-4"
    >
      {/* Date Range & Wage Controls Card */}
      <div className="rounded-3xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-[#111a2d] sm:p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="flex items-center gap-2 text-base font-extrabold text-slate-900 dark:text-white">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm shadow-blue-600/25">
                <CalendarRange className="h-4 w-4" />
              </span>
              รายงานสรุปโอทีตามช่วงวันที่
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {employeeName ? `${employeeName} · ` : ''}
              ช่วงที่เลือก: <strong className="font-num text-slate-700 dark:text-slate-200">{formatDateSlash(effectiveStart)} – {formatDateSlash(effectiveEnd)}</strong>
            </p>
          </div>

          <button
            type="button"
            disabled={rangeEntries.length === 0}
            onClick={handleExportRangeCSV}
            className="flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white shadow-sm shadow-emerald-600/25 transition hover:bg-emerald-700 active:scale-95 disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5" />
            ส่งออก CSV ช่วงนี้
          </button>
        </div>

        {/* Quick cycle buttons */}
        <div className="mb-3 flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => selectCycleOffset(cycleOffset - 1)}
            aria-label="รอบตัดก่อนหน้า"
            className="flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-600 transition hover:bg-slate-100 active:scale-95 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => selectCycleOffset(-1)}
            className="rounded-xl bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-700 transition hover:bg-slate-200 active:scale-95 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            รอบก่อน (21–20)
          </button>
          <button
            type="button"
            onClick={() => selectCycleOffset(0)}
            className="rounded-xl bg-blue-50 px-3 py-1.5 text-xs font-bold text-blue-700 transition hover:bg-blue-100 active:scale-95 dark:bg-sky-500/20 dark:text-sky-300"
          >
            รอบปัจจุบัน (21–20)
          </button>
          <button
            type="button"
            onClick={() => selectCycleOffset(1)}
            className="rounded-xl bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-700 transition hover:bg-slate-200 active:scale-95 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            รอบถัดไป (21–20)
          </button>
          <button
            type="button"
            onClick={() => selectCycleOffset(cycleOffset + 1)}
            aria-label="รอบตัดถัดไป"
            className="flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-600 transition hover:bg-slate-100 active:scale-95 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={selectCalendarMonth}
            className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-600 transition hover:bg-slate-50 active:scale-95 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
          >
            ทั้งเดือน (1–สิ้นเดือน)
          </button>
        </div>

        {/* Custom Start / End date inputs */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label
              htmlFor="report-start-date"
              className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300"
            >
              ตั้งแต่วันที่
            </label>
            <input
              id="report-start-date"
              type="date"
              value={startDate}
              onChange={(e) => e.target.value && setStartDate(e.target.value)}
              className="font-num w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-semibold text-slate-900 outline-none focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-500/15 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:focus:border-sky-400 dark:focus:bg-slate-900"
            />
          </div>
          <div>
            <label
              htmlFor="report-end-date"
              className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300"
            >
              ถึงวันที่
            </label>
            <input
              id="report-end-date"
              type="date"
              value={endDate}
              onChange={(e) => e.target.value && setEndDate(e.target.value)}
              className="font-num w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-semibold text-slate-900 outline-none focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-500/15 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:focus:border-sky-400 dark:focus:bg-slate-900"
            />
          </div>
        </div>

        {/* Optional wage calculator (hourly or monthly salary / 30 / 8) */}
        <div className="mt-4 rounded-2xl border border-emerald-200/80 bg-emerald-50/60 p-3.5 dark:border-emerald-500/25 dark:bg-emerald-950/20">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-xs font-bold text-emerald-800 dark:text-emerald-300">
              <Calculator className="h-3.5 w-3.5" />
              คำนวณยอดเงินค่าโอที
            </span>
            <div className="flex rounded-lg bg-white p-0.5 ring-1 ring-emerald-200 dark:bg-slate-900 dark:ring-emerald-500/30">
              <button
                type="button"
                onClick={() => setWageMode('hourly')}
                className={`rounded-md px-2.5 py-1 text-[11px] font-bold transition ${
                  wageMode === 'hourly'
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                บาท/ชม.
              </button>
              <button
                type="button"
                onClick={() => setWageMode('monthly')}
                className={`rounded-md px-2.5 py-1 text-[11px] font-bold transition ${
                  wageMode === 'monthly'
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                จากเงินเดือน
              </button>
            </div>
          </div>

          {wageMode === 'hourly' ? (
            <div className="flex items-center gap-2">
              <input
                type="number"
                min="0"
                step="0.5"
                value={wageInput}
                onChange={(e) => applyHourlyWage(e.target.value)}
                placeholder={adminHourlyWage > 0 ? String(adminHourlyWage) : 'กรอกค่าจ้างต่อชั่วโมง เช่น 50'}
                className="font-num w-full rounded-xl border border-emerald-200 bg-white px-3 py-2 text-sm font-bold text-slate-900 outline-none focus:border-emerald-500 dark:border-emerald-500/30 dark:bg-slate-900 dark:text-white dark:focus:bg-slate-900"
              />
              <span className="shrink-0 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                บาท/ชม.
              </span>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="number"
                min="0"
                step="100"
                value={salaryInput}
                onChange={(e) => applyMonthlySalary(e.target.value)}
                placeholder="กรอกเงินเดือน เช่น 15000 (หาร 30 ÷ 8)"
                className="font-num min-w-[180px] flex-1 rounded-xl border border-emerald-200 bg-white px-3 py-2 text-sm font-bold text-slate-900 outline-none focus:border-emerald-500 dark:border-emerald-500/30 dark:bg-slate-900 dark:text-white dark:focus:bg-slate-900"
              />
              <span className="font-num shrink-0 rounded-lg bg-white px-2.5 py-1.5 text-xs font-bold text-emerald-700 ring-1 ring-emerald-200 dark:bg-slate-900 dark:text-emerald-300 dark:ring-emerald-500/30">
                = {hourlyWage > 0 ? formatTHBExact(hourlyWage) : '0.00'} บ./ชม.
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Grand Total Money & Hours Banner */}
      <div className="hero-mesh relative overflow-hidden rounded-3xl p-5 text-white shadow-lg shadow-blue-950/15 sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="flex items-center gap-1.5 text-xs font-semibold text-sky-200">
              <Wallet className="h-4 w-4 text-emerald-300" />
              ยอดรวมเป็นเงินทั้งสิ้น ({formatDateSlash(effectiveStart)} – {formatDateSlash(effectiveEnd)})
            </div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-xl font-bold text-emerald-300">฿</span>
              <span className="font-num text-4xl font-extrabold tracking-tight text-white sm:text-5xl">
                {formatTHBExact(summary.totalPay)}
              </span>
              <span className="text-sm font-semibold text-sky-100/80">บาท</span>
            </div>
            {hourlyWage === 0 && (
              <p className="mt-1 text-xs text-amber-200">
                * กรอกค่าจ้างต่อชั่วโมงหรือเงินเดือนด้านบนเพื่อคำนวณยอดเงิน
              </p>
            )}
          </div>

          <div className="flex gap-3">
            <div className="rounded-2xl border border-white/15 bg-white/10 px-4 py-2.5 backdrop-blur-md">
              <div className="flex items-center gap-1 text-[11px] font-medium text-sky-100">
                <Clock3 className="h-3.5 w-3.5 text-sky-300" />
                ชม.ทำจริงรวม
              </div>
              <div className="font-num text-xl font-extrabold">
                {formatHours(summary.totalHours)} <span className="text-xs font-semibold">ชม.</span>
              </div>
              <div className="text-[10px] text-sky-100/80">
                {summary.totalDays} วัน · {summary.totalSlots} ช่วง
              </div>
            </div>

            <div className="rounded-2xl border border-amber-300/30 bg-amber-400/15 px-4 py-2.5 backdrop-blur-md">
              <div className="flex items-center gap-1 text-[11px] font-medium text-amber-100">
                <Flame className="h-3.5 w-3.5 text-amber-300" />
                OT Incentive
              </div>
              <div className="font-num text-xl font-extrabold text-amber-200">
                {formatHours(summary.totalIncentive)} <span className="text-xs font-semibold">ชม.</span>
              </div>
              <div className="font-num text-[10px] text-amber-100/80">
                × {hourlyWage > 0 ? formatTHBExact(hourlyWage) : '0'} บ./ชม.
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Breakdown by OT Rate (1x / 1.5x / 3x) */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {OT_RATES.map((rate) => {
          const meta = RATE_META[rate];
          const item = summary.byRate[rate];
          return (
            <div
              key={rate}
              className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-[#111a2d]"
            >
              <div className="flex items-center justify-between">
                <span
                  className={`font-num inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-extrabold ${meta.badgeClass}`}
                >
                  OT {rate}×
                </span>
                <span className="text-[11px] font-semibold text-slate-400">
                  {item.count} ช่วง
                </span>
              </div>

              <div className="mt-3 flex items-baseline justify-between gap-2">
                <div>
                  <div className="text-[10px] font-semibold text-slate-400">ชั่วโมงทำจริง</div>
                  <div className="font-num text-xl font-extrabold text-slate-900 dark:text-white">
                    {formatHours(item.hours)}
                    <span className="ml-1 text-xs font-semibold text-slate-400">ชม.</span>
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[10px] font-semibold text-slate-400">Incentive</div>
                  <div className={`font-num text-base font-extrabold ${meta.textAccent}`}>
                    {formatHours(item.incentive)} ชม.
                  </div>
                </div>
              </div>

              <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5 dark:border-slate-800">
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  คิดเป็นเงิน
                </span>
                <span className="font-num text-sm font-extrabold text-emerald-600 dark:text-emerald-400">
                  ฿{formatTHBExact(item.pay)}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Daily Breakdown Table */}
      <div className="overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-sm dark:border-slate-800 dark:bg-[#111a2d]">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5 dark:border-slate-800">
          <h4 className="text-sm font-bold text-slate-900 dark:text-white">
            รายละเอียดรายวัน ({summary.daily.length} วัน)
          </h4>
          <span className="font-num text-xs font-semibold text-slate-400">
            {formatDateSlash(effectiveStart)} – {formatDateSlash(effectiveEnd)}
          </span>
        </div>

        {summary.daily.length === 0 ? (
          <div className="px-6 py-12 text-center text-xs text-slate-500 dark:text-slate-400">
            ไม่มีบันทึกโอทีในช่วงวันที่ที่เลือก
          </div>
        ) : (
          <div className="slim-scroll overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-xs">
              <thead className="bg-slate-50/90 text-[11px] font-bold text-slate-500 dark:bg-slate-900/60 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3">วันที่</th>
                  <th className="px-3 py-3">ช่วงเวลา (24ชม.)</th>
                  <th className="px-3 py-3 text-right">1×</th>
                  <th className="px-3 py-3 text-right">1.5×</th>
                  <th className="px-3 py-3 text-right">3×</th>
                  <th className="px-3 py-3 text-right">รวม ชม.</th>
                  <th className="px-4 py-3 text-right">เป็นเงิน (฿)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {summary.daily.map((row) => (
                  <tr
                    key={row.date}
                    className="transition hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                  >
                    <td className="whitespace-nowrap px-4 py-3 font-semibold text-slate-900 dark:text-white">
                      {formatDateThai(row.date, 'medium')}
                    </td>
                    <td className="font-num px-3 py-3 text-slate-600 dark:text-slate-300">
                      {row.slots.join(', ')}
                    </td>
                    <td className="font-num px-3 py-3 text-right font-semibold text-sky-600 dark:text-sky-400">
                      {row.r1 > 0 ? formatHours(row.r1) : '—'}
                    </td>
                    <td className="font-num px-3 py-3 text-right font-semibold text-amber-600 dark:text-amber-400">
                      {row.r15 > 0 ? formatHours(row.r15) : '—'}
                    </td>
                    <td className="font-num px-3 py-3 text-right font-semibold text-rose-600 dark:text-rose-400">
                      {row.r3 > 0 ? formatHours(row.r3) : '—'}
                    </td>
                    <td className="font-num px-3 py-3 text-right font-bold text-slate-900 dark:text-white">
                      {formatHours(row.totalHours)}
                    </td>
                    <td className="font-num whitespace-nowrap px-4 py-3 text-right font-extrabold text-emerald-600 dark:text-emerald-400">
                      ฿{formatTHBExact(row.pay)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="border-t-2 border-slate-200 bg-slate-50 font-extrabold dark:border-slate-700 dark:bg-slate-900/70">
                <tr>
                  <td className="px-4 py-3 text-slate-900 dark:text-white" colSpan={2}>
                    รวมทั้งสิ้น ({summary.totalDays} วัน · {summary.totalSlots} ช่วง)
                  </td>
                  <td className="font-num px-3 py-3 text-right text-sky-600 dark:text-sky-400">
                    {formatHours(summary.byRate[1].hours)}
                  </td>
                  <td className="font-num px-3 py-3 text-right text-amber-600 dark:text-amber-400">
                    {formatHours(summary.byRate[1.5].hours)}
                  </td>
                  <td className="font-num px-3 py-3 text-right text-rose-600 dark:text-rose-400">
                    {formatHours(summary.byRate[3].hours)}
                  </td>
                  <td className="font-num px-3 py-3 text-right text-slate-900 dark:text-white">
                    {formatHours(summary.totalHours)}
                  </td>
                  <td className="font-num whitespace-nowrap px-4 py-3 text-right text-emerald-600 dark:text-emerald-400">
                    ฿{formatTHBExact(summary.totalPay)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>
    </motion.div>
  );
}
