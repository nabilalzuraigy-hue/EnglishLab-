import React, { useState } from "react";
import {
  AlertCircle,
  BookMarked,
  CheckCircle2,
  Mic,
  MicOff,
  Plus,
} from "lucide-react";
import { YEAR_LABELS } from "../data/seedData";
import {
  AccentType,
  DictionaryMasteryStatus,
} from "../types/englishlab";
import { UnifiedDictionaryWord } from "../services/contextualLearningService";
import {
  computeWordAccuracy,
  createSpeechRecognizer,
  isSpeechRecognitionSupported,
  speakEnglish,
  SpeechSpeedMode,
  speechRateFromMode,
} from "../services/speechService";
import { SpeakDualButtons } from "./SpeakDualButtons";

interface UnifiedWordCardProps {
  item: UnifiedDictionaryWord;
  defaultAccent?: AccentType;
  compact?: boolean;
  onSaveToReview: (item: UnifiedDictionaryWord) => void;
  onUpdateStatus: (wordKey: string, status: DictionaryMasteryStatus) => void;
  onMarkSrs: (wordKey: string, days: 1 | 3 | 7) => void;
  onRecordPronunciation?: (
    wordKey: string,
    score: number,
    spokenText?: string,
    missedWords?: string[]
  ) => void;
}

const STATUS_LABELS: Record<DictionaryMasteryStatus, string> = {
  new: "جديدة",
  learning: "أتعلمها",
  mastered: "أتقنتها",
};

const LEVEL_ARABIC: Record<string, string> = {
  A1: "مبتدئ",
  A2: "مبتدئ متقدم",
  B1: "متوسط",
  B2: "فوق المتوسط",
  C1: "متقدم",
};

export const UnifiedWordCard: React.FC<UnifiedWordCardProps> = ({
  item,
  defaultAccent = "en-US",
  compact = false,
  onSaveToReview,
  onUpdateStatus,
  onMarkSrs,
  onRecordPronunciation,
}) => {
  const [speedMode, setSpeedMode] = useState<SpeechSpeedMode>("normal");
  const [practiceOpen, setPracticeOpen] = useState(false);
  const [spokenInput, setSpokenInput] = useState("");
  const [recording, setRecording] = useState(false);
  const [speechErrorAr, setSpeechErrorAr] = useState<string | null>(null);
  const [pronScore, setPronScore] = useState<number | null>(
    item.lastPronunciationScore ?? null
  );
  const [missedWords, setMissedWords] = useState<string[]>([]);

  const handleListenAndSpeak = () => {
    setPracticeOpen(true);
    speakEnglish(item.word, defaultAccent, speechRateFromMode(speedMode));
  };

  const evaluateSpeech = (text: string) => {
    const clean = text.trim();
    if (!clean) return;
    const wRes = computeWordAccuracy(item.word, clean);
    const cRes = computeWordAccuracy(item.collocationEn, clean);
    const useCollocation = cRes.score >= wRes.score && clean.includes(" ");
    const best = useCollocation ? cRes : wRes;
    setPronScore(best.score);
    setMissedWords(best.missedWords);
    setSpeechErrorAr(null);
    onRecordPronunciation?.(item.key, best.score, clean, best.missedWords);
  };

  const handleMicCapture = () => {
    if (!isSpeechRecognitionSupported()) {
      setSpeechErrorAr(
        "المتصفح لا يدعم الميكروفون للتعرف الصوتي — اكتب الكلمة أو العبارة أدناه وسيحسب نفس الدرجة التدريبية فوراً."
      );
      return;
    }
    setSpeechErrorAr(null);
    setRecording(true);
    const rec = createSpeechRecognizer(
      defaultAccent,
      (transcript) => {
        setSpokenInput(transcript);
        evaluateSpeech(transcript);
      },
      (msgAr) => {
        setSpeechErrorAr(msgAr);
        setRecording(false);
      },
      () => setRecording(false)
    );
    rec?.start();
  };

  return (
    <article
      className={`rounded-2xl border border-slate-200 bg-white flex flex-col justify-between gap-3.5 ${
        compact ? "p-4" : "p-5"
      }`}
    >
      <div className="space-y-3">
        {/* Top Row: Clickable Word + US/UK/Speed Controls */}
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-baseline gap-2">
              <button
                type="button"
                onClick={() =>
                  speakEnglish(item.word, defaultAccent, speechRateFromMode(speedMode))
                }
                className="font-en text-xl font-extrabold text-[#0F294A] hover:text-emerald-700 underline decoration-dotted decoration-slate-300 underline-offset-4 text-left"
                title="اضغط الكلمة لسماع نطقها"
              >
                {item.word}
              </button>
              <span className="font-en text-xs text-slate-500">{item.ipa}</span>
              <span className="text-xs text-slate-400" aria-hidden="true">
                ·
              </span>
              <span className="font-en text-xs text-slate-500">
                {item.partOfSpeech}
              </span>
            </div>
            <div className="text-base font-bold text-emerald-800 mt-0.5">
              {item.arabicMeaning}
            </div>
          </div>

          <SpeakDualButtons
            text={item.word}
            speedMode={speedMode}
            onSpeedChange={setSpeedMode}
            showSpeedToggle
            compact
          />
        </div>

        {/* Metadata line (No pills - clean typographic separator) */}
        <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-1.5">
          <span className="font-semibold text-[#0F294A]">{YEAR_LABELS[item.year]}</span>
          <span aria-hidden="true">·</span>
          <span className="font-semibold text-emerald-700">
            {LEVEL_ARABIC[item.cefr] || item.cefr}
          </span>
          <span aria-hidden="true">·</span>
          <span>الحالة: {STATUS_LABELS[item.masteryStatus]}</span>
          {item.hasError && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-semibold text-amber-700">مرتبطة بأخطائي</span>
            </>
          )}
        </div>

        {/* Ready Phrase (Clickable + US/UK) */}
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() =>
              speakEnglish(item.collocationEn, defaultAccent, speechRateFromMode(speedMode))
            }
            className="min-w-0 text-right flex-1"
            title="اضغط لسماع العبارة"
          >
            <div className="text-[11px] font-bold text-[#0F294A]">
              عبارة جاهزة للاستخدام
            </div>
            <div className="font-en text-sm font-semibold text-slate-900 hover:text-emerald-700">
              {item.collocationEn}
            </div>
            <div className="text-xs text-slate-600">{item.collocationAr}</div>
          </button>
          <SpeakDualButtons text={item.collocationEn} speedMode={speedMode} compact />
        </div>

        {/* Original Examples & Aggregated Sources (Clickable Sentence + US/UK) */}
        <div className="space-y-1.5">
          <div className="text-[11px] font-bold text-slate-600">
            المثال الأصلي والمصدر ({item.sources.length}{" "}
            {item.sources.length === 1 ? "مصدر" : "مصادر"} — اضغط الجملة لنطقها):
          </div>
          <div className="space-y-1.5 max-h-44 overflow-y-auto">
            {item.sources.map((src, idx) => {
              const exText = src.example || item.primaryExample;
              return (
                <div
                  key={`${src.lessonId}-${idx}`}
                  className="p-2.5 rounded-xl border border-slate-200 bg-white space-y-1.5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        speakEnglish(exText, defaultAccent, speechRateFromMode(speedMode))
                      }
                      className="font-en text-xs text-slate-800 hover:text-[#0F294A] leading-relaxed text-left flex-1"
                    >
                      "{exText}"
                    </button>
                    <SpeakDualButtons text={exText} speedMode={speedMode} compact />
                  </div>
                  <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-1">
                    <span>{YEAR_LABELS[src.year]}</span>
                    <span aria-hidden="true">·</span>
                    <span>{src.subjectNameAr}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold text-slate-700">{src.lessonTitleAr}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Interactive Mastery, Save/SRS & Listen+Speak Controls */}
      <div className="pt-2.5 border-t border-slate-100 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(["new", "learning", "mastered"] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => onUpdateStatus(item.key, st)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap ${
                  item.masteryStatus === st
                    ? "bg-white text-[#0F294A] shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {STATUS_LABELS[st]}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleListenAndSpeak}
              className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-[#0F294A] hover:bg-slate-50 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
            >
              <Mic className="w-3.5 h-3.5 text-emerald-700" />
              اسمع وانطق
            </button>

            {item.savedByStudent ? (
              <span className="min-h-[38px] px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-1 whitespace-nowrap">
                <CheckCircle2 className="w-3.5 h-3.5" />
                محفوظة في كلماتي
              </span>
            ) : (
              <button
                type="button"
                onClick={() => onSaveToReview(item)}
                className="min-h-[38px] px-3 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                حفظ في كلماتي
              </button>
            )}
          </div>
        </div>

        {/* SRS Interval Buttons when saved */}
        {item.savedByStudent && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
            <span className="flex items-center gap-1">
              <BookMarked className="w-3.5 h-3.5 text-emerald-700" />
              المراجعة القادمة: <span className="font-mono-num">{item.nextReviewDate}</span>
            </span>
            <div className="flex items-center gap-1">
              {([1, 3, 7] as const).map((days) => (
                <button
                  key={days}
                  type="button"
                  onClick={() => onMarkSrs(item.key, days)}
                  className={`px-2 py-1 rounded border text-[11px] font-semibold ${
                    item.srsIntervalDays === days
                      ? "bg-[#0F294A] text-white border-[#0F294A]"
                      : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  {days === 1 ? "غداً" : days === 3 ? "3 أيام" : "أسبوع"}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Inline Listen & Speak Pronunciation Check */}
        {practiceOpen && (
          <div className="p-3 rounded-xl border border-slate-200 bg-slate-50 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-bold text-[#0F294A]">
                تدرّب على نطق «<span className="font-en">{item.word}</span>» أو «
                <span className="font-en">{item.collocationEn}</span>»
              </span>
              <button
                type="button"
                onClick={() => setPracticeOpen(false)}
                className="text-slate-500 hover:text-slate-800 text-[11px]"
              >
                إغلاق
              </button>
            </div>

            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={spokenInput}
                onChange={(e) => setSpokenInput(e.target.value)}
                placeholder={`Speak or type "${item.word}"...`}
                className="font-en flex-1 min-w-[140px] px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
              />
              <button
                type="button"
                onClick={handleMicCapture}
                className={`px-3 py-1.5 rounded-lg text-white text-xs font-semibold flex items-center gap-1 ${
                  recording ? "bg-rose-600" : "bg-emerald-700 hover:bg-emerald-800"
                }`}
              >
                {recording ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                {recording ? "يستمع..." : "بالمايك"}
              </button>
              <button
                type="button"
                onClick={() => evaluateSpeech(spokenInput)}
                className="px-3 py-1.5 rounded-lg bg-[#0F294A] text-white text-xs font-semibold"
              >
                فحص (أو بالكتابة)
              </button>
            </div>

            {speechErrorAr && (
              <div className="text-[11px] text-amber-900 bg-amber-50 border border-amber-200 p-2 rounded-lg flex items-start gap-1.5">
                <AlertCircle className="w-3.5 h-3.5 text-amber-700 shrink-0 mt-0.5" />
                <span>{speechErrorAr}</span>
              </div>
            )}

            {pronScore !== null && (
              <div className="text-xs font-semibold text-emerald-800 space-y-1">
                <div>
                  دقة نطقك: <span className="font-mono-num">{pronScore}%</span>{" "}
                  {pronScore >= 80 ? "— نطق ممتاز!" : "— استمع ثانية وكرّر بوضوح."}
                </div>
                {missedWords.length > 0 && (
                  <div className="text-[11px] text-rose-700">
                    كلمات ناقصة/تحتاج وضوحاً:{" "}
                    <span className="font-en font-bold">{missedWords.join(", ")}</span>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </article>
  );
};

