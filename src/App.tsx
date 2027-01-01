import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  BellRing,
  Calendar as CalendarIcon,
  CheckCircle2,
  Clock3,
  Cloud,
  CloudOff,
  FileBarChart2,
  List,
  LogOut,
  PlusCircle,
  Search,
  Settings,
  ShieldAlert,
  Undo2,
  Users,
  X,
} from 'lucide-react';
import type { Firestore } from 'firebase/firestore';
import {
  OT_RATES,
  type AppSettings,
  type Employee,
  type FirebaseConfigInput,
  type OTEntry,
  type OTRate,
  type SyncMode,
  type SyncStatus,
} from './types/ot';
import {
  clearFirebaseConfigFromStorage,
  getActiveFirebaseConfig,
  initFirebaseClient,
  resetFirebaseClient,
  saveFirebaseConfigToStorage,
} from './lib/firebase';
import {
  SAMPLE_EMPLOYEE_PHONE,
  clearAdminSession,
  clearAllDeviceAuthData,
  clearSessionPhone,
  firestoreAddEntries,
  firestoreClearEmployeePin,
  firestoreDeleteEmployee,
  firestoreDeleteEntriesByIds,
  firestoreDeleteEntry,
  firestoreRestoreEntry,
  firestoreSaveSettings,
  firestoreUpdateEmployeePin,
  firestoreUpdateEntry,
  firestoreUpsertEmployee,
  getDeviceRegisteredPhone,
  hasDismissedPinPrompt,
  loadAdminSession,
  loadLocalEmployees,
  loadLocalEntries,
  loadLocalSettings,
  loadSessionPhone,
  markDeviceRegistered,
  markDismissedPinPrompt,
  normalizeEntryInput,
  saveAdminSession,
  saveLocalEmployees,
  saveLocalEntries,
  saveLocalSettings,
  saveSessionPhone,
  subscribeFirestoreEmployees,
  subscribeFirestoreEntries,
  subscribeFirestoreSettings,
} from './services/otStore';
import {
  exportEntriesToCSV,
  formatDateThai,
  getCurrentMonthISO,
  getTodayISO,
  shiftMonthISO,
} from './utils/time';
import { formatPhoneDisplay, normalizePhone } from './utils/auth';
import { SummaryHero } from './components/SummaryHero';
import { OTEntryForm } from './components/OTEntryForm';
import { DayGroupCard } from './components/DayGroupCard';
import { MonthlyCalendar } from './components/MonthlyCalendar';
import { ReportView } from './components/ReportView';
import { SettingsModal } from './components/SettingsModal';
import { EmployeeSettingsModal } from './components/EmployeeSettingsModal';
import { InstallGuideModal } from './components/InstallGuideModal';
import { LoginScreen } from './components/LoginScreen';
import { AppLockScreen } from './components/AppLockScreen';
import { QuickLockModal } from './components/QuickLockModal';
import { SplashScreen } from './components/SplashScreen';
import { PinSetupScreen } from './components/PinSetupScreen';
import { AdminDashboard } from './components/AdminDashboard';
import { VoiceSettingsModal } from './components/VoiceSettingsModal';
import { ReminderSettingsModal } from './components/ReminderSettingsModal';
import { QuickWidgetCard, type QuickWidgetAction } from './components/QuickWidgetCard';
import { WidgetGuideModal } from './components/WidgetGuideModal';
import { AppUpdateModal } from './components/AppUpdateModal';
import { checkForAppUpdate, type AppUpdateInfo } from './utils/appUpdate';
import {
  DEFAULT_REMINDER_MESSAGE,
  fireReminderAlert,
  getDueReminders,
  loadReminderPrefs,
  syncPlatformReminders,
  type ReminderPrefs,
} from './utils/reminders';
import {
  isNativeApp,
  registerNativeNotificationListeners,
} from './utils/nativeReminders';
import {
  buildOtSavedSpeech,
  loadVoicePrefs,
  speakThai,
  type VoicePrefs,
} from './utils/voice';
import {
  clearAllQuickLocks,
  deleteQuickLockConfig,
  loadQuickLockConfig,
  type QuickLockConfig,
} from './utils/quickLock';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface ToastState {
  id: number;
  message: string;
  tone: 'ok' | 'info' | 'err';
  undoEntry?: OTEntry;
}

type MobileTab = 'record' | 'list' | 'calendar' | 'report';
type DesktopView = 'list' | 'calendar' | 'report';

export default function App() {
  const [entries, setEntries] = useState<OTEntry[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [sessionPhone, setSessionPhone] = useState<string | null>(() => loadSessionPhone());
  const [employeesLoaded, setEmployeesLoaded] = useState(false);

  const [settings, setSettings] = useState<AppSettings>(() => loadLocalSettings());
  const [selectedDate, setSelectedDate] = useState<string>(() => getTodayISO());
  const [monthISO, setMonthISO] = useState<string>(() => getCurrentMonthISO());
  const [rateFilter, setRateFilter] = useState<'all' | OTRate>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [desktopView, setDesktopView] = useState<DesktopView>('list');
  const [mobileTab, setMobileTab] = useState<MobileTab>(() => {
    const param = new URLSearchParams(window.location.search).get('tab');
    if (param === 'calendar' || param === 'record' || param === 'list' || param === 'report') return param;
    return 'record';
  });

  const [syncMode, setSyncMode] = useState<SyncMode>('local');
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('local');
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [configSource, setConfigSource] = useState<'env' | 'storage' | 'none'>('none');
  const [firebaseError, setFirebaseError] = useState<string | null>(null);
  const dbRef = useRef<Firestore | null>(null);

  const [isAdminSession, setIsAdminSession] = useState<boolean>(() => loadAdminSession());
  const [adminScope, setAdminScope] = useState<'overview' | 'all' | string>('overview');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [employeeSettingsOpen, setEmployeeSettingsOpen] = useState(false);
  const [installOpen, setInstallOpen] = useState(false);
  const [widgetGuideOpen, setWidgetGuideOpen] = useState(false);
  const [quickLockOpen, setQuickLockOpen] = useState(false);
  const pendingQuickActionRef = useRef<QuickWidgetAction | null>((() => {
    const q = new URLSearchParams(window.location.search).get('quick');
    if (q === 'slot1' || q === 'slot2' || q === 'holiday') return q;
    try {
      const bridge = (window as Window & { WorkTimeWidget?: { consumePendingAction?: () => string } }).WorkTimeWidget;
      const nativeAction = bridge?.consumePendingAction?.();
      if (nativeAction === 'slot1' || nativeAction === 'slot2' || nativeAction === 'holiday') {
        return nativeAction;
      }
    } catch {
      // ignore bridge errors
    }
    return null;
  })());
  const quickActionFiredRef = useRef(false);
  const [quickActionTick, setQuickActionTick] = useState(0);
  const [voiceModalOpen, setVoiceModalOpen] = useState(false);
  const [voicePrefs, setVoicePrefs] = useState<VoicePrefs>(() => loadVoicePrefs());
  const [reminderModalOpen, setReminderModalOpen] = useState(false);
  const [reminderPrefs, setReminderPrefs] = useState<ReminderPrefs>(() =>
    loadReminderPrefs(loadSessionPhone())
  );
  const [updateInfo, setUpdateInfo] = useState<AppUpdateInfo | null>(null);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const autoCheckedUpdateRef = useRef(false);
  const [activeReminderBanner, setActiveReminderBanner] = useState<{
    title: string;
    message: string;
  } | null>(null);
  const [showSplash, setShowSplash] = useState(true);
  const [showPinSetup, setShowPinSetup] = useState(false);
  const [deviceRegisteredPhone, setDeviceRegisteredPhone] = useState<string | null>(() =>
    getDeviceRegisteredPhone() ?? loadSessionPhone()
  );
  const [quickLockConfig, setQuickLockConfig] = useState<QuickLockConfig | null>(() => {
    const p = loadSessionPhone();
    return p ? loadQuickLockConfig(p) : null;
  });
  // Require PIN/biometric every time the app is closed and reopened if a PIN is configured.
  // Explicit logout + re-login also enforces PIN or Email OTP.
  const [isAppLocked, setIsAppLocked] = useState<boolean>(() => {
    const p = loadSessionPhone();
    return p ? Boolean(loadQuickLockConfig(p)) : false;
  });
  const [highlightKey, setHighlightKey] = useState(0);
  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);

  const showToast = useCallback(
    (message: string, tone: ToastState['tone'] = 'ok', undoEntry?: OTEntry) => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      setToast({ id: Date.now(), message, tone, undoEntry });
      toastTimerRef.current = window.setTimeout(() => setToast(null), undoEntry ? 5000 : 2800);
    },
    []
  );

  // Dark / Light mode sync
  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [settings.theme]);

  // PWA install prompt listener
  useEffect(() => {
    const checkStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
    setIsInstalled(checkStandalone);

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const onAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
      showToast('ติดตั้ง WorkTime OT บนอุปกรณ์เรียบร้อยแล้ว!', 'ok');
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onAppInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, [showToast]);

  // Initialize Firebase or Local fallback
  const connectWithConfig = useCallback(
    (cfg: FirebaseConfigInput | null, source: 'env' | 'storage' | 'none') => {
      setConfigSource(source);
      setFirebaseError(null);
      if (!cfg) {
        dbRef.current = null;
        setSyncMode('local');
        setSyncStatus('local');
        setActiveProjectId(null);
        setEntries(loadLocalEntries());
        setEmployees(loadLocalEmployees());
        setSettings(loadLocalSettings());
        setEmployeesLoaded(true);
        return () => {};
      }

      setSyncMode('firebase');
      setSyncStatus('connecting');
      setActiveProjectId(cfg.projectId);
      setEmployeesLoaded(false);

      const { db } = initFirebaseClient(cfg);
      dbRef.current = db;

      const unsubEntries = subscribeFirestoreEntries(
        db,
        (items, fromCache) => {
          setEntries(items);
          setFirebaseError(null);
          setSyncStatus(fromCache && !navigator.onLine ? 'offline' : 'connected');
        },
        (err) => {
          setSyncStatus('error');
          setFirebaseError(
            `ไม่สามารถซิงก์ Firestore ได้: ${err.message} (ตรวจสอบ Firestore Rules หรือการเชื่อมต่ออินเทอร์เน็ต)`
          );
        }
      );

      const unsubEmployees = subscribeFirestoreEmployees(
        db,
        (items) => {
          setEmployees(items);
          setEmployeesLoaded(true);
        },
        () => {
          setEmployeesLoaded(true);
        }
      );

      const unsubSettings = subscribeFirestoreSettings(db, (remoteSettings) => {
        setSettings(remoteSettings);
        saveLocalSettings(remoteSettings);
      });

      return () => {
        unsubEntries();
        unsubEmployees();
        unsubSettings();
      };
    },
    []
  );

  useEffect(() => {
    const { config, source } = getActiveFirebaseConfig();
    const cleanup = connectWithConfig(config, source);
    return cleanup;
  }, [connectWithConfig]);

  // Resolve currently logged-in employee
  const currentEmployee = useMemo(() => {
    if (!sessionPhone) return null;
    return employees.find((emp) => normalizePhone(emp.phone) === normalizePhone(sessionPhone)) ?? null;
  }, [employees, sessionPhone]);

  // If employee was removed after employees loaded, clear stale session
  useEffect(() => {
    if (employeesLoaded && sessionPhone && !currentEmployee) {
      clearSessionPhone();
      setSessionPhone(null);
    }
  }, [employeesLoaded, sessionPhone, currentEmployee]);

  // Sync quick-lock config when session changes
  useEffect(() => {
    if (!sessionPhone) {
      setQuickLockConfig(null);
      setIsAppLocked(false);
      return;
    }
    setQuickLockConfig(loadQuickLockConfig(sessionPhone));
  }, [sessionPhone]);

  // Sync per-employee reminder preferences when session changes
  useEffect(() => {
    setReminderPrefs(loadReminderPrefs(sessionPhone));
  }, [sessionPhone]);

  // Keep latest reminder/voice prefs in refs for native notification listener callbacks
  const reminderPrefsRef = useRef(reminderPrefs);
  const voicePrefsRef = useRef(voicePrefs);
  useEffect(() => {
    reminderPrefsRef.current = reminderPrefs;
  }, [reminderPrefs]);
  useEffect(() => {
    voicePrefsRef.current = voicePrefs;
  }, [voicePrefs]);

  // Register Capacitor native notification listeners (tap opens record tab, foreground speaks Thai)
  useEffect(() => {
    if (!isNativeApp()) return;
    registerNativeNotificationListeners({
      onTap: () => {
        setSelectedDate(getTodayISO());
        setMonthISO(getCurrentMonthISO());
        setMobileTab('record');
        setHighlightKey((k) => k + 1);
      },
      onForegroundReceive: (title, body) => {
        setActiveReminderBanner({ title, message: body });
        if (reminderPrefsRef.current.speakEnabled) {
          speakThai(body, { ...voicePrefsRef.current, enabled: true });
        }
      },
    });
  }, []);

  // Sync OS-level scheduled alarms on Capacitor Android APK
  useEffect(() => {
    if (!isNativeApp()) return;
    void syncPlatformReminders(reminderPrefs, !isAdminSession && Boolean(currentEmployee));
  }, [reminderPrefs, isAdminSession, currentEmployee]);

  // Gently check for a newer Android APK once on startup (never downloads without user confirmation)
  useEffect(() => {
    if (!isNativeApp() || showSplash || autoCheckedUpdateRef.current) return;
    autoCheckedUpdateRef.current = true;
    const t = window.setTimeout(() => {
      void checkForAppUpdate()
        .then((info) => {
          if (info.hasUpdate) setUpdateInfo(info);
        })
        .catch(() => {});
    }, 3500);
    return () => window.clearTimeout(t);
  }, [showSplash]);

  const handleCheckAppUpdate = useCallback(async () => {
    if (checkingUpdate) return;
    setCheckingUpdate(true);
    try {
      const info = await checkForAppUpdate();
      if (info.hasUpdate) {
        setEmployeeSettingsOpen(false);
        setUpdateInfo(info);
      } else {
        showToast(`คุณใช้งานเวอร์ชันล่าสุดแล้ว (v${info.currentVersionName})`, 'ok');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'ตรวจสอบอัปเดตไม่สำเร็จ', 'err');
    } finally {
      setCheckingUpdate(false);
    }
  }, [checkingUpdate, showToast]);

  // Periodic scheduler for web/PWA OT logging reminders (APK uses native OS AlarmManager above)
  useEffect(() => {
    if (isNativeApp()) return;
    if (isAdminSession || !currentEmployee || !reminderPrefs.enabled) return;

    const myPhone = normalizePhone(currentEmployee.phone);
    const checkReminders = () => {
      const now = new Date();
      const due = getDueReminders(reminderPrefs, now);
      if (due.length === 0) return;

      if (reminderPrefs.skipIfLoggedToday) {
        const todayISO = getTodayISO();
        const hasToday = entries.some(
          (e) =>
            e.date === todayISO &&
            e.employeePhone &&
            normalizePhone(e.employeePhone) === myPhone
        );
        if (hasToday) return;
      }

      const first = due[0];
      const title = first.label.trim() || 'แจ้งเตือนลงเวลา OT';
      const message = reminderPrefs.message.trim() || DEFAULT_REMINDER_MESSAGE;

      setActiveReminderBanner({ title, message });
      void fireReminderAlert({
        title,
        message,
        speakEnabled: reminderPrefs.speakEnabled,
        voicePrefs,
        tag: first.id,
      });
    };

    checkReminders();
    const timer = window.setInterval(checkReminders, 15_000);
    return () => window.clearInterval(timer);
  }, [isAdminSession, currentEmployee, reminderPrefs, entries, voicePrefs]);

  // Open employee settings for employees, admin settings for logged-in admins
  const handleOpenSettings = () => {
    if (isAdminSession) {
      setSettingsOpen(true);
    } else {
      setEmployeeSettingsOpen(true);
    }
  };

  const handleAdminLoginSuccess = () => {
    saveAdminSession();
    setIsAdminSession(true);
    setAdminScope('overview');
    showToast('เข้าสู่ระบบแอดมิน (สิทธิ์เต็ม) แล้ว', 'ok');
  };

  const handleAdminLogout = () => {
    clearAdminSession();
    setIsAdminSession(false);
    setAdminScope('overview');
    setSettingsOpen(false);
    showToast('ออกจากโหมดแอดมินแล้ว', 'info');
  };

  const handleLogin = (emp: Employee) => {
    const cleanPhone = normalizePhone(emp.phone);
    markDeviceRegistered(cleanPhone);
    setDeviceRegisteredPhone(cleanPhone);
    saveSessionPhone(cleanPhone);
    setSessionPhone(cleanPhone);
    const existingLock = loadQuickLockConfig(cleanPhone);
    setQuickLockConfig(existingLock);
    setShowPinSetup(false);

    // After explicit logout, ALWAYS require PIN/biometric verification if a PIN is set
    if (existingLock) {
      setIsAppLocked(true);
      showToast('กรุณาใส่รหัส PIN หรือสแกนเพื่อเข้าสู่ระบบ', 'info');
      return;
    }

    setIsAppLocked(false);
    if (!hasDismissedPinPrompt(cleanPhone)) {
      setShowPinSetup(true);
    } else {
      showToast(`ยินดีต้อนรับ ${emp.name}`, 'ok');
    }
  };

  const handleLoginWithPin = (emp: Employee, cfg: QuickLockConfig) => {
    const cleanPhone = normalizePhone(emp.phone);
    markDeviceRegistered(cleanPhone);
    setDeviceRegisteredPhone(cleanPhone);
    saveSessionPhone(cleanPhone);
    setSessionPhone(cleanPhone);
    setQuickLockConfig(cfg);
    setShowPinSetup(false);
    setIsAppLocked(false);
    showToast(`ยินดีต้อนรับ ${emp.name} (เข้าสู่ระบบด้วย PIN เดิมสำเร็จ!)`, 'ok');
  };

  const syncEmployeePinToCloud = async (phone: string, pinHash: string) => {
    const cleanPhone = normalizePhone(phone);
    const now = Date.now();
    if (syncMode === 'firebase' && dbRef.current) {
      try {
        await firestoreUpdateEmployeePin(dbRef.current, cleanPhone, pinHash);
      } catch {
        // Fails gracefully if firestore.rules hasn't been published yet; local PIN still works
        return;
      }
    }
    setEmployees((prev) => {
      const next = prev.map((e) =>
        normalizePhone(e.phone) === cleanPhone ? { ...e, pinHash, pinUpdatedAt: now, updatedAt: now } : e
      );
      if (syncMode === 'local') saveLocalEmployees(next);
      return next;
    });
  };

  const handleSelfRegister = async (name: string, phone: string, email: string) => {
    const cleanPhone = normalizePhone(phone);
    const cleanName = name.trim();
    const cleanEmail = email.trim().toLowerCase();
    const now = Date.now();
    let created: Employee;

    if (syncMode === 'firebase' && dbRef.current) {
      created = await firestoreUpsertEmployee(dbRef.current, cleanName, cleanPhone, undefined, {
        email: cleanEmail,
        emailVerified: true,
      });
    } else {
      created = {
        id: cleanPhone,
        name: cleanName,
        phone: cleanPhone,
        email: cleanEmail,
        emailVerified: true,
        createdAt: now,
        updatedAt: now,
      };
    }

    setEmployees((prev) => {
      const exists = prev.some((e) => normalizePhone(e.phone) === cleanPhone);
      const next = exists
        ? prev.map((e) => (normalizePhone(e.phone) === cleanPhone ? created : e))
        : [...prev, created].sort((a, b) => a.name.localeCompare(b.name));
      if (syncMode === 'local') saveLocalEmployees(next);
      return next;
    });

    markDeviceRegistered(cleanPhone);
    setDeviceRegisteredPhone(cleanPhone);
    saveSessionPhone(cleanPhone);
    setSessionPhone(cleanPhone);
    setQuickLockConfig(null);
    setIsAppLocked(false);
    setShowPinSetup(true);
    showToast(`ยืนยัน OTP และสมัครสมาชิกสำเร็จ!`, 'ok');
  };

  const handleBindEmailAndLogin = async (emp: Employee, email: string) => {
    const cleanPhone = normalizePhone(emp.phone);
    const cleanEmail = email.trim().toLowerCase();
    let updated: Employee;

    if (syncMode === 'firebase' && dbRef.current) {
      updated = await firestoreUpsertEmployee(
        dbRef.current,
        emp.name,
        cleanPhone,
        emp.createdAt,
        {
          email: cleanEmail,
          emailVerified: true,
          pinHash: emp.pinHash,
          pinUpdatedAt: emp.pinUpdatedAt,
        }
      );
    } else {
      updated = {
        ...emp,
        email: cleanEmail,
        emailVerified: true,
        updatedAt: Date.now(),
      };
    }

    setEmployees((prev) => {
      const next = prev.map((e) => (normalizePhone(e.phone) === cleanPhone ? updated : e));
      if (syncMode === 'local') saveLocalEmployees(next);
      return next;
    });

    markDeviceRegistered(cleanPhone);
    setDeviceRegisteredPhone(cleanPhone);
    saveSessionPhone(cleanPhone);
    setSessionPhone(cleanPhone);
    setQuickLockConfig(loadQuickLockConfig(cleanPhone));
    setIsAppLocked(false);
    setShowPinSetup(true);
    showToast(`ผูกอีเมลและยืนยัน OTP สำเร็จ!`, 'ok');
  };

  const handleRecoverSuccess = (emp: Employee) => {
    const cleanPhone = normalizePhone(emp.phone);
    markDeviceRegistered(cleanPhone);
    setDeviceRegisteredPhone(cleanPhone);
    saveSessionPhone(cleanPhone);
    setSessionPhone(cleanPhone);
    setIsAppLocked(false);
    setShowPinSetup(true);
    showToast(`ยืนยัน OTP สำเร็จ กรุณาตั้งรหัส PIN ใหม่`, 'ok');
  };

  const handleLogout = () => {
    clearSessionPhone();
    setSessionPhone(null);
    setIsAppLocked(false);
    setShowPinSetup(false);
    showToast('ออกจากระบบเรียบร้อยแล้ว', 'info');
  };

  // Employee CRUD (Admin only)
  const handleAddEmployee = async (name: string, phone: string) => {
    const cleanPhone = normalizePhone(phone);
    if (syncMode === 'firebase' && dbRef.current) {
      await firestoreUpsertEmployee(dbRef.current, name, cleanPhone);
    } else {
      const now = Date.now();
      const newEmp: Employee = {
        id: cleanPhone,
        name: name.trim(),
        phone: cleanPhone,
        createdAt: now,
        updatedAt: now,
      };
      setEmployees((prev) => {
        const next = [...prev, newEmp].sort((a, b) => a.name.localeCompare(b.name));
        saveLocalEmployees(next);
        return next;
      });
    }
    showToast(`เพิ่มพนักงาน "${name.trim()}" แล้ว`, 'ok');
  };

  const handleUpdateEmployee = async (oldPhone: string, name: string, newPhone: string) => {
    const cleanOld = normalizePhone(oldPhone);
    const cleanNew = normalizePhone(newPhone);
    const existing = employees.find((e) => normalizePhone(e.phone) === cleanOld);

    if (syncMode === 'firebase' && dbRef.current) {
      await firestoreUpsertEmployee(
        dbRef.current,
        name,
        cleanNew,
        cleanOld === cleanNew ? existing?.createdAt : undefined,
        {
          ...(existing?.email
            ? { email: existing.email, emailVerified: existing.emailVerified }
            : {}),
          ...(existing?.pinHash
            ? { pinHash: existing.pinHash, pinUpdatedAt: existing.pinUpdatedAt }
            : {}),
        }
      );
      if (cleanOld !== cleanNew) {
        await firestoreDeleteEmployee(dbRef.current, cleanOld);
      }
    } else {
      const now = Date.now();
      setEmployees((prev) => {
        const next = prev
          .filter((e) => normalizePhone(e.phone) !== cleanOld)
          .concat({
            id: cleanNew,
            name: name.trim(),
            phone: cleanNew,
            ...(existing?.email
              ? { email: existing.email, emailVerified: existing.emailVerified }
              : {}),
            createdAt: existing?.createdAt ?? now,
            updatedAt: now,
          })
          .sort((a, b) => a.name.localeCompare(b.name));
        saveLocalEmployees(next);
        return next;
      });
    }

    // Migrate OT entry ownership if phone changed
    if (cleanOld !== cleanNew) {
      const affected = entries.filter((e) => e.employeePhone === cleanOld);
      if (syncMode === 'firebase' && dbRef.current) {
        for (const item of affected) {
          await firestoreUpdateEntry(dbRef.current, item.id, {
            date: item.date,
            startTime: item.startTime,
            endTime: item.endTime,
            overnight: item.overnight,
            otRate: item.otRate,
            hours: item.hours,
            manualHours: item.manualHours,
            note: item.note,
            employeePhone: cleanNew,
            employeeName: name.trim(),
          });
        }
      } else {
        setEntries((prev) => {
          const next = prev.map((item) =>
            item.employeePhone === cleanOld
              ? { ...item, employeePhone: cleanNew, employeeName: name.trim(), updatedAt: Date.now() }
              : item
          );
          saveLocalEntries(next);
          return next;
        });
      }
      if (sessionPhone === cleanOld) {
        saveSessionPhone(cleanNew);
        setSessionPhone(cleanNew);
      }
    }
    showToast('แก้ไขข้อมูลพนักงานแล้ว', 'ok');
  };

  const handleDeleteEmployee = async (phone: string) => {
    const cleanPhone = normalizePhone(phone);
    if (syncMode === 'firebase' && dbRef.current) {
      await firestoreDeleteEmployee(dbRef.current, cleanPhone);
    } else {
      setEmployees((prev) => {
        const next = prev.filter((e) => normalizePhone(e.phone) !== cleanPhone);
        saveLocalEmployees(next);
        return next;
      });
    }
    if (sessionPhone === cleanPhone) {
      clearSessionPhone();
      setSessionPhone(null);
    }
    showToast('ลบข้อมูลพนักงานแล้ว', 'info');
  };

  // Keep selected date month aligned when clicking calendar or adding
  const handleSelectDate = (date: string) => {
    setSelectedDate(date);
    setMonthISO(date.slice(0, 7));
  };

  const handleAddForDate = (date: string) => {
    handleSelectDate(date);
    setMobileTab('record');
    setHighlightKey((k) => k + 1);
    if (window.innerWidth >= 1024) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  // CRUD operations scoped to active employee (supports admin logging on behalf of any employee)
  const handleSaveSlots = async (
    slots: Array<Omit<OTEntry, 'id' | 'incentiveHours' | 'createdAt' | 'updatedAt'>>
  ) => {
    const owner = inspectedEmployee ?? currentEmployee;
    const tagged = slots.map((s) => ({
      ...s,
      employeePhone: owner?.phone,
      employeeName: owner?.name,
    }));
    if (syncMode === 'firebase' && dbRef.current) {
      await firestoreAddEntries(dbRef.current, tagged);
    } else {
      const now = Date.now();
      const created: OTEntry[] = tagged.map((s, i) => ({
        id: `local-${now}-${i}-${Math.random().toString(36).slice(2, 6)}`,
        ...normalizeEntryInput(s),
        createdAt: now + i,
        updatedAt: now + i,
      }));
      setEntries((prev) => {
        const next = [...created, ...prev];
        saveLocalEntries(next);
        return next;
      });
    }
    setMonthISO(slots[0].date.slice(0, 7));

    // Speak Thai thank-you summary with total OT hours and pay for the saved date
    if (voicePrefs.enabled) {
      const targetDate = slots[0].date;
      const ownerPhone = owner?.phone ? normalizePhone(owner.phone) : null;
      const existingSameDay = entries.filter(
        (e) =>
          e.date === targetDate &&
          (!ownerPhone || (e.employeePhone && normalizePhone(e.employeePhone) === ownerPhone))
      );
      const prevHours = existingSameDay.reduce((s, e) => s + e.hours, 0);
      const prevIncentive = existingSameDay.reduce((s, e) => s + e.incentiveHours, 0);
      const addedHours = slots.reduce((s, sl) => s + (Number(sl.hours) || 0), 0);
      const addedIncentive = slots.reduce(
        (s, sl) => s + (Number(sl.hours) || 0) * sl.otRate,
        0
      );
      const totalDayHours = Math.round((prevHours + addedHours) * 100) / 100;
      const totalDayIncentive = Math.round((prevIncentive + addedIncentive) * 100) / 100;

      // Use admin hourlyWage or employee's report calculator wage fallback
      let effectiveWage = settings.hourlyWage > 0 ? settings.hourlyWage : 0;
      if (effectiveWage <= 0) {
        try {
          const rawWage = Number(localStorage.getItem('worktime_ot_report_wage_v1'));
          if (Number.isFinite(rawWage) && rawWage > 0) effectiveWage = rawWage;
        } catch {
          // ignore
        }
      }
      const totalDayMoney = totalDayIncentive * effectiveWage;
      const speech = buildOtSavedSpeech({
        name: owner?.name ?? 'คุณ',
        totalHours: totalDayHours,
        totalMoney: totalDayMoney,
      });
      speakThai(speech, voicePrefs);
    }

    showToast(
      slots.length > 1
        ? `บันทึกโอที ${slots.length} ช่วงเวลาเรียบร้อย`
        : `บันทึกโอที ${slots[0].startTime}–${slots[0].endTime} เรียบร้อย`,
      'ok'
    );
  };

  const handleUpdateEntry = async (
    id: string,
    patch: Omit<OTEntry, 'id' | 'incentiveHours' | 'createdAt' | 'updatedAt'>
  ) => {
    const existing = entries.find((e) => e.id === id);
    const owner = inspectedEmployee ?? currentEmployee;
    const tagged = {
      ...patch,
      employeePhone: existing?.employeePhone ?? owner?.phone,
      employeeName: existing?.employeeName ?? owner?.name,
    };
    if (syncMode === 'firebase' && dbRef.current) {
      await firestoreUpdateEntry(dbRef.current, id, tagged);
    } else {
      setEntries((prev) => {
        const next = prev.map((e) =>
          e.id === id
            ? {
                ...e,
                ...normalizeEntryInput(tagged),
                updatedAt: Date.now(),
              }
            : e
        );
        saveLocalEntries(next);
        return next;
      });
    }
    showToast('บันทึกการแก้ไขแล้ว', 'ok');
  };

  const handleDeleteEntry = async (entry: OTEntry) => {
    if (syncMode === 'firebase' && dbRef.current) {
      await firestoreDeleteEntry(dbRef.current, entry.id);
    } else {
      setEntries((prev) => {
        const next = prev.filter((e) => e.id !== entry.id);
        saveLocalEntries(next);
        return next;
      });
    }
    showToast(`ลบช่วง ${entry.startTime}–${entry.endTime} แล้ว`, 'info', entry);
  };

  const handleUndoDelete = async (entry: OTEntry) => {
    if (syncMode === 'firebase' && dbRef.current) {
      await firestoreRestoreEntry(dbRef.current, entry);
    } else {
      setEntries((prev) => {
        const next = [entry, ...prev];
        saveLocalEntries(next);
        return next;
      });
    }
    showToast('กู้คืนรายการเรียบร้อยแล้ว', 'ok');
  };

  const handleSaveSettings = async (next: AppSettings) => {
    const cleaned: AppSettings = {
      ...next,
      emailjsServiceId: next.emailjsServiceId?.trim() ?? '',
      emailjsTemplateId: next.emailjsTemplateId?.trim() ?? '',
      emailjsPublicKey: next.emailjsPublicKey?.trim() ?? '',
    };
    if (syncMode === 'firebase' && dbRef.current) {
      try {
        await firestoreSaveSettings(dbRef.current, cleaned);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'บันทึกไม่สำเร็จ';
        showToast(
          `บันทึกลง Firebase ไม่สำเร็จ: ${msg} (ตรวจสอบว่า Publish firestore.rules ล่าสุดแล้ว)`,
          'err'
        );
        throw err;
      }
    }
    setSettings(cleaned);
    saveLocalSettings(cleaned);
    showToast('บันทึกการตั้งค่าเรียบร้อยแล้ว', 'ok');
  };

  const handleConnectFirebase = async (cfg: FirebaseConfigInput) => {
    saveFirebaseConfigToStorage(cfg);
    await resetFirebaseClient();
    connectWithConfig(cfg, 'storage');
    showToast(`เชื่อมต่อ Firebase (${cfg.projectId}) แล้ว`, 'ok');
  };

  const handleDisconnectFirebase = async () => {
    clearFirebaseConfigFromStorage();
    await resetFirebaseClient();
    connectWithConfig(null, 'none');
    showToast('สลับกลับเป็นโหมดเก็บข้อมูลในเครื่องแล้ว', 'info');
  };

  const handleImportEntries = async (imported: OTEntry[]) => {
    const cleanItems = imported
      .filter((e) => e && e.date && e.startTime && e.endTime)
      .map((e) => ({
        date: e.date,
        startTime: e.startTime,
        endTime: e.endTime,
        overnight: Boolean(e.overnight),
        otRate: (e.otRate === 1 || e.otRate === 3 ? e.otRate : 1.5) as OTRate,
        hours: Number(e.hours) || 0,
        manualHours: Boolean(e.manualHours),
        note: typeof e.note === 'string' ? e.note : '',
        employeePhone: e.employeePhone ? normalizePhone(e.employeePhone) : currentEmployee?.phone,
        employeeName: e.employeeName ?? currentEmployee?.name,
      }));

    if (cleanItems.length === 0) return;

    if (syncMode === 'firebase' && dbRef.current) {
      await firestoreAddEntries(dbRef.current, cleanItems);
    } else {
      const now = Date.now();
      const localCreated: OTEntry[] = cleanItems.map((s, idx) => ({
        id: `imp-${now}-${idx}`,
        ...normalizeEntryInput(s),
        createdAt: now + idx,
        updatedAt: now + idx,
      }));
      setEntries((prev) => {
        const next = [...localCreated, ...prev];
        saveLocalEntries(next);
        return next;
      });
    }
    showToast(`นำเข้าข้อมูล ${cleanItems.length} รายการแล้ว`, 'ok');
  };

  const handleClearLocalData = () => {
    setEntries([]);
    saveLocalEntries([]);
    showToast('ล้างข้อมูลในเครื่องเรียบร้อยแล้ว', 'info');
  };

  const handleExportCSV = (scope: 'all' | 'current') => {
    const dataset =
      scope === 'all' ? entries : userEntries.filter((e) => e.date.startsWith(monthISO));
    exportEntriesToCSV(
      dataset,
      scope === 'all'
        ? `WorkTimeOT-ALL-${getTodayISO()}.csv`
        : `WorkTimeOT-${currentEmployee?.phone ?? 'user'}-${monthISO}.csv`
    );
    showToast('ดาวน์โหลดไฟล์ CSV เรียบร้อย', 'ok');
  };

  const handleExportJSON = () => {
    const blob = new Blob([JSON.stringify(entries, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `WorkTimeOT-backup-${getTodayISO()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('สำรองข้อมูล JSON เรียบร้อย', 'ok');
  };

  const handleTriggerInstall = async () => {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        setDeferredPrompt(null);
      }
    } else {
      setInstallOpen(true);
    }
  };

  // Admin Reset / Superuser Actions
  const handleClearEmployeeEmail = async (emp: Employee) => {
    const cleanPhone = normalizePhone(emp.phone);
    if (syncMode === 'firebase' && dbRef.current) {
      await firestoreUpsertEmployee(dbRef.current, emp.name, cleanPhone, emp.createdAt, {
        ...(emp.pinHash ? { pinHash: emp.pinHash, pinUpdatedAt: emp.pinUpdatedAt } : {}),
      });
    }
    setEmployees((prev) => {
      const next = prev.map((e) => {
        if (normalizePhone(e.phone) !== cleanPhone) return e;
        const copy = { ...e, updatedAt: Date.now() };
        delete copy.email;
        delete copy.emailVerified;
        return copy;
      });
      if (syncMode === 'local') saveLocalEmployees(next);
      return next;
    });
    showToast(`ล้างอีเมลที่ผูกไว้ของ "${emp.name}" แล้ว`, 'ok');
  };

  const handleResetEmployeePin = (phone: string, name: string) => {
    const cleanPhone = normalizePhone(phone);
    deleteQuickLockConfig(cleanPhone);
    if (syncMode === 'firebase' && dbRef.current) {
      void firestoreClearEmployeePin(dbRef.current, cleanPhone).catch(() => {});
    }
    setEmployees((prev) => {
      const next = prev.map((e) => {
        if (normalizePhone(e.phone) !== cleanPhone) return e;
        const copy = { ...e, updatedAt: Date.now() };
        delete copy.pinHash;
        delete copy.pinUpdatedAt;
        return copy;
      });
      if (syncMode === 'local') saveLocalEmployees(next);
      return next;
    });
    if (currentEmployee && normalizePhone(currentEmployee.phone) === cleanPhone) {
      setQuickLockConfig(null);
      setIsAppLocked(false);
    }
    showToast(`ล้าง PIN และสแกนนิ้ว/ใบหน้าของ "${name}" แล้ว`, 'ok');
  };

  const handleDeleteEmployeeEntries = async (emp: Employee) => {
    const cleanPhone = normalizePhone(emp.phone);
    const targetIds = entries
      .filter((e) => e.employeePhone && normalizePhone(e.employeePhone) === cleanPhone)
      .map((e) => e.id);
    if (targetIds.length === 0) return;
    if (syncMode === 'firebase' && dbRef.current) {
      await firestoreDeleteEntriesByIds(dbRef.current, targetIds);
    } else {
      const idSet = new Set(targetIds);
      setEntries((prev) => {
        const next = prev.filter((e) => !idSet.has(e.id));
        saveLocalEntries(next);
        return next;
      });
    }
    showToast(`ลบรายการ OT ของ "${emp.name}" (${targetIds.length} รายการ) แล้ว`, 'info');
  };

  const handleResetAllPins = () => {
    const count = clearAllQuickLocks();
    setQuickLockConfig(null);
    setIsAppLocked(false);
    showToast(`ล้างรหัส PIN และสแกนนิ้ว/ใบหน้าทั้งหมด (${count} บัญชี) แล้ว`, 'ok');
  };

  const handleResetAdminPassword = async () => {
    const next: AppSettings = { ...settings };
    delete next.adminPasswordHash;
    await handleSaveSettings(next);
  };

  const handleChangeAdminPassword = async (newHash: string) => {
    await handleSaveSettings({ ...settings, adminPasswordHash: newHash });
  };

  const handleClearEmailJs = async () => {
    const next: AppSettings = { ...settings };
    delete next.emailjsServiceId;
    delete next.emailjsTemplateId;
    delete next.emailjsPublicKey;
    await handleSaveSettings(next);
  };

  const handleClearDeviceCache = () => {
    clearAllDeviceAuthData();
    setDeviceRegisteredPhone(null);
    showToast('ล้างข้อมูลการจดจำเครื่องและ OTP ค้างเรียบร้อยแล้ว', 'ok');
  };

  // Active employee context (used by OTEntryForm / ReportView)
  const inspectedEmployee = useMemo(() => {
    if (isAdminSession) {
      if (adminScope !== 'overview' && adminScope !== 'all') {
        return employees.find((e) => normalizePhone(e.phone) === normalizePhone(adminScope)) ?? null;
      }
      return null;
    }
    return currentEmployee;
  }, [isAdminSession, adminScope, employees, currentEmployee]);

  // Entries strictly scoped to logged-in employee OR admin scope
  const userEntries = useMemo(() => {
    if (isAdminSession) {
      if (adminScope === 'all' || adminScope === 'overview') return entries;
      const targetPhone = normalizePhone(adminScope);
      return entries.filter((e) => e.employeePhone && normalizePhone(e.employeePhone) === targetPhone);
    }
    if (!currentEmployee) return [];
    const myPhone = normalizePhone(currentEmployee.phone);
    return entries.filter((e) => e.employeePhone && normalizePhone(e.employeePhone) === myPhone);
  }, [entries, currentEmployee, isAdminSession, adminScope]);

  const monthEntries = useMemo(
    () => userEntries.filter((e) => e.date.startsWith(monthISO)),
    [userEntries, monthISO]
  );

  const filteredMonthEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return monthEntries.filter((e) => {
      if (rateFilter !== 'all' && e.otRate !== rateFilter) return false;
      if (q) {
        const hay = `${e.date} ${formatDateThai(e.date, 'full')} ${e.startTime} ${e.endTime} ${e.note ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [monthEntries, rateFilter, searchQuery]);

  const groupedByDate = useMemo(() => {
    const map = new Map<string, OTEntry[]>();
    for (const e of filteredMonthEntries) {
      const list = map.get(e.date) ?? [];
      list.push(e);
      map.set(e.date, list);
    }
    return Array.from(map.entries()).sort((a, b) => b[0].localeCompare(a[0]));
  }, [filteredMonthEntries]);

  const handleQuickLog = async (action: QuickWidgetAction, fromShortcut = false) => {
    const today = getTodayISO();
    const owner = inspectedEmployee ?? currentEmployee;
    const ownerPhone = owner?.phone ? normalizePhone(owner.phone) : null;
    const todayList = entries.filter(
      (e) =>
        e.date === today &&
        (!ownerPhone || (e.employeePhone && normalizePhone(e.employeePhone) === ownerPhone))
    );

    if (action === 'slot1') {
      const exists = todayList.some((e) => e.startTime === '12:00' && e.endTime === '12:30');
      if (
        exists &&
        !window.confirm('วันนี้มีบันทึกช่วงแรก 12:00–12:30 อยู่แล้ว ต้องการบันทึกซ้ำหรือไม่?')
      ) {
        return;
      }
      await handleSaveSlots([
        {
          date: today,
          startTime: '12:00',
          endTime: '12:30',
          overnight: false,
          otRate: 1.5,
          hours: 0.5,
          manualHours: false,
          note: fromShortcut ? 'โอทีช่วงแรก (วิดเจ็ตหน้าจอ)' : 'โอทีช่วงแรก (บันทึกด่วน)',
        },
      ]);
      setSelectedDate(today);
      return;
    }

    if (action === 'slot2') {
      const exists = todayList.some((e) => e.startTime === '17:30' && e.endTime === '20:00');
      if (
        exists &&
        !window.confirm('วันนี้มีบันทึกช่วงที่ 2 17:30–20:00 อยู่แล้ว ต้องการบันทึกซ้ำหรือไม่?')
      ) {
        return;
      }
      await handleSaveSlots([
        {
          date: today,
          startTime: '17:30',
          endTime: '20:00',
          overnight: false,
          otRate: 1.5,
          hours: 2.5,
          manualHours: false,
          note: fromShortcut ? 'โอทีช่วงที่ 2 (วิดเจ็ตหน้าจอ)' : 'โอทีช่วงที่ 2 (บันทึกด่วน)',
        },
      ]);
      setSelectedDate(today);
      return;
    }

    // Holiday: automatically log 2 slots (1x 8h + 3x 3h)
    const existsHoliday =
      todayList.some((e) => e.otRate === 1 && e.hours >= 8) &&
      todayList.some((e) => e.otRate === 3 && e.hours > 0);
    if (
      existsHoliday &&
      !window.confirm('วันนี้มีบันทึก OT วันหยุดอยู่แล้ว ต้องการบันทึก 2 ช่วงซ้ำหรือไม่?')
    ) {
      return;
    }
    await handleSaveSlots([
      {
        date: today,
        startTime: '08:00',
        endTime: '17:00',
        overnight: false,
        otRate: 1,
        hours: 8,
        manualHours: true,
        note: fromShortcut
          ? 'วันหยุด (8 ชม.แรก) · วิดเจ็ตหน้าจอ'
          : 'วันหยุด (8 ชม.แรก) · 08:00–12:30, 12:00–20:00',
      },
      {
        date: today,
        startTime: '17:00',
        endTime: '20:00',
        overnight: false,
        otRate: 3,
        hours: 3,
        manualHours: false,
        note: fromShortcut ? 'วันหยุด (เกิน 8 ชม.) · วิดเจ็ตหน้าจอ' : 'วันหยุด (เกิน 8 ชม.)',
      },
    ]);
    setSelectedDate(today);
  };

  // Listen for live Android Home Screen Widget taps while the app is already running
  useEffect(() => {
    const onNativeQuickAction = (evt: Event) => {
      const detail = (evt as CustomEvent<string>).detail;
      if (detail === 'slot1' || detail === 'slot2' || detail === 'holiday') {
        try {
          (window as Window & { WorkTimeWidget?: { consumePendingAction?: () => string } }).WorkTimeWidget?.consumePendingAction?.();
        } catch {
          // ignore
        }
        pendingQuickActionRef.current = detail;
        quickActionFiredRef.current = false;
        setQuickActionTick((t) => t + 1);
      }
    };
    window.addEventListener('worktime-quick-action', onNativeQuickAction);
    return () => window.removeEventListener('worktime-quick-action', onNativeQuickAction);
  }, []);

  // Auto-run home-screen widget / shortcut URL (?quick=slot1|slot2|holiday) once ready
  useEffect(() => {
    const action = pendingQuickActionRef.current;
    if (!action || quickActionFiredRef.current) return;
    if (!employeesLoaded || !currentEmployee || isAppLocked || showPinSetup || showSplash) return;

    quickActionFiredRef.current = true;
    pendingQuickActionRef.current = null;

    // Clean query string immediately so refreshing never double-logs
    const cleanUrl = new URL(window.location.href);
    cleanUrl.searchParams.delete('quick');
    window.history.replaceState({}, '', cleanUrl.pathname + cleanUrl.search + cleanUrl.hash);

    handleQuickLog(action, true).catch((err) => {
      showToast(err instanceof Error ? err.message : 'บันทึกด่วนไม่สำเร็จ', 'err');
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [employeesLoaded, currentEmployee, isAppLocked, showPinSetup, showSplash, quickActionTick]);

  // Existing entries for selected date (used by form overlap checks)
  const existingEntriesForSelectedDate = useMemo(
    () => userEntries.filter((e) => e.date === selectedDate),
    [userEntries, selectedDate]
  );

  const syncBadge = {
    connected: {
      text: 'Firebase ออนไลน์',
      dot: 'bg-emerald-500 animate-pulse',
      cls: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30',
    },
    connecting: {
      text: 'กำลังซิงก์...',
      dot: 'bg-sky-500 animate-ping',
      cls: 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-500/30',
    },
    offline: {
      text: 'ออฟไลน์ (แคช)',
      dot: 'bg-amber-500',
      cls: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30',
    },
    error: {
      text: 'ซิงก์ผิดพลาด',
      dot: 'bg-rose-500',
      cls: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30',
    },
    local: {
      text: 'โหมดเครื่อง (Local)',
      dot: 'bg-amber-500',
      cls: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30',
    },
  }[syncStatus];

  const renderFilterToolbar = (isDesktop: boolean) => (
    <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-slate-200/80 bg-white p-1 dark:border-slate-800 dark:bg-[#111a2d]">
        {(['all', ...OT_RATES] as const).map((opt) => {
          const active = rateFilter === opt;
          return (
            <button
              key={String(opt)}
              type="button"
              onClick={() => setRateFilter(opt)}
              className={`relative rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                active
                  ? 'text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              {active && (
                <motion.span
                  layoutId={isDesktop ? 'rate-filter-desk' : 'rate-filter-mob'}
                  transition={{ type: 'spring', stiffness: 450, damping: 32 }}
                  className="absolute inset-0 -z-0 rounded-xl bg-slate-900 dark:bg-sky-500"
                />
              )}
              <span className="font-num relative z-10">
                {opt === 'all' ? 'ทั้งหมด' : `${opt}×`}
              </span>
            </button>
          );
        })}
      </div>

      <div className="flex items-center gap-2">
        <div className="relative flex-1 sm:w-48">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="ค้นหาหมายเหตุ/วันที่..."
            className="w-full rounded-xl border border-slate-200/80 bg-white py-2 pl-8 pr-7 text-xs text-slate-700 outline-none transition focus:border-blue-500 dark:border-slate-800 dark:bg-[#111a2d] dark:text-slate-200"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              aria-label="ล้างคำค้นหา"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {isDesktop && (
          <div className="hidden items-center gap-1 rounded-2xl border border-slate-200/80 bg-white p-1 dark:border-slate-800 dark:bg-[#111a2d] lg:flex">
            {(
              [
                { id: 'list' as const, icon: List, label: 'รายการ' },
                { id: 'calendar' as const, icon: CalendarIcon, label: 'ปฏิทิน' },
                { id: 'report' as const, icon: FileBarChart2, label: 'รายงาน' },
              ] as const
            ).map((v) => {
              const Icon = v.icon;
              const active = desktopView === v.id;
              return (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => setDesktopView(v.id)}
                  className={`relative flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                    active ? 'text-blue-700 dark:text-sky-300' : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="desktop-view-pill"
                      className="absolute inset-0 -z-0 rounded-xl bg-blue-50 dark:bg-sky-500/20"
                    />
                  )}
                  <Icon className="relative z-10 h-3.5 w-3.5" />
                  <span className="relative z-10">{v.label}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );

  const renderDayList = () => {
    if (groupedByDate.length === 0) {
      return (
        <motion.div
          initial={{ opacity: 0, scale: 0.98 }}
          animate={{ opacity: 1, scale: 1 }}
          className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-slate-300 bg-white/70 px-6 py-14 text-center dark:border-slate-700 dark:bg-[#111a2d]/60"
        >
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-50 text-blue-600 dark:bg-sky-500/15 dark:text-sky-400">
            <Clock3 className="h-7 w-7" />
          </div>
          <h3 className="mt-4 text-base font-bold text-slate-900 dark:text-white">
            ยังไม่มีบันทึกโอทีในเดือนนี้
          </h3>
          <p className="mt-1 max-w-xs text-xs text-slate-500 dark:text-slate-400">
            เลือกวันที่ กำหนดเวลาเริ่ม–สิ้นสุดแบบ 24 ชั่วโมง และเลือก OT Incentive 1, 1.5 หรือ 3 ได้ทันที
          </p>
          <button
            type="button"
            onClick={() => handleAddForDate(getTodayISO())}
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white shadow-md shadow-blue-600/25 transition hover:bg-blue-700 active:scale-95"
          >
            <PlusCircle className="h-4 w-4" />
            เริ่มบันทึกโอทีวันนี้
          </button>
        </motion.div>
      );
    }

    return (
      <div className="space-y-4">
        <AnimatePresence mode="popLayout">
          {groupedByDate.map(([date, dayItems]) => (
            <DayGroupCard
              key={date}
              date={date}
              entries={dayItems}
              hourlyWage={settings.hourlyWage}
              showOwnerBadge={isAdminSession && adminScope === 'all'}
              onAddForDate={handleAddForDate}
              onUpdateEntry={handleUpdateEntry}
              onDeleteEntry={handleDeleteEntry}
            />
          ))}
        </AnimatePresence>
      </div>
    );
  };

  const renderCalendarWithDayDetail = () => {
    const selectedDayItems = userEntries.filter((e) => e.date === selectedDate);
    return (
      <div className="space-y-4">
        <MonthlyCalendar
          monthISO={monthISO}
          entries={monthEntries}
          selectedDate={selectedDate}
          onSelectDate={(d) => setSelectedDate(d)}
        />
        {selectedDayItems.length > 0 ? (
          <DayGroupCard
            date={selectedDate}
            entries={selectedDayItems}
            hourlyWage={settings.hourlyWage}
            showOwnerBadge={isAdminSession && adminScope === 'all'}
            onAddForDate={handleAddForDate}
            onUpdateEntry={handleUpdateEntry}
            onDeleteEntry={handleDeleteEntry}
          />
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-dashed border-slate-300 bg-white/80 px-4 py-3.5 dark:border-slate-700 dark:bg-[#111a2d]/60">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
              {formatDateThai(selectedDate, 'full')} — ยังไม่มีบันทึกโอที
            </span>
            <button
              type="button"
              onClick={() => handleAddForDate(selectedDate)}
              className="inline-flex items-center gap-1 rounded-xl bg-blue-600 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-blue-700 active:scale-95"
            >
              <PlusCircle className="h-3.5 w-3.5" />
              เพิ่มโอทีวันนี้
            </button>
          </div>
        )}
      </div>
    );
  };

  // Show loading shimmer while waiting for Firebase employee list on restored session
  const waitingForSessionVerify = !employeesLoaded && Boolean(sessionPhone) && !isAdminSession;
  const activeHeaderName = isAdminSession
    ? inspectedEmployee
      ? `แอดมิน · ดูข้อมูล ${inspectedEmployee.name}`
      : adminScope === 'all'
      ? 'แอดมิน · ภาพรวมพนักงานทุกคน'
      : 'แอดมิน (ผู้ดูแลระบบ)'
    : currentEmployee?.name ?? '';
  const activeHeaderSub = isAdminSession
    ? inspectedEmployee
      ? formatPhoneDisplay(inspectedEmployee.phone)
      : `พนักงาน ${employees.length} คน · รายการ ${entries.length}`
    : currentEmployee
    ? formatPhoneDisplay(currentEmployee.phone)
    : '';

  return (
    <>
      <AnimatePresence>
        {showSplash && (
          <SplashScreen key="splash" onFinish={() => setShowSplash(false)} />
        )}
      </AnimatePresence>

      {waitingForSessionVerify ? (
        <div className="hero-mesh flex min-h-dvh flex-col items-center justify-center gap-3 text-white">
          <img
            src="/icons/icon-192x192.png"
            alt="WorkTime OT"
            className="h-16 w-16 animate-pulse rounded-2xl shadow-xl"
          />
          <p className="text-sm font-semibold text-white/85">กำลังตรวจสอบข้อมูลผู้ใช้...</p>
        </div>
      ) : !currentEmployee && !isAdminSession ? (
        <LoginScreen
          employees={employees}
          settings={settings}
          syncMode={syncMode}
          samplePhone={syncMode === 'local' ? SAMPLE_EMPLOYEE_PHONE : undefined}
          deviceRegisteredPhone={deviceRegisteredPhone}
          firebaseError={firebaseError}
          onLogin={handleLogin}
          onLoginWithPin={handleLoginWithPin}
          onRegister={handleSelfRegister}
          onBindEmailAndLogin={handleBindEmailAndLogin}
          onRecoverSuccess={handleRecoverSuccess}
          onAdminLoginSuccess={handleAdminLoginSuccess}
          onOpenInstall={handleTriggerInstall}
          isInstalled={isInstalled}
        />
      ) : !isAdminSession && showPinSetup && currentEmployee ? (
        <PinSetupScreen
          employee={currentEmployee}
          onComplete={(cfg) => {
            setQuickLockConfig(cfg);
            setShowPinSetup(false);
            setIsAppLocked(false);
            void syncEmployeePinToCloud(currentEmployee.phone, cfg.pinHash);
            showToast(
              cfg.biometricEnabled
                ? 'ตั้งค่า PIN และสแกนลายนิ้วมือ / ใบหน้าเรียบร้อยแล้ว!'
                : 'ตั้งรหัส PIN 6 หลักเรียบร้อยแล้ว!',
              'ok'
            );
          }}
          onSkip={() => {
            markDismissedPinPrompt(currentEmployee.phone);
            setShowPinSetup(false);
            showToast(`ยินดีต้อนรับ ${currentEmployee.name} (ตั้งค่า PIN ทีหลังได้ที่ไอคอนโล่ด้านบน)`, 'info');
          }}
        />
      ) : !isAdminSession && isAppLocked && quickLockConfig && currentEmployee ? (
        <AppLockScreen
          employee={currentEmployee}
          settings={settings}
          lockConfig={quickLockConfig}
          autoBiometricReady={!showSplash}
          onUnlock={(updatedConfig) => {
            if (updatedConfig) {
              setQuickLockConfig(updatedConfig);
              showToast('เปิดใช้สแกนลายนิ้วมือ / ใบหน้าเรียบร้อยแล้ว!', 'ok');
            }
            setIsAppLocked(false);
          }}
          onForgotPinReset={() => {
            setIsAppLocked(false);
            setShowPinSetup(true);
            showToast('ยืนยัน OTP สำเร็จ กรุณาตั้งรหัส PIN ใหม่', 'ok');
          }}
          onLogout={handleLogout}
        />
      ) : (
        <div className="min-h-dvh pb-24 lg:pb-12">
          {/* Top Navbar */}
          <header className="pt-safe sticky top-0 z-40 border-b border-slate-200/70 bg-white/80 backdrop-blur-xl dark:border-slate-800/80 dark:bg-[#0b1120]/85">
            <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-4 py-3 sm:px-6">
              <div className="flex min-w-0 items-center gap-2.5">
                <motion.img
                  whileHover={{ rotate: -6, scale: 1.05 }}
                  transition={{ type: 'spring', stiffness: 400, damping: 20 }}
                  src="/icons/icon-192x192.png"
                  alt="WorkTime OT"
                  className="h-9 w-9 shrink-0 rounded-xl shadow-md shadow-blue-600/20 sm:h-10 sm:w-10"
                />
                <div className="min-w-0">
                  <h1 className="truncate text-base font-extrabold leading-tight tracking-tight text-slate-900 dark:text-white sm:text-lg">
                    WorkTime OT
                  </h1>
                  <p className="truncate text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    {activeHeaderName}{' '}
                    <span className="font-num hidden sm:inline">
                      · {activeHeaderSub}
                    </span>
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
                {/* Sync Status indicator (clickable only for Admin) */}
                {isAdminSession ? (
                  <button
                    type="button"
                    onClick={() => setSettingsOpen(true)}
                    className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold transition hover:opacity-85 active:scale-95 ${syncBadge.cls}`}
                    title="สถานะ Firebase (คลิกเพื่อตั้งค่าระบบ)"
                  >
                    <span className={`h-2 w-2 rounded-full ${syncBadge.dot}`} />
                    <span className="hidden md:inline">{syncBadge.text}</span>
                    {syncMode === 'firebase' ? (
                      <Cloud className="h-3.5 w-3.5 md:hidden" />
                    ) : (
                      <CloudOff className="h-3.5 w-3.5 md:hidden" />
                    )}
                  </button>
                ) : (
                  <div
                    className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold ${syncBadge.cls}`}
                    title={syncBadge.text}
                  >
                    <span className={`h-2 w-2 rounded-full ${syncBadge.dot}`} />
                    <span className="hidden md:inline">
                      {syncStatus === 'connected' ? 'ออนไลน์' : syncBadge.text}
                    </span>
                    {syncMode === 'firebase' ? (
                      <Cloud className="h-3.5 w-3.5 md:hidden" />
                    ) : (
                      <CloudOff className="h-3.5 w-3.5 md:hidden" />
                    )}
                  </div>
                )}

                {/* Admin Badge shortcut when logged in as Admin */}
                {isAdminSession && (
                  <button
                    type="button"
                    onClick={() => setAdminScope('overview')}
                    className="hidden items-center gap-1 rounded-xl bg-violet-600 px-2.5 py-1.5 text-xs font-bold text-white shadow-sm shadow-violet-600/25 transition hover:bg-violet-700 active:scale-95 sm:flex"
                  >
                    <ShieldAlert className="h-3.5 w-3.5" />
                    <span>แอดมิน</span>
                  </button>
                )}

                {/* Settings button (desktop only — on mobile use bottom nav Settings so there's only one) */}
                <button
                  type="button"
                  onClick={handleOpenSettings}
                  aria-label={isAdminSession ? 'ตั้งค่าระบบ (แอดมิน)' : 'ตั้งค่าของฉัน'}
                  title={isAdminSession ? 'ตั้งค่าระบบ (แอดมิน)' : 'ตั้งค่าของฉัน'}
                  className="hidden h-9 w-9 items-center justify-center rounded-xl border border-slate-200/80 bg-white text-slate-600 transition hover:bg-slate-50 active:scale-90 dark:border-slate-700/80 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 lg:flex"
                >
                  <Settings className="h-4.5 w-4.5" />
                </button>

                {/* Logout button (Admin only — employees log out inside Settings menu) */}
                {isAdminSession && (
                  <button
                    type="button"
                    onClick={handleAdminLogout}
                    aria-label="ออกจากระบบแอดมิน"
                    title="ออกจากโหมดแอดมิน"
                    className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200/80 bg-white text-rose-500 transition hover:bg-rose-50 active:scale-90 dark:border-slate-700/80 dark:bg-slate-900 dark:text-rose-400 dark:hover:bg-rose-950/30"
                  >
                    <LogOut className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>
          </header>

          {/* Main Content */}
          <main className="mx-auto max-w-7xl space-y-5 px-4 pt-5 sm:px-6 sm:pt-6">
            {/* Active OT Reminder Banner */}
            <AnimatePresence>
              {activeReminderBanner && (
                <motion.div
                  initial={{ opacity: 0, y: -12, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -10, scale: 0.98 }}
                  transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-blue-200 bg-gradient-to-r from-blue-600 to-sky-500 px-4 py-3 text-white shadow-lg shadow-blue-600/25 dark:border-sky-400/30"
                >
                  <div className="flex min-w-0 items-start gap-2.5">
                    <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/20">
                      <BellRing className="h-4.5 w-4.5" />
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold">{activeReminderBanner.title}</div>
                      <div className="text-xs font-medium text-white/95">
                        {activeReminderBanner.message}
                      </div>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveReminderBanner(null);
                        setSelectedDate(getTodayISO());
                        setMonthISO(getCurrentMonthISO());
                        setMobileTab('record');
                        setHighlightKey((k) => k + 1);
                      }}
                      className="rounded-xl bg-white px-3 py-1.5 text-xs font-extrabold text-blue-700 shadow-sm transition hover:bg-blue-50 active:scale-95"
                    >
                      บันทึก OT เลย
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveReminderBanner(null)}
                      className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/20 text-white transition hover:bg-white/30"
                      aria-label="ปิดการแจ้งเตือน"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Firebase warning banner if error */}
            <AnimatePresence>
              {firebaseError && (
                <motion.div
                  initial={{ opacity: 0, y: -8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700 dark:border-rose-500/30 dark:bg-rose-950/40 dark:text-rose-200"
                >
                  <span>{firebaseError}</span>
                  {isAdminSession && (
                    <button
                      type="button"
                      onClick={() => setSettingsOpen(true)}
                      className="rounded-lg bg-rose-600 px-3 py-1 font-bold text-white hover:bg-rose-700"
                    >
                      ตรวจสอบการตั้งค่า
                    </button>
                  )}
                </motion.div>
              )}
            </AnimatePresence>

            {/* Local mode gentle hint */}
            {syncMode === 'local' && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-200/80 bg-amber-50/90 px-4 py-2.5 text-xs text-amber-900 dark:border-amber-500/25 dark:bg-amber-950/30 dark:text-amber-200">
                <div className="flex items-start gap-2 leading-relaxed">
                  <CloudOff className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                  <span>
                    กำลังใช้งานใน <strong>โหมดทดลอง (Local Storage)</strong> — แก้ไข/ลบข้อมูลตัวอย่างได้ทันที
                    {isAdminSession ? ' หรือเชื่อมต่อ Firebase เพื่อซิงก์ทุกอุปกรณ์' : ''}
                  </span>
                </div>
                {isAdminSession && (
                  <button
                    type="button"
                    onClick={() => setSettingsOpen(true)}
                    className="rounded-xl bg-amber-600 px-3 py-1 text-[11px] font-bold text-white transition hover:bg-amber-700 active:scale-95"
                  >
                    ตั้งค่า Firebase
                  </button>
                )}
              </div>
            )}

            {/* Admin Scope Switcher Bar (when logged in as Admin) */}
            {isAdminSession && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-violet-200 bg-violet-50/80 p-2.5 dark:border-violet-500/30 dark:bg-violet-950/30">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setAdminScope('overview')}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                      adminScope === 'overview'
                        ? 'bg-violet-600 text-white shadow-sm shadow-violet-600/30'
                        : 'bg-white text-slate-700 hover:bg-violet-100 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
                    }`}
                  >
                    <ShieldAlert className="h-3.5 w-3.5" />
                    ศูนย์ควบคุมแอดมิน
                  </button>
                  <button
                    type="button"
                    onClick={() => setAdminScope('all')}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                      adminScope === 'all'
                        ? 'bg-blue-600 text-white shadow-sm shadow-blue-600/30'
                        : 'bg-white text-slate-700 hover:bg-blue-50 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Users className="h-3.5 w-3.5" />
                    ดูทุกคน ({entries.length})
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <span className="hidden text-[11px] font-bold text-violet-700 dark:text-violet-300 sm:inline">
                    เลือกพนักงาน:
                  </span>
                  <select
                    value={adminScope === 'overview' || adminScope === 'all' ? '' : adminScope}
                    onChange={(e) => {
                      const val = e.target.value;
                      setAdminScope(val || 'all');
                    }}
                    className="rounded-xl border border-violet-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 outline-none focus:border-violet-500 dark:border-violet-500/40 dark:bg-slate-900 dark:text-white"
                  >
                    <option value="">— เลือกดูรายบุคคล —</option>
                    {employees.map((emp) => (
                      <option key={emp.phone} value={emp.phone}>
                        {emp.name} ({formatPhoneDisplay(emp.phone)})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            {/* Admin Overview Dashboard OR Normal Workspace */}
            {isAdminSession && adminScope === 'overview' ? (
              <AdminDashboard
                employees={employees}
                allEntries={entries}
                settings={settings}
                onInspectEmployee={(phone) => {
                  setAdminScope(normalizePhone(phone));
                  setDesktopView('list');
                  setMobileTab('list');
                }}
                onClearEmployeeEmail={handleClearEmployeeEmail}
                onResetEmployeePin={handleResetEmployeePin}
                onDeleteEmployeeEntries={handleDeleteEmployeeEntries}
                onDeleteEmployee={async (phone) => {
                  await handleDeleteEmployee(phone);
                }}
                onResetAllPins={handleResetAllPins}
                onResetAdminPassword={handleResetAdminPassword}
                onChangeAdminPassword={handleChangeAdminPassword}
                onClearEmailJs={handleClearEmailJs}
                onClearDeviceCache={handleClearDeviceCache}
                onOpenSettings={() => setSettingsOpen(true)}
                onExportAllCSV={() => handleExportCSV('all')}
                onExportJSON={handleExportJSON}
              />
            ) : (
              <>
                {/* Hero Monthly Summary */}
                <SummaryHero
                  monthISO={monthISO}
                  entries={monthEntries}
                  hourlyWage={settings.hourlyWage}
                  onPrevMonth={() => setMonthISO((m) => shiftMonthISO(m, -1))}
                  onNextMonth={() => setMonthISO((m) => shiftMonthISO(m, 1))}
                  onResetCurrentMonth={() => {
                    setMonthISO(getCurrentMonthISO());
                    setSelectedDate(getTodayISO());
                  }}
                />

                {/* One-Tap Quick Widget Card (12:00-12:30, 17:30-20:00, Holiday 2-slot) */}
                {(!isAdminSession || inspectedEmployee) && (
                  <QuickWidgetCard
                    todayEntries={userEntries.filter((e) => e.date === getTodayISO())}
                    onQuickLog={(action) => handleQuickLog(action, false)}
                    onOpenGuide={() => setWidgetGuideOpen(true)}
                  />
                )}

            {/* Desktop 2-Column Workspace */}
            <div className="hidden gap-6 lg:grid lg:grid-cols-12 lg:items-start">
              <div className="sticky top-24 lg:col-span-5 xl:col-span-4">
                <OTEntryForm
                  selectedDate={selectedDate}
                  onDateChange={handleSelectDate}
                  existingEntriesForDate={existingEntriesForSelectedDate}
                  defaultRate={settings.defaultRate}
                  defaultStartTime={settings.defaultStartTime}
                  defaultEndTime={settings.defaultEndTime}
                  onSaveSlots={handleSaveSlots}
                  hourlyWage={settings.hourlyWage}
                  highlightKey={highlightKey}
                />
              </div>

              <div className="lg:col-span-7 xl:col-span-8">
                {desktopView !== 'report' ? (
                  renderFilterToolbar(true)
                ) : (
                  <div className="mb-4 hidden items-center justify-end lg:flex">
                    <div className="flex items-center gap-1 rounded-2xl border border-slate-200/80 bg-white p-1 dark:border-slate-800 dark:bg-[#111a2d]">
                      {(
                        [
                          { id: 'list' as const, icon: List, label: 'รายการ' },
                          { id: 'calendar' as const, icon: CalendarIcon, label: 'ปฏิทิน' },
                          { id: 'report' as const, icon: FileBarChart2, label: 'รายงาน' },
                        ] as const
                      ).map((v) => {
                        const Icon = v.icon;
                        const active = desktopView === v.id;
                        return (
                          <button
                            key={v.id}
                            type="button"
                            onClick={() => setDesktopView(v.id)}
                            className={`relative flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                              active
                                ? 'text-blue-700 dark:text-sky-300'
                                : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
                            }`}
                          >
                            {active && (
                              <motion.span
                                layoutId="desktop-view-pill"
                                className="absolute inset-0 -z-0 rounded-xl bg-blue-50 dark:bg-sky-500/20"
                              />
                            )}
                            <Icon className="relative z-10 h-3.5 w-3.5" />
                            <span className="relative z-10">{v.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
                <AnimatePresence mode="wait">
                  {desktopView === 'list' ? (
                    <motion.div
                      key="desk-list"
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -8 }}
                      transition={{ duration: 0.2 }}
                    >
                      {renderDayList()}
                    </motion.div>
                  ) : desktopView === 'calendar' ? (
                    <motion.div
                      key="desk-cal"
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -8 }}
                      transition={{ duration: 0.2 }}
                    >
                      {renderCalendarWithDayDetail()}
                    </motion.div>
                  ) : (
                    <motion.div
                      key="desk-report"
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -8 }}
                      transition={{ duration: 0.2 }}
                    >
                      <ReportView
                        entries={userEntries}
                        adminHourlyWage={settings.hourlyWage}
                        employeeName={inspectedEmployee?.name ?? 'พนักงานทุกคน'}
                        employeePhone={inspectedEmployee?.phone ?? 'ALL'}
                      />
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>

            {/* Mobile Tab Content */}
            <div className="lg:hidden">
              <AnimatePresence mode="wait">
                {mobileTab === 'record' && (
                  <motion.div
                    key="mob-record"
                    initial={{ opacity: 0, x: -12 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: 12 }}
                    transition={{ duration: 0.2 }}
                    className="space-y-4"
                  >
                    <OTEntryForm
                      selectedDate={selectedDate}
                      onDateChange={handleSelectDate}
                      existingEntriesForDate={existingEntriesForSelectedDate}
                      defaultRate={settings.defaultRate}
                      defaultStartTime={settings.defaultStartTime}
                      defaultEndTime={settings.defaultEndTime}
                      onSaveSlots={handleSaveSlots}
                      hourlyWage={settings.hourlyWage}
                      highlightKey={highlightKey}
                    />
                    {existingEntriesForSelectedDate.length > 0 && (
                      <div className="space-y-2">
                        <div className="px-1 text-xs font-bold text-slate-500 dark:text-slate-400">
                          บันทึกแล้วในวันนี้ ({existingEntriesForSelectedDate.length} ช่วง)
                        </div>
                        <DayGroupCard
                          date={selectedDate}
                          entries={existingEntriesForSelectedDate}
                          hourlyWage={settings.hourlyWage}
                          showOwnerBadge={isAdminSession && adminScope === 'all'}
                          onAddForDate={handleAddForDate}
                          onUpdateEntry={handleUpdateEntry}
                          onDeleteEntry={handleDeleteEntry}
                        />
                      </div>
                    )}
                  </motion.div>
                )}

                {mobileTab === 'list' && (
                  <motion.div
                    key="mob-list"
                    initial={{ opacity: 0, x: -12 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: 12 }}
                    transition={{ duration: 0.2 }}
                  >
                    {renderFilterToolbar(false)}
                    {renderDayList()}
                  </motion.div>
                )}

                {mobileTab === 'calendar' && (
                  <motion.div
                    key="mob-cal"
                    initial={{ opacity: 0, x: -12 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: 12 }}
                    transition={{ duration: 0.2 }}
                  >
                    {renderCalendarWithDayDetail()}
                  </motion.div>
                )}

                {mobileTab === 'report' && (
                  <motion.div
                    key="mob-report"
                    initial={{ opacity: 0, x: -12 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: 12 }}
                    transition={{ duration: 0.2 }}
                  >
                    <ReportView
                      entries={userEntries}
                      adminHourlyWage={settings.hourlyWage}
                      employeeName={inspectedEmployee?.name ?? 'พนักงานทุกคน'}
                      employeePhone={inspectedEmployee?.phone ?? 'ALL'}
                    />
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
              </>
            )}
          </main>

          {/* Mobile Bottom Navigation */}
          <nav
            aria-label="เมนูหลักมือถือ"
            className="pb-safe fixed bottom-0 left-0 right-0 z-40 border-t border-slate-200/80 bg-white/90 px-2 pt-1.5 backdrop-blur-xl dark:border-slate-800 dark:bg-[#0b1120]/90 lg:hidden"
          >
            <div className="mx-auto grid max-w-md grid-cols-5 gap-0.5">
              {[
                { id: 'record', label: 'บันทึก', icon: PlusCircle },
                { id: 'list', label: 'รายการ', icon: List },
                { id: 'calendar', label: 'ปฏิทิน', icon: CalendarIcon },
                { id: 'report', label: 'รายงาน', icon: FileBarChart2 },
                { id: 'settings', label: 'ตั้งค่า', icon: Settings },
              ].map((item) => {
                const Icon = item.icon;
                const active = mobileTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      if (item.id === 'settings') {
                        handleOpenSettings();
                      } else {
                        setMobileTab(item.id as MobileTab);
                      }
                    }}
                    className={`relative flex flex-col items-center justify-center rounded-2xl py-2 text-[11px] font-bold transition ${
                      active
                        ? 'text-blue-600 dark:text-sky-400'
                        : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="mobile-nav-pill"
                        transition={{ type: 'spring', stiffness: 450, damping: 32 }}
                        className="absolute inset-x-2 top-0.5 h-0.5 rounded-full bg-blue-600 dark:bg-sky-400"
                      />
                    )}
                    <Icon className="h-5 w-5" />
                    <span className="mt-0.5">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </nav>
        </div>
      )}

      {/* Toast Notification with Undo (always mounted) */}
      <AnimatePresence>
        {toast && (
          <motion.div
            key={toast.id}
            initial={{ opacity: 0, y: 24, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.95 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="fixed bottom-24 left-1/2 z-[60] flex w-[calc(100%-2rem)] max-w-md -translate-x-1/2 items-center justify-between gap-3 rounded-2xl bg-slate-900 px-4 py-3 text-xs font-semibold text-white shadow-2xl dark:bg-slate-800 lg:bottom-6"
          >
            <div className="flex items-center gap-2">
              <CheckCircle2
                className={`h-4 w-4 shrink-0 ${
                  toast.tone === 'ok'
                    ? 'text-emerald-400'
                    : toast.tone === 'err'
                    ? 'text-rose-400'
                    : 'text-sky-400'
                }`}
              />
              <span>{toast.message}</span>
            </div>
            {toast.undoEntry && (
              <button
                type="button"
                onClick={() => {
                  const target = toast.undoEntry!;
                  setToast(null);
                  handleUndoDelete(target);
                }}
                className="flex shrink-0 items-center gap-1 rounded-lg bg-white/15 px-2.5 py-1 text-[11px] font-bold text-amber-300 transition hover:bg-white/25"
              >
                <Undo2 className="h-3.5 w-3.5" />
                ย้อนกลับ
              </button>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Quick Lock (PIN 6-digit + Biometric) Setup Modal */}
      {currentEmployee && (
        <QuickLockModal
          open={quickLockOpen}
          onClose={() => setQuickLockOpen(false)}
          employee={currentEmployee}
          currentConfig={quickLockConfig}
          onConfigChange={(next) => {
            setQuickLockConfig(next);
            if (!next) {
              setIsAppLocked(false);
              if (syncMode === 'firebase' && dbRef.current) {
                void firestoreClearEmployeePin(dbRef.current, currentEmployee.phone).catch(() => {});
              }
            } else {
              void syncEmployeePinToCloud(currentEmployee.phone, next.pinHash);
            }
          }}
          onLockNow={() => setIsAppLocked(true)}
        />
      )}

      {/* Employee Personal Settings Modal (no admin password required) */}
      {currentEmployee && !isAdminSession && (
        <EmployeeSettingsModal
          open={employeeSettingsOpen}
          onClose={() => setEmployeeSettingsOpen(false)}
          employee={currentEmployee}
          theme={settings.theme}
          onSetTheme={(nextTheme) => {
            const next = { ...settings, theme: nextTheme } as AppSettings;
            setSettings(next);
            saveLocalSettings(next);
          }}
          voicePrefs={voicePrefs}
          onOpenVoiceSettings={() => setVoiceModalOpen(true)}
          reminderPrefs={reminderPrefs}
          onOpenReminders={() => setReminderModalOpen(true)}
          onOpenWidgetGuide={() => setWidgetGuideOpen(true)}
          quickLockConfig={quickLockConfig}
          onOpenQuickLock={() => setQuickLockOpen(true)}
          onExportMyCSV={() => handleExportCSV('current')}
          onCheckAppUpdate={handleCheckAppUpdate}
          checkingUpdate={checkingUpdate}
          isInstalled={isInstalled}
          onTriggerInstall={handleTriggerInstall}
          onLogout={handleLogout}
          entryCount={monthEntries.length}
        />
      )}

      {/* Admin Settings & Employee Management Modal (Admin session only) */}
      {isAdminSession && (
        <SettingsModal
          open={settingsOpen}
          onClose={() => setSettingsOpen(false)}
          settings={settings}
          onSaveSettings={handleSaveSettings}
          employees={employees}
          allEntries={entries}
          onAddEmployee={handleAddEmployee}
          onUpdateEmployee={handleUpdateEmployee}
          onDeleteEmployee={handleDeleteEmployee}
          syncMode={syncMode}
          syncStatus={syncStatus}
          activeProjectId={activeProjectId}
          configSource={configSource}
          onConnectFirebase={handleConnectFirebase}
          onDisconnectFirebase={handleDisconnectFirebase}
          onExportCSV={handleExportCSV}
          onExportJSON={handleExportJSON}
          onImportEntries={handleImportEntries}
          onClearLocalData={handleClearLocalData}
        />
      )}

      {/* Voice Settings Modal */}
      <VoiceSettingsModal
        open={voiceModalOpen}
        onClose={() => setVoiceModalOpen(false)}
        prefs={voicePrefs}
        onChange={setVoicePrefs}
        sampleName={inspectedEmployee?.name ?? currentEmployee?.name ?? 'สมชาย'}
        sampleWage={settings.hourlyWage}
      />

      {/* OT Reminder Settings Modal */}
      <ReminderSettingsModal
        open={reminderModalOpen}
        onClose={() => setReminderModalOpen(false)}
        prefs={reminderPrefs}
        onChange={setReminderPrefs}
        voicePrefs={voicePrefs}
        employeePhone={currentEmployee?.phone ?? null}
        onNotifyToast={(msg, tone) => showToast(msg, tone)}
      />

      {/* Home Screen Widget / Shortcut Guide Modal */}
      <WidgetGuideModal
        open={widgetGuideOpen}
        onClose={() => setWidgetGuideOpen(false)}
      />

      {/* Android APK Update Confirmation Modal */}
      <AppUpdateModal info={updateInfo} onClose={() => setUpdateInfo(null)} />

      {/* PWA Install Guide Modal */}
      <InstallGuideModal
        open={installOpen}
        onClose={() => setInstallOpen(false)}
        canPromptInstall={Boolean(deferredPrompt)}
        onTriggerInstall={handleTriggerInstall}
      />
    </>
  );
}
