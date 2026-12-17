import React from "react";
import { Volume2 } from "lucide-react";
import {
  speakEnglish,
  SpeechSpeedMode,
  speechRateFromMode,
} from "../services/speechService";

interface SpeakDualButtonsProps {
  text: string;
  speedMode?: SpeechSpeedMode;
  onSpeedChange?: (mode: SpeechSpeedMode) => void;
  showSpeedToggle?: boolean;
  compact?: boolean;
  onFallbackToUS?: () => void;
}

export const SpeakDualButtons: React.FC<SpeakDualButtonsProps> = ({
  text,
  speedMode = "normal",
  onSpeedChange,
  showSpeedToggle = false,
  compact = false,
  onFallbackToUS,
}) => {
  const rate = speechRateFromMode(speedMode);

  const play = (accent: "en-US" | "en-GB") => {
    const res = speakEnglish(text, accent, rate);
    if (res.usedFallbackToUS && onFallbackToUS) {
      onFallbackToUS();
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          play("en-US");
        }}
        className={`${
          compact ? "min-h-[32px] px-2 py-1 text-[11px]" : "min-h-[36px] px-2.5 py-1.5 text-xs"
        } rounded-lg border border-slate-200 bg-slate-50 hover:bg-[#0F294A] hover:text-white font-semibold text-[#0F294A] flex items-center gap-1 transition-colors whitespace-nowrap shrink-0`}
        title="استماع بالنطق الأمريكي (en-US)"
      >
        <Volume2 className="w-3.5 h-3.5" />
        <span className="font-en">US</span>
      </button>

      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          play("en-GB");
        }}
        className={`${
          compact ? "min-h-[32px] px-2 py-1 text-[11px]" : "min-h-[36px] px-2.5 py-1.5 text-xs"
        } rounded-lg border border-slate-200 bg-slate-50 hover:bg-[#0F294A] hover:text-white font-semibold text-[#0F294A] flex items-center gap-1 transition-colors whitespace-nowrap shrink-0`}
        title="استماع بالنطق البريطاني (en-GB)"
      >
        <Volume2 className="w-3.5 h-3.5" />
        <span className="font-en">UK</span>
      </button>

      {showSpeedToggle && onSpeedChange && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onSpeedChange(speedMode === "normal" ? "slow" : "normal");
          }}
          className={`${
            compact ? "min-h-[32px] px-2 py-1 text-[11px]" : "min-h-[36px] px-2.5 py-1.5 text-xs"
          } rounded-lg border border-slate-200 bg-white hover:bg-slate-100 font-semibold text-slate-700 whitespace-nowrap shrink-0`}
          title="تبديل سرعة النطق (بطيئة للتعلم / عادية)"
        >
          {speedMode === "slow" ? "بطيء 0.75x" : "عادي 1x"}
        </button>
      )}
    </div>
  );
};
