import React, { useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Mic,
  MicOff,
} from "lucide-react";
import { AccentType } from "../types/englishlab";
import { ContextualGrammarView } from "../services/contextualLearningService";
import {
  computeWordAccuracy,
  createSpeechRecognizer,
  isSpeechRecognitionSupported,
  speakEnglish,
  SpeechSpeedMode,
  speechRateFromMode,
} from "../services/speechService";
import { SpeakDualButtons } from "./SpeakDualButtons";

interface ContextualGrammarBlockProps {
  grammar: ContextualGrammarView;
  accent: AccentType;
  ruleId?: string;
  onCompleteDrill?: (ruleId: string, passed: boolean) => void;
  onRecordLatestSpeech?: (
    text: string,
    score: number,
    missedWords: string[]
  ) => void;
}

export const ContextualGrammarBlock: React.FC<ContextualGrammarBlockProps> = ({
  grammar,
  accent,
  ruleId,
  onCompleteDrill,
  onRecordLatestSpeech,
}) => {
  const [speedMode, setSpeedMode] = useState<SpeechSpeedMode>("normal");
  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, string>>({});
  const [checked, setChecked] = useState(false);
  const [spokenSentence, setSpokenSentence] = useState("");
  const [recording, setRecording] = useState(false);
  const [speechErrorAr, setSpeechErrorAr] = useState<string | null>(null);
  const [speakResult, setSpeakResult] = useState<{
    score: number;
    missedWords: string[];
  } | null>(null);

  const allAnswered = grammar.practiceQuestions.every((q) => Boolean(selectedAnswers[q.id]));
  const correctCount = grammar.practiceQuestions.filter(
    (q) => selectedAnswers[q.id] === q.correctAnswer
  ).length;

  const handleCheckQuestions = () => {
    setChecked(true);
    if (ruleId && onCompleteDrill) {
      const passed = correctCount >= 2;
      onCompleteDrill(ruleId, passed);
    }
  };

  const evaluateSpeaking = (text: string) => {
    const clean = text.trim();
    if (!clean) return;
    const res = computeWordAccuracy(grammar.speakSentenceEn, clean);
    setSpeakResult({ score: res.score, missedWords: res.missedWords });
    setSpeechErrorAr(null);
    onRecordLatestSpeech?.(clean, res.score, res.missedWords);
    if (ruleId && onCompleteDrill && checked && correctCount >= 2 && res.score >= 75) {
      onCompleteDrill(ruleId, true);
    }
  };

  const handleMic = () => {
    if (!isSpeechRecognitionSupported()) {
      setSpeechErrorAr(
        "المتصفح لا يدعم الميكروفون للتعرف الصوتي — اكتب الجملة أدناه وسيحسب نفس الدرجة التدريبية فوراً."
      );
      return;
    }
    setSpeechErrorAr(null);
    setRecording(true);
    const rec = createSpeechRecognizer(
      accent,
      (transcript) => {
        setSpokenSentence(transcript);
        evaluateSpeaking(transcript);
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
    <div className="space-y-4">
      {/* 1. Notice Sentence from the Text + What Changed & Why + 2-Line Arabic Explanation */}
      <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 sm:p-5 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-base font-bold text-[#0F294A]">{grammar.titleAr}</h4>
          <span className="font-en text-xs font-semibold text-emerald-800">
            {grammar.formulaEn}
          </span>
        </div>

        {/* Notice Box */}
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-emerald-800">
              لاحظ الجملة من النص (اضغط الجملة لنطقها):
            </span>
            <SpeakDualButtons
              text={grammar.noticeSentenceEn}
              speedMode={speedMode}
              onSpeedChange={setSpeedMode}
              showSpeedToggle
              compact
            />
          </div>
          <button
            type="button"
            onClick={() =>
              speakEnglish(grammar.noticeSentenceEn, accent, speechRateFromMode(speedMode))
            }
            className="font-en text-base sm:text-lg font-bold text-[#0F294A] hover:text-emerald-700 leading-relaxed text-left w-full"
          >
            "{grammar.noticeSentenceEn}"
          </button>
          <div className="text-xs text-slate-800 leading-relaxed pt-1 border-t border-slate-100">
            <strong className="text-[#0F294A]">ما تغيّر فيها ولماذا: </strong>
            {grammar.whatChangedAr}
          </div>
        </div>

        {/* 2-line Arabic explanation */}
        <p className="text-sm text-slate-700 leading-relaxed line-clamp-3">
          {grammar.explanationAr}
        </p>

        {/* Two examples from the same text */}
        <div className="space-y-1.5">
          <div className="text-xs font-bold text-slate-700">مثالان من نفس النص:</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {grammar.examples.slice(0, 2).map((ex, i) => (
              <div
                key={i}
                className="flex flex-wrap items-center justify-between gap-2 bg-white px-3 py-2 rounded-xl border border-slate-200"
              >
                <button
                  type="button"
                  onClick={() => speakEnglish(ex, accent, speechRateFromMode(speedMode))}
                  className="font-en text-xs text-slate-800 hover:text-[#0F294A] leading-relaxed text-left flex-1"
                >
                  {ex}
                </button>
                <SpeakDualButtons text={ex} speedMode={speedMode} compact />
              </div>
            ))}
          </div>
        </div>

        {/* Arabic vs English Interference Alert */}
        {grammar.arabicContrastAlertAr && (
          <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 flex items-start gap-2.5 text-xs text-amber-950 leading-relaxed">
            <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <span>{grammar.arabicContrastAlertAr}</span>
          </div>
        )}
      </div>

      {/* 2. Contextual Mini-Drill: 3 MCQs + 1 Speaking Sentence */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-sm font-bold text-[#0F294A]">
              تطبيق فوري على القاعدة (3 أسئلة خيارات + نطق جملة واحدة)
            </div>
            <div className="text-xs text-slate-500">
              ثبّت القاعدة فوراً في السياق بدون محاضرات نظرية طويلة
            </div>
          </div>
          {checked && (
            <span className="font-mono-num text-xs font-bold text-emerald-700">
              {correctCount}/{grammar.practiceQuestions.length} صحيحة
            </span>
          )}
        </div>

        {/* 3 MCQ Questions */}
        <div className="space-y-3">
          {grammar.practiceQuestions.map((q, idx) => {
            const chosen = selectedAnswers[q.id];
            const isRight = chosen === q.correctAnswer;
            return (
              <div
                key={q.id}
                className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/60 space-y-2.5"
              >
                <div className="font-en text-xs sm:text-sm font-bold text-slate-900">
                  {idx + 1}. {q.promptEn}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {q.options.map((opt) => {
                    let style = "bg-white border-slate-200 text-slate-800 hover:border-[#0F294A]";
                    if (checked) {
                      if (opt === q.correctAnswer) {
                        style = "bg-emerald-50 border-emerald-600 text-emerald-900 font-bold";
                      } else if (chosen === opt) {
                        style = "bg-rose-50 border-rose-500 text-rose-900";
                      }
                    } else if (chosen === opt) {
                      style = "bg-blue-50 border-[#0F294A] text-[#0F294A] font-semibold";
                    }
                    return (
                      <button
                        key={opt}
                        type="button"
                        disabled={checked}
                        onClick={() =>
                          setSelectedAnswers((prev) => ({ ...prev, [q.id]: opt }))
                        }
                        className={`px-3 py-2 rounded-lg border text-xs font-en text-left transition-colors ${style}`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
                {checked && (
                  <div
                    className={`text-xs flex items-center gap-1.5 ${
                      isRight ? "text-emerald-800" : "text-amber-900"
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    <span>{q.explanationAr}</span>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          {!checked ? (
            <button
              type="button"
              disabled={!allAnswered}
              onClick={handleCheckQuestions}
              className="min-h-[40px] px-5 py-2 rounded-xl bg-[#0F294A] text-white text-xs font-semibold disabled:opacity-40 hover:bg-blue-950"
            >
              تحقق من الأسئلة الثلاثة
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setSelectedAnswers({});
                setChecked(false);
              }}
              className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              إعادة المحاولة
            </button>
          )}
        </div>

        {/* 1 Speaking Sentence Applying the Same Rule */}
        <div className="pt-3 border-t border-slate-200 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-[#0F294A]">
              انطق جملة واحدة بنفس القاعدة (US / UK):
            </span>
            <SpeakDualButtons
              text={grammar.speakSentenceEn}
              speedMode={speedMode}
              onSpeedChange={setSpeedMode}
              showSpeedToggle
              compact
            />
          </div>
          <button
            type="button"
            onClick={() =>
              speakEnglish(grammar.speakSentenceEn, accent, speechRateFromMode(speedMode))
            }
            className="w-full text-left font-en text-sm font-bold text-slate-900 hover:text-[#0F294A] bg-slate-50 px-3.5 py-2.5 rounded-xl border border-slate-200"
          >
            {grammar.speakSentenceEn}
          </button>
          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              value={spokenSentence}
              onChange={(e) => setSpokenSentence(e.target.value)}
              placeholder="Speak or type this sentence (instant grading fallback)..."
              className="font-en flex-1 min-w-[200px] px-3 py-2 rounded-xl border border-slate-300 text-xs"
            />
            <button
              type="button"
              onClick={handleMic}
              className={`min-h-[38px] px-4 py-1.5 rounded-xl text-white text-xs font-semibold flex items-center gap-1.5 ${
                recording ? "bg-rose-600" : "bg-emerald-700 hover:bg-emerald-800"
              }`}
            >
              {recording ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
              {recording ? "يستمع..." : "نطق بالمايك"}
            </button>
            <button
              type="button"
              onClick={() => evaluateSpeaking(spokenSentence)}
              className="min-h-[38px] px-4 py-1.5 rounded-xl bg-[#0F294A] text-white text-xs font-semibold"
            >
              تقييم النطق / الكتابة
            </button>
          </div>
          {speechErrorAr && (
            <div className="text-[11px] text-amber-900 bg-amber-50 border border-amber-200 p-2.5 rounded-lg flex items-start gap-1.5">
              <AlertCircle className="w-3.5 h-3.5 text-amber-700 shrink-0 mt-0.5" />
              <span>{speechErrorAr}</span>
            </div>
          )}
          {speakResult && (
            <div className="text-xs font-semibold text-emerald-800 space-y-1">
              <div>
                نسبة مطابقة نطق القاعدة:{" "}
                <span className="font-mono-num">{speakResult.score}%</span>{" "}
                {speakResult.score >= 80
                  ? "— تطبيق ممتاز للقاعدة!"
                  : "— كرّر نطق الفعل الرئيسي بوضوح."}
              </div>
              {speakResult.missedWords.length > 0 && (
                <div className="text-[11px] text-rose-700">
                  كلمات ناقصة/تحتاج وضوحاً:{" "}
                  <span className="font-en font-bold">
                    {speakResult.missedWords.join(", ")}
                  </span>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

