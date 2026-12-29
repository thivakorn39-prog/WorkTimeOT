import { initializeApp, getApps, deleteApp, type FirebaseApp } from 'firebase/app';
import {
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
} from 'firebase/firestore';
import type { FirebaseConfigInput } from '../types/ot';

const STORAGE_KEY = 'worktime_ot_firebase_config_v1';

export function getEnvFirebaseConfig(): FirebaseConfigInput | null {
  const apiKey = import.meta.env.VITE_FIREBASE_API_KEY?.trim() ?? '';
  const projectId = import.meta.env.VITE_FIREBASE_PROJECT_ID?.trim() ?? '';
  const appId = import.meta.env.VITE_FIREBASE_APP_ID?.trim() ?? '';

  if (!apiKey || !projectId || !appId) return null;

  return {
    apiKey,
    authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN?.trim() ?? `${projectId}.firebaseapp.com`,
    projectId,
    storageBucket:
      import.meta.env.VITE_FIREBASE_STORAGE_BUCKET?.trim() ?? `${projectId}.firebasestorage.app`,
    messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID?.trim() ?? '',
    appId,
  };
}

export function getSavedFirebaseConfig(): FirebaseConfigInput | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<FirebaseConfigInput>;
    if (!parsed.apiKey || !parsed.projectId || !parsed.appId) return null;
    return {
      apiKey: parsed.apiKey.trim(),
      authDomain: (parsed.authDomain ?? `${parsed.projectId}.firebaseapp.com`).trim(),
      projectId: parsed.projectId.trim(),
      storageBucket: (parsed.storageBucket ?? `${parsed.projectId}.firebasestorage.app`).trim(),
      messagingSenderId: (parsed.messagingSenderId ?? '').trim(),
      appId: parsed.appId.trim(),
    };
  } catch {
    return null;
  }
}

export function getActiveFirebaseConfig(): {
  config: FirebaseConfigInput | null;
  source: 'env' | 'storage' | 'none';
} {
  const envCfg = getEnvFirebaseConfig();
  if (envCfg) return { config: envCfg, source: 'env' };
  const savedCfg = getSavedFirebaseConfig();
  if (savedCfg) return { config: savedCfg, source: 'storage' };
  return { config: null, source: 'none' };
}

export function saveFirebaseConfigToStorage(config: FirebaseConfigInput): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
}

export function clearFirebaseConfigFromStorage(): void {
  localStorage.removeItem(STORAGE_KEY);
}

let cachedApp: FirebaseApp | null = null;
let cachedDb: Firestore | null = null;
let cachedProjectId: string | null = null;

export function initFirebaseClient(config: FirebaseConfigInput): {
  app: FirebaseApp;
  db: Firestore;
} {
  if (cachedApp && cachedDb && cachedProjectId === config.projectId) {
    return { app: cachedApp, db: cachedDb };
  }

  const existing = getApps().find((a) => a.name === 'worktime-ot');
  if (existing && cachedProjectId === config.projectId && cachedDb) {
    return { app: existing, db: cachedDb };
  }

  const app = existing ?? initializeApp(config, 'worktime-ot');
  let db: Firestore;
  try {
    db = initializeFirestore(app, {
      localCache: persistentLocalCache({
        tabManager: persistentMultipleTabManager(),
      }),
    });
  } catch {
    db = getFirestore(app);
  }

  cachedApp = app;
  cachedDb = db;
  cachedProjectId = config.projectId;
  return { app, db };
}

export async function resetFirebaseClient(): Promise<void> {
  if (cachedApp) {
    try {
      await deleteApp(cachedApp);
    } catch {
      // ignore teardown errors
    }
  }
  cachedApp = null;
  cachedDb = null;
  cachedProjectId = null;
}
