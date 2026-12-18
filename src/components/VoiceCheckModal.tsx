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

const SAMPLE_TEXT = "Good morning, I am studying English at the university today.";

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
  const [voiceHeard, setVoiceHeard] = useState<boolean | undefined>(undefined);
  const [playingSample, setPlayingSample] = useState(false);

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

  const handlePlay = () => {
    setPlayingSample(true);
    speakEnglish(
      SAMPLE_TEXT,
      "en-US",
      speechRateFromMode(speedMode),
      () => setPlayingSample(false)
    );
  };

  const handleSave = () => {
    stopSpeaking();
    onSaveResult(
      {
        completed: true,
        testedAt: new Date().toISOString(),
        hasUS: deviceStatus.hasUS,
        hasUK: deviceStatus.hasUK,
        usVoiceName: deviceStatus.usVoiceName,
        ukVoiceName: deviceStatus.ukVoiceName,
        usHeardClearly: voiceHeard ?? deviceStatus.hasUS,
        ukHeardClearly: true,
        preferredAccent: "en-US",
      },
      "en-US",
      speedMode
    );
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5">
      <div className="bg-white w-full max-w-xl max-h-[92vh] rounded-2xl border border-slate-200 overflow-hidden flex flex-col">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-[#0F294A]">
              اختبار الصوت الإنجليزي (دون إنترنت ومجاني)
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              يعتمد التطبيق على النطق الإنجليزي لجهازك مباشرة بدون إرسال أي بيانات للخادم.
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
                1. الفحص التلقائي لصوت الجهاز الإنجليزي:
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
                  متصفحك الحالي لا يدعم النطق الصوتي المباشر — يمكنك إكمال كل الدروس والتدريب بنظام القراءة والكتابة التفاعلي.
                </span>
              </div>
            ) : (
              <div className="p-3 rounded-xl border border-emerald-200 bg-emerald-50/60 text-emerald-950 flex items-start gap-2 text-xs">
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <div className="font-bold">
                    الصوت الإنجليزي: {deviceStatus.hasUS || deviceStatus.hasUK ? "متوفر على الجهاز" : "جاهز للتشغيل"}
                  </div>
                  {deviceStatus.usVoiceName && (
                    <div className="font-en text-[11px] text-slate-600 truncate mt-0.5">
                      {deviceStatus.usVoiceName}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* 2. Listen & Confirm Sample Sentence */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-bold text-[#0F294A]">
                2. اسمع الجملة الإنجليزية وتأكد من وضوحها:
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

            <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#0F294A]">
                  عينة الاستماع الإنجليزية
                </span>
                <button
                  type="button"
                  onClick={handlePlay}
                  className="min-h-[38px] px-4 py-2 rounded-xl bg-[#0F294A] text-white text-xs font-semibold flex items-center gap-1.5 hover:bg-blue-950"
                >
                  <Volume2 className="w-4 h-4" />
                  {playingSample ? "يتم التشغيل..." : "استمع للصوت"}
                </button>
              </div>
              <p className="font-en text-sm text-slate-800">{SAMPLE_TEXT}</p>
              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setVoiceHeard(true)}
                  className={`min-h-[36px] px-3.5 py-1.5 rounded-lg border text-xs font-semibold ${
                    voiceHeard === true
                      ? "bg-emerald-50 border-emerald-500 text-emerald-900"
                      : "bg-slate-50 border-slate-200 text-slate-700"
                  }`}
                >
                  سمعتها بوضوح ✓
                </button>
                <button
                  type="button"
                  onClick={() => setVoiceHeard(false)}
                  className={`min-h-[36px] px-3.5 py-1.5 rounded-lg border text-xs font-semibold ${
                    voiceHeard === false
                      ? "bg-amber-50 border-amber-500 text-amber-900"
                      : "bg-slate-50 border-slate-200 text-slate-700"
                  }`}
                >
                  بحاجة لضبط الصوت
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] text-slate-500">
            يعمل دون إنترنت بالكامل بعد ضبط الصوت.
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
