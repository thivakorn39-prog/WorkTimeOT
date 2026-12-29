import { useEffect } from 'react';
import { motion } from 'framer-motion';

interface SplashScreenProps {
  onFinish: () => void;
}

const TITLE_TEXT = 'WorkTime OT';

export function SplashScreen({ onFinish }: SplashScreenProps) {
  useEffect(() => {
    const timer = window.setTimeout(() => {
      onFinish();
    }, 2200);
    return () => window.clearTimeout(timer);
  }, [onFinish]);

  return (
    <motion.div
      initial={{ opacity: 1 }}
      exit={{ opacity: 0, scale: 1.04 }}
      transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
      onClick={onFinish}
      role="presentation"
      className="hero-mesh fixed inset-0 z-[100] flex cursor-pointer flex-col items-center justify-center overflow-hidden px-6 text-white select-none"
    >
      {/* Ambient floating glow orbs */}
      <motion.div
        aria-hidden
        animate={{ x: [0, 30, -10, 0], y: [0, -24, 10, 0], scale: [1, 1.18, 0.96, 1] }}
        transition={{ duration: 4.5, repeat: Infinity, ease: 'easeInOut' }}
        className="pointer-events-none absolute -left-24 top-1/4 h-72 w-72 rounded-full bg-sky-300/35 blur-3xl"
      />
      <motion.div
        aria-hidden
        animate={{ x: [0, -28, 12, 0], y: [0, 22, -16, 0], scale: [1, 1.15, 0.98, 1] }}
        transition={{ duration: 5, repeat: Infinity, ease: 'easeInOut' }}
        className="pointer-events-none absolute -right-24 bottom-1/4 h-80 w-80 rounded-full bg-amber-300/30 blur-3xl"
      />

      {/* Logo with pulsing rings & playful entrance */}
      <div className="relative flex items-center justify-center">
        <motion.span
          aria-hidden
          initial={{ scale: 0.7, opacity: 0.6 }}
          animate={{ scale: [1, 1.45, 1.6], opacity: [0.45, 0.18, 0] }}
          transition={{ duration: 1.6, repeat: Infinity, ease: 'easeOut' }}
          className="absolute h-28 w-28 rounded-[32px] border-2 border-white/50"
        />
        <motion.span
          aria-hidden
          initial={{ scale: 0.8, opacity: 0.5 }}
          animate={{ scale: [1, 1.25], opacity: [0.35, 0] }}
          transition={{ duration: 1.6, repeat: Infinity, ease: 'easeOut', delay: 0.4 }}
          className="absolute h-28 w-28 rounded-[32px] bg-sky-300/30"
        />

        <motion.div
          initial={{ scale: 0, rotate: -22, y: 20 }}
          animate={{
            scale: 1,
            rotate: [0, -5, 5, -3, 3, 0],
            y: [0, -10, 0, -5, 0],
          }}
          transition={{
            scale: { type: 'spring', stiffness: 300, damping: 16 },
            rotate: { duration: 1.4, delay: 0.25, ease: 'easeInOut', repeat: Infinity, repeatDelay: 0.6 },
            y: { duration: 1.4, delay: 0.25, ease: 'easeInOut', repeat: Infinity, repeatDelay: 0.6 },
          }}
          className="relative z-10 rounded-[30px] p-1 shadow-2xl shadow-slate-950/35 ring-4 ring-white/25"
        >
          <img
            src="/icons/icon-192x192.png"
            alt="WorkTime OT Logo"
            className="h-24 w-24 rounded-[26px] sm:h-28 sm:w-28"
          />
        </motion.div>
      </div>

      {/* Wiggling letter-by-letter title ("ตัวหนังสือดุ๊กดิ๊ก") */}
      <h1
        aria-label={TITLE_TEXT}
        className="font-num mt-8 flex flex-wrap items-center justify-center text-4xl font-extrabold tracking-tight drop-shadow-lg sm:text-5xl"
      >
        {TITLE_TEXT.split('').map((char, idx) => {
          if (char === ' ') {
            return <span key={`space-${idx}`} className="w-2.5 sm:w-3" />;
          }
          const isAccent = idx >= 9; // "OT"
          return (
            <motion.span
              key={`${char}-${idx}`}
              initial={{ opacity: 0, y: 36, scale: 0.5, rotate: idx % 2 === 0 ? -18 : 18 }}
              animate={{
                opacity: 1,
                y: [0, -9, 2, -4, 0],
                scale: 1,
                rotate: [0, idx % 2 === 0 ? -7 : 7, idx % 2 === 0 ? 5 : -5, 0],
              }}
              transition={{
                opacity: { duration: 0.3, delay: 0.15 + idx * 0.045 },
                scale: { type: 'spring', stiffness: 360, damping: 14, delay: 0.15 + idx * 0.045 },
                y: {
                  duration: 1.05,
                  delay: 0.35 + idx * 0.06,
                  repeat: Infinity,
                  repeatDelay: 0.85,
                  ease: 'easeInOut',
                },
                rotate: {
                  duration: 1.05,
                  delay: 0.35 + idx * 0.06,
                  repeat: Infinity,
                  repeatDelay: 0.85,
                  ease: 'easeInOut',
                },
              }}
              className={`inline-block ${isAccent ? 'text-amber-300' : 'text-white'}`}
            >
              {char}
            </motion.span>
          );
        })}
      </h1>

      {/* Playful Thai subtitle */}
      <motion.p
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.55, duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
        className="mt-3 text-center text-sm font-semibold tracking-wide text-sky-100 sm:text-base"
      >
        บันทึกโอทีการทำงาน · ง่าย ไว ทุกช่วงเวลา
      </motion.p>

      {/* Bouncing loading dots */}
      <div className="mt-8 flex items-center gap-2">
        {[0, 1, 2].map((i) => (
          <motion.span
            key={i}
            animate={{ y: [0, -8, 0], opacity: [0.45, 1, 0.45] }}
            transition={{
              duration: 0.75,
              repeat: Infinity,
              delay: i * 0.15,
              ease: 'easeInOut',
            }}
            className="h-2.5 w-2.5 rounded-full bg-white"
          />
        ))}
      </div>

      <motion.span
        initial={{ opacity: 0 }}
        animate={{ opacity: 0.65 }}
        transition={{ delay: 0.9 }}
        className="mt-5 text-[11px] font-medium text-sky-100/80"
      >
        แตะที่หน้าจอเพื่อข้าม
      </motion.span>
    </motion.div>
  );
}
