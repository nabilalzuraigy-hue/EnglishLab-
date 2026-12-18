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
}

export const SpeakDualButtons: React.FC<SpeakDualButtonsProps> = ({
  text,
  speedMode = "normal",
  onSpeedChange,
  showSpeedToggle = false,
  compact = false,
}) => {
  const rate = speechRateFromMode(speedMode);

  const play = () => {
    speakEnglish(text, "en-US", rate);
  };

  return (
    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          play();
        }}
        className={`${
          compact ? "min-h-[32px] px-2.5 py-1 text-[11px]" : "min-h-[36px] px-3 py-1.5 text-xs"
        } rounded-lg border border-slate-200 bg-slate-50 hover:bg-[#0F294A] hover:text-white font-semibold text-[#0F294A] flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0`}
        title="استماع بالصوت الإنجليزي"
      >
        <Volume2 className="w-3.5 h-3.5" />
        <span>استمع</span>
      </button>

      {showSpeedToggle && onSpeedChange && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onSpeedChange(speedMode === "normal" ? "slow" : "normal");
          }}
          className={`${
            compact ? "min-h-[32px] px-2.5 py-1 text-[11px]" : "min-h-[36px] px-3 py-1.5 text-xs"
          } rounded-lg border border-slate-200 bg-white hover:bg-slate-100 font-semibold text-slate-700 whitespace-nowrap shrink-0`}
          title="تبديل سرعة النطق (بطيئة للتعلم / عادية)"
        >
          {speedMode === "slow" ? "بطيء 0.75x" : "عادي 1x"}
        </button>
      )}
    </div>
  );
};
