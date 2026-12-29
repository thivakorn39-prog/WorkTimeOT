import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Eye, EyeOff, Lock, ShieldCheck, X } from 'lucide-react';
import { verifyAdminPassword } from '../utils/auth';

interface AdminPinModalProps {
  open: boolean;
  storedHash?: string;
  title?: string;
  subtitle?: string;
  confirmLabel?: string;
  onClose: () => void;
  onUnlocked: () => void;
}

export function AdminPinModal({
  open,
  storedHash,
  title = 'ยืนยันสิทธิ์แอดมิน',
  subtitle = 'กรุณาใส่รหัสผ่านแอดมินเพื่อเข้าสู่ระบบผู้ดูแล',
  confirmLabel = 'เข้าสู่ระบบแอดมิน',
  onClose,
  onUnlocked,
}: AdminPinModalProps) {
  const [password, setPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shakeKey, setShakeKey] = useState(0);

  useEffect(() => {
    if (open) {
      setPassword('');
      setShowPwd(false);
      setError(null);
    }
  }, [open]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password) {
      setError('กรุณาใส่รหัสผ่านแอดมิน');
      setShakeKey((k) => k + 1);
      return;
    }
    setChecking(true);
    setError(null);
    try {
      const ok = await verifyAdminPassword(password, storedHash);
      if (!ok) {
        setError('รหัสผ่านไม่ถูกต้อง กรุณาลองใหม่อีกครั้ง');
        setShakeKey((k) => k + 1);
        setPassword('');
        return;
      }
      onUnlocked();
    } finally {
      setChecking(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm"
          />

          <motion.div
            key={shakeKey}
            initial={{ opacity: 0, scale: 0.94, y: 16 }}
            animate={
              shakeKey > 0
                ? { opacity: 1, scale: 1, y: 0, x: [0, -8, 8, -5, 5, 0] }
                : { opacity: 1, scale: 1, y: 0 }
            }
            exit={{ opacity: 0, scale: 0.95, y: 12 }}
            transition={{ duration: shakeKey > 0 ? 0.34 : 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="relative z-10 w-full max-w-sm overflow-hidden rounded-[28px] border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-[#111a2d]"
          >
            <button
              type="button"
              onClick={onClose}
              aria-label="ปิด"
              className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-xl bg-slate-100 text-slate-500 transition hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="flex flex-col items-center text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-600 to-sky-500 text-white shadow-lg shadow-blue-600/25">
                <ShieldCheck className="h-7 w-7" />
              </div>
              <h2 className="mt-4 text-lg font-extrabold text-slate-900 dark:text-white">
                {title}
              </h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {subtitle}
              </p>
            </div>

            <form onSubmit={handleSubmit} className="mt-5 space-y-3.5">
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type={showPwd ? 'text' : 'password'}
                  autoFocus
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="กรอกรหัสผ่านแอดมิน"
                  className="font-num w-full rounded-2xl border border-slate-200 bg-slate-50 py-3 pl-10 pr-11 text-center text-base font-bold tracking-widest text-slate-900 outline-none transition placeholder:font-normal placeholder:tracking-normal focus:border-blue-600 focus:bg-white focus:ring-4 focus:ring-blue-600/15 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:focus:border-sky-400 dark:focus:bg-slate-900"
                />
                <button
                  type="button"
                  onClick={() => setShowPwd((v) => !v)}
                  aria-label={showPwd ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                >
                  {showPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>

              {error && (
                <p className="rounded-xl bg-rose-50 px-3 py-2 text-center text-xs font-semibold text-rose-600 dark:bg-rose-950/40 dark:text-rose-300">
                  {error}
                </p>
              )}

              {!storedHash && (
                <p className="text-center text-[11px] text-slate-400">
                  รหัสผ่านเริ่มต้นครั้งแรก: <strong className="font-num text-slate-600 dark:text-slate-300">1234</strong> (เปลี่ยนได้ในหน้าตั้งค่า)
                </p>
              )}

              <button
                type="submit"
                disabled={checking}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-blue-600 to-sky-500 py-3 text-sm font-bold text-white shadow-lg shadow-blue-600/25 transition hover:from-blue-700 hover:to-sky-600 active:scale-[0.98] disabled:opacity-60"
              >
                {checking ? 'กำลังตรวจสอบ...' : confirmLabel}
              </button>
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
