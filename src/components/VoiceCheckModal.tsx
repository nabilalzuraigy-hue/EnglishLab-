import React, { useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  RefreshCw,
  Volume2,
  X,
} from "lucide-react";
import { AccentType, VoiceCheckState } from "../types/englishlab";
import {
  DeviceVoiceStatus,
  inspectDeviceVoices,
  speakEnglish,
  SpeechSpeedMode,
  speechRateFromMode,
  stopSpeaking,
  subscribeToVoiceChanges,
} from "../services/speechService";

interface VoiceCheckModalProps {
  initialAccent: AccentType;
  initialSpeed: SpeechSpeedMode;
  onSaveResult: (
    result: VoiceCheckState,
    chosenAccent: AccentType,
    chosenSpeed: SpeechSpeedMode
  ) => void;
  onClose: () => void;
}

const US_SAMPLE = "Good morning, I am studying English at the university today.";
const UK_SAMPLE = "Could you please tell me the way to the campus library?";

export const VoiceCheckModal: React.FC<VoiceCheckModalProps> = ({
  initialAccent,
  initialSpeed,
  onSaveResult,
  onClose,
}) => {
  const [deviceStatus, setDeviceStatus] = useState<DeviceVoiceStatus>(() =>
    inspectDeviceVoices()
  );
  const [speedMode, setSpeedMode] = useState<SpeechSpeedMode>(initialSpeed);
  const [usHeard, setUsHeard] = useState<boolean | undefined>(undefined);
  const [ukHeard, setUkHeard] = useState<boolean | undefined>(undefined);
  const [preferredAccent, setPreferredAccent] = useState<AccentType>(initialAccent);
  const [playingSample, setPlayingSample] = useState<"us" | "uk" | null>(null);

  useEffect(() => {
    const refresh = () => setDeviceStatus(inspectDeviceVoices());
    refresh();
    const unsub = subscribeToVoiceChanges(refresh);
    const timer = setTimeout(refresh, 400);
    return () => {
      unsub();
      clearTimeout(timer);
      stopSpeaking();
    };
  }, []);

  const missingUK = !deviceStatus.hasUK || ukHeard === false;
  const missingUS = !deviceStatus.hasUS || usHeard === false;
  const needsDownloadHelp = missingUK || missingUS;

  const handlePlay = (kind: "us" | "uk") => {
    setPlayingSample(kind);
    speakEnglish(
      kind === "us" ? US_SAMPLE : UK_SAMPLE,
      kind === "us" ? "en-US" : "en-GB",
      speechRateFromMode(speedMode),
      () => setPlayingSample(null)
    );
  };

  const handleSave = () => {
    stopSpeaking();
    const safePreferred: AccentType =
      preferredAccent === "en-GB" && missingUK ? "en-US" : preferredAccent;
    onSaveResult(
      {
        completed: true,
        testedAt: new Date().toISOString(),
        hasUS: deviceStatus.hasUS,
        hasUK: deviceStatus.hasUK,
        usVoiceName: deviceStatus.usVoiceName,
        ukVoiceName: deviceStatus.ukVoiceName,
        usHeardClearly: usHeard ?? deviceStatus.hasUS,
        ukHeardClearly: ukHeard ?? deviceStatus.hasUK,
        preferredAccent: safePreferred,
      },
      safePreferred,
      speedMode
    );
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5">
      <div className="bg-white w-full max-w-2xl max-h-[92vh] rounded-2xl border border-slate-200 overflow-hidden flex flex-col">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-[#0F294A]">
              اختبار الصوت السريع من جهازك (أوفلاين ومجاني)
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              يعتمد التطبيق على نطق جهازك مباشرة بدون إرسال أي بيانات للخادم.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              stopSpeaking();
              onClose();
            }}
            className="p-2 rounded-xl hover:bg-slate-200 shrink-0"
            aria-label="إغلاق"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4">
          {/* 1. Auto Device Scan */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-bold text-[#0F294A]">
                1. الفحص التلقائي لأصوات الجهاز المثبتة:
              </div>
              <button
                type="button"
                onClick={() => setDeviceStatus(inspectDeviceVoices())}
                className="px-3 py-1 rounded-lg border border-slate-200 bg-white text-[11px] font-semibold text-[#0F294A] hover:bg-slate-100 flex items-center gap-1"
              >
                <RefreshCw className="w-3 h-3" /> إعادة فحص
              </button>
            </div>

            {!deviceStatus.supported ? (
              <div className="p-3 rounded-xl border border-amber-300 bg-amber-50 text-xs text-amber-950 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <span>
                  متصفحك الحالي لا يدعم محرك النطق المدمج (Web Speech API) — يمكنك إكمال كل الدروس والتدريب بنظام القراءة والكتابة التفاعلي.
                </span>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div
                  className={`p-3 rounded-xl border flex items-start gap-2 text-xs ${
                    deviceStatus.hasUS
                      ? "border-emerald-200 bg-emerald-50/60 text-emerald-950"
                      : "border-amber-300 bg-amber-50 text-amber-950"
                  }`}
                >
                  {deviceStatus.hasUS ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0">
                    <div className="font-bold">
                      الأمريكي (<span className="font-en">en-US</span>):{" "}
                      {deviceStatus.hasUS ? "متوفر على الجهاز" : "غير مثبّت"}
                    </div>
                    {deviceStatus.usVoiceName && (
                      <div className="font-en text-[11px] text-slate-600 truncate mt-0.5">
                        {deviceStatus.usVoiceName}
                      </div>
                    )}
                  </div>
                </div>

                <div
                  className={`p-3 rounded-xl border flex items-start gap-2 text-xs ${
                    deviceStatus.hasUK
                      ? "border-emerald-200 bg-emerald-50/60 text-emerald-950"
                      : "border-amber-300 bg-amber-50 text-amber-950"
                  }`}
                >
                  {deviceStatus.hasUK ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0">
                    <div className="font-bold">
                      البريطاني (<span className="font-en">en-GB</span>):{" "}
                      {deviceStatus.hasUK ? "متوفر على الجهاز" : "غير مثبّت"}
                    </div>
                    {deviceStatus.ukVoiceName && (
                      <div className="font-en text-[11px] text-slate-600 truncate mt-0.5">
                        {deviceStatus.ukVoiceName}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* 2. Listen & Confirm US + UK Sentences */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-bold text-[#0F294A]">
                2. اسمع الجملتين واختر إن سمعتهما بوضوح:
              </div>
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                {(
                  [
                    { id: "normal", label: "سرعة عادية 1x" },
                    { id: "slow", label: "بطيئة للتعلم 0.75x" },
                  ] as const
                ).map((sp) => (
                  <button
                    key={sp.id}
                    type="button"
                    onClick={() => setSpeedMode(sp.id)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold whitespace-nowrap ${
                      speedMode === sp.id
                        ? "bg-white text-[#0F294A] shadow-xs"
                        : "text-slate-600"
                    }`}
                  >
                    {sp.label}
                  </button>
                ))}
              </div>
            </div>

            {/* US Sample */}
            <div className="p-3.5 rounded-xl border border-slate-200 bg-white space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#0F294A]">
                  الجملة الأمريكية (<span className="font-en">en-US</span>)
                </span>
                <button
                  type="button"
                  onClick={() => handlePlay("us")}
                  className="min-h-[36px] px-3 py-1.5 rounded-lg bg-[#0F294A] text-white text-xs font-semibold flex items-center gap-1.5 hover:bg-blue-950"
                >
                  <Volume2 className="w-4 h-4" />
                  {playingSample === "us" ? "يتم التشغيل..." : "استمع (US)"}
                </button>
              </div>
              <p className="font-en text-xs sm:text-sm text-slate-800">{US_SAMPLE}</p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setUsHeard(true);
                    setPreferredAccent("en-US");
                  }}
                  className={`min-h-[36px] px-3 py-1.5 rounded-lg border text-xs font-semibold ${
                    usHeard === true
                      ? "bg-emerald-50 border-emerald-500 text-emerald-900"
                      : "bg-slate-50 border-slate-200 text-slate-700"
                  }`}
                >
                  سمعتها بوضوح
                </button>
                <button
                  type="button"
                  onClick={() => setUsHeard(false)}
                  className={`min-h-[36px] px-3 py-1.5 rounded-lg border text-xs font-semibold ${
                    usHeard === false
                      ? "bg-amber-50 border-amber-500 text-amber-900"
                      : "bg-slate-50 border-slate-200 text-slate-700"
                  }`}
                >
                  لم أسمعها بوضوح
                </button>
              </div>
            </div>

            {/* UK Sample */}
            <div className="p-3.5 rounded-xl border border-slate-200 bg-white space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#0F294A]">
                  الجملة البريطانية (<span className="font-en">en-GB</span>)
                </span>
                <button
                  type="button"
                  onClick={() => handlePlay("uk")}
                  className="min-h-[36px] px-3 py-1.5 rounded-lg bg-[#0F294A] text-white text-xs font-semibold flex items-center gap-1.5 hover:bg-blue-950"
                >
                  <Volume2 className="w-4 h-4" />
                  {playingSample === "uk" ? "يتم التشغيل..." : "استمع (UK)"}
                </button>
              </div>
              <p className="font-en text-xs sm:text-sm text-slate-800">{UK_SAMPLE}</p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setUkHeard(true);
                    if (deviceStatus.hasUK) setPreferredAccent("en-GB");
                  }}
                  className={`min-h-[36px] px-3 py-1.5 rounded-lg border text-xs font-semibold ${
                    ukHeard === true
                      ? "bg-emerald-50 border-emerald-500 text-emerald-900"
                      : "bg-slate-50 border-slate-200 text-slate-700"
                  }`}
                >
                  سمعتها بوضوح
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setUkHeard(false);
                    setPreferredAccent("en-US");
                  }}
                  className={`min-h-[36px] px-3 py-1.5 rounded-lg border text-xs font-semibold ${
                    ukHeard === false
                      ? "bg-amber-50 border-amber-500 text-amber-900"
                      : "bg-slate-50 border-slate-200 text-slate-700"
                  }`}
                >
                  غير متوفرة أو غير واضحة
                </button>
              </div>
            </div>
          </div>

          {/* 3. Missing Voice Alert & One-Time Mobile Download Steps */}
          {needsDownloadHelp && (
            <div className="p-4 rounded-2xl border border-amber-300 bg-amber-50/70 space-y-2.5 text-xs text-amber-950">
              <div className="font-bold flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <span>
                  {missingUK && !missingUS
                    ? "تنبيه: الصوت البريطاني (en-GB) غير مثبّت أو غير واضح على جهازك — سيكمل التطبيق بالصوت الأمريكي مؤقتاً بدون توقف."
                    : "تنبيه: أحد أصوات الإنجليزية ناقص على جهازك — نوصي بتنزيل حزمة الصوت مرة واحدة من الإعدادات وأنت متصل بالنت."}
                </span>
              </div>
              <div className="space-y-1.5 pr-6 leading-relaxed text-slate-800">
                <div>
                  <strong>على الأندرويد:</strong> الإعدادات ← الإدارة العامة (أو النظام) ← اللغة والإدخال ← تحويل النص إلى كلام (Google TTS) ← أيقونة الإعدادات ← تثبيت البيانات الصوتية ← الإنجليزية (المملكة المتحدة والولايات المتحدة).
                </div>
                <div>
                  <strong>على الآيفون (iOS):</strong> الإعدادات ← تسهيلات الاستخدام ← المحتوى المنطوق ← الأصوات ← الإنجليزية ← تنزيل صوت واضح للمملكة المتحدة / أمريكا.
                </div>
                <div>
                  <strong>على الكمبيوتر:</strong> إعدادات النظام ← الوقت واللغة ← الكلام (Speech) ← إضافة أصوات <span className="font-en">English (UK / US)</span>.
                </div>
              </div>
            </div>
          )}

          {/* Preferred Default Accent Selector */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
            <span className="text-xs font-bold text-[#0F294A]">اللهجة الافتراضية للتطبيق:</span>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setPreferredAccent("en-US")}
                className={`px-3 py-1.5 rounded-lg border text-xs font-semibold ${
                  preferredAccent === "en-US"
                    ? "bg-[#0F294A] border-[#0F294A] text-white"
                    : "bg-white border-slate-200 text-slate-700"
                }`}
              >
                الأمريكي (US)
              </button>
              <button
                type="button"
                disabled={missingUK}
                onClick={() => setPreferredAccent("en-GB")}
                className={`px-3 py-1.5 rounded-lg border text-xs font-semibold disabled:opacity-45 ${
                  preferredAccent === "en-GB" && !missingUK
                    ? "bg-[#0F294A] border-[#0F294A] text-white"
                    : "bg-white border-slate-200 text-slate-700"
                }`}
              >
                البريطاني (UK) {missingUK ? "(غير متاح حالياً)" : ""}
              </button>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] text-slate-500">
            يعمل أوفلاين بالكامل بعد تنزيل الصوت مرة واحدة.
          </span>
          <button
            type="button"
            onClick={handleSave}
            className="min-h-[42px] px-6 py-2 rounded-xl bg-emerald-700 text-white text-xs sm:text-sm font-bold hover:bg-emerald-800"
          >
            اعتماد الصوت والمتابعة
          </button>
        </div>
      </div>
    </div>
  );
};
