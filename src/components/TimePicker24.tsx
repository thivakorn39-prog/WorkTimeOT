import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, Clock, X } from 'lucide-react';
import { isValidTime24, minutesToTime, pad2, timeToMinutes } from '../utils/time';

interface TimePicker24Props {
  label?: string;
  value: string;
  onChange: (nextTime: string) => void;
  id?: string;
  compact?: boolean;
  accentColor?: 'blue' | 'amber' | 'rose';
}

const HOURS = Array.from({ length: 24 }, (_, i) => pad2(i));
const MINUTES = Array.from({ length: 60 }, (_, i) => pad2(i));
const ITEM_HEIGHT = 44; // px per wheel row
const VISIBLE_ROWS = 5;
const WHEEL_HEIGHT = ITEM_HEIGHT * VISIBLE_ROWS; // 220px
const PAD_Y = ITEM_HEIGHT * 2; // 88px top & bottom so 00 and max align to center

interface WheelColumnProps {
  items: string[];
  selectedValue: string;
  onSelect: (val: string) => void;
  open: boolean;
}

function WheelColumn({ items, selectedValue, onSelect, open }: WheelColumnProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const settleTimerRef = useRef<number | null>(null);
  const isUserScrollingRef = useRef(false);
  const lastCommittedRef = useRef(selectedValue);

  // Align wheel to current value whenever modal opens or value changes externally
  useEffect(() => {
    if (!open || !scrollRef.current) return;
    const idx = Math.max(0, items.indexOf(selectedValue));
    const targetTop = idx * ITEM_HEIGHT;
    if (selectedValue !== lastCommittedRef.current || scrollRef.current.scrollTop === 0) {
      scrollRef.current.scrollTo({
        top: targetTop,
        behavior: isUserScrollingRef.current ? 'smooth' : ('instant' as ScrollBehavior),
      });
      lastCommittedRef.current = selectedValue;
    }
  }, [open, selectedValue, items]);

  useEffect(() => {
    return () => {
      if (settleTimerRef.current) window.clearTimeout(settleTimerRef.current);
    };
  }, []);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    isUserScrollingRef.current = true;

    const rawIdx = Math.round(el.scrollTop / ITEM_HEIGHT);
    const clampedIdx = Math.min(items.length - 1, Math.max(0, rawIdx));
    const nextVal = items[clampedIdx];

    if (nextVal !== lastCommittedRef.current) {
      lastCommittedRef.current = nextVal;
      onSelect(nextVal);
    }

    if (settleTimerRef.current) window.clearTimeout(settleTimerRef.current);
    settleTimerRef.current = window.setTimeout(() => {
      isUserScrollingRef.current = false;
    }, 120);
  };

  const handleItemClick = (idx: number, item: string) => {
    const el = scrollRef.current;
    if (!el) return;
    lastCommittedRef.current = item;
    onSelect(item);
    el.scrollTo({ top: idx * ITEM_HEIGHT, behavior: 'smooth' });
  };

  return (
    <div
      className="relative w-full select-none overflow-hidden"
      style={{ height: `${WHEEL_HEIGHT}px` }}
    >
      {/* Scrollable snap drum */}
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        style={{
          height: `${WHEEL_HEIGHT}px`,
          paddingTop: `${PAD_Y}px`,
          paddingBottom: `${PAD_Y}px`,
          scrollSnapType: 'y mandatory',
          WebkitOverflowScrolling: 'touch',
        }}
        className="wheel-mask no-scrollbar h-full w-full overflow-y-auto overscroll-contain"
      >
        {items.map((item, idx) => {
          const active = item === selectedValue;
          return (
            <button
              key={item}
              type="button"
              onClick={() => handleItemClick(idx, item)}
              style={{
                height: `${ITEM_HEIGHT}px`,
                scrollSnapAlign: 'center',
              }}
              className={`font-num flex w-full items-center justify-center transition-all duration-100 ${
                active
                  ? 'scale-110 text-2xl font-extrabold text-blue-600 dark:text-sky-400'
                  : 'text-lg font-semibold text-slate-400 hover:text-slate-700 dark:text-slate-500 dark:hover:text-slate-200'
              }`}
            >
              {item}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function TimePicker24({
  label,
  value,
  onChange,
  id,
  compact = false,
}: TimePicker24Props) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(value);
  const [pickerHour, setPickerHour] = useState('00');
  const [pickerMin, setPickerMin] = useState('00');

  const safeValue = isValidTime24(value) ? value : '00:00';
  const [curHour, curMin] = safeValue.split(':');

  useEffect(() => {
    setDraft(value);
  }, [value]);

  // Sync values on open
  useEffect(() => {
    if (!open) return;
    setPickerHour(curHour);
    setPickerMin(curMin);
  }, [open, curHour, curMin]);

  // Keyboard shortcuts while picker is open
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
      if (e.key === 'Enter') {
        const next = `${pickerHour}:${pickerMin}`;
        setDraft(next);
        onChange(next);
        setOpen(false);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, pickerHour, pickerMin, onChange]);

  const openPicker = () => {
    setPickerHour(curHour);
    setPickerMin(curMin);
    setOpen(true);
  };

  const confirmPicker = () => {
    const next = `${pickerHour}:${pickerMin}`;
    setDraft(next);
    onChange(next);
    setOpen(false);
  };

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
      onChange(minutesToTime(timeToMinutes(value) + (e.shiftKey ? 60 : 15)));
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      onChange(minutesToTime(timeToMinutes(value) - (e.shiftKey ? 60 : 15)));
    }
  };

  const modalContent = (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-[80] flex items-end justify-center sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={label ? `เลือก${label} (24 ชั่วโมง)` : 'เลือกเวลา (24 ชั่วโมง)'}
        >
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={() => setOpen(false)}
            className="absolute inset-0 bg-slate-950/55 backdrop-blur-sm"
          />

          {/* Bottom sheet on mobile / compact modal on desktop */}
          <motion.div
            initial={{ opacity: 0, y: 48, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 36, scale: 0.96 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="pb-safe relative z-10 w-full max-w-sm overflow-hidden rounded-t-[28px] border border-slate-200 bg-white shadow-2xl dark:border-slate-700/90 dark:bg-[#111a2d] sm:rounded-[28px]"
          >
            {/* Mobile drag handle */}
            <div className="flex justify-center pt-2.5 sm:hidden">
              <span className="h-1 w-10 rounded-full bg-slate-300 dark:bg-slate-600" />
            </div>

            {/* Header */}
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5 dark:border-slate-800">
              <div>
                <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  {label ? `เลือก${label}` : 'เลือกเวลา'} (ระบบ 24 ชม.)
                </div>
                <div className="font-num mt-0.5 text-3xl font-extrabold tracking-wider text-blue-600 dark:text-sky-400">
                  {pickerHour}:{pickerMin}
                  <span className="ml-1.5 text-sm font-semibold text-slate-400">น.</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="ปิดตัวเลือกเวลา"
                className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-500 transition hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>

            {/* Scroll Wheel Area */}
            <div className="px-6 py-4">
              {/* Column labels */}
              <div className="mb-1.5 grid grid-cols-2 gap-6 text-center text-[11px] font-bold tracking-wide text-slate-500 dark:text-slate-400">
                <span>ชั่วโมง (00–23)</span>
                <span>นาที (00–59)</span>
              </div>

              {/* Exact-height wheel drum wrapper so highlight band is pixel-centered */}
              <div className="relative" style={{ height: `${WHEEL_HEIGHT}px` }}>
                {/* Highlight center band spanning both columns */}
                <div
                  aria-hidden
                  style={{ height: `${ITEM_HEIGHT}px` }}
                  className="pointer-events-none absolute left-0 right-0 top-1/2 -translate-y-1/2 rounded-2xl border border-blue-200/80 bg-blue-50/75 dark:border-sky-500/30 dark:bg-sky-500/15"
                />

                {/* Center colon divider */}
                <span
                  aria-hidden
                  className="font-num pointer-events-none absolute left-1/2 top-1/2 z-10 -translate-x-1/2 -translate-y-1/2 text-2xl font-extrabold text-blue-600/80 dark:text-sky-400/80"
                >
                  :
                </span>

                <div className="relative z-10 grid grid-cols-2 gap-6">
                  <WheelColumn
                    items={HOURS}
                    selectedValue={pickerHour}
                    onSelect={setPickerHour}
                    open={open}
                  />
                  <WheelColumn
                    items={MINUTES}
                    selectedValue={pickerMin}
                    onSelect={setPickerMin}
                    open={open}
                  />
                </div>
              </div>

              <p className="mt-2.5 text-center text-[11px] text-slate-400">
                เลื่อนขึ้น–ลงเพื่อเลือกเวลา หรือแตะที่ตัวเลขได้เลย
              </p>
            </div>

            {/* Quick minute jump pills */}
            <div className="flex items-center justify-center gap-1.5 px-5 pb-3">
              {['00', '15', '30', '45'].map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setPickerMin(m)}
                  className={`font-num rounded-xl px-3 py-1.5 text-xs font-bold transition active:scale-95 ${
                    pickerMin === m
                      ? 'bg-slate-900 text-white dark:bg-sky-500'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  :{m}
                </button>
              ))}
            </div>

            {/* Actions */}
            <div className="grid grid-cols-2 gap-2.5 border-t border-slate-100 px-5 py-3.5 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-2xl border border-slate-200 bg-white py-3 text-sm font-bold text-slate-600 transition hover:bg-slate-50 active:scale-[0.98] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                onClick={confirmPicker}
                className="flex items-center justify-center gap-1.5 rounded-2xl bg-gradient-to-r from-blue-600 to-sky-500 py-3 text-sm font-bold text-white shadow-lg shadow-blue-600/25 transition hover:from-blue-700 hover:to-sky-600 active:scale-[0.98]"
              >
                <Check className="h-4.5 w-4.5 stroke-[2.8]" />
                ตกลง ({pickerHour}:{pickerMin})
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );

  return (
    <div className="relative">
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
          onClick={openPicker}
          title="เลื่อนเลือกเวลา (24 ชั่วโมง)"
          aria-label="เปิดตัวเลือกเวลา 24 ชั่วโมงแบบเลื่อน"
          className={`flex shrink-0 items-center justify-center rounded-lg transition-colors active:scale-95 ${
            open
              ? 'bg-blue-600 text-white'
              : 'bg-blue-50 text-blue-600 hover:bg-blue-100 dark:bg-sky-500/15 dark:text-sky-300 dark:hover:bg-sky-500/25'
          } ${compact ? 'h-7 w-7' : 'h-9 w-9'}`}
        >
          <Clock className={compact ? 'h-3.5 w-3.5' : 'h-4 w-4'} />
        </button>
      </div>

      {typeof document !== 'undefined' && createPortal(modalContent, document.body)}
    </div>
  );
}
