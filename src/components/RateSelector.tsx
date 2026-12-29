import { motion } from 'framer-motion';
import { OT_RATES, RATE_META, type OTRate } from '../types/ot';

interface RateSelectorProps {
  value: OTRate;
  onChange: (rate: OTRate) => void;
  layoutId: string;
  compact?: boolean;
}

export function RateSelector({
  value,
  onChange,
  layoutId,
  compact = false,
}: RateSelectorProps) {
  return (
    <div
      role="radiogroup"
      aria-label="อัตรา OT Incentive"
      className={`grid grid-cols-3 gap-1.5 rounded-2xl border border-slate-200 bg-slate-100/80 p-1 dark:border-slate-700/80 dark:bg-slate-900/90 ${
        compact ? 'rounded-xl p-1' : ''
      }`}
    >
      {OT_RATES.map((rate) => {
        const meta = RATE_META[rate];
        const active = value === rate;
        return (
          <button
            key={rate}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(rate)}
            className={`relative z-0 flex flex-col items-center justify-center rounded-xl transition-colors active:scale-[0.97] ${
              compact ? 'px-2 py-1.5' : 'px-2 py-2.5'
            } ${
              active
                ? 'text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
            }`}
          >
            {active && (
              <motion.span
                layoutId={layoutId}
                transition={{ type: 'spring', stiffness: 460, damping: 32 }}
                className={`absolute inset-0 -z-10 rounded-xl ${meta.pillActiveClass}`}
              />
            )}
            <span className={`font-num font-extrabold leading-none ${compact ? 'text-sm' : 'text-lg'}`}>
              {rate}
              <span className="ml-0.5 text-xs font-bold opacity-85">×</span>
            </span>
            {!compact && (
              <span
                className={`mt-1 text-[10px] font-medium leading-tight ${
                  active ? 'text-white/90' : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {meta.label}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
