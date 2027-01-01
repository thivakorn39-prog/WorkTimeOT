import { isNativeApp } from './nativeReminders';

const GITHUB_RELEASE_API =
  'https://api.github.com/repos/thivakorn39-prog/WorkTimeOT/releases/latest';

interface NativeWidgetBridge {
  consumePendingAction?: () => string;
  getAppVersionName?: () => string;
  getAppVersionCode?: () => number;
  openDownloadUrl?: (url: string) => boolean;
}

function getBridge(): NativeWidgetBridge | undefined {
  if (typeof window === 'undefined') return undefined;
  return (window as Window & { WorkTimeWidget?: NativeWidgetBridge }).WorkTimeWidget;
}

export interface InstalledVersion {
  versionName: string;
  versionCode: number;
}

export function getInstalledAndroidVersion(): InstalledVersion | null {
  if (!isNativeApp()) return null;
  try {
    const bridge = getBridge();
    if (!bridge?.getAppVersionName || !bridge?.getAppVersionCode) {
      // Older APKs (<= v1.4) didn't expose version bridge yet; report 1.4 / code 5 safely
      return { versionName: '1.4 หรือเก่ากว่า', versionCode: 0 };
    }
    const name = String(bridge.getAppVersionName() || '').trim();
    const code = Number(bridge.getAppVersionCode() || 0);
    if (!name && !code) return { versionName: 'ไม่ทราบ', versionCode: 0 };
    return { versionName: name || `build ${code}`, versionCode: Number.isFinite(code) ? code : 0 };
  } catch {
    return { versionName: 'ไม่ทราบ', versionCode: 0 };
  }
}

export interface AppUpdateInfo {
  hasUpdate: boolean;
  currentVersionName: string;
  currentVersionCode: number;
  latestVersionName: string;
  latestVersionCode: number;
  downloadUrl: string;
  releaseNotes: string;
}

/** Compare dotted semver strings (e.g. "1.5" vs "1.4.2") -> >0 if a > b */
function compareVersions(a: string, b: string): number {
  const pa = a.replace(/^v/i, '').split(/[^\d]+/).filter(Boolean).map(Number);
  const pb = b.replace(/^v/i, '').split(/[^\d]+/).filter(Boolean).map(Number);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const na = pa[i] ?? 0;
    const nb = pb[i] ?? 0;
    if (na !== nb) return na - nb;
  }
  return 0;
}

function parseTag(tag: string): { versionName: string; versionCode: number } {
  const clean = tag.trim().replace(/^v/i, '');
  // Supports "v1.5-6", "v1.5-build.6", or "v1.5"
  const m = clean.match(/^(\d+(?:\.\d+)*)(?:[-._]?(?:build[-._]?)?(\d+))?/i);
  if (!m) return { versionName: clean, versionCode: 0 };
  return {
    versionName: m[1],
    versionCode: m[2] ? Number(m[2]) : 0,
  };
}

function isNewer(
  current: InstalledVersion,
  latestName: string,
  latestCode: number
): boolean {
  if (latestCode > 0 && current.versionCode > 0) {
    return latestCode > current.versionCode;
  }
  if (current.versionCode === 0 && latestCode > 0) {
    return true;
  }
  return compareVersions(latestName, current.versionName) > 0;
}

export async function checkForAppUpdate(): Promise<AppUpdateInfo> {
  const current = getInstalledAndroidVersion() ?? { versionName: '0.0', versionCode: 0 };

  // 1) Prefer GitHub Releases latest (direct .apk asset, no login needed)
  try {
    const res = await fetch(`${GITHUB_RELEASE_API}?t=${Date.now()}`, {
      cache: 'no-store',
      headers: { Accept: 'application/vnd.github+json' },
    });
    if (res.ok) {
      const data = (await res.json()) as {
        tag_name?: string;
        body?: string;
        assets?: Array<{ name?: string; browser_download_url?: string }>;
      };
      const apkAsset = data.assets?.find((a) =>
        (a.name ?? '').toLowerCase().endsWith('.apk')
      );
      if (data.tag_name && apkAsset?.browser_download_url) {
        const parsed = parseTag(data.tag_name);
        return {
          hasUpdate: isNewer(current, parsed.versionName, parsed.versionCode),
          currentVersionName: current.versionName,
          currentVersionCode: current.versionCode,
          latestVersionName: parsed.versionName,
          latestVersionCode: parsed.versionCode,
          downloadUrl: apkAsset.browser_download_url,
          releaseNotes: (data.body ?? '').trim(),
        };
      }
    }
  } catch {
    // Fall through to /version.json
  }

  // 2) Fallback: /version.json served live from Render
  const res = await fetch(`/version.json?t=${Date.now()}`, { cache: 'no-store' });
  if (!res.ok) {
    throw new Error('ไม่สามารถตรวจสอบเวอร์ชันได้ในขณะนี้ กรุณาตรวจสอบอินเทอร์เน็ต');
  }
  const meta = (await res.json()) as {
    versionName?: string;
    versionCode?: number;
    downloadUrl?: string;
    notes?: string;
  };
  const latestName = String(meta.versionName ?? '').trim();
  const latestCode = Number(meta.versionCode ?? 0);
  const downloadUrl = String(meta.downloadUrl ?? '').trim();
  if (!latestName || !downloadUrl.startsWith('https://')) {
    throw new Error('ข้อมูลเวอร์ชันไม่สมบูรณ์');
  }

  return {
    hasUpdate: isNewer(current, latestName, latestCode),
    currentVersionName: current.versionName,
    currentVersionCode: current.versionCode,
    latestVersionName: latestName,
    latestVersionCode: latestCode,
    downloadUrl,
    releaseNotes: String(meta.notes ?? '').trim(),
  };
}

/** Launch direct APK download via Android system browser / download manager */
export function startApkDownload(url: string): boolean {
  if (!url.startsWith('https://')) return false;
  try {
    const bridge = getBridge();
    if (bridge?.openDownloadUrl) {
      return Boolean(bridge.openDownloadUrl(url));
    }
  } catch {
    // fall through
  }
  try {
    window.open(url, '_blank', 'noopener,noreferrer');
    return true;
  } catch {
    window.location.href = url;
    return true;
  }
}
