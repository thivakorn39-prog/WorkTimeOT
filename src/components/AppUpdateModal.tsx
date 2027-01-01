import { AnimatePresence, motion } from 'framer-motion';
import { Download, Sparkles, X } from 'lucide-react';
import { startApkDownload, type AppUpdateInfo } from '../utils/appUpdate';

interface AppUpdateModalProps {
  info: AppUpdateInfo | null;
  onClose: () => void;
}

export function AppUpdateModal({ info, onClose }: AppUpdateModalProps) {
  const open = Boolean(info && info.hasUpdate);

  return (
    <AnimatePresence>
      {open && info && (
        <div className="fixed inset-0 z-[70] flex items-end justify-center p-0 sm:items-center sm:p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm"
          />

          <motion.div
            initial={{ opacity: 0, y: 36, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.96 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="pb-safe relative z-10 w-full max-w-md overflow-hidden rounded-t-[28px] border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-[#111a2d] sm:rounded-[28px]"
          >
            <button
              type="button"
              onClick={onClose}
              aria-label="ปิดหน้าต่าง"
              className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-xl bg-slate-100 text-slate-500 transition hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-600 to-sky-500 text-white shadow-lg shadow-blue-600/25">
                <Sparkles className="h-6 w-6" />
              </div>
              <div>
                <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
                  พบเวอร์ชันใหม่!
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  ต้องการดาวน์โหลดและอัปเดตตอนนี้ไหมครับ?
                </p>
              </div>
            </div>

            <div className="mt-4 flex items-center justify-center gap-3 rounded-2xl border border-blue-200/80 bg-blue-50/70 px-4 py-3 text-sm dark:border-sky-500/30 dark:bg-sky-950/30">
              <div className="text-center">
                <div className="text-[10px] font-bold text-slate-500 dark:text-slate-400">
                  ปัจจุบัน
                </div>
                <div className="font-num font-extrabold text-slate-700 dark:text-slate-200">
                  v{info.currentVersionName}
                </div>
              </div>
              <span className="text-blue-500 dark:text-sky-400">→</span>
              <div className="text-center">
                <div className="text-[10px] font-bold text-blue-600 dark:text-sky-400">
                  เวอร์ชันใหม่
                </div>
                <div className="font-num text-base font-extrabold text-blue-700 dark:text-sky-300">
                  v{info.latestVersionName}
                </div>
              </div>
            </div>

            {info.releaseNotes && (
              <div className="mt-3 max-h-36 overflow-y-auto rounded-2xl border border-slate-200 bg-slate-50 p-3 text-xs leading-relaxed text-slate-700 whitespace-pre-line dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-300">
                <div className="mb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  รายละเอียดการอัปเดต
                </div>
                {info.releaseNotes}
              </div>
            )}

            <div className="mt-5 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="rounded-2xl border border-slate-200 bg-slate-50 py-3 text-xs font-bold text-slate-700 transition hover:bg-slate-100 active:scale-[0.98] dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-300"
              >
                ยังไม่ตอนนี้
              </button>
              <button
                type="button"
                onClick={() => {
                  startApkDownload(info.downloadUrl);
                  onClose();
                }}
                className="flex items-center justify-center gap-1.5 rounded-2xl bg-gradient-to-r from-blue-600 to-sky-500 py-3 text-xs font-bold text-white shadow-lg shadow-blue-600/25 transition hover:from-blue-700 hover:to-sky-600 active:scale-[0.98]"
              >
                <Download className="h-4 w-4" />
                อัปเดตเลย
              </button>
            </div>

            <p className="mt-3 text-center text-[10.5px] text-slate-400">
              หลังดาวน์โหลดเสร็จ กดเปิดไฟล์เพื่อติดตั้งทับได้เลย (ข้อมูลเดิมไม่หาย)
            </p>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
