import React, { useMemo, useState } from "react";
import {
  AlertCircle,
  Award,
  Bell,
  BookMarked,
  BookOpen,
  BookText,
  CheckCircle2,
  Clock,
  Compass,
  Download,
  Flame,
  GraduationCap,
  Headphones,
  Layers,
  Lock,
  LockOpen,
  Mic,
  MicOff,
  Play,
  RotateCcw,
  Search,
  ShieldAlert,
  Sparkles,
  Trophy,
  Volume2,
  X,
} from "lucide-react";
import {
  CEFR_CAN_DO_SKILLS,
  PLACEMENT_QUESTIONS,
  SEMESTER_LABELS,
  YEAR_LABELS,
} from "../data/seedData";
import {
  AccentType,
  CefrLevel,
  DictionaryMasteryStatus,
  EnglishLabState,
  ErrorBankItem,
  GrammarMasteryStatus,
  LastRecordingSnapshot,
  LessonPackage,
  UserAccount,
} from "../types/englishlab";
import { ArchiveTreeView } from "./ArchiveTreeView";
import {
  computeWordAccuracy,
  createSpeechRecognizer,
  isSpeechRecognitionSupported,
  mapSpeechErrorToArabic,
  SpeechSpeedMode,
} from "../services/speechService";
import {
  getGrammarMapWithStats,
  GrammarMapEntryWithStats,
  UnifiedDictionaryWord,
} from "../services/contextualLearningService";
import { UnifiedWordCard } from "./UnifiedWordCard";
import { ContextualGrammarBlock } from "./ContextualGrammarBlock";

export type StudentTab = "home" | "curriculum" | "stories" | "errors" | "progress";

interface StudentViewsProps {
  tab: StudentTab;
  state: EnglishLabState;
  user: UserAccount;
  isOnline: boolean;
  unifiedDictionary: UnifiedDictionaryWord[];
  onChangeTab: (tab: StudentTab) => void;
  onOpenLesson: (lesson: LessonPackage, remediateIds?: string[]) => void;
  onDownloadBundle: (lessonId: string) => void;
  onUnlockStory: (storyId: string, costXp: number) => void;
  onFixErrorDrill: (errorId: string, isCorrect: boolean) => void;
  onSaveWordToReview: (item: UnifiedDictionaryWord) => void;
  onUpdateWordStatus: (wordKey: string, status: DictionaryMasteryStatus) => void;
  onMarkWordSrs: (wordKey: string, days: 1 | 3 | 7) => void;
  onRecordWordPronunciation: (
    wordKey: string,
    score: number,
    spokenText?: string,
    missedWords?: string[]
  ) => void;
  onCompleteGrammarDrill: (ruleId: string, passed: boolean) => void;
  onCompletePlacement: (newCefr: CefrLevel, score: number) => void;
  onSaveWeeklySim: (examScore: number, speakingScore: number, notesAr: string) => void;
  onUpdateStudentPrefs: (prefs: {
    year?: 1 | 2 | 3 | 4;
    semester?: 1 | 2;
    dailyGoalMinutes?: number;
    accent?: AccentType;
    dailyReminderTime?: string;
  }) => void;
  onUpdateSpeechSpeed: (speed: SpeechSpeedMode) => void;
  onSaveLastRecording: (snapshot: LastRecordingSnapshot) => void;
  onOpenVoiceCheck: () => void;
  onToggleDailyStep: (stepKey: string) => void;
}

const ERROR_CAT_LABELS: Record<ErrorBankItem["category"], string> = {
  grammar: "قواعد",
  vocabulary: "مفردات",
  pronunciation: "نطق",
  listening: "استماع",
};

export const StudentViews: React.FC<StudentViewsProps> = ({
  tab,
  state,
  user,
  unifiedDictionary,
  onChangeTab,
  onOpenLesson,
  onDownloadBundle,
  onUnlockStory,
  onFixErrorDrill,
  onSaveWordToReview,
  onUpdateWordStatus,
  onMarkWordSrs,
  onRecordWordPronunciation,
  onCompleteGrammarDrill,
  onCompletePlacement,
  onSaveWeeklySim,
  onUpdateStudentPrefs,
  onUpdateSpeechSpeed,
  onSaveLastRecording,
  onOpenVoiceCheck,
  onToggleDailyStep,
}) => {
  // Interactive drills inside Error Bank
  const [activeDrillId, setActiveDrillId] = useState<string | null>(null);
  const [drillSelected, setDrillSelected] = useState("");
  const [drillResult, setDrillResult] = useState<"correct" | "wrong" | null>(null);

  // Review Tab 3-section switcher & filters (SRS / Comprehensive Dictionary / Grammar Map)
  const [reviewSection, setReviewSection] = useState<"srs" | "dictionary" | "grammar">("srs");
  const [dictSearch, setDictSearch] = useState("");
  const [dictScope, setDictScope] = useState<
    "all" | "saved" | "curriculum" | "stories" | "errors"
  >("all");
  const [dictYearFilter, setDictYearFilter] = useState<"all" | 1 | 2 | 3 | 4>("all");
  const [dictCefrFilter, setDictCefrFilter] = useState<"all" | CefrLevel>("all");
  const [dictStatusFilter, setDictStatusFilter] = useState<
    "all" | DictionaryMasteryStatus
  >("all");
  const [showAllDictWords, setShowAllDictWords] = useState(false);

  const [grammarYearFilter, setGrammarYearFilter] = useState<"all" | 1 | 2 | 3 | 4>("all");
  const [grammarStatusFilter, setGrammarStatusFilter] = useState<
    "all" | GrammarMasteryStatus
  >("all");
  const [activeGrammarRule, setActiveGrammarRule] =
    useState<GrammarMapEntryWithStats | null>(null);

  // Placement test modal
  const [showPlacement, setShowPlacement] = useState(false);
  const [placeIdx, setPlaceIdx] = useState(0);
  const [placeAnswers, setPlaceAnswers] = useState<Record<string, string>>({});
  const [placeDone, setPlaceDone] = useState<{ cefr: CefrLevel; score: number } | null>(null);

  // Weekly simulation modal
  const [showWeeklySim, setShowWeeklySim] = useState(false);
  const [simAnswers, setSimAnswers] = useState<Record<string, string>>({});
  const [simSpeakingText, setSimSpeakingText] = useState("");
  const [simRecording, setSimRecording] = useState(false);
  const [simMicErrorAr, setSimMicErrorAr] = useState<string | null>(null);
  const [simSubmitted, setSimSubmitted] = useState<{ exam: number; speak: number } | null>(null);

  // Dismissible missing device voice banner
  const [dismissVoiceAlert, setDismissVoiceAlert] = useState(false);

  // Subject filter in Curriculum
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>("all");

  // Optional easier-year stories toggle for review
  const [showEasierYearStories, setShowEasierYearStories] = useState(false);

  const todayStr = new Date().toISOString().slice(0, 10);

  const studentSubjects = useMemo(
    () =>
      state.subjects.filter(
        (s) => s.year === user.year && s.semester === user.semester
      ),
    [state.subjects, user.year, user.semester]
  );

  const studentLessons = useMemo(
    () =>
      state.lessons.filter(
        (l) =>
          l.kind === "curriculum" &&
          l.year === user.year &&
          l.semester === user.semester
      ),
    [state.lessons, user.year, user.semester]
  );

  const yearStories = useMemo(
    () => state.lessons.filter((l) => l.kind === "story" && l.year === user.year),
    [state.lessons, user.year]
  );

  const stories = useMemo(
    () =>
      state.lessons.filter(
        (l) =>
          l.kind === "story" &&
          (l.year === user.year ||
            (showEasierYearStories && user.year > 1 && l.year === user.year - 1))
      ),
    [state.lessons, user.year, showEasierYearStories]
  );

  const myCompletions = useMemo(
    () => state.completions.filter((c) => c.studentCode === user.code),
    [state.completions, user.code]
  );

  const myErrors = useMemo(
    () => state.errorBank.filter((e) => e.studentCode === user.code),
    [state.errorBank, user.code]
  );

  const top5Errors = useMemo(() => {
    return [...myErrors]
      .sort((a, b) => Number(a.mastered) - Number(b.mastered) || b.occurrences - a.occurrences)
      .slice(0, 5);
  }, [myErrors]);

  const dueErrors = useMemo(
    () => myErrors.filter((e) => !e.mastered && e.nextReviewAt <= todayStr),
    [myErrors, todayStr]
  );

  const dueDict = useMemo(
    () => unifiedDictionary.filter((d) => d.savedByStudent && d.nextReviewDate <= todayStr),
    [unifiedDictionary, todayStr]
  );

  const savedUnifiedWords = useMemo(
    () =>
      unifiedDictionary
        .filter((d) => d.savedByStudent)
        .sort((a, b) => a.nextReviewDate.localeCompare(b.nextReviewDate)),
    [unifiedDictionary]
  );

  const filteredDictionary = useMemo(() => {
    const q = dictSearch.trim().toLowerCase();
    return unifiedDictionary.filter((item) => {
      if (dictScope === "saved" && !item.savedByStudent) return false;
      if (dictScope === "curriculum" && !item.sources.some((s) => s.kind === "curriculum")) {
        return false;
      }
      if (dictScope === "stories" && !item.sources.some((s) => s.kind === "story")) {
        return false;
      }
      if (dictScope === "errors" && !item.hasError) return false;
      if (dictYearFilter !== "all" && item.year !== dictYearFilter) return false;
      if (dictCefrFilter !== "all" && item.cefr !== dictCefrFilter) return false;
      if (dictStatusFilter !== "all" && item.masteryStatus !== dictStatusFilter) return false;

      if (q) {
        const hay =
          `${item.word} ${item.arabicMeaning} ${item.collocationEn} ${item.collocationAr} ${item.primaryExample}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    unifiedDictionary,
    dictSearch,
    dictScope,
    dictYearFilter,
    dictCefrFilter,
    dictStatusFilter,
  ]);

  const grammarMapRules = useMemo(
    () => getGrammarMapWithStats(state, user.code),
    [state, user.code]
  );

  const filteredGrammarRules = useMemo(
    () =>
      grammarMapRules.filter((r) => {
        if (grammarYearFilter !== "all" && r.year !== grammarYearFilter) return false;
        if (grammarStatusFilter !== "all" && r.status !== grammarStatusFilter) return false;
        return true;
      }),
    [grammarMapRules, grammarYearFilter, grammarStatusFilter]
  );

  const highErrorGrammarRules = useMemo(
    () => grammarMapRules.filter((r) => r.isHighError),
    [grammarMapRules]
  );

  // Daily plan target lesson
  const nextDailyLesson = useMemo(() => {
    const masteredIds = new Set(myCompletions.filter((c) => c.mastered).map((c) => c.lessonId));
    return (
      studentLessons.find((l) => !masteredIds.has(l.id)) ||
      studentLessons[0] ||
      yearStories[0]
    );
  }, [studentLessons, myCompletions, yearStories]);

  const dailyStory = useMemo(() => {
    return (
      yearStories.find(
        (s) => s.unlockedByDefault || state.unlockedStoryIds.includes(s.id)
      ) || yearStories[0]
    );
  }, [yearStories, state.unlockedStoryIds]);

  const isUnitUnlocked = (lesson: LessonPackage): boolean => {
    if (lesson.unitNumber <= 1 || lesson.unlockedByDefault) return true;
    const prevUnit = studentLessons.find(
      (l) => l.subjectId === lesson.subjectId && l.unitNumber === lesson.unitNumber - 1
    );
    if (!prevUnit) return true;
    return myCompletions.some((c) => c.lessonId === prevUnit.id && c.mastered);
  };

  const getLessonCompletion = (lessonId: string) => {
    const matches = myCompletions.filter((c) => c.lessonId === lessonId);
    return matches[matches.length - 1];
  };

  // Weekly simulation questions (5 mixed curriculum questions)
  const weeklyQuestions = useMemo(() => {
    const pool = studentLessons.flatMap((l) => l.questions);
    return (pool.length >= 5 ? pool : state.lessons.flatMap((l) => l.questions)).slice(0, 5);
  }, [studentLessons, state.lessons]);

  const handleFinishPlacement = () => {
    let correct = 0;
    for (const q of PLACEMENT_QUESTIONS) {
      if (placeAnswers[q.id] === q.correctAnswer) correct++;
    }
    const pct = Math.round((correct / PLACEMENT_QUESTIONS.length) * 100);
    const cefr: CefrLevel = pct >= 85 ? "B2" : pct >= 65 ? "B1" : pct >= 40 ? "A2" : "A1";
    setPlaceDone({ cefr, score: pct });
    onCompletePlacement(cefr, pct);
  };

  const handleStartTodayTask = () => {
    if (dueErrors.length > 0 && !state.dailyPlanCompletedSteps.includes("srs")) {
      onChangeTab("errors");
      return;
    }
    if (nextDailyLesson) {
      onToggleDailyStep("lesson");
      onOpenLesson(nextDailyLesson);
    }
  };

  const handleRunWeeklySim = () => {
    let correct = 0;
    for (const q of weeklyQuestions) {
      if (simAnswers[q.id] === q.correctAnswer) correct++;
    }
    const exam = Math.round((correct / weeklyQuestions.length) * 100);
    const targetSpeak =
      "My daily English routine includes listening carefully and practicing speaking for ten minutes.";
    const speakEval = simSpeakingText.trim()
      ? computeWordAccuracy(targetSpeak, simSpeakingText)
      : { score: 60, missedWords: [] as string[] };
    const speakRes = speakEval.score;
    if (simSpeakingText.trim()) {
      onSaveLastRecording({
        text: simSpeakingText.trim(),
        score: speakRes,
        missedWords: speakEval.missedWords,
        accent: user.accent,
        recordedAt: new Date().toISOString(),
        sourceTitleAr: "المحاكاة الأسبوعية — مهمة الكلام",
      });
    }
    setSimSubmitted({ exam, speak: speakRes });
    onSaveWeeklySim(
      exam,
      speakRes,
      exam >= 80
        ? "أداء ممتاز في محاكاة اختبار الجامعة مع وضوح في مهمة الكلام."
        : "راجع أخطاء التطابق الزمني وكرّر مهمة التحدث خلال دقيقة."
    );
  };

  const hasVoiceGap =
    Boolean(state.voiceCheck?.completed) &&
    (!state.voiceCheck?.hasUK ||
      state.voiceCheck?.ukHeardClearly === false ||
      !state.voiceCheck?.hasUS ||
      state.voiceCheck?.usHeardClearly === false);

  return (
    <div className="space-y-6">
      {/* ================= TAB 1: HOME & 10-MIN DAILY PLAN ================= */}
      {tab === "home" && (
        <div className="space-y-6">
          {/* Missing US/UK Device Voice Non-blocking Alert */}
          {hasVoiceGap && !dismissVoiceAlert && (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 text-xs text-amber-950">
                <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <div className="font-bold">
                    {!state.voiceCheck?.hasUK || state.voiceCheck?.ukHeardClearly === false
                      ? "الصوت البريطاني (en-GB) غير متوفر أو غير واضح على جهازك حالياً"
                      : "الصوت الأمريكي (en-US) غير مكتشف بوضوح على جهازك"}
                  </div>
                  <p className="text-amber-900">
                    التطبيق يعمل بصورة طبيعية بالصوت المتاح مؤقتاً بدون توقف. يمكنك تنزيل حزمة الصوت من إعدادات جوالك مرة واحدة وأنت متصل.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={onOpenVoiceCheck}
                  className="px-3.5 py-2 rounded-xl bg-[#0F294A] text-white text-xs font-semibold hover:bg-blue-950 whitespace-nowrap"
                >
                  خطوات التنزيل / إعادة الفحص
                </button>
                <button
                  type="button"
                  onClick={() => setDismissVoiceAlert(true)}
                  className="p-1.5 rounded-lg text-amber-900 hover:bg-amber-100"
                  aria-label="إخفاء التنبيه"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* Hero: Today's 10-Min Plan */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-7">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
              <div className="lg:col-span-7 space-y-4">
                <div className="text-xs text-slate-500 flex flex-wrap items-center gap-2">
                  <span>{YEAR_LABELS[user.year]}</span>
                  <span aria-hidden="true">·</span>
                  <span>{SEMESTER_LABELS[user.semester]}</span>
                  <span aria-hidden="true">·</span>
                  <span>الهدف اليومي {user.dailyGoalMinutes} دقائق</span>
                </div>

                <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0F294A] leading-snug text-balance">
                  خطة اليوم ({user.dailyGoalMinutes} دقائق): أتقن مقررك وتحدث بثقة
                </h1>
                <p className="text-sm text-slate-600 leading-relaxed max-w-xl">
                  ثلاث خطوات مركّزة تناسب الإنترنت الضعيف وتعمل أوفلاين: مراجعة أخطائك المستحقة، وحدة من مقررك الجامعي، وحوار عملي من القصة.
                </p>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={handleStartTodayTask}
                    className="min-h-[48px] px-7 py-3 rounded-xl bg-emerald-700 text-white font-bold text-sm hover:bg-emerald-800 transition-colors flex items-center gap-2"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    ابدأ مهمة اليوم الآن
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setSimSubmitted(null);
                      setShowWeeklySim(true);
                    }}
                    className="min-h-[48px] px-5 py-3 rounded-xl border border-slate-300 bg-white text-[#0F294A] font-semibold text-sm hover:bg-slate-50 flex items-center gap-2"
                  >
                    <Clock className="w-4 h-4" />
                    المحاكاة الأسبوعية
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setPlaceDone(null);
                      setPlaceIdx(0);
                      setPlaceAnswers({});
                      setShowPlacement(true);
                    }}
                    className="min-h-[44px] px-4 py-2.5 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100"
                  >
                    اختبار تحديد المستوى (10 أسئلة)
                  </button>
                </div>
              </div>

              {/* 3-Step Daily Checklist */}
              <div className="lg:col-span-5 rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-2.5">
                <div className="text-xs font-bold text-[#0F294A] mb-1">
                  برنامج اليوم (10 دقائق)
                </div>

                <button
                  type="button"
                  onClick={() => {
                    onToggleDailyStep("srs");
                    onChangeTab("errors");
                  }}
                  className="w-full min-h-[54px] px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white hover:border-[#0F294A] flex items-center justify-between gap-3 text-right"
                >
                  <div className="flex items-center gap-2.5">
                    <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0" />
                    <div>
                      <div className="text-xs font-bold text-slate-900">1. مراجعة مستحقة (3 دقائق)</div>
                      <div className="text-[11px] text-slate-500 tabular-nums">
                        {dueErrors.length} أخطاء · {dueDict.length} مفردات للمراجعة
                      </div>
                    </div>
                  </div>
                  <CheckCircle2
                    className={`w-4 h-4 shrink-0 ${
                      state.dailyPlanCompletedSteps.includes("srs")
                        ? "text-emerald-600"
                        : "text-slate-300"
                    }`}
                  />
                </button>

                {nextDailyLesson && (
                  <button
                    type="button"
                    onClick={() => {
                      onToggleDailyStep("lesson");
                      onOpenLesson(nextDailyLesson);
                    }}
                    className="w-full min-h-[54px] px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white hover:border-[#0F294A] flex items-center justify-between gap-3 text-right"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <BookOpen className="w-4 h-4 text-[#0F294A] shrink-0" />
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900 truncate">
                          2. درس المقرر ({nextDailyLesson.estimatedMinutes} دقائق)
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">
                          {nextDailyLesson.titleAr}
                        </div>
                      </div>
                    </div>
                    <CheckCircle2
                      className={`w-4 h-4 shrink-0 ${
                        state.dailyPlanCompletedSteps.includes("lesson")
                          ? "text-emerald-600"
                          : "text-slate-300"
                      }`}
                    />
                  </button>
                )}

                {dailyStory && (
                  <button
                    type="button"
                    onClick={() => {
                      onToggleDailyStep("dialogue");
                      onOpenLesson(dailyStory);
                    }}
                    className="w-full min-h-[54px] px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white hover:border-[#0F294A] flex items-center justify-between gap-3 text-right"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Headphones className="w-4 h-4 text-emerald-700 shrink-0" />
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900 truncate">
                          3. حوار وقصة (3 دقائق)
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">
                          {dailyStory.titleAr}
                        </div>
                      </div>
                    </div>
                    <CheckCircle2
                      className={`w-4 h-4 shrink-0 ${
                        state.dailyPlanCompletedSteps.includes("dialogue")
                          ? "text-emerald-600"
                          : "text-slate-300"
                      }`}
                    />
                  </button>
                )}
              </div>
            </div>
          </section>

          {/* 4-column Quick Stats Strip */}
          <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="p-4 rounded-2xl border border-slate-200 bg-white">
              <div className="text-xs text-slate-500">المستوى الحالي CEFR</div>
              <div className="font-mono-num text-2xl font-extrabold text-[#0F294A] mt-1">
                {user.cefr}
              </div>
              <div className="text-[11px] text-emerald-700 mt-0.5">مرتبط بخريطة أقدر</div>
            </div>
            <div className="p-4 rounded-2xl border border-slate-200 bg-white">
              <div className="text-xs text-slate-500">نقاط الخبرة وسلسلة الأيام</div>
              <div className="font-mono-num text-2xl font-extrabold text-[#0F294A] mt-1">
                {user.xp} XP · {user.streak} أيام
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">استمرار يومي نشط</div>
            </div>
            <div className="p-4 rounded-2xl border border-slate-200 bg-white">
              <div className="text-xs text-slate-500">الحزم المحفوظة أوفلاين</div>
              <div className="font-mono-num text-2xl font-extrabold text-emerald-700 mt-1">
                {state.downloadedLessonIds.length} وحدات
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">تعمل بدون إنترنت</div>
            </div>
            <div className="p-4 rounded-2xl border border-slate-200 bg-white">
              <div className="text-xs text-slate-500">أخطاء قيد الإصلاح</div>
              <div className="font-mono-num text-2xl font-extrabold text-amber-700 mt-1">
                {myErrors.filter((e) => !e.mastered).length} أخطاء
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">تُعالج بأسئلة مشابهة</div>
            </div>
          </section>

          {/* Top 5 Errors Snapshot + Quick Shortcuts */}
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-[#0F294A]">أكثر الأخطاء تكراراً لديك</h2>
                <button
                  type="button"
                  onClick={() => {
                    setReviewSection("srs");
                    onChangeTab("errors");
                  }}
                  className="text-xs font-semibold text-emerald-700 hover:underline"
                >
                  فتح بنك أخطائي
                </button>
              </div>
              <div className="space-y-2.5">
                {top5Errors.slice(0, 3).map((err) => (
                  <div
                    key={err.id}
                    className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 truncate">{err.titleAr}</div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {ERROR_CAT_LABELS[err.category]} · تكرر {err.occurrences} مرات · إصلاح {err.fixedCount}/2
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setReviewSection("srs");
                        onChangeTab("errors");
                        setActiveDrillId(err.id);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-[#0F294A] text-white text-xs font-semibold shrink-0"
                    >
                      تدرّب
                    </button>
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setReviewSection("dictionary");
                    onChangeTab("errors");
                  }}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-[11px] font-semibold text-[#0F294A] hover:bg-slate-50"
                >
                  القاموس الشامل ({unifiedDictionary.length} كلمة)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setReviewSection("grammar");
                    onChangeTab("errors");
                  }}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-[11px] font-semibold text-[#0F294A] hover:bg-slate-50"
                >
                  خريطة القواعد ({grammarMapRules.length} قواعد)
                </button>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-[#0F294A]">أحدث مواد سنتك الجامعية</h2>
                <button
                  type="button"
                  onClick={() => onChangeTab("curriculum")}
                  className="text-xs font-semibold text-emerald-700 hover:underline"
                >
                  كل المقررات
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {studentSubjects.slice(0, 4).map((sub) => {
                  const unitCount = studentLessons.filter((l) => l.subjectId === sub.id).length;
                  return (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={() => {
                        setSelectedSubjectId(sub.id);
                        onChangeTab("curriculum");
                      }}
                      className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 hover:border-[#0F294A] text-right transition-colors"
                    >
                      <div className="font-en text-sm font-bold text-[#0F294A] truncate">
                        {sub.nameEn}
                      </div>
                      <div className="text-xs text-slate-600 truncate mt-0.5">{sub.nameAr}</div>
                      <div className="text-[11px] text-slate-500 mt-1 tabular-nums">
                        {unitCount} وحدات · {sub.doctorNameAr}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>
        </div>
      )}

      {/* ================= TAB 2: MY CURRICULUM (المقرر) ================= */}
      {tab === "curriculum" && (
        <div className="space-y-5">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-xl font-bold text-[#0F294A]">
                المقرر الجامعي — {YEAR_LABELS[user.year]} ({SEMESTER_LABELS[user.semester]})
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                المحتوى العلمي مطابق لمقرر الدكتور · بوابة الإتقان 80% تفتح الوحدة التالية تلقائياً
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={user.year}
                onChange={(e) =>
                  onUpdateStudentPrefs({ year: Number(e.target.value) as 1 | 2 | 3 | 4 })
                }
                className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold bg-slate-50"
              >
                <option value={1}>سنة أولى</option>
                <option value={2}>سنة ثانية</option>
                <option value={3}>سنة ثالثة</option>
                <option value={4}>سنة رابعة</option>
              </select>
              <select
                value={user.semester}
                onChange={(e) =>
                  onUpdateStudentPrefs({ semester: Number(e.target.value) as 1 | 2 })
                }
                className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold bg-slate-50"
              >
                <option value={1}>فصل أول</option>
                <option value={2}>فصل ثاني</option>
              </select>
            </div>
          </div>

          {/* Subject Filter Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setSelectedSubjectId("all")}
              className={`px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                selectedSubjectId === "all"
                  ? "bg-[#0F294A] text-white"
                  : "bg-white border border-slate-200 text-slate-700 hover:bg-slate-50"
              }`}
            >
              كل مواد السنة ({studentSubjects.length})
            </button>
            {studentSubjects.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setSelectedSubjectId(s.id)}
                className={`px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  selectedSubjectId === s.id
                    ? "bg-[#0F294A] text-white"
                    : "bg-white border border-slate-200 text-slate-700 hover:bg-slate-50"
                }`}
              >
                <span className="font-en">{s.nameEn}</span>
              </button>
            ))}
          </div>

          {/* Lessons Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {studentLessons
              .filter(
                (l) => selectedSubjectId === "all" || l.subjectId === selectedSubjectId
              )
              .map((lesson) => {
                const sub = state.subjects.find((s) => s.id === lesson.subjectId);
                const unlocked = isUnitUnlocked(lesson);
                const downloaded = state.downloadedLessonIds.includes(lesson.id);
                const comp = getLessonCompletion(lesson.id);

                return (
                  <div
                    key={lesson.id}
                    className={`rounded-2xl border p-5 space-y-3.5 ${
                      unlocked
                        ? "bg-white border-slate-200"
                        : "bg-slate-50 border-slate-200 opacity-85"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-xs text-slate-500 flex items-center gap-1.5">
                          <span className="font-en font-semibold text-[#0F294A]">
                            {sub?.nameEn || "Course"}
                          </span>
                          <span>·</span>
                          <span>{lesson.cefr}</span>
                          <span>·</span>
                          <span className="tabular-nums">{lesson.bundleSizeKb} KB</span>
                        </div>
                        <h3 className="text-base font-bold text-slate-900 mt-1">
                          {lesson.titleAr}
                        </h3>
                        <p className="font-en text-xs text-slate-500">{lesson.titleEn}</p>
                      </div>

                      {unlocked ? (
                        <LockOpen className="w-5 h-5 text-emerald-700 shrink-0" />
                      ) : (
                        <Lock className="w-5 h-5 text-slate-400 shrink-0" />
                      )}
                    </div>

                    {comp && (
                      <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-700">
                          آخر نتيجة:{" "}
                          <span className="font-mono-num text-[#0F294A] font-bold">
                            {comp.overallScore}%
                          </span>
                        </span>
                        <span
                          className={`font-bold ${
                            comp.mastered ? "text-emerald-700" : "text-amber-700"
                          }`}
                        >
                          {comp.mastered ? "تم الإتقان ≥ 80%" : "يحتاج تحسين الجزء الضعيف"}
                        </span>
                      </div>
                    )}

                    {!unlocked ? (
                      <div className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3.5 py-2.5">
                        بوابة الإتقان: حقق 80% في الوحدة السابقة لفتح هذه الوحدة.
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => onOpenLesson(lesson)}
                          className="min-h-[42px] px-4 py-2 rounded-xl bg-[#0F294A] text-white text-xs font-semibold hover:bg-blue-950 flex items-center gap-1.5"
                        >
                          <Play className="w-3.5 h-3.5" />
                          {comp ? "مراجعة الدرس" : "ابدأ الوحدة التفاعلية"}
                        </button>

                        {comp && !comp.mastered && comp.weakQuestionIds.length > 0 && (
                          <button
                            type="button"
                            onClick={() => onOpenLesson(lesson, comp.weakQuestionIds)}
                            className="min-h-[42px] px-3.5 py-2 rounded-xl bg-amber-600 text-white text-xs font-semibold hover:bg-amber-700 flex items-center gap-1.5"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            إعادة الجزء الضعيف فقط
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => onDownloadBundle(lesson.id)}
                          className={`min-h-[42px] px-3.5 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 ${
                            downloaded
                              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                              : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                          }`}
                        >
                          <Download className="w-3.5 h-3.5" />
                          {downloaded ? "محفوظ أوفلاين" : "تنزيل أوفلاين"}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}

            {studentLessons.filter(
              (l) => selectedSubjectId === "all" || l.subjectId === selectedSubjectId
            ).length === 0 && (
              <div className="md:col-span-2 rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
                لا توجد وحدات منشورة بعد لهذا الفصل — جرّب اختيار الفصل الأول أو سنة أولى للمعاينة الكاملة، أو اطلب من الدكتور نشر وحدة جديدة.
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================= TAB 3: STORIES & SKILLS (القصص والمهارات) ================= */}
      {tab === "stories" && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="text-xs text-slate-500 flex flex-wrap items-center gap-2">
                <span>{YEAR_LABELS[user.year]}</span>
                <span aria-hidden="true">·</span>
                <span className="font-en font-semibold text-[#0F294A]">
                  {user.year === 1
                    ? "A1-A2 (300–600 كلمة)"
                    : user.year === 2
                    ? "A2-B1 (700–1200 كلمة)"
                    : user.year === 3
                    ? "B1-B2 (1600–2500 كلمة)"
                    : "B2-C1 (قريب من الأصلي + نقد)"}
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  {user.year === 1
                    ? "60–90 ثانية استماع"
                    : user.year === 2
                    ? "90–120 ثانية استماع"
                    : user.year === 3
                    ? "120–160 ثانية استماع"
                    : "150–180 ثانية استماع"}
                </span>
              </div>
              <h2 className="text-xl font-bold text-[#0F294A]">
                القصص والمهارات — {YEAR_LABELS[user.year]}
              </h2>
              <p className="text-xs text-slate-600 leading-relaxed">
                بأسلوب القراءة الموسعة (Extensive Reading): اختر القصة التي تفهم نحو 98% من كلماتها بطلاقة (بدون قائمة إجبارية واحدة)، مع عرض سنتها ومستواها ومدتها والكلمات الثماني وقاعدتها قبل البدء.
              </p>
            </div>

            {user.year > 1 ? (
              <button
                type="button"
                onClick={() => setShowEasierYearStories((v) => !v)}
                className={`min-h-[42px] px-4 py-2 rounded-xl border text-xs font-semibold transition-colors ${
                  showEasierYearStories
                    ? "border-emerald-700 bg-emerald-700 text-white"
                    : "border-slate-300 bg-slate-50 text-[#0F294A] hover:bg-slate-100"
                }`}
              >
                {showEasierYearStories
                  ? `إخفاء قصص ${YEAR_LABELS[(user.year - 1) as 1 | 2 | 3]}`
                  : `تضمين قصص أسهل للمراجعة (${YEAR_LABELS[(user.year - 1) as 1 | 2 | 3]})`}
              </button>
            ) : (
              <div className="text-xs text-slate-500">
                أنت في المستوى التمهيدي (سنة أولى A1-A2) — قصص مبسطة جداً.
              </div>
            )}
          </div>

          {[
            {
              key: "world" as const,
              title:
                user.year === 1
                  ? "1. القراءة الموسعة المبسطة (الأمير السعيد وحكايات سهلة A1-A2)"
                  : user.year === 2
                  ? "1. القراءة الموسعة المبسطة (Sherlock Holmes & The Canterville Ghost)"
                  : user.year === 3
                  ? "1. القراءة الموسعة المتوسطة (Dorian Gray & Frankenstein B1-B2)"
                  : "1. نصوص أصلية من الأدب ونقدها (Pride and Prejudice & Jane Eyre B2-C1)",
            },
            {
              key: "sami" as const,
              title: "2. حياة سامي (مواقف يومية وجمل كلام جاهزة)",
            },
            {
              key: "thriller" as const,
              title: "3. قصص مشوقة (غموض ومغامرة ونهاية مفاجئة)",
            },
            {
              key: "course_sim" as const,
              title: "4. قصص محاكاة من المقرر (تثبيت كلمات وقواعد وحداتك)",
            },
          ].map((sec) => {
            const items = stories.filter((s) => s.storySection === sec.key);
            return (
              <section key={sec.key} className="space-y-3">
                <h3 className="text-base font-bold text-[#0F294A]">{sec.title}</h3>

                {items.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-5 text-xs text-slate-600 leading-relaxed">
                    {sec.key === "course_sim"
                      ? "لا تُولّد قصص محاكاة المقرر إلا بعد أن يرفع الدكتور وحدة مقرر ثم يولّد قصتها من لوحة التحكم، لتصل إلى هنا تلقائياً لجميع طلاب دفعتك."
                      : "لا توجد قصص مضافة حالياً في هذا القسم لسنتك."}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {items.map((st) => {
                      const isUnlocked =
                        st.unlockedByDefault || state.unlockedStoryIds.includes(st.id);
                      const cost = st.unlockCostXp || 450;
                      const downloaded = state.downloadedLessonIds.includes(st.id);
                      const targetWordsPreview = st.vocabulary
                        .slice(0, 8)
                        .map((v) => v.word)
                        .join(" · ");

                      return (
                        <div
                          key={st.id}
                          className="rounded-2xl border border-slate-200 bg-white p-5 flex flex-col justify-between gap-4"
                        >
                          <div className="space-y-2">
                            {/* Required Pre-Start Metadata Line: Year · Level · Duration */}
                            <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-semibold text-[#0F294A]">
                                  {YEAR_LABELS[st.year]}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span className="font-en font-semibold text-emerald-700">
                                  {st.storyCefrRange || st.cefr}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span className="tabular-nums">
                                  {st.listeningTargetSeconds} ثانية
                                </span>
                              </div>
                              {isUnlocked ? (
                                <LockOpen className="w-4 h-4 text-emerald-700 shrink-0" />
                              ) : (
                                <Lock className="w-4 h-4 text-slate-400 shrink-0" />
                              )}
                            </div>

                            {st.vocabRangeLabel && (
                              <div className="text-[11px] text-slate-500">
                                نطاق المفردات: {st.vocabRangeLabel}
                              </div>
                            )}

                            <h4 className="text-base font-bold text-slate-900 leading-snug">
                              {st.titleAr}
                            </h4>
                            <p className="font-en text-xs text-slate-500">{st.titleEn}</p>

                            {st.sourceCourseLessonTitleAr && (
                              <div className="text-[11px] font-semibold text-emerald-800">
                                تحاكي مقرر: {st.sourceCourseLessonTitleAr}
                              </div>
                            )}

                            {/* Pre-Start Target Grammar & 8 New Words */}
                            <div className="pt-2 border-t border-slate-100 space-y-1.5 text-xs">
                              <div className="text-slate-700">
                                <span className="font-bold text-[#0F294A]">القاعدة: </span>
                                <span className="font-en">
                                  {st.targetGrammarLabel || st.grammarRule.titleAr}
                                </span>
                              </div>
                              <div className="text-slate-600 leading-relaxed">
                                <span className="font-bold text-[#0F294A]">
                                  الكلمات الجديدة ({Math.min(8, st.vocabulary.length)}):{" "}
                                </span>
                                <span className="font-en text-slate-800">
                                  {targetWordsPreview}
                                </span>
                              </div>
                            </div>
                          </div>

                          {isUnlocked ? (
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => onOpenLesson(st)}
                                className="flex-1 min-h-[44px] px-4 py-2 rounded-xl bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800 flex items-center justify-center gap-1.5"
                              >
                                <Headphones className="w-4 h-4" /> ابدأ القصة والحوار
                              </button>
                              <button
                                type="button"
                                onClick={() => onDownloadBundle(st.id)}
                                className={`min-h-[44px] px-3 rounded-xl border text-xs font-semibold ${
                                  downloaded
                                    ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                                    : "border-slate-200 text-slate-600 hover:bg-slate-50"
                                }`}
                                title="حفظ أوفلاين"
                              >
                                <Download className="w-4 h-4" />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              disabled={user.xp < cost}
                              onClick={() => onUnlockStory(st.id, cost)}
                              className="w-full min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 bg-slate-50 text-xs font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-50"
                            >
                              {user.xp >= cost
                                ? `فتح القصة الآن (${cost} XP)`
                                : `مقفلة · تحتاج ${cost} XP (لديك ${user.xp})`}
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}

      {/* ================= TAB 4: REVIEW HUB (1. SRS, 2. COMPREHENSIVE DICTIONARY, 3. GRAMMAR MAP) ================= */}
      {tab === "errors" && (
        <div className="space-y-5">
          {/* Sub-navigation for the 3 Review Sections */}
          <section className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-xl font-bold text-[#0F294A]">
                  مركز المراجعة اليومية والقاموس وخريطة القواعد
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  يعمل أوفلاين بالكامل: مراجعة اليوم SRS، القاموس الشامل لكل مفردات التطبيق، وخريطة القواعد المرتبطة ببنك أخطائك.
                </p>
              </div>
              {highErrorGrammarRules.length > 0 && (
                <button
                  type="button"
                  onClick={() => setReviewSection("grammar")}
                  className="px-3 py-1.5 rounded-xl border border-amber-300 bg-amber-50 text-amber-900 text-xs font-semibold flex items-center gap-1.5"
                >
                  <AlertCircle className="w-4 h-4 text-amber-700" />
                  <span>{highErrorGrammarRules.length} قواعد متكررة الخطأ</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setReviewSection("srs")}
                className={`min-h-[46px] px-4 py-2.5 rounded-xl border text-right transition-colors flex items-center justify-between gap-2 ${
                  reviewSection === "srs"
                    ? "bg-[#0F294A] border-[#0F294A] text-white"
                    : "bg-slate-50 border-slate-200 text-slate-700 hover:border-[#0F294A]"
                }`}
              >
                <span className="flex items-center gap-2 text-xs font-bold">
                  <ShieldAlert className="w-4 h-4 shrink-0" />
                  1. مراجعة اليوم (SRS)
                </span>
                <span
                  className={`font-mono-num text-[11px] font-bold ${
                    reviewSection === "srs" ? "text-emerald-300" : "text-slate-500"
                  }`}
                >
                  {dueErrors.length + dueDict.length} مستحقة
                </span>
              </button>

              <button
                type="button"
                onClick={() => setReviewSection("dictionary")}
                className={`min-h-[46px] px-4 py-2.5 rounded-xl border text-right transition-colors flex items-center justify-between gap-2 ${
                  reviewSection === "dictionary"
                    ? "bg-[#0F294A] border-[#0F294A] text-white"
                    : "bg-slate-50 border-slate-200 text-slate-700 hover:border-[#0F294A]"
                }`}
              >
                <span className="flex items-center gap-2 text-xs font-bold">
                  <BookText className="w-4 h-4 shrink-0" />
                  2. القاموس الشامل
                </span>
                <span
                  className={`font-mono-num text-[11px] font-bold ${
                    reviewSection === "dictionary" ? "text-emerald-300" : "text-slate-500"
                  }`}
                >
                  {unifiedDictionary.length} كلمة
                </span>
              </button>

              <button
                type="button"
                onClick={() => setReviewSection("grammar")}
                className={`min-h-[46px] px-4 py-2.5 rounded-xl border text-right transition-colors flex items-center justify-between gap-2 ${
                  reviewSection === "grammar"
                    ? "bg-[#0F294A] border-[#0F294A] text-white"
                    : "bg-slate-50 border-slate-200 text-slate-700 hover:border-[#0F294A]"
                }`}
              >
                <span className="flex items-center gap-2 text-xs font-bold">
                  <Layers className="w-4 h-4 shrink-0" />
                  3. خريطة القواعد
                </span>
                <span
                  className={`font-mono-num text-[11px] font-bold ${
                    reviewSection === "grammar" ? "text-emerald-300" : "text-slate-500"
                  }`}
                >
                  {grammarMapRules.filter((r) => r.status === "mastered").length}/
                  {grammarMapRules.length}
                </span>
              </button>
            </div>
          </section>

          {/* SECTION 1: SRS REVIEW & TOP 5 RECURRING ERRORS */}
          {reviewSection === "srs" && (
            <div className="space-y-6">
              {/* Top 5 Recurring Errors & Repair Progress */}
              <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-lg font-bold text-[#0F294A]">
                      بنك أخطائي الشخصي — أكثر 5 أخطاء وتقدم إصلاحها
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      كل خطأ يعود بسؤال مشابه تلقائياً؛ الإجابة الصحيحة مرتين (2/2) تنقل الخطأ إلى حالة الإتقان.
                    </p>
                  </div>
                  <span className="font-mono-num text-xs font-bold text-emerald-700">
                    تم إصلاح {myErrors.filter((e) => e.mastered).length}/{myErrors.length}
                  </span>
                </div>

                <div className="space-y-3">
                  {top5Errors.map((err, index) => {
                    const pct = Math.min(100, Math.round((err.fixedCount / 2) * 100));
                    const isDrilling = activeDrillId === err.id;
                    return (
                      <div
                        key={err.id}
                        className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 space-y-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="space-y-1">
                            <div className="text-xs text-slate-500 flex flex-wrap items-center gap-2">
                              <span className="font-mono-num font-bold text-[#0F294A]">
                                #{index + 1}
                              </span>
                              <span>·</span>
                              <span>{ERROR_CAT_LABELS[err.category]}</span>
                              <span>·</span>
                              <span className="tabular-nums">تكرر {err.occurrences} مرات</span>
                              <span>·</span>
                              <span>{err.lessonTitleAr}</span>
                            </div>
                            <h4 className="text-sm font-bold text-slate-900">{err.titleAr}</h4>
                            <p className="text-xs text-slate-600">{err.explanationAr}</p>
                          </div>

                          <div className="flex items-center gap-3 shrink-0">
                            <div className="w-28 space-y-1">
                              <div className="flex justify-between text-[11px] font-semibold">
                                <span>الإصلاح</span>
                                <span className="font-mono-num">{err.fixedCount}/2</span>
                              </div>
                              <div className="h-2 rounded-full bg-slate-200 overflow-hidden">
                                <div
                                  className={`h-full transition-all ${
                                    err.mastered ? "bg-emerald-600" : "bg-amber-500"
                                  }`}
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                            </div>

                            {err.mastered ? (
                              <span className="text-xs font-bold text-emerald-700 flex items-center gap-1">
                                <CheckCircle2 className="w-4 h-4" /> متقن
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveDrillId(isDrilling ? null : err.id);
                                  setDrillSelected("");
                                  setDrillResult(null);
                                }}
                                className="min-h-[40px] px-4 py-2 rounded-xl bg-[#0F294A] text-white text-xs font-semibold hover:bg-blue-950"
                              >
                                {isDrilling ? "إغلاق التدريب" : "تدريب مشابه"}
                              </button>
                            )}
                          </div>
                        </div>

                        {isDrilling && (
                          <div className="p-4 rounded-xl bg-white border border-slate-200 space-y-3">
                            <div className="text-xs font-bold text-[#0F294A]">
                              سؤال تثبيت القاعدة:
                            </div>
                            <div className="font-en text-sm font-semibold text-slate-900">
                              {err.drillQuestion.promptEn}
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              {err.drillQuestion.options.map((opt) => (
                                <button
                                  key={opt}
                                  type="button"
                                  disabled={drillResult !== null}
                                  onClick={() => setDrillSelected(opt)}
                                  className={`px-3 py-2.5 rounded-xl border text-xs font-en font-semibold ${
                                    drillResult !== null && opt === err.drillQuestion.correctAnswer
                                      ? "bg-emerald-50 border-emerald-500 text-emerald-900"
                                      : drillSelected === opt
                                      ? "bg-blue-50 border-[#0F294A] text-[#0F294A]"
                                      : "bg-slate-50 border-slate-200"
                                  }`}
                                >
                                  {opt}
                                </button>
                              ))}
                            </div>
                            {!drillResult ? (
                              <button
                                type="button"
                                disabled={!drillSelected}
                                onClick={() => {
                                  const ok = drillSelected === err.drillQuestion.correctAnswer;
                                  setDrillResult(ok ? "correct" : "wrong");
                                  onFixErrorDrill(err.id, ok);
                                }}
                                className="px-4 py-2 rounded-xl bg-emerald-700 text-white text-xs font-semibold disabled:opacity-40"
                              >
                                تحقق وثبّت الإصلاح
                              </button>
                            ) : (
                              <div
                                className={`text-xs p-2.5 rounded-lg ${
                                  drillResult === "correct"
                                    ? "bg-emerald-50 text-emerald-800"
                                    : "bg-amber-50 text-amber-900"
                                }`}
                              >
                                {drillResult === "correct"
                                  ? "ممتاز! ارتفع تقدم إصلاح هذا الخطأ."
                                  : `حاول مجدداً لاحقاً — الشرح: ${err.drillQuestion.explanationAr}`}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* My Saved Dictionary & SRS Queue */}
              <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-lg font-bold text-[#0F294A] flex items-center gap-2">
                      <BookMarked className="w-5 h-5 text-emerald-700" />
                      مراجعة المفردات المتباعدة (SRS) — كلماتك المحفوظة
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      البطاقات الموحدة دون تكرار: اضبط موعد المراجعة (غداً / 3 أيام / أسبوع) وتابع نطقك وإتقانك.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setReviewSection("dictionary")}
                    className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-[#0F294A] hover:bg-slate-50"
                  >
                    استعراض القاموس الشامل ({unifiedDictionary.length})
                  </button>
                </div>

                {savedUnifiedWords.length === 0 ? (
                  <div className="p-6 rounded-2xl border border-dashed border-slate-300 text-center space-y-2">
                    <p className="text-sm font-semibold text-slate-700">
                      لا توجد كلمات مضافة لمراجعتك بعد.
                    </p>
                    <p className="text-xs text-slate-500">
                      اضغط أي كلمة ملونة داخل القصة أو المقرر أو اختر من القاموس الشامل لإضافتها هنا.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {savedUnifiedWords.map((item) => (
                      <UnifiedWordCard
                        key={item.key}
                        item={item}
                        defaultAccent={user.accent}
                        onSaveToReview={onSaveWordToReview}
                        onUpdateStatus={onUpdateWordStatus}
                        onMarkSrs={onMarkWordSrs}
                        onRecordPronunciation={onRecordWordPronunciation}
                      />
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}

          {/* SECTION 2: COMPREHENSIVE OFFLINE DICTIONARY */}
          {reviewSection === "dictionary" && (
            <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-lg font-bold text-[#0F294A] flex items-center gap-2">
                    <BookText className="w-5 h-5 text-emerald-700" />
                    القاموس الشامل (أوفلاين من المقرر والقصص والحوار)
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    يجمع تلقائياً كل كلمة وردت في المقرر والقصص والحوار دون تكرار مع المعنى، النطق الأمريكي/البريطاني، المثال الأصلي، والعبارة الجاهزة (Collocation).
                  </p>
                </div>
                <span className="font-mono-num text-xs font-bold text-[#0F294A]">
                  {filteredDictionary.length} / {unifiedDictionary.length} كلمة
                </span>
              </div>

              {/* Search & Scope Filters */}
              <div className="space-y-3 p-4 rounded-2xl border border-slate-200 bg-slate-50/70">
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={dictSearch}
                    onChange={(e) => {
                      setDictSearch(e.target.value);
                      setShowAllDictWords(false);
                    }}
                    placeholder="ابحث فوراً بالعربية أو الإنجليزية (مثال: market، جواز سفر، Collocation)..."
                    className="w-full pr-10 pl-3 py-2.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:border-[#0F294A]"
                  />
                </div>

                {/* Scope Buttons */}
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { id: "all", label: "الكل" },
                      { id: "saved", label: `كلماتي المحفوظة (${savedUnifiedWords.length})` },
                      { id: "curriculum", label: "المقرر" },
                      { id: "stories", label: "القصص" },
                      { id: "errors", label: "أخطائي" },
                    ] as const
                  ).map((sc) => (
                    <button
                      key={sc.id}
                      type="button"
                      onClick={() => {
                        setDictScope(sc.id);
                        setShowAllDictWords(false);
                      }}
                      className={`min-h-[36px] px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors ${
                        dictScope === sc.id
                          ? "bg-[#0F294A] border-[#0F294A] text-white"
                          : "bg-white border-slate-200 text-slate-700 hover:border-[#0F294A]"
                      }`}
                    >
                      {sc.label}
                    </button>
                  ))}
                </div>

                {/* Year / CEFR / Status Selects */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                      السنة الجامعية
                    </label>
                    <select
                      value={dictYearFilter}
                      onChange={(e) => {
                        const v = e.target.value;
                        setDictYearFilter(v === "all" ? "all" : (Number(v) as 1 | 2 | 3 | 4));
                        setShowAllDictWords(false);
                      }}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700"
                    >
                      <option value="all">كل السنوات</option>
                      <option value="1">السنة الأولى</option>
                      <option value="2">السنة الثانية</option>
                      <option value="3">السنة الثالثة</option>
                      <option value="4">السنة الرابعة</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                      المستوى CEFR
                    </label>
                    <select
                      value={dictCefrFilter}
                      onChange={(e) => {
                        setDictCefrFilter(e.target.value as "all" | CefrLevel);
                        setShowAllDictWords(false);
                      }}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700"
                    >
                      <option value="all">كل المستويات</option>
                      <option value="A1">A1</option>
                      <option value="A2">A2</option>
                      <option value="B1">B1</option>
                      <option value="B2">B2</option>
                      <option value="C1">C1</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                      حالة الإتقان
                    </label>
                    <select
                      value={dictStatusFilter}
                      onChange={(e) => {
                        setDictStatusFilter(
                          e.target.value as "all" | DictionaryMasteryStatus
                        );
                        setShowAllDictWords(false);
                      }}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700"
                    >
                      <option value="all">كل الحالات</option>
                      <option value="new">جديدة</option>
                      <option value="learning">أتعلمها</option>
                      <option value="mastered">أتقنتها</option>
                    </select>
                  </div>
                </div>
              </div>

              {filteredDictionary.length === 0 ? (
                <div className="p-8 rounded-2xl border border-dashed border-slate-300 text-center space-y-3">
                  <p className="text-sm font-semibold text-slate-700">
                    لا توجد مفردات مطابقة لمعايير البحث الحالية.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setDictSearch("");
                      setDictScope("all");
                      setDictYearFilter("all");
                      setDictCefrFilter("all");
                      setDictStatusFilter("all");
                    }}
                    className="px-4 py-2 rounded-xl bg-[#0F294A] text-white text-xs font-semibold"
                  >
                    إعادة ضبط الفلاتر
                  </button>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    {(showAllDictWords || dictSearch.trim()
                      ? filteredDictionary
                      : filteredDictionary.slice(0, 24)
                    ).map((item) => (
                      <UnifiedWordCard
                        key={item.key}
                        item={item}
                        defaultAccent={user.accent}
                        onSaveToReview={onSaveWordToReview}
                        onUpdateStatus={onUpdateWordStatus}
                        onMarkSrs={onMarkWordSrs}
                        onRecordPronunciation={onRecordWordPronunciation}
                      />
                    ))}
                  </div>

                  {!showAllDictWords && !dictSearch.trim() && filteredDictionary.length > 24 && (
                    <div className="flex justify-center pt-2">
                      <button
                        type="button"
                        onClick={() => setShowAllDictWords(true)}
                        className="min-h-[42px] px-6 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-[#0F294A] hover:bg-slate-50"
                      >
                        عرض جميع الكلمات ({filteredDictionary.length})
                      </button>
                    </div>
                  )}
                </>
              )}
            </section>
          )}

          {/* SECTION 3: REFERENCE GRAMMAR MAP LINKED TO ERROR BANK */}
          {reviewSection === "grammar" && (
            <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-lg font-bold text-[#0F294A] flex items-center gap-2">
                    <Layers className="w-5 h-5 text-emerald-700" />
                    خريطة القواعد المرجعية (مرتبطة ببنك أخطائي)
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    قواعد مختصرة في سياق القصة والمقرر؛ كل قاعدة تبرز أخطاءك المتكررة وتفتح درساً قصيراً مع 3 أسئلة ونطق جملة واحدة.
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  <select
                    value={grammarYearFilter}
                    onChange={(e) => {
                      const v = e.target.value;
                      setGrammarYearFilter(
                        v === "all" ? "all" : (Number(v) as 1 | 2 | 3 | 4)
                      );
                    }}
                    className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700"
                  >
                    <option value="all">كل السنوات</option>
                    <option value="1">السنة الأولى (A1-A2)</option>
                    <option value="2">السنة الثانية (A2-B1)</option>
                    <option value="3">السنة الثالثة (B1-B2)</option>
                    <option value="4">السنة الرابعة (B2-C1)</option>
                  </select>

                  <select
                    value={grammarStatusFilter}
                    onChange={(e) =>
                      setGrammarStatusFilter(
                        e.target.value as "all" | GrammarMasteryStatus
                      )
                    }
                    className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700"
                  >
                    <option value="all">كل الحالات</option>
                    <option value="not_started">لم تبدأ</option>
                    <option value="learning">أتعلمها</option>
                    <option value="mastered">أتقنتها</option>
                  </select>
                </div>
              </div>

              {/* High-error spotlight banner */}
              {highErrorGrammarRules.length > 0 && (
                <div className="p-4 rounded-2xl border border-amber-200 bg-amber-50/70 space-y-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-amber-950">
                    <AlertCircle className="w-4 h-4 text-amber-700 shrink-0" />
                    <span>
                      قواعد تحتاج إصلاحاً عاجلاً من بنك أخطائك ({highErrorGrammarRules.length})
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {highErrorGrammarRules.map((hr) => (
                      <button
                        key={hr.id}
                        type="button"
                        onClick={() => setActiveGrammarRule(hr)}
                        className="px-3 py-1.5 rounded-xl border border-amber-300 bg-white text-xs font-semibold text-[#0F294A] hover:border-amber-500 flex items-center gap-2"
                      >
                        <span>{hr.titleAr}</span>
                        <span className="font-mono-num text-amber-800">
                          ({hr.errorCount} أخطاء)
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Grouped by Year */}
              <div className="space-y-4">
                {([1, 2, 3, 4] as const).map((yr) => {
                  const rulesForYear = filteredGrammarRules.filter((r) => r.year === yr);
                  if (rulesForYear.length === 0) return null;
                  return (
                    <div key={yr} className="space-y-2.5">
                      <div className="text-xs font-bold text-[#0F294A] flex items-center gap-2">
                        <span>{YEAR_LABELS[yr]}</span>
                        <span>·</span>
                        <span className="font-en text-slate-500">
                          {rulesForYear[0].cefrRange}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {rulesForYear.map((rule) => {
                          const linkedLesson = state.lessons.find(
                            (l) => l.id === rule.linkedLessonId
                          );
                          const statusLabel =
                            rule.status === "mastered"
                              ? "أتقنتها"
                              : rule.status === "learning"
                              ? "أتعلمها"
                              : "لم تبدأ";
                          return (
                            <div
                              key={rule.id}
                              className={`p-4 rounded-2xl border space-y-3 flex flex-col justify-between ${
                                rule.isHighError
                                  ? "border-amber-300 bg-amber-50/40"
                                  : rule.status === "mastered"
                                  ? "border-emerald-200 bg-emerald-50/30"
                                  : "border-slate-200 bg-slate-50/60"
                              }`}
                            >
                              <div className="space-y-2">
                                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                                  <span className="font-en font-bold text-slate-600">
                                    {rule.cefr} · {rule.linkedLessonTitleAr}
                                  </span>
                                  <span
                                    className={`font-bold flex items-center gap-1 ${
                                      rule.status === "mastered"
                                        ? "text-emerald-700"
                                        : rule.status === "learning"
                                        ? "text-[#0F294A]"
                                        : "text-slate-500"
                                    }`}
                                  >
                                    {rule.status === "mastered" && (
                                      <CheckCircle2 className="w-3.5 h-3.5" />
                                    )}
                                    {statusLabel}
                                  </span>
                                </div>

                                <div>
                                  <h4 className="text-sm font-bold text-[#0F294A]">
                                    {rule.titleAr}
                                  </h4>
                                  <div className="font-en text-xs text-slate-500 mt-0.5">
                                    {rule.titleEn}
                                  </div>
                                </div>

                                <div className="p-2.5 rounded-xl bg-white border border-slate-200">
                                  <div className="text-[11px] font-semibold text-slate-500">
                                    لاحظ من النص:
                                  </div>
                                  <div className="font-en text-xs font-bold text-slate-900 mt-0.5">
                                    {rule.noticeSentenceEn}
                                  </div>
                                </div>

                                {rule.isHighError && (
                                  <div className="flex items-center gap-1.5 text-xs font-bold text-amber-900">
                                    <AlertCircle className="w-4 h-4 text-amber-700 shrink-0" />
                                    <span>
                                      قاعدة كثيرة الخطأ ({rule.errorCount} أخطاء في بنك أخطائك) — راجعها الآن
                                    </span>
                                  </div>
                                )}
                                {!rule.isHighError && rule.errorCount > 0 && (
                                  <div className="text-[11px] font-semibold text-slate-600">
                                    مرتبطة بـ {rule.errorCount} أخطاء في السجل
                                  </div>
                                )}
                              </div>

                              <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-200/70">
                                <button
                                  type="button"
                                  onClick={() => setActiveGrammarRule(rule)}
                                  className="flex-1 min-h-[40px] px-3 py-2 rounded-xl bg-[#0F294A] text-white text-xs font-semibold hover:bg-blue-950"
                                >
                                  درس قصير + 3 أسئلة ونطق
                                </button>
                                {linkedLesson && (
                                  <button
                                    type="button"
                                    onClick={() => onOpenLesson(linkedLesson)}
                                    className="min-h-[40px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
                                  >
                                    افتح الدرس
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      )}

      {/* ================= TAB 5: PROGRESS, CEFR MAP, LEADERBOARD & ARCHIVE ================= */}
      {tab === "progress" && (
        <div className="space-y-6">
          {/* Visual CEFR Map A1 / A2 / B1 / B2 */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-xl font-bold text-[#0F294A] flex items-center gap-2">
                  <Compass className="w-5 h-5 text-emerald-700" />
                  خريطة CEFR المرئية — مهارات «أقدر»
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  تُنجز كل مهارة بإتمام الدرس أو الحوار المرتبط بها بتقدير ≥ 80%
                </p>
              </div>
              <div className="text-xs font-bold text-[#0F294A]">
                مستواك الحالي: <span className="font-mono-num">{user.cefr}</span>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
              {(["A1", "A2", "B1", "B2"] as CefrLevel[]).map((lvl) => {
                const skills = CEFR_CAN_DO_SKILLS.filter((s) => s.level === lvl);
                return (
                  <div
                    key={lvl}
                    className={`rounded-2xl border p-4 space-y-3 ${
                      user.cefr === lvl
                        ? "border-[#0F294A] bg-blue-50/40"
                        : "border-slate-200 bg-slate-50/60"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono-num text-lg font-extrabold text-[#0F294A]">
                        {lvl}
                      </span>
                      <span className="text-[11px] font-semibold text-slate-500">
                        {
                          skills.filter((sk) =>
                            myCompletions.some(
                              (c) => c.lessonId === sk.linkedLessonId && c.mastered
                            )
                          ).length
                        }
                        /{skills.length} منجزة
                      </span>
                    </div>

                    <div className="space-y-2">
                      {skills.map((sk) => {
                        const done = myCompletions.some(
                          (c) => c.lessonId === sk.linkedLessonId && c.mastered
                        );
                        const linkedLesson = state.lessons.find(
                          (l) => l.id === sk.linkedLessonId
                        );
                        return (
                          <button
                            key={sk.id}
                            type="button"
                            onClick={() => linkedLesson && onOpenLesson(linkedLesson)}
                            className={`w-full p-2.5 rounded-xl border text-right text-xs transition-colors ${
                              done
                                ? "bg-emerald-50 border-emerald-200 text-emerald-950"
                                : "bg-white border-slate-200 text-slate-700 hover:border-[#0F294A]"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1 font-bold mb-1">
                              <span>{sk.skillDomainAr}</span>
                              {done && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />}
                            </div>
                            <p className="leading-relaxed">{sk.canDoAr}</p>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Preferences, Badges & Cohort Leaderboard */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Student Preferences & Badges */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
              <h3 className="text-base font-bold text-[#0F294A] flex items-center gap-2">
                <Award className="w-5 h-5 text-amber-500" />
                الشارات وتفضيلات المذاكرة
              </h3>

              <div className="flex flex-wrap gap-2">
                {user.badges.map((b) => (
                  <span
                    key={b}
                    className="px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-[#0F294A] flex items-center gap-1.5"
                  >
                    <Flame className="w-3.5 h-3.5 text-amber-500" /> {b}
                  </span>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-slate-100">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                    الهدف اليومي
                  </label>
                  <select
                    value={user.dailyGoalMinutes}
                    onChange={(e) =>
                      onUpdateStudentPrefs({ dailyGoalMinutes: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  >
                    <option value={10}>10 دقائق (خفيف)</option>
                    <option value={15}>15 دقيقة</option>
                    <option value={25}>25 دقيقة</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                    لهجة النطق المفضلة
                  </label>
                  <select
                    value={user.accent}
                    onChange={(e) =>
                      onUpdateStudentPrefs({ accent: e.target.value as AccentType })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  >
                    <option value="en-US">الأمريكية (en-US)</option>
                    <option value="en-GB">البريطانية (en-GB)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                    سرعة النطق الافتراضية
                  </label>
                  <select
                    value={state.speechSpeed || "normal"}
                    onChange={(e) =>
                      onUpdateSpeechSpeed(e.target.value as SpeechSpeedMode)
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  >
                    <option value="normal">عادي 1x (سرعة طبيعية)</option>
                    <option value="slow">بطيء 0.75x (للتعلم)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1 flex items-center gap-1">
                    <Bell className="w-3 h-3" /> تنبيه العودة اليومي
                  </label>
                  <input
                    type="time"
                    value={state.dailyReminderTime}
                    onChange={(e) =>
                      onUpdateStudentPrefs({ dailyReminderTime: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono-num"
                  />
                </div>
              </div>

              <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs text-slate-600 flex items-center gap-1.5">
                  <Volume2 className="w-4 h-4 text-[#0F294A]" />
                  <span>
                    أصوات الجهاز (Web Speech أوفلاين):{" "}
                    <strong>
                      US {state.voiceCheck?.hasUS ? "متاح" : "غير مؤكد"} · UK{" "}
                      {state.voiceCheck?.hasUK ? "متاح" : "بديل US مؤقت"}
                    </strong>
                  </span>
                </div>
                <button
                  type="button"
                  onClick={onOpenVoiceCheck}
                  className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-[#0F294A] hover:bg-slate-50 whitespace-nowrap"
                >
                  اختبار الصوت وخطوات التنزيل
                </button>
              </div>

              {state.lastRecording && (
                <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-[#0F294A]">
                      آخر تسجيل نطقي محفوظ (النص والنسبة فقط — بدون ملفات صوتية)
                    </span>
                    <span className="font-mono-num font-bold text-emerald-700">
                      {state.lastRecording.score}%
                    </span>
                  </div>
                  <p className="font-en text-xs font-semibold text-slate-800">
                    “{state.lastRecording.text}”
                  </p>
                  <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-2">
                    <span>المصدر: {state.lastRecording.sourceTitleAr}</span>
                    <span>·</span>
                    <span className="font-en">{state.lastRecording.accent}</span>
                    {state.lastRecording.missedWords.length > 0 && (
                      <>
                        <span>·</span>
                        <span className="text-amber-800 font-en">
                          كلمات ناقصة: {state.lastRecording.missedWords.join(", ")}
                        </span>
                      </>
                    )}
                  </div>
                </div>
              )}
            </section>

            {/* Cohort Leaderboard */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
              <h3 className="text-base font-bold text-[#0F294A] flex items-center gap-2">
                <Trophy className="w-5 h-5 text-emerald-700" />
                لوحة شرف الدفعة ({YEAR_LABELS[user.year]})
              </h3>
              <div className="space-y-2">
                {[...state.cohortStudents]
                  .filter((s) => s.year === user.year)
                  .sort((a, b) => b.xp - a.xp)
                  .map((st, idx) => (
                    <div
                      key={st.code}
                      className={`px-3.5 py-2.5 rounded-xl border flex items-center justify-between text-xs ${
                        st.code === user.code
                          ? "border-[#0F294A] bg-blue-50/50 font-bold"
                          : "border-slate-200 bg-slate-50/50"
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <span className="font-mono-num w-5 text-center font-bold text-[#0F294A]">
                          {idx + 1}
                        </span>
                        <span>{st.nameAr}</span>
                        <span className="text-slate-400">·</span>
                        <span className="font-en text-slate-500">{st.cefr}</span>
                      </div>
                      <div className="font-mono-num text-emerald-700 font-bold">
                        {st.xp} XP · {st.streak}d
                      </div>
                    </div>
                  ))}
              </div>
            </section>
          </div>

          {/* Personal Monthly Archive Tree */}
          <ArchiveTreeView
            user={user}
            entries={state.archiveEntries}
            manualFolders={state.manualFolders}
            lockedSemesters={state.lockedSemesters}
          />
        </div>
      )}

      {/* ================= PLACEMENT TEST MODAL (10 QUESTIONS) ================= */}
      {showPlacement && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-xl rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#0F294A] flex items-center gap-2">
                <GraduationCap className="w-5 h-5 text-emerald-700" />
                اختبار تحديد المستوى السريع (10 أسئلة)
              </h3>
              <button
                type="button"
                onClick={() => setShowPlacement(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {placeDone ? (
              <div className="text-center space-y-3 py-4">
                <div className="font-mono-num text-4xl font-extrabold text-emerald-700">
                  {placeDone.cefr} ({placeDone.score}%)
                </div>
                <p className="text-sm text-slate-700">
                  تم تحديث مستواك في خريطة CEFR وتخصيص توصياتك اليومية.
                </p>
                <button
                  type="button"
                  onClick={() => setShowPlacement(false)}
                  className="px-6 py-2.5 rounded-xl bg-[#0F294A] text-white text-sm font-semibold"
                >
                  حسناً
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="text-xs text-slate-500">
                  السؤال {placeIdx + 1} من {PLACEMENT_QUESTIONS.length}
                </div>
                <div className="text-xs font-semibold text-slate-600">
                  {PLACEMENT_QUESTIONS[placeIdx].promptAr}
                </div>
                <div className="font-en text-base font-bold text-[#0F294A]">
                  {PLACEMENT_QUESTIONS[placeIdx].promptEn}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {PLACEMENT_QUESTIONS[placeIdx].options.map((o) => (
                    <button
                      key={o}
                      type="button"
                      onClick={() =>
                        setPlaceAnswers((prev) => ({
                          ...prev,
                          [PLACEMENT_QUESTIONS[placeIdx].id]: o,
                        }))
                      }
                      className={`p-3 rounded-xl border text-xs font-en font-semibold ${
                        placeAnswers[PLACEMENT_QUESTIONS[placeIdx].id] === o
                          ? "bg-blue-50 border-[#0F294A] text-[#0F294A]"
                          : "bg-white border-slate-200"
                      }`}
                    >
                      {o}
                    </button>
                  ))}
                </div>
                <div className="flex justify-between pt-2">
                  <button
                    type="button"
                    disabled={placeIdx === 0}
                    onClick={() => setPlaceIdx((i) => i - 1)}
                    className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold disabled:opacity-40"
                  >
                    السابق
                  </button>
                  {placeIdx + 1 < PLACEMENT_QUESTIONS.length ? (
                    <button
                      type="button"
                      disabled={!placeAnswers[PLACEMENT_QUESTIONS[placeIdx].id]}
                      onClick={() => setPlaceIdx((i) => i + 1)}
                      className="px-5 py-2 rounded-xl bg-[#0F294A] text-white text-xs font-semibold disabled:opacity-40"
                    >
                      التالي
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={!placeAnswers[PLACEMENT_QUESTIONS[placeIdx].id]}
                      onClick={handleFinishPlacement}
                      className="px-5 py-2 rounded-xl bg-emerald-700 text-white text-xs font-semibold disabled:opacity-40"
                    >
                      اعتماد المستوى
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================= WEEKLY SIMULATION MODAL ================= */}
      {showWeeklySim && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-2xl max-h-[90vh] rounded-2xl border border-slate-200 overflow-hidden flex flex-col">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <h3 className="text-base font-bold text-[#0F294A] flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-emerald-700" />
                المحاكاة الأسبوعية (اختبار بنمط الجامعة + مهمة كلام دقيقة)
              </h3>
              <button
                type="button"
                onClick={() => setShowWeeklySim(false)}
                className="p-1.5 rounded-lg hover:bg-slate-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-5">
              {simSubmitted ? (
                <div className="text-center space-y-4 py-4">
                  <div className="font-mono-num text-3xl font-extrabold text-[#0F294A]">
                    الاختبار: {simSubmitted.exam}% · الكلام: {simSubmitted.speak}%
                  </div>
                  <p className="text-sm text-slate-600">
                    تم حفظ نتيجة المحاكاة الأسبوعية في سجل تقدمك.
                  </p>
                  <button
                    type="button"
                    onClick={() => setShowWeeklySim(false)}
                    className="px-6 py-2.5 rounded-xl bg-emerald-700 text-white text-sm font-semibold"
                  >
                    إغلاق
                  </button>
                </div>
              ) : (
                <>
                  <div className="space-y-3">
                    <div className="text-xs font-bold text-[#0F294A]">
                      القسم الأول: أسئلة تحاكي ورقة الاختبار الجامعي (5 أسئلة)
                    </div>
                    {weeklyQuestions.map((q, idx) => (
                      <div
                        key={q.id}
                        className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2"
                      >
                        <div className="font-en text-sm font-semibold text-slate-900">
                          {idx + 1}. {q.promptEn}
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                          {q.options.map((o) => (
                            <button
                              key={o}
                              type="button"
                              onClick={() =>
                                setSimAnswers((prev) => ({ ...prev, [q.id]: o }))
                              }
                              className={`px-3 py-2 rounded-lg border text-xs font-en ${
                                simAnswers[q.id] === o
                                  ? "bg-blue-50 border-[#0F294A] text-[#0F294A] font-bold"
                                  : "bg-white border-slate-200"
                              }`}
                            >
                              {o}
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="space-y-2 pt-2 border-t border-slate-200">
                    <div className="text-xs font-bold text-[#0F294A]">
                      القسم الثاني: مهمة كلام دقيقة واحدة — صف روتينك الجامعي اليومي بالإنجليزية
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <input
                        type="text"
                        value={simSpeakingText}
                        onChange={(e) => setSimSpeakingText(e.target.value)}
                        placeholder="تحدث بالمايك أو اكتب جملتك الإنجليزية هنا فوراً..."
                        className="font-en flex-1 min-w-[200px] px-3 py-2 rounded-xl border border-slate-300 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (!isSpeechRecognitionSupported()) {
                            setSimMicErrorAr(mapSpeechErrorToArabic("unsupported"));
                            return;
                          }
                          setSimMicErrorAr(null);
                          setSimRecording(true);
                          const rec = createSpeechRecognizer(
                            user.accent,
                            (t) => setSimSpeakingText(t),
                            (msgAr) => {
                              setSimRecording(false);
                              setSimMicErrorAr(msgAr);
                            },
                            () => setSimRecording(false)
                          );
                          rec?.start();
                        }}
                        className={`px-4 py-2 rounded-xl text-white text-xs font-semibold flex items-center gap-1.5 ${
                          simRecording ? "bg-rose-600" : "bg-emerald-700"
                        }`}
                      >
                        <Mic className="w-4 h-4" />
                        {simRecording ? "جاري التسجيل..." : "تحدث لمدة دقيقة"}
                      </button>
                    </div>
                    {simMicErrorAr && (
                      <div className="p-2.5 rounded-xl border border-amber-200 bg-amber-50 text-[11px] text-amber-950 flex items-start gap-2">
                        <MicOff className="w-3.5 h-3.5 text-amber-700 shrink-0 mt-0.5" />
                        <span>{simMicErrorAr}</span>
                      </div>
                    )}
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={handleRunWeeklySim}
                      className="min-h-[44px] px-6 py-2.5 rounded-xl bg-[#0F294A] text-white text-sm font-semibold"
                    >
                      إنهاء واحتساب النتيجة
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
      {/* ================= CONTEXTUAL GRAMMAR MINI-LESSON MODAL ================= */}
      {activeGrammarRule && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5">
          <div className="bg-white w-full max-w-2xl max-h-[90vh] rounded-2xl border border-slate-200 overflow-hidden flex flex-col">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div>
                <div className="text-[11px] font-semibold text-slate-500">
                  {YEAR_LABELS[activeGrammarRule.year]} ·{" "}
                  <span className="font-en">{activeGrammarRule.cefr}</span> ·{" "}
                  {activeGrammarRule.linkedLessonTitleAr}
                </div>
                <h3 className="text-base font-bold text-[#0F294A]">
                  {activeGrammarRule.titleAr}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveGrammarRule(null)}
                className="p-2 rounded-xl hover:bg-slate-200"
                aria-label="إغلاق"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              <ContextualGrammarBlock
                grammar={{
                  titleAr: activeGrammarRule.titleAr,
                  formulaEn: activeGrammarRule.titleEn,
                  noticeSentenceEn: activeGrammarRule.noticeSentenceEn,
                  whatChangedAr: activeGrammarRule.whatChangedAr,
                  explanationAr: activeGrammarRule.explanationAr,
                  examples: activeGrammarRule.examples,
                  arabicContrastAlertAr: activeGrammarRule.arabicContrastAlertAr,
                  practiceQuestions: activeGrammarRule.practiceQuestions,
                  speakSentenceEn: activeGrammarRule.speakSentenceEn,
                }}
                accent={user.accent}
                ruleId={activeGrammarRule.id}
                onCompleteDrill={(ruleId, passed) => {
                  onCompleteGrammarDrill(ruleId, passed);
                }}
                onRecordLatestSpeech={(text, score, missedWords) =>
                  onSaveLastRecording({
                    text,
                    score,
                    missedWords,
                    accent: user.accent,
                    recordedAt: new Date().toISOString(),
                    sourceTitleAr: activeGrammarRule.titleAr,
                  })
                }
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
