import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  CheckCircle2,
  Clock3,
  Download,
  Eye,
  Flame,
  KeyRound,
  Mail,
  MailX,
  RotateCcw,
  Search,
  Settings,
  ShieldAlert,
  ShieldOff,
  Trash2,
  UserPlus,
  Users,
  Wallet,
} from 'lucide-react';
import type { AppSettings, Employee, OTEntry } from '../types/ot';
import { formatHours, formatTHBExact, round2 } from '../utils/time';
import { formatPhoneDisplay, hashAdminPassword, normalizePhone } from '../utils/auth';
import { getQuickLockCount, loadQuickLockConfig } from '../utils/quickLock';

interface AdminDashboardProps {
  employees: Employee[];
  allEntries: OTEntry[];
  settings: AppSettings;
  onInspectEmployee: (phone: string) => void;
  onClearEmployeeEmail: (emp: Employee) => Promise<void>;
  onResetEmployeePin: (phone: string, name: string) => void;
  onDeleteEmployeeEntries: (emp: Employee) => Promise<void>;
  onDeleteEmployee: (phone: string, name: string) => Promise<void>;
  onResetAllPins: () => void;
  onResetAdminPassword: () => Promise<void>;
  onChangeAdminPassword: (newHash: string) => Promise<void>;
  onClearEmailJs: () => Promise<void>;
  onClearDeviceCache: () => void;
  onOpenSettings: () => void;
  onExportAllCSV: () => void;
  onExportJSON: () => void;
}

export function AdminDashboard({
  employees,
  allEntries,
  settings,
  onInspectEmployee,
  onClearEmployeeEmail,
  onResetEmployeePin,
  onDeleteEmployeeEntries,
  onDeleteEmployee,
  onResetAllPins,
  onResetAdminPassword,
  onChangeAdminPassword,
  onClearEmailJs,
  onClearDeviceCache,
  onOpenSettings,
  onExportAllCSV,
  onExportJSON,
}: AdminDashboardProps) {
  const [search, setSearch] = useState('');
  const [newAdminPwd, setNewAdminPwd] = useState('');
  const [confirmAdminPwd, setConfirmAdminPwd] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [resetMsg, setResetMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [lockCountTick, setLockCountTick] = useState(0);

  const localLockCount = useMemo(() => {
    void lockCountTick;
    return getQuickLockCount();
  }, [lockCountTick]);

  // Aggregate stats per employee
  const statsByPhone = useMemo(() => {
    const map = new Map<
      string,
      { count: number; hours: number; incentive: number; pay: number }
    >();
    for (const e of allEntries) {
      const key = e.employeePhone ? normalizePhone(e.employeePhone) : '__unassigned__';
      const cur = map.get(key) ?? { count: 0, hours: 0, incentive: 0, pay: 0 };
      cur.count += 1;
      cur.hours = round2(cur.hours + e.hours);
      cur.incentive = round2(cur.incentive + e.incentiveHours);
      cur.pay = round2(cur.incentive * Math.max(0, settings.hourlyWage));
      map.set(key, cur);
    }
    return map;
  }, [allEntries, settings.hourlyWage]);

  const totals = useMemo(() => {
    let totalHours = 0;
    let totalIncentive = 0;
    for (const e of allEntries) {
      totalHours = round2(totalHours + e.hours);
      totalIncentive = round2(totalIncentive + e.incentiveHours);
    }
    return {
      totalHours,
      totalIncentive,
      totalPay: round2(totalIncentive * Math.max(0, settings.hourlyWage)),
    };
  }, [allEntries, settings.hourlyWage]);

  const filteredEmployees = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return employees;
    return employees.filter((emp) => {
      const hay = `${emp.name} ${emp.phone} ${emp.email ?? ''}`.toLowerCase();
      return hay.includes(q);
    });
  }, [employees, search]);

  const handleSaveNewPwd = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetMsg(null);
    if (newAdminPwd.length < 4) {
      setResetMsg({ type: 'err', text: 'รหัสผ่านแอดมินต้องมีอย่างน้อย 4 ตัวอักษร' });
      return;
    }
    if (newAdminPwd !== confirmAdminPwd) {
      setResetMsg({ type: 'err', text: 'รหัสผ่านทั้ง 2 ช่องไม่ตรงกัน' });
      return;
    }
    setBusyId('pwd');
    try {
      const hash = await hashAdminPassword(newAdminPwd);
      await onChangeAdminPassword(hash);
      setNewAdminPwd('');
      setConfirmAdminPwd('');
      setResetMsg({ type: 'ok', text: 'เปลี่ยนรหัสผ่านแอดมินเรียบร้อยแล้ว!' });
    } catch (err) {
      setResetMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'เปลี่ยนรหัสผ่านไม่สำเร็จ',
      });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
      className="space-y-5"
    >
      {/* Admin Hero Overview */}
      <section className="relative overflow-hidden rounded-[28px] bg-gradient-to-br from-slate-900 via-violet-950 to-blue-950 p-5 text-white shadow-xl shadow-violet-950/20 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/20 px-3 py-1 text-[11px] font-bold text-amber-200 ring-1 ring-amber-300/40">
              <ShieldAlert className="h-3.5 w-3.5" />
              โหมดผู้ดูแลระบบ (สิทธิ์เต็ม)
            </span>
            <h2 className="mt-2.5 text-xl font-extrabold sm:text-2xl">
              ศูนย์ควบคุมแอดมิน · WorkTime OT
            </h2>
            <p className="mt-1 text-xs text-violet-100/80">
              ดูและจัดการพนักงานทุกคน, บันทึก/แก้ไข/ลบ OT แทนได้ทั้งหมด, และล้างรหัสผ่านหรือการผูกอีเมลได้ทันที
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onExportAllCSV}
              className="flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-emerald-600 active:scale-95"
            >
              <Download className="h-3.5 w-3.5" />
              CSV ทุกคน
            </button>
            <button
              type="button"
              onClick={onExportJSON}
              className="flex items-center gap-1.5 rounded-xl bg-white/15 px-3 py-2 text-xs font-bold text-white backdrop-blur-sm transition hover:bg-white/25 active:scale-95"
            >
              <Download className="h-3.5 w-3.5" />
              สำรอง JSON
            </button>
            <button
              type="button"
              onClick={onOpenSettings}
              className="flex items-center gap-1.5 rounded-xl bg-white/15 px-3 py-2 text-xs font-bold text-white backdrop-blur-sm transition hover:bg-white/25 active:scale-95"
            >
              <Settings className="h-3.5 w-3.5" />
              ตั้งค่าระบบ / EmailJS
            </button>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-2xl border border-white/15 bg-white/10 p-3.5 backdrop-blur-md">
            <div className="flex items-center gap-1.5 text-xs text-violet-200">
              <Users className="h-3.5 w-3.5 text-sky-300" />
              พนักงานทั้งหมด
            </div>
            <div className="font-num mt-1 text-2xl font-extrabold sm:text-3xl">
              {employees.length}
              <span className="ml-1 text-xs font-semibold text-violet-200">คน</span>
            </div>
          </div>

          <div className="rounded-2xl border border-white/15 bg-white/10 p-3.5 backdrop-blur-md">
            <div className="flex items-center gap-1.5 text-xs text-violet-200">
              <Clock3 className="h-3.5 w-3.5 text-sky-300" />
              ชม.ทำจริงรวม
            </div>
            <div className="font-num mt-1 text-2xl font-extrabold sm:text-3xl">
              {formatHours(totals.totalHours)}
              <span className="ml-1 text-xs font-semibold text-violet-200">ชม.</span>
            </div>
          </div>

          <div className="rounded-2xl border border-amber-300/30 bg-amber-400/15 p-3.5 backdrop-blur-md">
            <div className="flex items-center gap-1.5 text-xs text-amber-100">
              <Flame className="h-3.5 w-3.5 text-amber-300" />
              OT Incentive รวม
            </div>
            <div className="font-num mt-1 text-2xl font-extrabold text-amber-200 sm:text-3xl">
              {formatHours(totals.totalIncentive)}
              <span className="ml-1 text-xs font-semibold text-amber-100/80">ชม.</span>
            </div>
          </div>

          <div className="rounded-2xl border border-emerald-300/30 bg-emerald-400/15 p-3.5 backdrop-blur-md">
            <div className="flex items-center gap-1.5 text-xs text-emerald-100">
              <Wallet className="h-3.5 w-3.5 text-emerald-300" />
              รวมเป็นเงิน ({settings.hourlyWage} บ./ชม.)
            </div>
            <div className="font-num mt-1 text-xl font-extrabold text-emerald-200 sm:text-2xl">
              ฿{formatTHBExact(totals.totalPay)}
            </div>
          </div>
        </div>
      </section>

      {/* Employees Full Management List */}
      <section className="rounded-3xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-[#111a2d] sm:p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-2 text-base font-extrabold text-slate-900 dark:text-white">
              <Users className="h-4.5 w-4.5 text-violet-600 dark:text-violet-400" />
              รายชื่อพนักงานทั้งหมด ({employees.length} คน)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              เห็นอีเมลเต็ม, ยอด OT, เข้าดู/แก้ไขแทนได้, ล้างอีเมล หรือล้าง PIN ได้ทันที
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="ค้นหาชื่อ / เบอร์ / อีเมล..."
                className="w-48 rounded-xl border border-slate-200 bg-slate-50 py-2 pl-8 pr-3 text-xs text-slate-900 outline-none focus:border-violet-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:focus:bg-slate-900 sm:w-56"
              />
            </div>
            <button
              type="button"
              onClick={onOpenSettings}
              className="inline-flex items-center gap-1 rounded-xl bg-blue-600 px-3 py-2 text-xs font-bold text-white transition hover:bg-blue-700 active:scale-95"
            >
              <UserPlus className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">เพิ่มพนักงาน</span>
            </button>
          </div>
        </div>

        {filteredEmployees.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 py-10 text-center text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
            ไม่พบข้อมูลพนักงาน
          </div>
        ) : (
          <div className="space-y-2.5">
            {filteredEmployees.map((emp) => {
              const stat = statsByPhone.get(normalizePhone(emp.phone)) ?? {
                count: 0,
                hours: 0,
                incentive: 0,
                pay: 0,
              };
              const hasLocalPin = Boolean(loadQuickLockConfig(emp.phone));

              return (
                <div
                  key={emp.phone}
                  className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 transition hover:border-violet-300 dark:border-slate-700/80 dark:bg-slate-900/50 dark:hover:border-violet-500/40"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 to-blue-600 text-base font-extrabold text-white shadow-sm">
                        {emp.name.slice(0, 1).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="truncate text-sm font-extrabold text-slate-900 dark:text-white">
                            {emp.name}
                          </span>
                          {hasLocalPin && (
                            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
                              มี PIN เครื่องนี้
                            </span>
                          )}
                        </div>
                        <div className="font-num text-xs font-semibold text-slate-600 dark:text-slate-300">
                          {formatPhoneDisplay(emp.phone)}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                          {emp.email ? (
                            <span className="inline-flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-400">
                              <Mail className="h-3 w-3" />
                              {emp.email}
                              {emp.emailVerified && <CheckCircle2 className="h-3 w-3" />}
                            </span>
                          ) : (
                            <span className="text-slate-400">ยังไม่ผูกอีเมล</span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="text-right">
                      <div className="font-num text-sm font-extrabold text-slate-900 dark:text-white">
                        {formatHours(stat.hours)} ชม.
                        <span className="ml-1.5 text-xs font-bold text-blue-600 dark:text-sky-400">
                          (OT {formatHours(stat.incentive)})
                        </span>
                      </div>
                      <div className="font-num text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                        {stat.count} รายการ
                        {settings.hourlyWage > 0 && ` · ฿${formatTHBExact(stat.pay)}`}
                      </div>
                    </div>
                  </div>

                  {/* Action Buttons */}
                  <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-slate-200/70 pt-2.5 dark:border-slate-700/70">
                    <button
                      type="button"
                      onClick={() => onInspectEmployee(emp.phone)}
                      className="inline-flex items-center gap-1 rounded-xl bg-blue-600 px-3 py-1.5 text-[11px] font-bold text-white transition hover:bg-blue-700 active:scale-95"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      ดู/จัดการ OT
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        onResetEmployeePin(emp.phone, emp.name);
                        setLockCountTick((t) => t + 1);
                      }}
                      className="inline-flex items-center gap-1 rounded-xl border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] font-bold text-amber-800 transition hover:bg-amber-100 active:scale-95 dark:border-amber-500/30 dark:bg-amber-950/30 dark:text-amber-300"
                    >
                      <ShieldOff className="h-3.5 w-3.5" />
                      ล้าง PIN/สแกน
                    </button>

                    {emp.email && (
                      <button
                        type="button"
                        disabled={busyId === `email-${emp.phone}`}
                        onClick={async () => {
                          if (!window.confirm(`ต้องการล้างอีเมลที่ผูกไว้ของ "${emp.name}" หรือไม่?\n(ผู้ใช้จะสามารถผูกอีเมลใหม่ด้วย OTP ได้ทันที)`)) return;
                          setBusyId(`email-${emp.phone}`);
                          try {
                            await onClearEmployeeEmail(emp);
                          } finally {
                            setBusyId(null);
                          }
                        }}
                        className="inline-flex items-center gap-1 rounded-xl border border-sky-200 bg-sky-50 px-2.5 py-1.5 text-[11px] font-bold text-sky-800 transition hover:bg-sky-100 active:scale-95 dark:border-sky-500/30 dark:bg-sky-950/30 dark:text-sky-300"
                      >
                        <MailX className="h-3.5 w-3.5" />
                        ล้างอีเมลที่ผูก
                      </button>
                    )}

                    {stat.count > 0 && (
                      <button
                        type="button"
                        disabled={busyId === `ot-${emp.phone}`}
                        onClick={async () => {
                          if (!window.confirm(`ยืนยันลบรายการ OT ทั้งหมด (${stat.count} รายการ) ของ "${emp.name}"?\nไม่สามารถย้อนกลับได้`)) return;
                          setBusyId(`ot-${emp.phone}`);
                          try {
                            await onDeleteEmployeeEntries(emp);
                          } finally {
                            setBusyId(null);
                          }
                        }}
                        className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] font-bold text-rose-700 transition hover:bg-rose-100 active:scale-95 dark:border-rose-500/30 dark:bg-rose-950/30 dark:text-rose-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        ลบ OT ({stat.count})
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        if (!window.confirm(`ต้องการลบพนักงาน "${emp.name}" ออกจากระบบหรือไม่?`)) return;
                        onDeleteEmployee(emp.phone, emp.name);
                      }}
                      className="ml-auto inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-bold text-rose-600 transition hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/30"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      ลบพนักงาน
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Security & Password Reset Center */}
      <section className="rounded-3xl border border-rose-200/80 bg-white p-4 shadow-sm dark:border-rose-500/30 dark:bg-[#111a2d] sm:p-5">
        <h3 className="flex items-center gap-2 text-base font-extrabold text-slate-900 dark:text-white">
          <KeyRound className="h-4.5 w-4.5 text-rose-600 dark:text-rose-400" />
          จัดการและล้างรหัสทั้งหมด (Admin Reset Center)
        </h3>
        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
          รีเซ็ตรหัสผ่านแอดมิน, ล้าง PIN / ลายนิ้วมือ, และล้างค่าแคชบนอุปกรณ์นี้ได้ครบทุกจุด
        </p>

        <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => {
              if (!window.confirm('ล้างรหัส PIN และลายนิ้วมือ/ใบหน้าของทุกคนบนเครื่องนี้ทั้งหมดหรือไม่?')) return;
              onResetAllPins();
              setLockCountTick((t) => t + 1);
            }}
            className="flex items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50/70 p-3.5 text-left transition hover:bg-amber-100 active:scale-[0.98] dark:border-amber-500/30 dark:bg-amber-950/25"
          >
            <div>
              <div className="text-xs font-extrabold text-amber-900 dark:text-amber-200">
                ล้าง PIN &amp; สแกนนิ้ว/ใบหน้าทั้งหมด
              </div>
              <div className="text-[11px] text-amber-700/80 dark:text-amber-300/80">
                พบข้อมูลล็อกบนเครื่องนี้ {localLockCount} บัญชี
              </div>
            </div>
            <ShieldOff className="h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />
          </button>

          <button
            type="button"
            disabled={busyId === 'reset-admin'}
            onClick={async () => {
              if (!window.confirm('ต้องการรีเซ็ตรหัสผ่านแอดมินกลับเป็นค่าเริ่มต้น "1234" หรือไม่?')) return;
              setBusyId('reset-admin');
              try {
                await onResetAdminPassword();
                setResetMsg({ type: 'ok', text: 'รีเซ็ตรหัสผ่านแอดมินกลับเป็น 1234 เรียบร้อยแล้ว' });
              } finally {
                setBusyId(null);
              }
            }}
            className="flex items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50/70 p-3.5 text-left transition hover:bg-rose-100 active:scale-[0.98] dark:border-rose-500/30 dark:bg-rose-950/25"
          >
            <div>
              <div className="text-xs font-extrabold text-rose-900 dark:text-rose-200">
                รีเซ็ตรหัสแอดมินกลับเป็น 1234
              </div>
              <div className="text-[11px] text-rose-700/80 dark:text-rose-300/80">
                {settings.adminPasswordHash ? 'กำลังใช้รหัสผ่านที่ตั้งเอง' : 'กำลังใช้รหัสเริ่มต้น 1234'}
              </div>
            </div>
            <RotateCcw className="h-5 w-5 shrink-0 text-rose-600 dark:text-rose-400" />
          </button>

          <button
            type="button"
            onClick={() => {
              if (!window.confirm('ล้างข้อมูลการจดจำเครื่องนี้, ประวัติข้าม PIN, และ OTP ค้างทั้งหมดหรือไม่?')) return;
              onClearDeviceCache();
              setResetMsg({ type: 'ok', text: 'ล้างข้อมูลจดจำเครื่องและ OTP ค้างบนอุปกรณ์นี้แล้ว' });
            }}
            className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-3.5 text-left transition hover:bg-slate-100 active:scale-[0.98] dark:border-slate-700 dark:bg-slate-900/60"
          >
            <div>
              <div className="text-xs font-extrabold text-slate-900 dark:text-white">
                ล้างการจดจำเครื่อง &amp; OTP ค้าง
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                ทำให้เครื่องนี้กลับเป็นสถานะเริ่มใช้งานใหม่
              </div>
            </div>
            <RotateCcw className="h-5 w-5 shrink-0 text-slate-500" />
          </button>

          <button
            type="button"
            disabled={busyId === 'clear-emailjs'}
            onClick={async () => {
              if (!window.confirm('ต้องการล้างค่า EmailJS เพื่อกลับไปใช้โหมดทดสอบ OTP หรือไม่?')) return;
              setBusyId('clear-emailjs');
              try {
                await onClearEmailJs();
                setResetMsg({ type: 'ok', text: 'ล้างค่า EmailJS เรียบร้อยแล้ว (กลับโหมดทดสอบ)' });
              } finally {
                setBusyId(null);
              }
            }}
            className="flex items-center justify-between gap-3 rounded-2xl border border-sky-200 bg-sky-50/70 p-3.5 text-left transition hover:bg-sky-100 active:scale-[0.98] dark:border-sky-500/30 dark:bg-sky-950/25"
          >
            <div>
              <div className="text-xs font-extrabold text-sky-900 dark:text-sky-200">
                ล้างค่า EmailJS (OTP เมล)
              </div>
              <div className="text-[11px] text-sky-700/80 dark:text-sky-300/80">
                {settings.emailjsServiceId ? `ใช้งานอยู่: ${settings.emailjsServiceId}` : 'ยังไม่ตั้งค่า'}
              </div>
            </div>
            <MailX className="h-5 w-5 shrink-0 text-sky-600 dark:text-sky-400" />
          </button>
        </div>

        {/* Change Admin Password inline */}
        <form
          onSubmit={handleSaveNewPwd}
          className="mt-4 rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-700 dark:bg-slate-900/50"
        >
          <div className="mb-2 text-xs font-bold text-slate-700 dark:text-slate-200">
            ตั้งรหัสผ่านแอดมินใหม่
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <input
              type="password"
              value={newAdminPwd}
              onChange={(e) => setNewAdminPwd(e.target.value)}
              placeholder="รหัสใหม่ (อย่างน้อย 4 ตัว)"
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:focus:bg-slate-900"
            />
            <input
              type="password"
              value={confirmAdminPwd}
              onChange={(e) => setConfirmAdminPwd(e.target.value)}
              placeholder="ยืนยันรหัสใหม่"
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:focus:bg-slate-900"
            />
            <button
              type="submit"
              disabled={busyId === 'pwd'}
              className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white transition hover:bg-slate-800 dark:bg-violet-600 dark:hover:bg-violet-500"
            >
              {busyId === 'pwd' ? 'กำลังบันทึก...' : 'บันทึกรหัสแอดมิน'}
            </button>
          </div>
        </form>

        {resetMsg && (
          <div
            className={`mt-3 rounded-xl px-3.5 py-2 text-xs font-semibold ${
              resetMsg.type === 'ok'
                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                : 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300'
            }`}
          >
            {resetMsg.text}
          </div>
        )}
      </section>
    </motion.div>
  );
}
