import { AnimatePresence, motion } from 'framer-motion';
import { Download, PlusSquare, Share, Smartphone, X } from 'lucide-react';

interface InstallGuideModalProps {
  open: boolean;
  onClose: () => void;
  canPromptInstall: boolean;
  onTriggerInstall: () => Promise<void>;
}

export function InstallGuideModal({
  open,
  onClose,
  canPromptInstall,
  onTriggerInstall,
}: InstallGuideModalProps) {
  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-slate-950/55 backdrop-blur-sm"
          />

          <motion.div
            initial={{ opacity: 0, y: 36, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.96 }}
            transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
            className="relative z-10 w-full max-w-md overflow-hidden rounded-t-[28px] border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-[#111a2d] sm:rounded-[28px]"
          >
            <button
              type="button"
              onClick={onClose}
              aria-label="ปิด"
              className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-xl bg-slate-100 text-slate-500 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="flex flex-col items-center text-center">
              <motion.img
                initial={{ scale: 0.85, rotate: -4 }}
                animate={{ scale: 1, rotate: 0 }}
                transition={{ type: 'spring', stiffness: 320, damping: 20 }}
                src="/icons/icon-192x192.png"
                alt="WorkTime OT App Icon"
                className="h-20 w-20 rounded-[22px] shadow-xl shadow-blue-600/25"
              />
              <h3 className="mt-4 text-lg font-extrabold text-slate-900 dark:text-white">
                ติดตั้ง WorkTime OT บนอุปกรณ์
              </h3>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                เปิดใช้งานแบบเต็มจอ มีไอคอนแอปบนหน้าจอโฮม ใช้งานได้รวดเร็วทั้งมือถือและคอมพิวเตอร์
              </p>
            </div>

            {canPromptInstall ? (
              <button
                type="button"
                onClick={async () => {
                  await onTriggerInstall();
                  onClose();
                }}
                className="mt-5 flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-blue-600 to-sky-500 py-3.5 text-sm font-bold text-white shadow-lg shadow-blue-600/25 transition hover:from-blue-700 hover:to-sky-600 active:scale-[0.98]"
              >
                <Download className="h-4.5 w-4.5" />
                ติดตั้งแอปทันที
              </button>
            ) : (
              <div className="mt-5 space-y-3 text-xs text-slate-600 dark:text-slate-300">
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-700 dark:bg-slate-900/60">
                  <div className="mb-1.5 flex items-center gap-2 font-bold text-slate-900 dark:text-white">
                    <Smartphone className="h-4 w-4 text-blue-600 dark:text-sky-400" />
                    iPhone / iPad (Safari)
                  </div>
                  <ol className="space-y-1 pl-1">
                    <li className="flex items-center gap-1.5">
                      1. แตะปุ่ม <Share className="inline h-3.5 w-3.5 text-blue-600" /> แชร์ ด้านล่าง
                    </li>
                    <li className="flex items-center gap-1.5">
                      2. เลือก <PlusSquare className="inline h-3.5 w-3.5 text-blue-600" /> เพิ่มไปยังหน้าจอโฮม
                    </li>
                    <li>3. แตะ &ldquo;เพิ่ม&rdquo; เพื่อติดตั้งพร้อมไอคอนแอป</li>
                  </ol>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-700 dark:bg-slate-900/60">
                  <div className="mb-1.5 flex items-center gap-2 font-bold text-slate-900 dark:text-white">
                    <Download className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                    Android / Desktop (Chrome / Edge)
                  </div>
                  <p>
                    แตะเมนูมุมขวาบน (⋮) แล้วเลือก <strong>&ldquo;ติดตั้งแอป&rdquo;</strong> หรือ{' '}
                    <strong>&ldquo;เพิ่มลงในหน้าจอหลัก&rdquo;</strong>
                  </p>
                </div>
              </div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
