import { Capacitor } from '@capacitor/core';
import { TextToSpeech } from '@capacitor-community/text-to-speech';

export interface VoicePrefs {
  enabled: boolean;
  /** Empty string = auto-pick best Thai voice */
  voiceURI: string;
  rate: number; // 0.7 - 1.35
  pitch: number; // 0.7 - 1.4
  volume: number; // 0.2 - 1.0
}

const VOICE_PREFS_KEY = 'worktime_ot_voice_prefs_v1';

export const DEFAULT_VOICE_PREFS: VoicePrefs = {
  enabled: true,
  voiceURI: '',
  rate: 1.0,
  pitch: 1.0,
  volume: 1.0,
};

export function loadVoicePrefs(): VoicePrefs {
  try {
    const raw = localStorage.getItem(VOICE_PREFS_KEY);
    if (!raw) return DEFAULT_VOICE_PREFS;
    const parsed = JSON.parse(raw) as Partial<VoicePrefs>;
    return {
      enabled: typeof parsed.enabled === 'boolean' ? parsed.enabled : true,
      voiceURI: typeof parsed.voiceURI === 'string' ? parsed.voiceURI : '',
      rate: Math.min(1.4, Math.max(0.65, Number(parsed.rate) || 1.0)),
      pitch: Math.min(1.5, Math.max(0.5, Number(parsed.pitch) || 1.0)),
      volume: Math.min(1.0, Math.max(0.1, Number(parsed.volume) || 1.0)),
    };
  } catch {
    return DEFAULT_VOICE_PREFS;
  }
}

export function saveVoicePrefs(prefs: VoicePrefs): void {
  try {
    localStorage.setItem(VOICE_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage errors
  }
}

export function isWebSpeechAvailable(): boolean {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    Boolean(window.speechSynthesis) &&
    'SpeechSynthesisUtterance' in window
  );
}

export function isSpeechSupported(): boolean {
  if (typeof window === 'undefined') return false;
  if (Capacitor.isNativePlatform()) return true;
  return isWebSpeechAvailable();
}

/** Return sorted voices with Thai voices first (Web Speech API only; empty on Android WebView) */
export function getSortedVoices(): SpeechSynthesisVoice[] {
  if (!isWebSpeechAvailable()) return [];
  try {
    const voices = window.speechSynthesis.getVoices();
    return [...voices].sort((a, b) => {
      const aThai = a.lang.toLowerCase().startsWith('th') ? 0 : 1;
      const bThai = b.lang.toLowerCase().startsWith('th') ? 0 : 1;
      if (aThai !== bThai) return aThai - bThai;
      // Prefer Google / Natural / Premium Thai voices
      const aQuality = /google|natural|premium|neural/i.test(a.name) ? 0 : 1;
      const bQuality = /google|natural|premium|neural/i.test(b.name) ? 0 : 1;
      if (aQuality !== bQuality) return aQuality - bQuality;
      return a.name.localeCompare(b.name);
    });
  } catch {
    return [];
  }
}

function formatSpokenDecimal(val: number): string {
  const rounded = Math.round((val + Number.EPSILON) * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2).replace(/0+$/, '');
}

/** Build the Thai thank-you message spoken after saving OT */
export function buildOtSavedSpeech(params: {
  name: string;
  totalHours: number;
  totalMoney: number;
}): string {
  const cleanName = params.name.trim() || 'คุณ';
  const hoursStr = formatSpokenDecimal(Math.max(0, params.totalHours));
  const moneyRounded = Math.round((params.totalMoney + Number.EPSILON) * 100) / 100;

  if (moneyRounded > 0) {
    const moneyStr = Number.isInteger(moneyRounded)
      ? moneyRounded.toLocaleString('th-TH')
      : moneyRounded.toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return `สวัสดีคุณ ${cleanName} ขอบคุณที่บันทึกเวลาโอที วันนี้คุณทำโอทีไป ${hoursStr} ชั่วโมง เป็นเงิน ${moneyStr} บาท`;
  }

  return `สวัสดีคุณ ${cleanName} ขอบคุณที่บันทึกเวลาโอที วันนี้คุณทำโอทีไป ${hoursStr} ชั่วโมง`;
}

export function stopSpeaking(): void {
  if (Capacitor.isNativePlatform()) {
    void TextToSpeech.stop().catch(() => {});
    return;
  }
  if (!isWebSpeechAvailable()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // ignore errors
  }
}

export function speakThai(text: string, prefs: VoicePrefs): boolean {
  if (!isSpeechSupported()) return false;

  // Use native Android/iOS TTS plugin inside Capacitor APK
  if (Capacitor.isNativePlatform()) {
    void TextToSpeech.speak({
      text,
      lang: 'th-TH',
      rate: Math.min(1.4, Math.max(0.6, prefs.rate || 1.0)),
      pitch: Math.min(1.5, Math.max(0.5, prefs.pitch || 1.0)),
      volume: Math.min(1.0, Math.max(0.1, prefs.volume || 1.0)),
    }).catch(() => {});
    return true;
  }

  if (!isWebSpeechAvailable()) return false;

  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    const voices = getSortedVoices();

    let chosen: SpeechSynthesisVoice | undefined;
    if (prefs.voiceURI) {
      chosen = voices.find((v) => v.voiceURI === prefs.voiceURI);
    }
    if (!chosen) {
      chosen = voices.find((v) => v.lang.toLowerCase().startsWith('th'));
    }
    if (chosen) {
      utterance.voice = chosen;
      utterance.lang = chosen.lang;
    } else {
      utterance.lang = 'th-TH';
    }

    utterance.rate = prefs.rate;
    utterance.pitch = prefs.pitch;
    utterance.volume = prefs.volume;

    window.speechSynthesis.speak(utterance);
    return true;
  } catch {
    return false;
  }
}
