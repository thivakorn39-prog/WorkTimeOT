import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Clock, Check, Minus, Plus } from 'lucide-react';
import { isValidTime24, pad2, timeToMinutes, minutesToTime } from '../utils/time';

interface TimePicker24Props {
  label?: string;
  value: string;
  onChange: (nextTime: string) => void;
  id?: string;
  compact?: boolean;
  accentColor?: 'blue' | 'amber' | 'rose';
}

const HOURS = Array.from({ length: 24 }, (_, i) => pad2(i));
const MINUTES_STEP5 = Array.from({ length: 12 }, (_, i) => pad2(i * 5));

export function TimePicker24({
  label,
  value,
  onChange,
  id,
  compact = false,
}: TimePicker24Props) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(value);
  const containerRef = useRef<HTMLDivElement>(null);
  const hourListRef = useRef<HTMLDivElement>(null);

  const [curHour, curMin] = (isValidTime24(value) ? value : '00:00').split(':');

  useEffect(() => {
    setDraft(value);
  }, [value]);

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent | TouchEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('touchstart', onOutside);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('touchstart', onOutside);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  // Scroll current hour into view when popover opens
  useEffect(() => {
    if (!open || !hourListRef.current) return;
    const activeBtn = hourListRef.current.querySelector('[data-active="true"]') as HTMLElement | null;
    if (activeBtn) {
      activeBtn.scrollIntoView({ block: 'center', behavior: 'instant' });
    }
  }, [open]);

  const handleTextChange = (raw: string) => {
    const cleaned = raw.replace(/[^\d:]/g, '').slice(0, 5);
    setDraft(cleaned);

    // Auto-format 4 digits e.g. 1730 -> 17:30
    const digits = cleaned.replace(/:/g, '');
    if (digits.length === 4 && !cleaned.includes(':')) {
      const candidate = `${digits.slice(0, 2)}:${digits.slice(2, 4)}`;
      if (isValidTime24(candidate)) {
        setDraft(candidate);
        onChange(candidate);
        return;
      }
    }
    if (isValidTime24(cleaned)) {
      onChange(cleaned);
    }
  };

  const handleBlur = () => {
    const digits = draft.replace(/:/g, '');
    if (digits.length === 3) {
      const candidate = `0${digits[0]}:${digits.slice(1)}`;
      if (isValidTime24(candidate)) {
        setDraft(candidate);
        onChange(candidate);
        return;
      }
    } else if (digits.length === 4) {
      const candidate = `${digits.slice(0, 2)}:${digits.slice(2, 4)}`;
      if (isValidTime24(candidate)) {
        setDraft(candidate);
        onChange(candidate);
        return;
      }
    } else if (digits.length === 1 || digits.length === 2) {
      const h = parseInt(digits, 10);
      if (h >= 0 && h <= 23) {
        const candidate = `${pad2(h)}:00`;
        setDraft(candidate);
        onChange(candidate);
        return;
      }
    }
    if (!isValidTime24(draft)) {
      setDraft(value);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      const next = minutesToTime(timeToMinutes(value) + (e.shiftKey ? 60 : 15));
      onChange(next);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      const next = minutesToTime(timeToMinutes(value) - (e.shiftKey ? 60 : 15));
      onChange(next);
    }
  };

  const selectHour = (h: string) => {
    onChange(`${h}:${curMin}`);
  };

  const selectMinute = (m: string) => {
    onChange(`${curHour}:${m}`);
  };

  const stepMinute = (delta: number) => {
    const nextMin = (parseInt(curMin, 10) + delta + 60) % 60;
    onChange(`${curHour}:${pad2(nextMin)}`);
  };

  return (
    <div ref={containerRef} className="relative">
      {label && (
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <label
            htmlFor={id}
            className="text-xs font-semibold text-slate-600 dark:text-slate-300"
          >
            {label}
          </label>
          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500 dark:bg-slate-800 dark:text-slate-400">
            24 ชม.
          </span>
        </div>
      )}

      <div
        className={`group flex items-center gap-1.5 rounded-xl border bg-white transition-all dark:bg-slate-900/80 ${
          open
            ? 'border-blue-500 ring-4 ring-blue-500/15 dark:border-sky-400 dark:ring-sky-400/20'
            : 'border-slate-200 hover:border-slate-300 dark:border-slate-700/80 dark:hover:border-slate-600'
        } ${compact ? 'px-2.5 py-1.5' : 'px-3 py-2.5'}`}
      >
        <input
          id={id}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          placeholder="00:00"
          value={draft}
          onChange={(e) => handleTextChange(e.target.value)}
          onBlur={handleBlur}
          onKeyDown={handleKeyDown}
          onFocus={(e) => e.target.select()}
          aria-label={label ?? 'เวลา 24 ชั่วโมง'}
          className={`font-num w-full min-w-0 bg-transparent font-bold tracking-wider text-slate-900 outline-none placeholder:text-slate-300 dark:text-white dark:placeholder:text-slate-600 ${
            compact ? 'text-sm' : 'text-lg'
          }`}
        />
        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          title="เลือกเวลา (24 ชั่วโมง)"
          aria-label="เปิดตัวเลือกเวลา 24 ชั่วโมง"
          className={`flex shrink-0 items-center justify-center rounded-lg transition-colors ${
            open
              ? 'bg-blue-600 text-white'
              : 'bg-slate-100 text-slate-600 hover:bg-blue-50 hover:text-blue-600 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-sky-500/20 dark:hover:text-sky-300'
          } ${compact ? 'h-7 w-7' : 'h-9 w-9'}`}
        >
          <Clock className={compact ? 'h-3.5 w-3.5' : 'h-4 w-4'} />
        </button>
      </div>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 8, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.96 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="absolute left-0 right-0 z-50 mt-2 min-w-[248px] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl shadow-slate-900/15 dark:border-slate-700 dark:bg-slate-900 dark:shadow-black/50"
          >
            {/* Header preview */}
            <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/90 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-800/70">
              <div className="flex items-baseline gap-2">
                <span className="font-num text-xl font-extrabold tracking-wider text-blue-600 dark:text-sky-400">
                  {curHour}:{curMin}
                </span>
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  น. (ระบบ 24 ชม.)
                </span>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="flex items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1 text-xs font-semibold text-white transition hover:bg-blue-700 active:scale-95"
              >
                <Check className="h-3.5 w-3.5" />
                ตกลง
              </button>
            </div>

            {/* Dual picker */}
            <div className="grid grid-cols-2 divide-x divide-slate-100 dark:divide-slate-800">
              {/* Hours 00-23 */}
              <div className="p-2">
                <div className="mb-1.5 text-center text-[11px] font-semibold text-slate-400">
                  ชั่วโมง (00–23)
                </div>
                <div
                  ref={hourListRef}
                  className="slim-scroll grid max-h-48 grid-cols-3 gap-1 overflow-y-auto pr-0.5"
                >
                  {HOURS.map((h) => {
                    const active = h === curHour;
                    return (
                      <button
                        key={h}
                        type="button"
                        data-active={active}
                        onClick={() => selectHour(h)}
                        className={`font-num rounded-lg py-1.5 text-xs font-bold transition active:scale-95 ${
                          active
                            ? 'bg-blue-600 text-white shadow-sm shadow-blue-600/30 dark:bg-sky-500'
                            : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                        }`}
                      >
                        {h}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Minutes 00-59 */}
              <div className="flex flex-col justify-between p-2">
                <div>
                  <div className="mb-1.5 text-center text-[11px] font-semibold text-slate-400">
                    นาที (00–59)
                  </div>
                  <div className="grid grid-cols-3 gap-1">
                    {MINUTES_STEP5.map((m) => {
                      const active = m === curMin;
                      return (
                        <button
                          key={m}
                          type="button"
                          onClick={() => selectMinute(m)}
                          className={`font-num rounded-lg py-1.5 text-xs font-bold transition active:scale-95 ${
                            active
                              ? 'bg-blue-600 text-white shadow-sm shadow-blue-600/30 dark:bg-sky-500'
                              : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                          }`}
                        >
                          {m}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Fine-tune ±1 minute */}
                <div className="mt-2.5 flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-1.5 py-1 dark:border-slate-700 dark:bg-slate-800/80">
                  <button
                    type="button"
                    onClick={() => stepMinute(-1)}
                    aria-label="ลด 1 นาที"
                    className="flex h-6 w-6 items-center justify-center rounded-md text-slate-600 transition hover:bg-white hover:shadow-sm active:scale-90 dark:text-slate-300 dark:hover:bg-slate-700"
                  >
                    <Minus className="h-3 w-3" />
                  </button>
                  <span className="font-num text-xs font-bold text-slate-700 dark:text-slate-200">
                    :{curMin}
                  </span>
                  <button
                    type="button"
                    onClick={() => stepMinute(1)}
                    aria-label="เพิ่ม 1 นาที"
                    className="flex h-6 w-6 items-center justify-center rounded-md text-slate-600 transition hover:bg-white hover:shadow-sm active:scale-90 dark:text-slate-300 dark:hover:bg-slate-700"
                  >
                    <Plus className="h-3 w-3" />
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
