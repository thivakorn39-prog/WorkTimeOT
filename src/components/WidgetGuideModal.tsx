import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, Copy, LayoutGrid, Monitor, Smartphone, X } from 'lucide-react';

interface WidgetGuideModalProps {
  open: boolean;
  onClose: () => void;
}

export function WidgetGuideModal({ open, onClose }: WidgetGuideModalProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'https://worktimeot.onrender.com';

  const quickLinks = [
    {
      id: 'slot1',
      label: 'ช่วงแรก 12:00–12:30 (0.5 ชม. · 1.5×)',
      url: `${origin}/?quick=slot1`,
      badgeClass: 'bg-sky-100 text-sky-700 dark:bg-sky-500/20 dark:text-sky-300',
    },
    {
      id: 'slot2',
      label: 'ช่วงที่ 2 17:30–20:00 (2.5 ชม. · 1.5×)',
      url: `${origin}/?quick=slot2`,
      badgeClass: 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300',
    },
    {
      id: 'holiday',
      label: 'OT วันหยุด 2 ช่วง (1× 8 ชม. + 3× 3 ชม.)',
      url: `${origin}/?quick=holiday`,
      badgeClass: 'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300',
    },
  ];

  const handleCopy = async (id: string, url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1600);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4">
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
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="pb-safe relative z-10 flex max-h-[90dvh] w-full max-w-md flex-col overflow-hidden rounded-t-[28px] border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-[#111a2d] sm:rounded-[28px]"
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-600 to-sky-500 text-white shadow-md shadow-blue-600/25">
                  <LayoutGrid className="h-5 w-5" />
                </span>
                <div>
                  <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                    วางวิดเจ็ต / ทางลัดบนหน้าจอ
                  </h2>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    แตะจากหน้าจอโฮมเพื่อบันทึก OT ทันที
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="ปิด"
                className="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-100 text-slate-500 transition hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="slim-scroll flex-1 space-y-3.5 overflow-y-auto p-5 text-xs text-slate-600 dark:text-slate-300">
              {/* Android */}
              <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/60 p-3.5 dark:border-emerald-500/30 dark:bg-emerald-950/25">
                <div className="mb-1.5 flex items-center gap-2 font-extrabold text-emerald-900 dark:text-emerald-200">
                  <Smartphone className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  Android (Chrome / Edge) — ง่ายสุด!
                </div>
                <ol className="space-y-1 pl-4 list-decimal leading-relaxed">
                  <li>ติดตั้งแอป <strong>WorkTime OT</strong> ลงหน้าจอโฮมก่อน</li>
                  <li>
                    <strong>กดค้างที่ไอคอนแอป</strong> บนหน้าจอโฮม จะเห็นเมนูลัดขึ้นมา 3 ปุ่ม
                    (<code>12:00–12:30</code>, <code>17:30–20:00</code>, <code>OT วันหยุด</code>)
                  </li>
                  <li>
                    <strong>ลากไอคอนแต่ละปุ่มออกมาวาง</strong> เป็นปุ่มวิดเจ็ตเดี่ยวบนหน้าจอโฮมได้เลย!
                  </li>
                </ol>
              </div>

              {/* iPhone / iPad */}
              <div className="rounded-2xl border border-blue-200/80 bg-blue-50/60 p-3.5 dark:border-sky-500/30 dark:bg-sky-950/25">
                <div className="mb-1.5 flex items-center gap-2 font-extrabold text-blue-900 dark:text-sky-200">
                  <Smartphone className="h-4 w-4 text-blue-600 dark:text-sky-400" />
                  iPhone / iPad (แอปคำสั่งลัด / Shortcuts)
                </div>
                <ol className="space-y-1 pl-4 list-decimal leading-relaxed">
                  <li>เปิดแอป <strong>คำสั่งลัด (Shortcuts)</strong> → กด <strong>+</strong></li>
                  <li>เลือกการทำงาน <strong>“เปิด URL” (Open URL)</strong> แล้ววางลิงก์ด้านล่าง</li>
                  <li>กดปุ่มแชร์ → <strong>เพิ่มไปยังหน้าจอโฮม</strong> (หรือวางในวิดเจ็ตคำสั่งลัด!)</li>
                </ol>
              </div>

              {/* Quick URLs to copy */}
              <div className="space-y-2">
                <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                  ลิงก์บันทึกด่วนสำหรับวางในคำสั่งลัด (กดคัดลอกได้เลย)
                </div>
                {quickLinks.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-700 dark:bg-slate-900/60"
                  >
                    <div className="min-w-0">
                      <span
                        className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-bold ${item.badgeClass}`}
                      >
                        {item.label}
                      </span>
                      <div className="font-mono mt-1 truncate text-[10px] text-slate-500 dark:text-slate-400">
                        {item.url}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopy(item.id, item.url)}
                      className="flex shrink-0 items-center gap-1 rounded-xl bg-slate-900 px-3 py-2 text-[11px] font-bold text-white transition hover:bg-slate-800 active:scale-95 dark:bg-sky-600 dark:hover:bg-sky-500"
                    >
                      {copiedId === item.id ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-300" />
                          คัดลอกแล้ว
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          คัดลอก
                        </>
                      )}
                    </button>
                  </div>
                ))}
              </div>

              {/* Desktop / Windows */}
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-700 dark:bg-slate-900/60">
                <div className="mb-1 flex items-center gap-2 font-bold text-slate-900 dark:text-white">
                  <Monitor className="h-4 w-4 text-slate-500" />
                  Windows / คอมพิวเตอร์
                </div>
                <p className="leading-relaxed">
                  หลังติดตั้งแอปบน Chrome หรือ Edge ให้ <strong>คลิกขวาที่ไอคอนแอปบน Taskbar</strong>{' '}
                  จะเห็นปุ่มบันทึกด่วนทั้ง 3 ช่วงให้กดใช้งานทันทีครับ
                </p>
              </div>

              <p className="text-center text-[10.5px] leading-relaxed text-slate-400">
                * เว็บแอป (PWA) รองรับปุ่มทางลัดหน้าจอโฮม/วิดเจ็ตคำสั่งลัดได้ทันที ส่วนวิดเจ็ตแบบกล่องปรับขนาดแสดงตัวเลขสดอัตโนมัติ (WidgetKit / Android AppWidget) จะต้องแปลงเป็นแอปเนทีฟ (.apk / .ipa) เพิ่มเติมครับ
              </p>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
