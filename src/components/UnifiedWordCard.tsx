import React, { useMemo, useState } from "react";
import {
  AlertCircle,
  BookmarkPlus,
  BookMarked,
  CheckCircle2,
  Mic,
  MicOff,
  PenTool,
  Plus,
  Volume2,
} from "lucide-react";
import { YEAR_LABELS } from "../data/seedData";
import {
  AccentType,
  DictionaryMasteryStatus,
  SrsIntervalDays,
} from "../types/englishlab";
import { UnifiedDictionaryWord } from "../services/contextualLearningService";
import {
  diagnosePhonemeAndStress,
  evaluateWritingWithCategories,
  formatSrsIntervalAr,
  SRS_SCHEDULE_DAYS,
} from "../services/learningEngineService";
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
  onSavePhrase?: (phraseEn: string, phraseAr: string, sourceItem: UnifiedDictionaryWord) => void;
  phraseAlreadySaved?: boolean;
  onUpdateStatus: (wordKey: string, status: DictionaryMasteryStatus) => void;
  onMarkSrs: (wordKey: string, days: SrsIntervalDays) => void;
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
  onSavePhrase,
  phraseAlreadySaved = false,
  onUpdateStatus,
  onMarkSrs,
  onRecordPronunciation,
}) => {
  const [speedMode, setSpeedMode] = useState<SpeechSpeedMode>("normal");
  const [practiceOpen, setPracticeOpen] = useState(false);
  const [drillOpen, setDrillOpen] = useState(false);
  const [phraseSavedLocal, setPhraseSavedLocal] = useState(false);

  // Pronunciation & Phoneme Diagnosis state
  const [spokenInput, setSpokenInput] = useState("");
  const [recording, setRecording] = useState(false);
  const [speechErrorAr, setSpeechErrorAr] = useState<string | null>(null);
  const [pronScore, setPronScore] = useState<number | null>(
    item.lastPronunciationScore ?? null
  );
  const [missedWords, setMissedWords] = useState<string[]>([]);
  const [pairTarget, setPairTarget] = useState<"A" | "B">("A");
  const [pairGuessResult, setPairGuessResult] = useState<string | null>(null);

  // 2-Step Phrase Micro-Drill state
  const [fillInput, setFillInput] = useState("");
  const [fillChecked, setFillChecked] = useState<{ ok: boolean; msg: string } | null>(null);
  const [sentenceInput, setSentenceInput] = useState("");
  const [sentenceEval, setSentenceEval] = useState<ReturnType<typeof evaluateWritingWithCategories> | null>(null);
  const [sentenceSelfTried, setSentenceSelfTried] = useState(false);

  const readyPhraseEn = item.readyPhraseEn || item.collocationEn;
  const readyPhraseAr = item.readyPhraseAr || item.collocationAr;

  const phonemeDiag = useMemo(
    () => diagnosePhonemeAndStress(item.word, spokenInput),
    [item.word, spokenInput]
  );

  // Build fill-in-the-blank prompt from collocation or ready phrase
  const phraseWords = useMemo(() => readyPhraseEn.split(/\s+/).filter(Boolean), [readyPhraseEn]);
  const blankTarget = useMemo(() => {
    const match = phraseWords.find((w) =>
      w.toLowerCase().replace(/[^a-z]/g, "") === item.word.toLowerCase().replace(/[^a-z]/g, "")
    );
    return (match || phraseWords[Math.min(1, phraseWords.length - 1)] || item.word).replace(
      /[.,!?;:"]/g,
      ""
    );
  }, [phraseWords, item.word]);

  const phraseWithBlank = useMemo(() => {
    const rx = new RegExp(`\\b${blankTarget.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i");
    return rx.test(readyPhraseEn)
      ? readyPhraseEn.replace(rx, "______")
      : `______ ${readyPhraseEn}`;
  }, [readyPhraseEn, blankTarget]);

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

  const handlePlayMinimalPairQuiz = () => {
    const pick: "A" | "B" = Math.random() < 0.5 ? "A" : "B";
    setPairTarget(pick);
    setPairGuessResult(null);
    const wordToPlay = pick === "A" ? phonemeDiag.minimalPair.wordA : phonemeDiag.minimalPair.wordB;
    speakEnglish(wordToPlay, defaultAccent, 0.85);
  };

  const handleAnswerMinimalPair = (choice: "A" | "B") => {
    const chosenWord = choice === "A" ? phonemeDiag.minimalPair.wordA : phonemeDiag.minimalPair.wordB;
    const targetWord = pairTarget === "A" ? phonemeDiag.minimalPair.wordA : phonemeDiag.minimalPair.wordB;
    if (choice === pairTarget) {
      setPairGuessResult(`أحسنت! الكلمة كانت "${targetWord}" — تمييزك الصوتي دقيق.`);
    } else {
      setPairGuessResult(`حاول ثانية: نطقنا "${targetWord}" وليس "${chosenWord}". استمع للفارق وأعد المحاولة.`);
    }
  };

  const handleCheckFill = () => {
    const cleaned = fillInput.trim().toLowerCase().replace(/[^a-z'-]/g, "");
    const targetClean = blankTarget.toLowerCase().replace(/[^a-z'-]/g, "");
    if (cleaned === targetClean) {
      setFillChecked({ ok: true, msg: "صحيح! الآن انتقل للخطوة 2 واكتب جملة من إنشائك." });
    } else {
      setFillChecked({
        ok: false,
        msg: `ليست دقيقة — راجع المعنى (${item.arabicMeaning}) وحاول إكمال الفراغ بنفسك.`,
      });
    }
  };

  const handleCheckSentenceDrill = () => {
    const res = evaluateWritingWithCategories(sentenceInput, {
      keywords: [item.word],
      minWords: 4,
    });
    if (sentenceEval && !sentenceEval.passed) {
      setSentenceSelfTried(true);
    }
    setSentenceEval(res);
  };

  const handleSavePhraseClick = () => {
    if (onSavePhrase) {
      onSavePhrase(readyPhraseEn, readyPhraseAr, item);
      setPhraseSavedLocal(true);
    }
  };

  const isPhraseSaved = phraseAlreadySaved || phraseSavedLocal || item.entryKind === "phrase";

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
              {item.ipa && <span className="font-en text-xs text-slate-500">{item.ipa}</span>}
              <span className="text-xs text-slate-400" aria-hidden="true">
                ·
              </span>
              <span className="font-en text-xs text-slate-500">
                {item.entryKind === "phrase" ? "عبارة جاهزة" : item.partOfSpeech}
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

        {/* Metadata line */}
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

        {/* Deep Vocabulary Block 1: What usually goes with it (Collocation) */}
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() =>
              speakEnglish(item.collocationEn, defaultAccent, speechRateFromMode(speedMode))
            }
            className="min-w-0 text-right flex-1"
            title="اضغط لسماع ما يصاحب الكلمة"
          >
            <div className="text-[11px] font-bold text-[#0F294A]">
              ما يصاحبها عادة من كلمات
            </div>
            <div className="font-en text-sm font-semibold text-slate-900 hover:text-emerald-700">
              {item.collocationEn}
            </div>
            <div className="text-xs text-slate-600">{item.collocationAr}</div>
          </button>
          <SpeakDualButtons text={item.collocationEn} speedMode={speedMode} compact />
        </div>

        {/* Deep Vocabulary Block 2: Complete Ready Phrase + Save Phrase to كلماتي */}
        {item.entryKind !== "phrase" && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3 space-y-2">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <button
                type="button"
                onClick={() =>
                  speakEnglish(readyPhraseEn, defaultAccent, speechRateFromMode(speedMode))
                }
                className="min-w-0 text-right flex-1"
              >
                <div className="text-[11px] font-bold text-emerald-900">
                  عبارة جاهزة كاملة للحفظ والاستخدام
                </div>
                <div className="font-en text-sm font-semibold text-[#0F294A]">
                  {readyPhraseEn}
                </div>
                <div className="text-xs text-slate-700">{readyPhraseAr}</div>
              </button>
              <SpeakDualButtons text={readyPhraseEn} speedMode={speedMode} compact />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              {onSavePhrase && (
                isPhraseSaved ? (
                  <span className="text-[11px] font-semibold text-emerald-800 flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    العبارة محفوظة في كلماتي
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={handleSavePhraseClick}
                    className="px-2.5 py-1.5 rounded-lg border border-emerald-300 bg-white hover:bg-emerald-50 text-emerald-800 text-[11px] font-bold flex items-center gap-1"
                  >
                    <BookmarkPlus className="w-3.5 h-3.5" />
                    حفظ العبارة في كلماتي
                  </button>
                )
              )}

              <button
                type="button"
                onClick={() => setDrillOpen((v) => !v)}
                className="px-2.5 py-1.5 rounded-lg bg-[#0F294A] text-white text-[11px] font-bold flex items-center gap-1"
              >
                <PenTool className="w-3 h-3" />
                {drillOpen ? "إخفاء التدريب" : "تدريب قصير (خطوتان)"}
              </button>
            </div>

            {drillOpen && (
              <div className="mt-2 p-2.5 rounded-xl bg-white border border-emerald-200 space-y-2.5">
                <div className="space-y-1.5">
                  <div className="text-[11px] font-bold text-[#0F294A]">
                    1) أكمل العبارة الجاهزة:
                  </div>
                  <div className="font-en text-xs text-slate-800 bg-slate-50 p-2 rounded-lg">
                    {phraseWithBlank}
                  </div>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={fillInput}
                      onChange={(e) => setFillInput(e.target.value)}
                      placeholder="اكتب الكلمة الناقصة..."
                      className="font-en flex-1 px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs"
                    />
                    <button
                      type="button"
                      onClick={handleCheckFill}
                      className="px-3 py-1.5 rounded-lg bg-emerald-700 text-white text-[11px] font-bold"
                    >
                      تحقق
                    </button>
                  </div>
                  {fillChecked && (
                    <div
                      className={`text-[11px] font-semibold ${
                        fillChecked.ok ? "text-emerald-700" : "text-amber-800"
                      }`}
                    >
                      {fillChecked.msg}
                    </div>
                  )}
                </div>

                <div className="space-y-1.5 pt-2 border-t border-slate-100">
                  <div className="text-[11px] font-bold text-[#0F294A]">
                    2) وظّف «<span className="font-en">{item.word}</span>» في جملة قصيرة من عندك:
                  </div>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={sentenceInput}
                      onChange={(e) => setSentenceInput(e.target.value)}
                      placeholder={`Write a short sentence with "${item.word}"...`}
                      className="font-en flex-1 px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs"
                    />
                    <button
                      type="button"
                      onClick={handleCheckSentenceDrill}
                      className="px-3 py-1.5 rounded-lg bg-[#0F294A] text-white text-[11px] font-bold"
                    >
                      {sentenceEval && !sentenceEval.passed ? "أعد الفحص" : "فحص الجملة"}
                    </button>
                  </div>
                  {sentenceEval && (
                    <div className="space-y-1.5 text-[11px]">
                      <div
                        className={`font-bold ${
                          sentenceEval.passed ? "text-emerald-700" : "text-amber-800"
                        }`}
                      >
                        {sentenceEval.encouragementAr} ({sentenceEval.score}%)
                      </div>
                      {sentenceEval.issues.map((iss, idx) => (
                        <div
                          key={idx}
                          className={`p-1.5 rounded border text-[11px] ${iss.badgeColorClass}`}
                        >
                          <span className="font-bold">[{iss.category}]</span> {iss.detailAr}
                        </div>
                      ))}
                      {!sentenceEval.passed && sentenceSelfTried && (
                        <div className="p-2 rounded bg-slate-50 border border-slate-200 text-slate-700">
                          <span className="font-bold">مثال مقترح:</span>{" "}
                          <span className="font-en">{readyPhraseEn}</span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Original Examples & Aggregated Sources */}
        <div className="space-y-1.5">
          <div className="text-[11px] font-bold text-slate-600">
            المثال الأصلي والمصدر ({item.sources.length}{" "}
            {item.sources.length === 1 ? "مصدر" : "مصادر"} — اضغط الجملة لنطقها):
          </div>
          <div className="space-y-1.5 max-h-40 overflow-y-auto">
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

        {/* 5-Stage Spaced Review Interval Buttons (1/3/7/14/30) */}
        {item.savedByStudent && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
            <span className="flex items-center gap-1">
              <BookMarked className="w-3.5 h-3.5 text-emerald-700" />
              المراجعة القادمة: <span className="font-mono-num">{item.nextReviewDate}</span> (
              {formatSrsIntervalAr(item.srsIntervalDays)})
            </span>
            <div className="flex flex-wrap items-center gap-1">
              {SRS_SCHEDULE_DAYS.map((days) => (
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
                  {days === 1
                    ? "يوم"
                    : days === 3
                    ? "3 أيام"
                    : days === 7
                    ? "أسبوع"
                    : days === 14
                    ? "أسبوعان"
                    : "شهر"}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Inline Listen & Speak Pronunciation Check + Phoneme & Stress Coaching */}
        {practiceOpen && (
          <div className="p-3 rounded-xl border border-slate-200 bg-slate-50 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-bold text-[#0F294A]">
                تدرّب على نطق «<span className="font-en">{item.word}</span>»
              </span>
              <button
                type="button"
                onClick={() => setPracticeOpen(false)}
                className="text-slate-500 hover:text-slate-800 text-[11px]"
              >
                إغلاق
              </button>
            </div>

            {/* Word Stress & Exact Phoneme Guide */}
            <div className="p-2.5 rounded-lg bg-white border border-slate-200 space-y-1.5 text-[11px]">
              <div className="flex flex-wrap items-center justify-between gap-1">
                <span className="font-bold text-[#0F294A]">موضع النبر الصوتي:</span>
                <span className="font-en font-extrabold text-emerald-800">
                  {phonemeDiag.stressedDisplay}
                </span>
              </div>
              <div className="text-slate-600">{phonemeDiag.stressTipAr}</div>
              <div className="pt-1 border-t border-slate-100">
                <span className="font-bold text-indigo-800">{phonemeDiag.focusSoundLabel}: </span>
                <span className="text-slate-700">{phonemeDiag.soundErrorTipAr}</span>
              </div>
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
                فحص النطق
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
                  {pronScore >= 80 ? "— نطق ممتاز!" : "— راجع الصوت المحدد أعلاه وكرّر بوضوح."}
                </div>
                {missedWords.length > 0 && (
                  <div className="text-[11px] text-rose-700">
                    أجزاء تحتاج وضوحاً:{" "}
                    <span className="font-en font-bold">{missedWords.join(", ")}</span>
                  </div>
                )}
              </div>
            )}

            {/* Minimal Pair Sound Contrast Training */}
            <div className="p-2.5 rounded-lg bg-emerald-50/70 border border-emerald-200 space-y-2 text-[11px]">
              <div className="font-bold text-emerald-950">
                تدريب الفارق الصوتي (كلمتان متشابهتان تختلفان بصوت واحد):
              </div>
              <div className="text-slate-700">{phonemeDiag.minimalPair.diffAr}</div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => speakEnglish(phonemeDiag.minimalPair.wordA, defaultAccent, 0.85)}
                  className="px-2.5 py-1 rounded-lg bg-white border border-emerald-300 font-en font-bold text-[#0F294A] flex items-center gap-1"
                >
                  <Volume2 className="w-3 h-3 text-emerald-700" />
                  {phonemeDiag.minimalPair.wordA}
                </button>
                <button
                  type="button"
                  onClick={() => speakEnglish(phonemeDiag.minimalPair.wordB, defaultAccent, 0.85)}
                  className="px-2.5 py-1 rounded-lg bg-white border border-emerald-300 font-en font-bold text-[#0F294A] flex items-center gap-1"
                >
                  <Volume2 className="w-3 h-3 text-emerald-700" />
                  {phonemeDiag.minimalPair.wordB}
                </button>
                <button
                  type="button"
                  onClick={handlePlayMinimalPairQuiz}
                  className="px-2.5 py-1 rounded-lg bg-[#0F294A] text-white font-bold"
                >
                  اختبر أذنك
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-slate-600">أي كلمة سمعت؟</span>
                <button
                  type="button"
                  onClick={() => handleAnswerMinimalPair("A")}
                  className="px-2 py-0.5 rounded bg-white border border-slate-300 font-en font-bold"
                >
                  {phonemeDiag.minimalPair.wordA}
                </button>
                <button
                  type="button"
                  onClick={() => handleAnswerMinimalPair("B")}
                  className="px-2 py-0.5 rounded bg-white border border-slate-300 font-en font-bold"
                >
                  {phonemeDiag.minimalPair.wordB}
                </button>
              </div>
              {pairGuessResult && (
                <div className="font-semibold text-emerald-900">{pairGuessResult}</div>
              )}
            </div>
          </div>
        )}
      </div>
    </article>
  );
};
