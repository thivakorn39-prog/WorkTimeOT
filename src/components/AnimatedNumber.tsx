import { useEffect, useRef, useState } from 'react';
import { animate } from 'framer-motion';

interface AnimatedNumberProps {
  value: number;
  decimals?: number;
  className?: string;
  suffix?: string;
  prefix?: string;
}

export function AnimatedNumber({
  value,
  decimals = 2,
  className = '',
  suffix = '',
  prefix = '',
}: AnimatedNumberProps) {
  const [display, setDisplay] = useState(value);
  const prevRef = useRef(value);

  useEffect(() => {
    const controls = animate(prevRef.current, value, {
      duration: 0.55,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (latest) => setDisplay(latest),
    });
    prevRef.current = value;
    return () => controls.stop();
  }, [value]);

  const rounded = Math.round((display + Number.EPSILON) * 100) / 100;
  const formatted = rounded.toLocaleString('th-TH', {
    minimumFractionDigits: 0,
    maximumFractionDigits: decimals,
  });

  return (
    <span className={`font-num tabular-nums ${className}`}>
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
}
