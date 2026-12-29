import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Check,
  Cloud,
  CloudOff,
  Copy,
  Database,
  Download,
  Edit3,
  KeyRound,
  Mail,
  Moon,
  Phone,
  Sun,
  Trash2,
  Upload,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type {
  AppSettings,
  Employee,
  FirebaseConfigInput,
  OTEntry,
  SyncMode,
  SyncStatus,
} from '../types/ot';
import { formatHours, parseFirebaseConfigSnippet, round2 } from '../utils/time';
import { formatPhoneDisplay, hashAdminPassword, isValidPhone, normalizePhone } from '../utils/auth';
import { maskEmailHint } from '../services/otpService';
import { TimePicker24 } from './TimePicker24';
import { RateSelector } from './RateSelector';

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  settings: AppSettings;
  onSaveSettings: (next: AppSettings) => Promise<void>;
  employees: Employee[];
  allEntries: OTEntry[];
  onAddEmployee: (name: string, phone: string) => Promise<void>;
  onUpdateEmployee: (oldPhone: string, name: string, newPhone: string) => Promise<void>;
  onDeleteEmployee: (phone: string) => Promise<void>;
  syncMode: SyncMode;
  syncStatus: SyncStatus;
  activeProjectId: string | null;
  configSource: 'env' | 'storage' | 'none';
  onConnectFirebase: (cfg: FirebaseConfigInput) => Promise<void>;
  onDisconnectFirebase: () => Promise<void>;
  onExportCSV: (scope: 'all' | 'current') => void;
  onExportJSON: () => void;
  onImportEntries: (entries: OTEntry[]) => Promise<void>;
  onClearLocalData: () => void;
}

const FIRESTORE_RULES_SNIPPET = `// ดูไฟล์ firestore.rules ในโปรเจกต์สำหรับกติกาฉบับเต็ม
// รองรับ collections: otEntries, employees, appSettings/default`;

export function SettingsModal({
  open,
  onClose,
  settings,
  onSaveSettings,
  employees,
  allEntries,
  onAddEmployee,
  onUpdateEmployee,
  onDeleteEmployee,
  syncMode,
  syncStatus,
  activeProjectId,
  configSource,
  onConnectFirebase,
  onDisconnectFirebase,
  onExportCSV,
  onExportJSON,
  onImportEntries,
  onClearLocalData,
}: SettingsModalProps) {
  const [tab, setTab] = useState<'employees' | 'general' | 'firebase' | 'data'>('employees');
  const [draftSettings, setDraftSettings] = useState<AppSettings>(settings);
  const [savingSettings, setSavingSettings] = useState(false);

  // Employee form states
  const [empName, setEmpName] = useState('');
  const [empPhone, setEmpPhone] = useState('');
  const [empSaving, setEmpSaving] = useState(false);
  const [empMsg, setEmpMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [editingPhone, setEditingPhone] = useState<string | null>(null);
  const [editEmpName, setEditEmpName] = useState('');
  const [editEmpPhone, setEditEmpPhone] = useState('');

  // Admin password change states
  const [newPwd, setNewPwd] = useState('');
  const [confirmPwd, setConfirmPwd] = useState('');
  const [pwdMsg, setPwdMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [savingPwd, setSavingPwd] = useState(false);

  // EmailJS save states
  const [savingEmailJs, setSavingEmailJs] = useState(false);
  const [emailJsMsg, setEmailJsMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Firebase states
  const [snippet, setSnippet] = useState('');
  const [fbForm, setFbForm] = useState<FirebaseConfigInput>({
    apiKey: '',
    authDomain: '',
    projectId: '',
    storageBucket: '',
    messagingSenderId: '',
    appId: '',
  });
  const [fbMsg, setFbMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [copiedRules, setCopiedRules] = useState(false);

  useEffect(() => {
    if (open) {
      setDraftSettings(settings);
      setEmpMsg(null);
      setPwdMsg(null);
      setEmailJsMsg(null);
      setFbMsg(null);
      setEditingPhone(null);
      setNewPwd('');
      setConfirmPwd('');
    }
    // Reset draft and messages only when modal opens, never wipe typed values mid-edit
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Aggregate OT stats per employee phone
  const statsByPhone = new Map<string, { count: number; hours: number; incentive: number }>();
  for (const e of allEntries) {
    const key = e.employeePhone ? normalizePhone(e.employeePhone) : '__unassigned__';
    const cur = statsByPhone.get(key) ?? { count: 0, hours: 0, incentive: 0 };
    cur.count += 1;
    cur.hours = round2(cur.hours + e.hours);
    cur.incentive = round2(cur.incentive + e.incentiveHours);
    statsByPhone.set(key, cur);
  }

  const handleAddEmployeeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setEmpMsg(null);
    const name = empName.trim();
    const phone = normalizePhone(empPhone);
    if (!name) {
      setEmpMsg({ type: 'err', text: 'กรุณากรอกชื่อพนักงาน' });
      return;
    }
    if (!isValidPhone(phone)) {
      setEmpMsg({ type: 'err', text: 'เบอร์โทรไม่ถูกต้อง (กรุณากรอกตัวเลข 9–12 หลัก)' });
      return;
    }
    if (employees.some((emp) => normalizePhone(emp.phone) === phone)) {
      setEmpMsg({ type: 'err', text: 'เบอร์โทรนี้มีอยู่ในระบบแล้ว' });
      return;
    }
    setEmpSaving(true);
    try {
      await onAddEmployee(name, phone);
      setEmpName('');
      setEmpPhone('');
      setEmpMsg({ type: 'ok', text: `เพิ่มพนักงาน "${name}" เรียบร้อยแล้ว` });
    } catch (err) {
      setEmpMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'เพิ่มพนักงานไม่สำเร็จ',
      });
    } finally {
      setEmpSaving(false);
    }
  };

  const handleSaveEmployeeEdit = async (oldPhone: string) => {
    setEmpMsg(null);
    const name = editEmpName.trim();
    const nextPhone = normalizePhone(editEmpPhone);
    if (!name) {
      setEmpMsg({ type: 'err', text: 'กรุณากรอกชื่อพนักงาน' });
      return;
    }
    if (!isValidPhone(nextPhone)) {
      setEmpMsg({ type: 'err', text: 'เบอร์โทรไม่ถูกต้อง (กรุณากรอกตัวเลข 9–12 หลัก)' });
      return;
    }
    if (
      nextPhone !== oldPhone &&
      employees.some((emp) => normalizePhone(emp.phone) === nextPhone)
    ) {
      setEmpMsg({ type: 'err', text: 'เบอร์โทรใหม่ซ้ำกับพนักงานคนอื่น' });
      return;
    }
    setEmpSaving(true);
    try {
      await onUpdateEmployee(oldPhone, name, nextPhone);
      setEditingPhone(null);
      setEmpMsg({ type: 'ok', text: 'อัปเดตข้อมูลพนักงานเรียบร้อยแล้ว' });
    } catch (err) {
      setEmpMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'แก้ไขไม่สำเร็จ',
      });
    } finally {
      setEmpSaving(false);
    }
  };

  const handleChangeAdminPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwdMsg(null);
    if (newPwd.length < 4) {
      setPwdMsg({ type: 'err', text: 'รหัสผ่านแอดมินต้องมีอย่างน้อย 4 ตัวอักษร' });
      return;
    }
    if (newPwd !== confirmPwd) {
      setPwdMsg({ type: 'err', text: 'รหัสผ่านและการยืนยันไม่ตรงกัน' });
      return;
    }
    setSavingPwd(true);
    try {
      const hash = await hashAdminPassword(newPwd);
      const nextSettings: AppSettings = { ...draftSettings, adminPasswordHash: hash };
      await onSaveSettings(nextSettings);
      setDraftSettings(nextSettings);
      setNewPwd('');
      setConfirmPwd('');
      setPwdMsg({ type: 'ok', text: 'เปลี่ยนรหัสผ่านแอดมินเรียบร้อยแล้ว!' });
    } catch {
      setPwdMsg({ type: 'err', text: 'บันทึกรหัสผ่านไม่สำเร็จ' });
    } finally {
      setSavingPwd(false);
    }
  };

  const handleParseSnippet = () => {
    const parsed = parseFirebaseConfigSnippet(snippet);
    if (!parsed) {
      setFbMsg({ type: 'err', text: 'ไม่พบ apiKey, projectId หรือ appId ในข้อความที่วาง' });
      return;
    }
    setFbForm({
      apiKey: parsed.apiKey ?? '',
      authDomain: parsed.authDomain ?? `${parsed.projectId}.firebaseapp.com`,
      projectId: parsed.projectId ?? '',
      storageBucket: parsed.storageBucket ?? `${parsed.projectId}.firebasestorage.app`,
      messagingSenderId: parsed.messagingSenderId ?? '',
      appId: parsed.appId ?? '',
    });
    setFbMsg({ type: 'ok', text: 'ดึงค่าคอนฟิกสำเร็จ กด "เชื่อมต่อ Firebase" ได้เลย' });
  };

  const handleConnect = async () => {
    if (!fbForm.apiKey.trim() || !fbForm.projectId.trim() || !fbForm.appId.trim()) {
      setFbMsg({ type: 'err', text: 'กรุณากรอก apiKey, projectId และ appId ให้ครบ' });
      return;
    }
    setConnecting(true);
    setFbMsg(null);
    try {
      await onConnectFirebase({
        apiKey: fbForm.apiKey.trim(),
        authDomain: fbForm.authDomain.trim() || `${fbForm.projectId.trim()}.firebaseapp.com`,
        projectId: fbForm.projectId.trim(),
        storageBucket:
          fbForm.storageBucket.trim() || `${fbForm.projectId.trim()}.firebasestorage.app`,
        messagingSenderId: fbForm.messagingSenderId.trim(),
        appId: fbForm.appId.trim(),
      });
      setFbMsg({ type: 'ok', text: 'เชื่อมต่อ Firebase Firestore เรียบร้อยแล้ว!' });
    } catch (err) {
      setFbMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'เชื่อมต่อไม่สำเร็จ',
      });
    } finally {
      setConnecting(false);
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (!Array.isArray(parsed)) throw new Error('ไฟล์ไม่ถูกต้อง');
      await onImportEntries(parsed as OTEntry[]);
      setFbMsg({ type: 'ok', text: `นำเข้าข้อมูล ${parsed.length} รายการเรียบร้อย` });
    } catch {
      setFbMsg({ type: 'err', text: 'ไม่สามารถอ่านไฟล์ JSON ได้' });
    }
    e.target.value = '';
  };

  const copyRules = async () => {
    await navigator.clipboard.writeText(FIRESTORE_RULES_SNIPPET);
    setCopiedRules(true);
    setTimeout(() => setCopiedRules(false), 1800);
  };

  const handleSaveEmailJs = async () => {
    setEmailJsMsg(null);
    const serviceId = draftSettings.emailjsServiceId?.trim() ?? '';
    const templateId = draftSettings.emailjsTemplateId?.trim() ?? '';
    const publicKey = draftSettings.emailjsPublicKey?.trim() ?? '';
    if (!serviceId || !templateId || !publicKey) {
      setEmailJsMsg({
        type: 'err',
        text: 'กรุณากรอก Service ID, Template ID และ Public Key ให้ครบทั้ง 3 ช่อง',
      });
      return;
    }
    setSavingEmailJs(true);
    try {
      const next: AppSettings = {
        ...draftSettings,
        emailjsServiceId: serviceId,
        emailjsTemplateId: templateId,
        emailjsPublicKey: publicKey,
      };
      await onSaveSettings(next);
      setDraftSettings(next);
      setEmailJsMsg({
        type: 'ok',
        text: 'บันทึกและเปิดใช้การส่งรหัส OTP ทางอีเมลจริงเรียบร้อยแล้ว!',
      });
    } catch (err) {
      setEmailJsMsg({
        type: 'err',
        text:
          err instanceof Error
            ? `บันทึกลง Firebase ไม่สำเร็จ: ${err.message} (กรุณา Publish ไฟล์ firestore.rules ล่าสุด)`
            : 'บันทึกลง Firebase ไม่สำเร็จ',
      });
    } finally {
      setSavingEmailJs(false);
    }
  };

  const saveGeneral = async () => {
    setSavingSettings(true);
    setEmailJsMsg(null);
    try {
      await onSaveSettings(draftSettings);
      onClose();
    } catch (err) {
      setEmailJsMsg({
        type: 'err',
        text:
          err instanceof Error
            ? `บันทึกลง Firebase ไม่สำเร็จ: ${err.message} (กรุณา Publish ไฟล์ firestore.rules ล่าสุด)`
            : 'บันทึกไม่สำเร็จ กรุณาลองใหม่อีกครั้ง',
      });
    } finally {
      setSavingSettings(false);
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
            className="absolute inset-0 bg-slate-950/55 backdrop-blur-sm"
          />

          <motion.div
            initial={{ opacity: 0, y: 40, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 30, scale: 0.96 }}
            transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
            className="relative z-10 flex max-h-[92dvh] w-full max-w-xl flex-col overflow-hidden rounded-t-[28px] border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-[#111a2d] sm:rounded-[28px]"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 dark:border-slate-800">
              <div>
                <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
                  ตั้งค่าผู้ดูแลระบบ (แอดมิน)
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  จัดการรายชื่อพนักงาน รหัสผ่านแอดมิน ค่าเริ่มต้น และ Firebase
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-600 transition hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
                aria-label="ปิดหน้าต่าง"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>

            {/* Tabs */}
            <div className="grid grid-cols-4 gap-1 border-b border-slate-100 bg-slate-50/70 p-1.5 dark:border-slate-800 dark:bg-slate-900/50">
              {[
                { id: 'employees' as const, label: 'พนักงาน' },
                { id: 'general' as const, label: 'ทั่วไป/รหัส' },
                { id: 'firebase' as const, label: 'Firebase' },
                { id: 'data' as const, label: 'สำรอง' },
              ].map((t) => {
                const active = tab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      if (t.id === 'general') setDraftSettings(settings);
                      setTab(t.id);
                      setFbMsg(null);
                      setEmpMsg(null);
                    }}
                    className={`relative rounded-xl py-2 text-xs font-bold transition ${
                      active
                        ? 'text-blue-700 dark:text-sky-300'
                        : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="settings-tab-pill"
                        className="absolute inset-0 -z-0 rounded-xl bg-white shadow-sm dark:bg-slate-800"
                      />
                    )}
                    <span className="relative z-10">{t.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Body */}
            <div className="slim-scroll flex-1 overflow-y-auto p-5">
              {/* EMPLOYEES TAB */}
              {tab === 'employees' && (
                <div className="space-y-4">
                  {/* Add employee form: Name + Phone only */}
                  <form
                    onSubmit={handleAddEmployeeSubmit}
                    className="rounded-2xl border border-blue-200/80 bg-blue-50/40 p-4 dark:border-sky-500/30 dark:bg-slate-900/60"
                  >
                    <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                      <UserPlus className="h-4 w-4 text-blue-600 dark:text-sky-400" />
                      เพิ่มพนักงานใหม่
                    </h3>
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                          ชื่อพนักงาน *
                        </label>
                        <input
                          type="text"
                          maxLength={80}
                          value={empName}
                          onChange={(e) => setEmpName(e.target.value)}
                          placeholder="เช่น สมชาย ใจดี"
                          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                          เบอร์โทรศัพท์ * (ใช้เข้าระบบ)
                        </label>
                        <input
                          type="tel"
                          inputMode="tel"
                          value={empPhone}
                          onChange={(e) => setEmpPhone(e.target.value)}
                          placeholder="เช่น 081-234-5678"
                          className="font-num w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-bold text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                        />
                      </div>
                    </div>

                    {empMsg && (
                      <div
                        className={`mt-2.5 rounded-xl px-3 py-2 text-xs font-semibold ${
                          empMsg.type === 'ok'
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                            : 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300'
                        }`}
                      >
                        {empMsg.text}
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={empSaving}
                      className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl bg-blue-600 py-2.5 text-xs font-bold text-white shadow-sm shadow-blue-600/25 transition hover:bg-blue-700 active:scale-[0.98] disabled:opacity-60"
                    >
                      <UserPlus className="h-4 w-4" />
                      {empSaving ? 'กำลังเพิ่ม...' : 'เพิ่มข้อมูลพนักงาน'}
                    </button>
                  </form>

                  {/* Employee list */}
                  <div>
                    <div className="mb-2.5 flex items-center justify-between">
                      <span className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-300">
                        <Users className="h-3.5 w-3.5 text-slate-400" />
                        รายชื่อพนักงานทั้งหมด ({employees.length} คน)
                      </span>
                      <button
                        type="button"
                        onClick={() => onExportCSV('all')}
                        className="flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700 transition hover:bg-emerald-100 dark:bg-emerald-500/15 dark:text-emerald-300"
                      >
                        <Download className="h-3 w-3" />
                        CSV ทุกคน
                      </button>
                    </div>

                    {employees.length === 0 ? (
                      <div className="rounded-2xl border border-dashed border-slate-300 py-8 text-center text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
                        ยังไม่มีรายชื่อพนักงาน — กรอกชื่อและเบอร์โทรด้านบนเพื่อเพิ่มได้เลย
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {employees.map((emp) => {
                          const stat = statsByPhone.get(normalizePhone(emp.phone));
                          const isEditing = editingPhone === emp.phone;
                          return (
                            <div
                              key={emp.phone}
                              className="rounded-2xl border border-slate-200 bg-white p-3 dark:border-slate-700/80 dark:bg-slate-900/50"
                            >
                              {!isEditing ? (
                                <div className="flex items-center justify-between gap-3">
                                  <div className="flex min-w-0 items-center gap-3">
                                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-sky-500 text-sm font-extrabold text-white">
                                      {emp.name.slice(0, 1).toUpperCase()}
                                    </div>
                                    <div className="min-w-0">
                                      <div className="truncate text-sm font-bold text-slate-900 dark:text-white">
                                        {emp.name}
                                      </div>
                                      <div className="font-num flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                                        <span className="flex items-center gap-1">
                                          <Phone className="h-3 w-3" />
                                          {formatPhoneDisplay(emp.phone)}
                                        </span>
                                        {emp.email && (
                                          <span className="flex items-center gap-1 text-[11px] text-emerald-600 dark:text-emerald-400">
                                            <Mail className="h-3 w-3" />
                                            {maskEmailHint(emp.email)}
                                          </span>
                                        )}
                                      </div>
                                    </div>
                                  </div>

                                  <div className="flex shrink-0 items-center gap-2">
                                    {stat && (
                                      <div className="hidden text-right sm:block">
                                        <div className="font-num text-xs font-bold text-slate-800 dark:text-slate-200">
                                          {formatHours(stat.hours)} ชม.
                                        </div>
                                        <div className="text-[10px] text-slate-400">
                                          {stat.count} ช่วง · OT {formatHours(stat.incentive)}
                                        </div>
                                      </div>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingPhone(emp.phone);
                                        setEditEmpName(emp.name);
                                        setEditEmpPhone(formatPhoneDisplay(emp.phone));
                                        setEmpMsg(null);
                                      }}
                                      aria-label="แก้ไขพนักงาน"
                                      className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition hover:bg-blue-50 hover:text-blue-600 dark:hover:bg-sky-500/15 dark:hover:text-sky-400"
                                    >
                                      <Edit3 className="h-4 w-4" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        if (window.confirm(`ต้องการลบพนักงาน "${emp.name}" หรือไม่? (ประวัติ OT เดิมจะยังอยู่)`)) {
                                          onDeleteEmployee(emp.phone);
                                        }
                                      }}
                                      aria-label="ลบพนักงาน"
                                      className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/15 dark:hover:text-rose-400"
                                    >
                                      <Trash2 className="h-4 w-4" />
                                    </button>
                                  </div>
                                </div>
                              ) : (
                                <div className="space-y-2.5">
                                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                                    <input
                                      type="text"
                                      maxLength={80}
                                      value={editEmpName}
                                      onChange={(e) => setEditEmpName(e.target.value)}
                                      placeholder="ชื่อพนักงาน"
                                      className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm font-medium text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                                    />
                                    <input
                                      type="tel"
                                      inputMode="tel"
                                      value={editEmpPhone}
                                      onChange={(e) => setEditEmpPhone(e.target.value)}
                                      placeholder="เบอร์โทร"
                                      className="font-num rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm font-bold text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                                    />
                                  </div>
                                  <div className="flex justify-end gap-2">
                                    <button
                                      type="button"
                                      onClick={() => setEditingPhone(null)}
                                      className="rounded-lg border border-slate-200 px-3 py-1 text-xs font-bold text-slate-600 dark:border-slate-700 dark:text-slate-300"
                                    >
                                      ยกเลิก
                                    </button>
                                    <button
                                      type="button"
                                      disabled={empSaving}
                                      onClick={() => handleSaveEmployeeEdit(emp.phone)}
                                      className="flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1 text-xs font-bold text-white hover:bg-blue-700"
                                    >
                                      <Check className="h-3.5 w-3.5" />
                                      บันทึก
                                    </button>
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* GENERAL & ADMIN PASSWORD TAB */}
              {tab === 'general' && (
                <div className="space-y-5">
                  {/* Change Admin Password Card */}
                  <form
                    onSubmit={handleChangeAdminPassword}
                    className="rounded-2xl border border-amber-200/80 bg-amber-50/50 p-4 dark:border-amber-500/30 dark:bg-amber-950/20"
                  >
                    <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                      <KeyRound className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                      เปลี่ยนรหัสผ่านแอดมิน (หน้าตั้งค่า)
                    </h3>
                    {!settings.adminPasswordHash && (
                      <p className="mt-1 text-[11px] font-medium text-amber-800 dark:text-amber-300">
                        ตอนนี้กำลังใช้รหัสเริ่มต้น <strong>1234</strong> — แนะนำให้เปลี่ยนเป็นรหัสผ่านใหม่ทันทีครับ
                      </p>
                    )}
                    <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <input
                        type="password"
                        value={newPwd}
                        onChange={(e) => setNewPwd(e.target.value)}
                        placeholder="รหัสผ่านใหม่ (อย่างน้อย 4 ตัว)"
                        className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                      />
                      <input
                        type="password"
                        value={confirmPwd}
                        onChange={(e) => setConfirmPwd(e.target.value)}
                        placeholder="ยืนยันรหัสผ่านใหม่"
                        className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                      />
                    </div>
                    {pwdMsg && (
                      <p
                        className={`mt-2 text-xs font-semibold ${
                          pwdMsg.type === 'ok'
                            ? 'text-emerald-700 dark:text-emerald-300'
                            : 'text-rose-600 dark:text-rose-300'
                        }`}
                      >
                        {pwdMsg.text}
                      </p>
                    )}
                    <button
                      type="submit"
                      disabled={savingPwd}
                      className="mt-2.5 rounded-xl bg-amber-600 px-4 py-2 text-xs font-bold text-white transition hover:bg-amber-700 active:scale-95 disabled:opacity-60"
                    >
                      {savingPwd ? 'กำลังบันทึก...' : 'บันทึกรหัสผ่านใหม่'}
                    </button>
                  </form>

                  {/* EmailJS OTP Delivery Configuration */}
                  {(() => {
                    const emailJsConfigured = Boolean(
                      (settings.emailjsServiceId?.trim() &&
                        settings.emailjsTemplateId?.trim() &&
                        settings.emailjsPublicKey?.trim()) ||
                        (import.meta.env.VITE_EMAILJS_SERVICE_ID &&
                          import.meta.env.VITE_EMAILJS_TEMPLATE_ID &&
                          import.meta.env.VITE_EMAILJS_PUBLIC_KEY)
                    );
                    return (
                      <div className="rounded-2xl border border-blue-200/80 bg-blue-50/50 p-4 dark:border-sky-500/30 dark:bg-sky-950/20">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                            <Mail className="h-4 w-4 text-blue-600 dark:text-sky-400" />
                            ตั้งค่าส่งรหัส OTP ทางอีเมลจริง (EmailJS)
                          </h3>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                              emailJsConfigured
                                ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
                                : 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300'
                            }`}
                          >
                            {emailJsConfigured ? 'เปิดใช้งานแล้ว' : 'ยังไม่ตั้งค่า (โหมดทดสอบ)'}
                          </span>
                        </div>
                        <p className="mt-1.5 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
                          เลือก Template แบบ <strong>One-Time Password</strong> บน{' '}
                          <span className="font-semibold">emailjs.com</span> (รองรับทั้ง{' '}
                          <code className="font-mono">{'{{to_email}}'}</code>/<code className="font-mono">{'{{email}}'}</code> และ{' '}
                          <code className="font-mono">{'{{otp_code}}'}</code>/<code className="font-mono">{'{{passcode}}'}</code>)
                        </p>
                        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
                          <input
                            type="text"
                            value={draftSettings.emailjsServiceId ?? ''}
                            onChange={(e) => {
                              setDraftSettings({ ...draftSettings, emailjsServiceId: e.target.value });
                              setEmailJsMsg(null);
                            }}
                            placeholder="Service ID (service_...)"
                            className="font-mono rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:focus:bg-slate-900"
                          />
                          <input
                            type="text"
                            value={draftSettings.emailjsTemplateId ?? ''}
                            onChange={(e) => {
                              setDraftSettings({ ...draftSettings, emailjsTemplateId: e.target.value });
                              setEmailJsMsg(null);
                            }}
                            placeholder="Template ID (template_...)"
                            className="font-mono rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:focus:bg-slate-900"
                          />
                          <input
                            type="text"
                            value={draftSettings.emailjsPublicKey ?? ''}
                            onChange={(e) => {
                              setDraftSettings({ ...draftSettings, emailjsPublicKey: e.target.value });
                              setEmailJsMsg(null);
                            }}
                            placeholder="Public Key"
                            className="font-mono rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:focus:bg-slate-900"
                          />
                        </div>
                        {emailJsMsg && (
                          <p
                            className={`mt-2 rounded-xl px-3 py-2 text-xs font-semibold ${
                              emailJsMsg.type === 'ok'
                                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                                : 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300'
                            }`}
                          >
                            {emailJsMsg.text}
                          </p>
                        )}
                        <button
                          type="button"
                          disabled={savingEmailJs}
                          onClick={handleSaveEmailJs}
                          className="mt-2.5 inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white shadow-sm shadow-blue-600/20 transition hover:bg-blue-700 active:scale-95 disabled:opacity-60"
                        >
                          <Check className="h-3.5 w-3.5" />
                          {savingEmailJs ? 'กำลังบันทึก...' : 'บันทึกค่า EmailJS'}
                        </button>
                      </div>
                    );
                  })()}

                  {/* General app defaults */}
                  <div className="space-y-4">
                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                        ชื่อทีม / บริษัท
                      </label>
                      <input
                        type="text"
                        maxLength={60}
                        value={draftSettings.displayName}
                        onChange={(e) =>
                          setDraftSettings({ ...draftSettings, displayName: e.target.value })
                        }
                        placeholder="เช่น ทีมฝ่ายผลิต / ชื่อบริษัท"
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-medium text-slate-900 outline-none focus:border-blue-500 focus:bg-white dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:focus:border-sky-400 dark:focus:bg-slate-900"
                      />
                    </div>

                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                        ค่าจ้างต่อชั่วโมง (บาท/ชม. — ใส่ 0 เพื่อซ่อนยอดเงิน)
                      </label>
                      <input
                        type="number"
                        min="0"
                        max="100000"
                        step="1"
                        value={draftSettings.hourlyWage}
                        onChange={(e) =>
                          setDraftSettings({
                            ...draftSettings,
                            hourlyWage: Math.min(100000, Math.max(0, Number(e.target.value) || 0)),
                          })
                        }
                        className="font-num w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-bold text-slate-900 outline-none focus:border-blue-500 focus:bg-white dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:focus:border-sky-400 dark:focus:bg-slate-900"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <TimePicker24
                        compact
                        label="เวลาเริ่มเริ่มต้น"
                        value={draftSettings.defaultStartTime}
                        onChange={(val) =>
                          setDraftSettings({ ...draftSettings, defaultStartTime: val })
                        }
                      />
                      <TimePicker24
                        compact
                        label="เวลาสิ้นสุดเริ่มต้น"
                        value={draftSettings.defaultEndTime}
                        onChange={(val) =>
                          setDraftSettings({ ...draftSettings, defaultEndTime: val })
                        }
                      />
                    </div>

                    <div>
                      <span className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                        อัตรา OT Incentive เริ่มต้น
                      </span>
                      <RateSelector
                        value={draftSettings.defaultRate}
                        onChange={(rate) =>
                          setDraftSettings({ ...draftSettings, defaultRate: rate })
                        }
                        layoutId="settings-default-rate"
                      />
                    </div>

                    <div>
                      <span className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                        โหมดหน้าจอ
                      </span>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setDraftSettings({ ...draftSettings, theme: 'light' })}
                          className={`flex items-center justify-center gap-2 rounded-xl border py-2.5 text-xs font-bold transition ${
                            draftSettings.theme === 'light'
                              ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-sky-500/20 dark:text-sky-300'
                              : 'border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300'
                          }`}
                        >
                          <Sun className="h-4 w-4" />
                          โหมดสว่าง
                        </button>
                        <button
                          type="button"
                          onClick={() => setDraftSettings({ ...draftSettings, theme: 'dark' })}
                          className={`flex items-center justify-center gap-2 rounded-xl border py-2.5 text-xs font-bold transition ${
                            draftSettings.theme === 'dark'
                              ? 'border-blue-600 bg-blue-50 text-blue-700 dark:border-sky-400 dark:bg-sky-500/20 dark:text-sky-300'
                              : 'border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300'
                          }`}
                        >
                          <Moon className="h-4 w-4" />
                          โหมดมืด
                        </button>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={saveGeneral}
                      disabled={savingSettings}
                      className="flex w-full items-center justify-center gap-2 rounded-2xl bg-blue-600 py-3 text-sm font-bold text-white shadow-lg shadow-blue-600/25 transition hover:bg-blue-700 active:scale-[0.98]"
                    >
                      <Check className="h-4 w-4" />
                      {savingSettings ? 'กำลังบันทึก...' : 'บันทึกการตั้งค่า'}
                    </button>
                  </div>
                </div>
              )}

              {/* FIREBASE TAB */}
              {tab === 'firebase' && (
                <div className="space-y-4">
                  <div
                    className={`flex items-center justify-between gap-3 rounded-2xl border p-3.5 ${
                      syncMode === 'firebase' && syncStatus === 'connected'
                        ? 'border-emerald-200 bg-emerald-50 dark:border-emerald-500/30 dark:bg-emerald-950/30'
                        : 'border-amber-200 bg-amber-50 dark:border-amber-500/30 dark:bg-amber-950/30'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      {syncMode === 'firebase' ? (
                        <Cloud className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                      ) : (
                        <CloudOff className="h-5 w-5 text-amber-600 dark:text-amber-400" />
                      )}
                      <div>
                        <div className="text-xs font-bold text-slate-900 dark:text-white">
                          {syncMode === 'firebase'
                            ? `เชื่อมต่อ Firebase: ${activeProjectId}`
                            : 'กำลังใช้งานโหมดเก็บในเครื่อง (Local)'}
                        </div>
                        <div className="text-[11px] text-slate-600 dark:text-slate-300">
                          {syncMode === 'firebase'
                            ? configSource === 'env'
                              ? 'ตั้งค่าผ่านไฟล์ .env'
                              : 'ตั้งค่าผ่านหน้าเว็บ'
                            : 'วาง Firebase Config ด้านล่างเพื่อซิงก์ Cloud Firestore แบบเรียลไทม์'}
                        </div>
                      </div>
                    </div>
                    {syncMode === 'firebase' && configSource === 'storage' && (
                      <button
                        type="button"
                        onClick={onDisconnectFirebase}
                        className="shrink-0 rounded-xl bg-white px-2.5 py-1.5 text-[11px] font-bold text-rose-600 shadow-sm hover:bg-rose-50 dark:bg-slate-800 dark:text-rose-400"
                      >
                        ตัดการเชื่อมต่อ
                      </button>
                    )}
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                      วางโค้ด <code className="font-num">firebaseConfig</code> (รองรับทั้ง JS และ JSON)
                    </label>
                    <textarea
                      rows={4}
                      value={snippet}
                      onChange={(e) => setSnippet(e.target.value)}
                      placeholder={`{\n  "apiKey": "...",\n  "projectId": "...",\n  "appId": "..."\n}`}
                      className="font-mono w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-800 outline-none focus:border-blue-500 focus:bg-white dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:focus:border-sky-400 dark:focus:bg-slate-900"
                    />
                    <button
                      type="button"
                      onClick={handleParseSnippet}
                      className="mt-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-slate-800 dark:bg-slate-700 dark:hover:bg-slate-600"
                    >
                      ดึงค่าอัตโนมัติ
                    </button>
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {(
                      [
                        ['projectId', 'Project ID *'],
                        ['apiKey', 'API Key *'],
                        ['appId', 'App ID *'],
                        ['authDomain', 'Auth Domain'],
                        ['storageBucket', 'Storage Bucket'],
                        ['messagingSenderId', 'Messaging Sender ID'],
                      ] as const
                    ).map(([key, label]) => (
                      <div key={key}>
                        <label className="mb-1 block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                          {label}
                        </label>
                        <input
                          type="text"
                          value={fbForm[key]}
                          onChange={(e) => setFbForm({ ...fbForm, [key]: e.target.value })}
                          className="font-mono w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 outline-none focus:border-blue-500 focus:bg-white dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:focus:border-sky-400 dark:focus:bg-slate-900"
                        />
                      </div>
                    ))}
                  </div>

                  {fbMsg && (
                    <div
                      className={`rounded-xl px-3 py-2 text-xs font-semibold ${
                        fbMsg.type === 'ok'
                          ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                          : 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300'
                      }`}
                    >
                      {fbMsg.text}
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={handleConnect}
                    disabled={connecting}
                    className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-blue-600 to-sky-500 py-3 text-sm font-bold text-white shadow-lg shadow-blue-600/25 transition hover:from-blue-700 hover:to-sky-600 active:scale-[0.98] disabled:opacity-60"
                  >
                    <Database className="h-4 w-4" />
                    {connecting ? 'กำลังเชื่อมต่อ...' : 'เชื่อมต่อ Firebase Firestore'}
                  </button>

                  <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-900/60">
                    <div className="mb-1.5 flex items-center justify-between">
                      <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                        Firestore Rules
                      </span>
                      <button
                        type="button"
                        onClick={copyRules}
                        className="flex items-center gap-1 rounded-lg bg-white px-2 py-1 text-[10px] font-bold text-blue-600 shadow-sm hover:bg-blue-50 dark:bg-slate-800 dark:text-sky-300"
                      >
                        {copiedRules ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                        {copiedRules ? 'คัดลอกแล้ว' : 'คัดลอก'}
                      </button>
                    </div>
                    <pre className="slim-scroll overflow-x-auto text-[10px] leading-relaxed text-slate-600 dark:text-slate-400">
                      {FIRESTORE_RULES_SNIPPET}
                    </pre>
                  </div>
                </div>
              )}

              {/* DATA BACKUP TAB */}
              {tab === 'data' && (
                <div className="space-y-3">
                  <button
                    type="button"
                    onClick={() => onExportCSV('all')}
                    className="flex w-full items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-left transition hover:border-blue-300 hover:bg-blue-50/50 dark:border-slate-700 dark:bg-slate-900/60 dark:hover:border-sky-500/50"
                  >
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
                      <Download className="h-5 w-5" />
                    </span>
                    <div>
                      <div className="text-sm font-bold text-slate-900 dark:text-white">
                        ส่งออก CSV พนักงานทุกคน (Excel)
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        รวมชื่อพนักงาน เบอร์โทร และชั่วโมง OT ทั้งหมด
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={onExportJSON}
                    className="flex w-full items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-left transition hover:border-blue-300 hover:bg-blue-50/50 dark:border-slate-700 dark:bg-slate-900/60 dark:hover:border-sky-500/50"
                  >
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-100 text-blue-700 dark:bg-sky-500/20 dark:text-sky-300">
                      <Download className="h-5 w-5" />
                    </span>
                    <div>
                      <div className="text-sm font-bold text-slate-900 dark:text-white">
                        สำรองข้อมูลเป็น JSON
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        เก็บสำรองทั้งหมดเพื่อนำเข้ากลับมาภายหลัง
                      </div>
                    </div>
                  </button>

                  <label className="flex w-full cursor-pointer items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-left transition hover:border-blue-300 hover:bg-blue-50/50 dark:border-slate-700 dark:bg-slate-900/60 dark:hover:border-sky-500/50">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300">
                      <Upload className="h-5 w-5" />
                    </span>
                    <div>
                      <div className="text-sm font-bold text-slate-900 dark:text-white">
                        นำเข้าข้อมูลจากไฟล์ JSON
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        กู้คืนหรือย้ายข้อมูลโอทีเข้ามาในระบบปัจจุบัน
                      </div>
                    </div>
                    <input
                      type="file"
                      accept="application/json"
                      className="hidden"
                      onChange={handleImportFile}
                    />
                  </label>

                  {fbMsg && (
                    <div
                      className={`rounded-xl px-3 py-2 text-xs font-semibold ${
                        fbMsg.type === 'ok'
                          ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                          : 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300'
                      }`}
                    >
                      {fbMsg.text}
                    </div>
                  )}

                  {syncMode === 'local' && (
                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm('ต้องการล้างข้อมูลในเครื่องทั้งหมดหรือไม่?')) {
                          onClearLocalData();
                          onClose();
                        }
                      }}
                      className="flex w-full items-center justify-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 py-3 text-xs font-bold text-rose-700 transition hover:bg-rose-100 dark:border-rose-500/30 dark:bg-rose-950/30 dark:text-rose-300"
                    >
                      <Trash2 className="h-4 w-4" />
                      ล้างข้อมูลในเครื่องทั้งหมด
                    </button>
                  )}
                </div>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
