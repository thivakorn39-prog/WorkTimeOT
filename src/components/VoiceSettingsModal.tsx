import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Play, Square, Volume2, VolumeX, X } from 'lucide-react';
import {
  buildOtSavedSpeech,
  getSortedVoices,
  isSpeechSupported,
  isWebSpeechAvailable,
  saveVoicePrefs,
  speakThai,
  stopSpeaking,
  type VoicePrefs,
} from '../utils/voice';
import { isNativeApp } from '../utils/nativeReminders';

interface VoiceSettingsModalProps {
  open: boolean;
  onClose: () => void;
  prefs: VoicePrefs;
  onChange: (next: VoicePrefs) => void;
  sampleName: string;
  sampleWage: number;
}

const VOICE_STYLE_PRESETS = [
  { label: 'ปกติ', rate: 1.0, pitch: 1.0 },
  { label: 'ชาย (ทุ้ม)', rate: 0.94, pitch: 0.68 },
  { label: 'หญิง (ใส)', rate: 1.02, pitch: 1.15 },
  { label: 'ช้าฟังชัด', rate: 0.85, pitch: 1.0 },
] as const;

function getVoiceGenderHint(name: string): string {
  if (/niwat|pattara|male|man\b|guy|david|mark/i.test(name)) return ' · เสียงชาย';
  if (/premwadee|kanya|female|woman|zira|aria/i.test(name)) return ' · เสียงหญิง';
  return '';
}

export function VoiceSettingsModal({
  open,
  onClose,
  prefs,
  onChange,
  sampleName,
  sampleWage,
}: VoiceSettingsModalProps) {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const supported = isSpeechSupported();
  const webSpeechReady = isWebSpeechAvailable();
  const nativeTts = isNativeApp();

  useEffect(() => {
    if (!webSpeechReady) {
      setVoices([]);
      return;
    }
    const sync = () => setVoices(getSortedVoices());
    sync();
    window.speechSynthesis.addEventListener?.('voiceschanged', sync);
    return () => {
      window.speechSynthesis.removeEventListener?.('voiceschanged', sync);
    };
  }, [webSpeechReady, open]);

  const update = (patch: Partial<VoicePrefs>) => {
    const next = { ...prefs, ...patch };
    saveVoicePrefs(next);
    onChange(next);
  };

  const sampleHours = 3;
  const sampleMoney = sampleWage > 0 ? sampleHours * 1.5 * sampleWage : 225;
  const previewText = buildOtSavedSpeech({
    name: sampleName || 'สมชาย',
    totalHours: sampleHours,
    totalMoney: sampleMoney,
  });

  const thaiVoices = voices.filter((v) => v.lang.toLowerCase().startsWith('th'));
  const otherVoices = voices.filter((v) => !v.lang.toLowerCase().startsWith('th'));

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => {
              stopSpeaking();
              onClose();
            }}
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
              onClick={() => {
                stopSpeaking();
                onClose();
              }}
              aria-label="ปิด"
              className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-xl bg-slate-100 text-slate-500 transition hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="flex items-center gap-3">
              <div
                className={`flex h-12 w-12 items-center justify-center rounded-2xl text-white shadow-lg transition ${
                  prefs.enabled
                    ? 'bg-gradient-to-br from-emerald-500 to-teal-600 shadow-emerald-600/25'
                    : 'bg-slate-400 shadow-slate-500/20 dark:bg-slate-700'
                }`}
              >
                {prefs.enabled ? (
                  <Volume2 className="h-6 w-6" />
                ) : (
                  <VolumeX className="h-6 w-6" />
                )}
              </div>
              <div>
                <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
                  เสียงพูดแจ้งเตือนเมื่อบันทึก OT
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  เลือกเสียงพูด ปรับโทน และเปิด/ปิดได้ตามต้องการ
                </p>
              </div>
            </div>

            {!supported ? (
              <div className="mt-5 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs font-medium text-amber-800 dark:border-amber-500/30 dark:bg-amber-950/30 dark:text-amber-200">
                เบราว์เซอร์หรืออุปกรณ์นี้ยังไม่รองรับเสียงพูดอัตโนมัติ (Web Speech API)
              </div>
            ) : (
              <div className="mt-5 space-y-4">
                {/* Enable / Disable Toggle */}
                <button
                  type="button"
                  role="switch"
                  aria-checked={prefs.enabled}
                  onClick={() => update({ enabled: !prefs.enabled })}
                  className={`flex w-full items-center justify-between rounded-2xl border p-3.5 text-left transition ${
                    prefs.enabled
                      ? 'border-emerald-200 bg-emerald-50/70 dark:border-emerald-500/30 dark:bg-emerald-950/25'
                      : 'border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-900/60'
                  }`}
                >
                  <div>
                    <div className="text-sm font-bold text-slate-900 dark:text-white">
                      {prefs.enabled ? 'เปิดเสียงพูดอยู่' : 'ปิดเสียงพูดอยู่'}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      พูดขอบคุณพร้อมสรุปชั่วโมงและยอดเงินหลังกดบันทึก OT
                    </div>
                  </div>
                  <span
                    className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors ${
                      prefs.enabled ? 'bg-emerald-600' : 'bg-slate-300 dark:bg-slate-700'
                    }`}
                  >
                    <motion.span
                      layout
                      transition={{ type: 'spring', stiffness: 500, damping: 32 }}
                      className={`inline-block h-5 w-5 rounded-full bg-white shadow ${
                        prefs.enabled ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </span>
                </button>

                {/* Voice Picker (web browsers only — Android APK uses system Thai TTS) */}
                {nativeTts ? (
                  <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/60 px-3 py-2.5 text-[11px] leading-relaxed text-emerald-900 dark:border-emerald-500/30 dark:bg-emerald-950/25 dark:text-emerald-200">
                    แอป Android ใช้เสียงพูดภาษาไทยของระบบเครื่อง (Google TTS) อัตโนมัติ สามารถปรับโทน/ความเร็ว/ความดังด้านล่างและกดทดสอบได้ทันทีครับ
                  </div>
                ) : (
                  <div>
                    <label
                      htmlFor="voice-select"
                      className="mb-1.5 block text-xs font-bold text-slate-700 dark:text-slate-200"
                    >
                      เลือกเสียงพูด ({thaiVoices.length > 0 ? `พบเสียงภาษาไทย ${thaiVoices.length} เสียง` : 'ใช้เสียงอัตโนมัติ'})
                    </label>
                    <select
                      id="voice-select"
                      value={prefs.voiceURI}
                      onChange={(e) => update({ voiceURI: e.target.value })}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-semibold text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:focus:bg-slate-900"
                    >
                      <option value="">อัตโนมัติ (แนะนำ: เสียงภาษาไทยที่ดีที่สุด)</option>
                      {thaiVoices.length > 0 && (
                        <optgroup label="เสียงภาษาไทย (Thai)">
                          {thaiVoices.map((v) => (
                            <option key={v.voiceURI} value={v.voiceURI}>
                              {v.name} ({v.lang}){getVoiceGenderHint(v.name)}
                            </option>
                          ))}
                        </optgroup>
                      )}
                      {otherVoices.length > 0 && (
                        <optgroup label="เสียงอื่นๆ ในเครื่อง">
                          {otherVoices.slice(0, 20).map((v) => (
                            <option key={v.voiceURI} value={v.voiceURI}>
                              {v.name} ({v.lang})
                            </option>
                          ))}
                        </optgroup>
                      )}
                    </select>
                  </div>
                )}

                {/* Style Presets */}
                <div>
                  <span className="mb-1.5 block text-xs font-bold text-slate-700 dark:text-slate-200">
                    สไตล์เสียง
                  </span>
                  <div className="grid grid-cols-4 gap-1.5">
                    {VOICE_STYLE_PRESETS.map((p) => {
                      const active =
                        Math.abs(prefs.rate - p.rate) < 0.02 &&
                        Math.abs(prefs.pitch - p.pitch) < 0.02;
                      return (
                        <button
                          key={p.label}
                          type="button"
                          onClick={() => update({ rate: p.rate, pitch: p.pitch })}
                          className={`rounded-xl py-2 text-[11px] font-bold transition active:scale-95 ${
                            active
                              ? 'bg-blue-600 text-white shadow-sm shadow-blue-600/25'
                              : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
                          }`}
                        >
                          {p.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Sliders */}
                <div className="grid grid-cols-3 gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-700 dark:bg-slate-900/50">
                  <div>
                    <div className="flex justify-between text-[10px] font-bold text-slate-500 dark:text-slate-400">
                      <span>ความเร็ว</span>
                      <span className="font-num">{prefs.rate.toFixed(2)}×</span>
                    </div>
                    <input
                      type="range"
                      min="0.7"
                      max="1.35"
                      step="0.05"
                      value={prefs.rate}
                      onChange={(e) => update({ rate: Number(e.target.value) })}
                      className="mt-1.5 w-full accent-blue-600"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-[10px] font-bold text-slate-500 dark:text-slate-400">
                      <span>โทนเสียง</span>
                      <span className="font-num">{prefs.pitch.toFixed(2)}</span>
                    </div>
                    <input
                      type="range"
                      min="0.55"
                      max="1.4"
                      step="0.03"
                      value={prefs.pitch}
                      onChange={(e) => update({ pitch: Number(e.target.value) })}
                      className="mt-1.5 w-full accent-blue-600"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-[10px] font-bold text-slate-500 dark:text-slate-400">
                      <span>ความดัง</span>
                      <span className="font-num">{Math.round(prefs.volume * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min="0.2"
                      max="1"
                      step="0.1"
                      value={prefs.volume}
                      onChange={(e) => update({ volume: Number(e.target.value) })}
                      className="mt-1.5 w-full accent-blue-600"
                    />
                  </div>
                </div>

                {!nativeTts && thaiVoices.length <= 1 && (
                  <p className="rounded-xl bg-amber-50 px-3 py-2 text-[10.5px] leading-relaxed text-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
                    💡 Chrome / iPhone มีเสียงภาษาไทยติดเครื่องแค่ 1 เสียง (มักเป็นเสียงหญิง) — ลองกดสไตล์{' '}
                    <strong>“ชาย (ทุ้ม)”</strong> เพื่อปรับโทนเสียงให้ทุ้มลง หรือเปิดเว็บด้วย{' '}
                    <strong>Microsoft Edge</strong> จะมีเสียงชายไทยแท้ (<strong>Niwat Natural</strong>) ให้เลือกครับ
                  </p>
                )}

                {/* Spoken Preview */}
                <div className="rounded-2xl border border-blue-200/80 bg-blue-50/50 p-3 text-xs leading-relaxed text-blue-900 dark:border-sky-500/30 dark:bg-sky-950/30 dark:text-sky-200">
                  <div className="mb-1 text-[10px] font-bold uppercase tracking-wider text-blue-600 dark:text-sky-400">
                    ตัวอย่างข้อความที่จะพูด
                  </div>
                  &ldquo;{previewText}&rdquo;
                </div>

                {/* Test / Stop Buttons */}
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => speakThai(previewText, { ...prefs, enabled: true })}
                    className="col-span-2 flex items-center justify-center gap-1.5 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-500 py-3 text-xs font-bold text-white shadow-lg shadow-emerald-600/25 transition hover:from-emerald-700 hover:to-teal-600 active:scale-[0.98]"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    ทดสอบเสียงพูด
                  </button>
                  <button
                    type="button"
                    onClick={stopSpeaking}
                    className="flex items-center justify-center gap-1 rounded-2xl border border-slate-200 bg-white py-3 text-xs font-bold text-slate-600 transition hover:bg-slate-50 active:scale-[0.98] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                  >
                    <Square className="h-3.5 w-3.5 fill-current" />
                    หยุด
                  </button>
                </div>
              </div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
