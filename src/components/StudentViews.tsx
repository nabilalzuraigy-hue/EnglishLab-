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
  HelpCircle,
  Layers,
  Lock,
  LockOpen,
  LogOut,
  Mic,
  MicOff,
  Play,
  Search,
  ShieldAlert,
  Sparkles,
  Trash2,
  TrendingDown,
  TrendingUp,
  UserCheck,
  Volume2,
  Wifi,
  WifiOff,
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
  FontScaleMode,
  GrammarMasteryStatus,
  LastRecordingSnapshot,
  LessonPackage,
  SrsIntervalDays,
  UserAccount,
  WeeklyCanDoCheck,
  WeeklyGoalOption,
} from "../types/englishlab";
import { ArchiveTreeView } from "./ArchiveTreeView";
import { BidiText } from "./BidiText";
import {
  computeWordAccuracy,
  createSpeechRecognizer,
  isSpeechRecognitionSupported,
  mapSpeechErrorToArabic,
  speakEnglish,
  speechRateFromMode,
  SpeechSpeedMode,
} from "../services/speechService";
import {
  getGrammarMapWithStats,
  GrammarMapEntryWithStats,
  UnifiedDictionaryWord,
} from "../services/contextualLearningService";
import {
  buildAdaptiveDailyRecommendation,
  computeStudentSkillProfile,
  evaluateWritingWithCategories,
  formatSrsIntervalAr,
  scoreToLevelLabelAr,
  SEVEN_SKILL_META,
  WEEKLY_GOAL_OPTIONS,
} from "../services/learningEngineService";
import { UnifiedWordCard } from "./UnifiedWordCard";
import { ContextualGrammarBlock } from "./ContextualGrammarBlock";
import { PWAInstallButton } from "./PWAInstallButton";
import { isDemoLesson, isLessonVisibleToStudent } from "../services/storageService";

export type StudentTab = "home" | "curriculum" | "stories" | "errors" | "progress" | "account";

interface StudentViewsProps {
  tab: StudentTab;
  state: EnglishLabState;
  user: UserAccount;
  isOnline: boolean;
  unifiedDictionary: UnifiedDictionaryWord[];
  onChangeTab: (tab: StudentTab) => void;
  onOpenLesson: (lesson: LessonPackage, remediateIds?: string[]) => void;
  onDownloadBundle: (lessonId: string) => void;
  onRemoveBundle: (lessonId: string) => void;
  onUnlockStory: (storyId: string, costXp: number) => void;
  onFixErrorDrill: (errorId: string, isCorrect: boolean) => void;
  onRecallReviewError?: (errorId: string, isCorrect: boolean) => void;
  onRecallWordReview?: (wordKey: string, isCorrect: boolean) => void;
  onSaveWordToReview: (item: UnifiedDictionaryWord) => void;
  onSavePhraseToDictionary?: (
    phraseEn: string,
    phraseAr: string,
    sourceItem: UnifiedDictionaryWord
  ) => void;
  onUpdateWordStatus: (wordKey: string, status: DictionaryMasteryStatus) => void;
  onMarkWordSrs: (wordKey: string, days: SrsIntervalDays) => void;
  onRecordWordPronunciation: (
    wordKey: string,
    score: number,
    spokenText?: string,
    missedWords?: string[]
  ) => void;
  onCompleteGrammarDrill: (ruleId: string, passed: boolean) => void;
  onCompletePlacement: (
    newCefr: CefrLevel,
    score: number,
    domainScores?: {
      reading: number;
      listening: number;
      vocabulary: number;
      writing: number;
    },
    trainingTier?: "support" | "standard" | "challenge"
  ) => void;
  onUpdateWeeklyGoal?: (goalId: WeeklyGoalOption) => void;
  onSubmitWeeklySelfEval?: (
    goalId: WeeklyGoalOption,
    checks: WeeklyCanDoCheck[]
  ) => void;
  onSaveWeeklySim: (examScore: number, speakingScore: number, notesAr: string) => void;
  onUpdateStudentPrefs: (prefs: {
    year?: 1 | 2 | 3 | 4;
    semester?: 1 | 2;
    dailyGoalMinutes?: number;
    accent?: AccentType;
    dailyReminderTime?: string;
  }) => void;
  onUpdateSpeechSpeed: (speed: SpeechSpeedMode) => void;
  onUpdateFontScale: (scale: FontScaleMode) => void;
  onSaveLastRecording: (snapshot: LastRecordingSnapshot) => void;
  onOpenVoiceCheck: () => void;
  onOpenUserGuide?: () => void;
  onToggleDailyStep: (stepKey: string) => void;
  onLogout?: () => void;
}

const ERROR_CAT_LABELS: Record<ErrorBankItem["category"], string> = {
  grammar: "قواعد",
  vocabulary: "مفردات",
  pronunciation: "نطق",
  listening: "استماع",
};

const CEFR_ARABIC_LABELS: Record<CefrLevel, string> = {
  A1: "مبتدئ",
  A2: "مبتدئ متقدم",
  B1: "متوسط",
  B2: "فوق المتوسط",
  C1: "متقدم",
};

const PLACEMENT_LISTENING_ITEM = {
  id: "place-listen-1",
  audioEn: "Please review the syllabus carefully before submitting your weekly report.",
  promptAr: "استمع للجملة الصوتية ثم اختر المعنى الأدق:",
  options: [
    "مراجعة خطة المقرر قبل تسليم التقرير الأسبوعي",
    "تأجيل الاختبار النهائي إلى الشهر القادم",
    "حجز مقعد في المكتبة خلال الإجازة",
  ],
  correctAnswer: "مراجعة خطة المقرر قبل تسليم التقرير الأسبوعي",
};

export const StudentViews: React.FC<StudentViewsProps> = ({
  tab,
  state,
  user,
  isOnline,
  unifiedDictionary,
  onChangeTab,
  onOpenLesson,
  onDownloadBundle,
  onRemoveBundle,
  onUnlockStory,
  onFixErrorDrill,
  onRecallReviewError,
  onRecallWordReview,
  onSaveWordToReview,
  onSavePhraseToDictionary,
  onUpdateWordStatus,
  onMarkWordSrs,
  onRecordWordPronunciation,
  onCompleteGrammarDrill,
  onCompletePlacement,
  onUpdateWeeklyGoal,
  onSubmitWeeklySelfEval,
  onSaveWeeklySim,
  onUpdateStudentPrefs,
  onUpdateSpeechSpeed,
  onUpdateFontScale,
  onSaveLastRecording,
  onOpenVoiceCheck,
  onOpenUserGuide,
  onToggleDailyStep,
  onLogout,
}) => {
  // Interactive drills inside Error Bank (Active Recall First)
  const [activeDrillId, setActiveDrillId] = useState<string | null>(null);
  const [drillRecallInput, setDrillRecallInput] = useState("");
  const [drillShowChoices, setDrillShowChoices] = useState(false);
  const [drillSelected, setDrillSelected] = useState("");
  const [drillResult, setDrillResult] = useState<"correct" | "wrong" | null>(null);

  // Due Reviews Inline Active Recall on Today tab
  const [homeRecallOpen, setHomeRecallOpen] = useState(false);
  const [homeRecallInput, setHomeRecallInput] = useState("");
  const [homeRecallShowChoices, setHomeRecallShowChoices] = useState(false);
  const [homeRecallResult, setHomeRecallResult] = useState<{
    isCorrect: boolean;
    msgAr: string;
  } | null>(null);

  // Review Tab section switcher & filters
  const [reviewSection, setReviewSection] = useState<"srs" | "my_words" | "dictionary" | "grammar">("srs");
  const [myWordsSearch, setMyWordsSearch] = useState("");
  const [myWordsKindFilter, setMyWordsKindFilter] = useState<"all" | "word" | "phrase">("all");
  const [myWordsPracticeActive, setMyWordsPracticeActive] = useState(false);
  const [myWordsPracticeIdx, setMyWordsPracticeIdx] = useState(0);
  const [myWordsPracticeInput, setMyWordsPracticeInput] = useState("");
  const [myWordsPracticeShowChoices, setMyWordsPracticeShowChoices] = useState(false);
  const [myWordsPracticePicked, setMyWordsPracticePicked] = useState<string | null>(null);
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
  const [showSupportHelp, setShowSupportHelp] = useState(false);

  // Placement test modal (4 concise sections: Reading, Listening, Vocabulary, Short Writing)
  const [showPlacement, setShowPlacement] = useState<boolean>(
    () => !user.placementCompleted && Boolean(state.voiceCheck?.completed)
  );
  const [placeSection, setPlaceSection] = useState<"reading" | "listening" | "vocabulary" | "writing">("reading");
  const [placeAnswers, setPlaceAnswers] = useState<Record<string, string>>({});
  const [placeListenAnswer, setPlaceListenAnswer] = useState("");
  const [placeWritingText, setPlaceWritingText] = useState("");
  const [placeDone, setPlaceDone] = useState<{
    cefr: CefrLevel;
    score: number;
    tier: "support" | "standard" | "challenge";
    domains: { reading: number; listening: number; vocabulary: number; writing: number };
  } | null>(null);

  // Weekly Goal & Can-Do Self-Eval
  const [canDoRatings, setCanDoRatings] = useState<
    Record<string, "yes" | "partly" | "need_more">
  >({});
  const [weeklyEvalSavedMsg, setWeeklyEvalSavedMsg] = useState<string | null>(null);

  // Weekly simulation modal
  const [showWeeklySim, setShowWeeklySim] = useState(false);
  const [simAnswers, setSimAnswers] = useState<Record<string, string>>({});
  const [simSpeakingText, setSimSpeakingText] = useState("");
  const [simRecording, setSimRecording] = useState(false);
  const [simMicErrorAr, setSimMicErrorAr] = useState<string | null>(null);
  const [simSubmitted, setSimSubmitted] = useState<{ exam: number; speak: number } | null>(null);

  // Subject filter in Curriculum
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>("all");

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
          l.semester === user.semester &&
          isLessonVisibleToStudent(l)
      ),
    [state.lessons, user.year, user.semester]
  );

  const yearStories = useMemo(
    () =>
      state.lessons.filter(
        (l) =>
          l.kind === "story" &&
          l.year === user.year &&
          isLessonVisibleToStudent(l)
      ),
    [state.lessons, user.year]
  );

  // Split Student Stories into 2 distinct sections: قصص دكتوري & مكتبة EnglishLab
  const { doctorSectionStories, librarySectionStories } = useMemo(() => {
    const subMap = new Map(studentSubjects.map((s) => [s.id, s]));
    const docStories: Array<{ story: LessonPackage; sourceLabelAr: string }> = [];
    const libStories: Array<{ story: LessonPackage; sourceLabelAr: string }> = [];

    // 1. Custom stories created by doctors for student's subjects
    for (const st of yearStories) {
      if (!isDemoLesson(st)) {
        const sub = subMap.get(st.subjectId);
        if (!sub) continue;
        docStories.push({
          story: st,
          sourceLabelAr: `قصة من ${st.authorNameAr || sub.doctorNameAr} · ${sub.nameAr}`,
        });
      }
    }

    // 2. Built-in مكتبة EnglishLab stories assigned by doctor to student's subjects
    const assignedRefs = (state.doctorAssignedLibraryStories || []).filter((a) =>
      subMap.has(a.subjectId)
    );
    const assignedStoryIds = new Set<string>();
    for (const ref of assignedRefs) {
      const libStory = state.lessons.find(
        (l) => l.id === ref.storyId && l.kind === "story" && isLessonVisibleToStudent(l)
      );
      const sub = subMap.get(ref.subjectId);
      if (libStory && sub) {
        assignedStoryIds.add(libStory.id);
        docStories.push({
          story: libStory,
          sourceLabelAr: `مسندة من ${ref.doctorNameAr || sub.doctorNameAr} · ${sub.nameAr}`,
        });
      }
    }

    // 3. Built-in مكتبة EnglishLab stories for this student's year
    for (const st of yearStories) {
      if (isDemoLesson(st)) {
        libStories.push({
          story: st,
          sourceLabelAr: "مكتبة EnglishLab",
        });
      }
    }

    return { doctorSectionStories: docStories, librarySectionStories: libStories };
  }, [studentSubjects, yearStories, state.doctorAssignedLibraryStories, state.lessons]);

  const myCompletions = useMemo(
    () => state.completions.filter((c) => c.studentCode === user.code),
    [state.completions, user.code]
  );

  const myErrors = useMemo(
    () => state.errorBank.filter((e) => e.studentCode === user.code),
    [state.errorBank, user.code]
  );

  // Only active (unmastered, fixedCount < 5) errors remain visible in the active review bank
  const activeErrors = useMemo(() => {
    return [...myErrors]
      .filter((e) => !e.mastered && e.fixedCount < 5)
      .sort((a, b) => b.occurrences - a.occurrences)
      .slice(0, 6);
  }, [myErrors]);

  const dueErrors = useMemo(
    () => myErrors.filter((e) => !e.mastered && e.fixedCount < 5 && e.nextReviewAt <= todayStr),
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

  const savedPhrasesSet = useMemo(
    () =>
      new Set(
        savedUnifiedWords
          .filter((w) => w.entryKind === "phrase")
          .map((w) => w.word.trim().toLowerCase())
      ),
    [savedUnifiedWords]
  );

  const filteredMyWords = useMemo(() => {
    const q = myWordsSearch.trim().toLowerCase();
    return savedUnifiedWords.filter((item) => {
      if (myWordsKindFilter === "phrase" && item.entryKind !== "phrase") return false;
      if (myWordsKindFilter === "word" && item.entryKind === "phrase") return false;
      if (!q) return true;
      return `${item.word} ${item.arabicMeaning} ${item.primaryExample} ${item.readyPhraseEn || ""}`
        .toLowerCase()
        .includes(q);
    });
  }, [savedUnifiedWords, myWordsSearch, myWordsKindFilter]);

  const skillProfile = useMemo(
    () => computeStudentSkillProfile(state, user.code),
    [state, user.code]
  );

  const adaptiveRec = useMemo(
    () => buildAdaptiveDailyRecommendation(skillProfile),
    [skillProfile]
  );

  const currentWeeklyGoalId: WeeklyGoalOption =
    skillProfile.weeklyGoal?.goalId || "review_errors";
  const currentWeeklyGoalMeta =
    WEEKLY_GOAL_OPTIONS.find((g) => g.id === currentWeeklyGoalId) ||
    WEEKLY_GOAL_OPTIONS[0];

  const weeklyProgressCount = useMemo(() => {
    const weekStart = new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10);
    if (currentWeeklyGoalId === "review_errors") {
      return myErrors.filter((e) => e.fixedCount > 0 && e.lastSeenAt >= weekStart).length;
    }
    if (currentWeeklyGoalId === "master_words") {
      return savedUnifiedWords.filter((w) => w.reviewCount > 0).length;
    }
    if (currentWeeklyGoalId === "dialogue_fluency") {
      return myCompletions.filter(
        (c) => c.completedAt.slice(0, 10) >= weekStart && c.dialogueScore >= 75
      ).length;
    }
    return myCompletions.filter(
      (c) => c.completedAt.slice(0, 10) >= weekStart && (c.writingScore ?? c.summaryScore) >= 70
    ).length;
  }, [currentWeeklyGoalId, myErrors, savedUnifiedWords, myCompletions]);

  const downloadedBundles = useMemo(() => {
    return state.downloadedLessonIds
      .map((id) => state.lessons.find((l) => l.id === id))
      .filter((l): l is LessonPackage => Boolean(l));
  }, [state.downloadedLessonIds, state.lessons]);

  const totalDownloadedKb = useMemo(
    () => downloadedBundles.reduce((sum, l) => sum + (l.bundleSizeKb || 42), 0),
    [downloadedBundles]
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

  const placementReadingQs = useMemo(() => {
    const filtered = PLACEMENT_QUESTIONS.filter((q) => q.errorCategory === "grammar");
    return (filtered.length >= 2 ? filtered : PLACEMENT_QUESTIONS).slice(0, 2);
  }, []);
  const placementVocabQs = useMemo(() => {
    const filtered = PLACEMENT_QUESTIONS.filter((q) => q.errorCategory === "vocabulary");
    return (filtered.length >= 2 ? filtered : PLACEMENT_QUESTIONS.slice(2)).slice(0, 2);
  }, []);

  const handleFinishPlacement = () => {
    const readingOk = placementReadingQs.filter((q) => placeAnswers[q.id] === q.correctAnswer).length;
    const readingScore = Math.round((readingOk / Math.max(1, placementReadingQs.length)) * 100);

    const listeningScore =
      placeListenAnswer === PLACEMENT_LISTENING_ITEM.correctAnswer ? 100 : 45;

    const vocabOk = placementVocabQs.filter((q) => placeAnswers[q.id] === q.correctAnswer).length;
    const vocabScore = Math.round((vocabOk / Math.max(1, placementVocabQs.length)) * 100);

    const writeEval = evaluateWritingWithCategories(
      placeWritingText.trim() || "I study English daily.",
      {
        expectedEn: "I study English every day to improve my communication skills.",
        keywords: ["study", "English"],
        minWords: 4,
      }
    );
    const writingScore = placeWritingText.trim().length >= 8 ? writeEval.score : 40;

    const pct = Math.round((readingScore + listeningScore + vocabScore + writingScore) / 4);
    const cefr: CefrLevel = pct >= 85 ? "B2" : pct >= 65 ? "B1" : pct >= 45 ? "A2" : "A1";
    const tier: "support" | "standard" | "challenge" =
      pct >= 80 ? "challenge" : pct >= 55 ? "standard" : "support";
    const domains = {
      reading: readingScore,
      listening: listeningScore,
      vocabulary: vocabScore,
      writing: writingScore,
    };

    setPlaceDone({ cefr, score: pct, tier, domains });
    onCompletePlacement(cefr, pct, domains, tier);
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

  return (
    <div className="space-y-6">
      {/* ================= TAB 1: TODAY (اليوم — المراجعات المستحقة أولاً + الخطة المتكيفة) ================= */}
      {tab === "home" && (
        <div className="space-y-5">
          {/* 1. DUE REVIEWS FIRST (المراجعات المستحقة اليوم قبل الدروس الجديدة) */}
          {(dueErrors.length > 0 || dueDict.length > 0) && (
            <section className="rounded-2xl border-2 border-amber-300 bg-amber-50/70 p-4 sm:p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="space-y-0.5">
                  <div className="text-sm font-extrabold text-amber-950 flex items-center gap-2">
                    <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0" />
                    <span>المراجعات المستحقة اليوم — التذكّر من الذاكرة أولاً</span>
                  </div>
                  <p className="text-xs text-amber-900">
                    لديك الآن {dueErrors.length} أخطاء و {dueDict.length} مفردة/عبارة حان وقت تثبيتها قبل الدرس الجديد (1 ← 3 ← 7 ← 14 ← 30 يوماً).
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setHomeRecallOpen((v) => !v);
                      setHomeRecallInput("");
                      setHomeRecallShowChoices(false);
                      setHomeRecallResult(null);
                    }}
                    className="min-h-[38px] px-4 py-1.5 rounded-xl bg-amber-700 text-white text-xs font-bold hover:bg-amber-800"
                  >
                    {homeRecallOpen ? "إخفاء المراجعة السريعة" : "تذكّر وأجب الآن"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setReviewSection(dueErrors.length > 0 ? "srs" : "my_words");
                      onChangeTab("errors");
                    }}
                    className="min-h-[38px] px-3 py-1.5 rounded-xl border border-amber-400 bg-white text-xs font-bold text-amber-950 hover:bg-amber-50"
                  >
                    فتح المراجعة كاملة
                  </button>
                </div>
              </div>

              {homeRecallOpen && (() => {
                const targetErr = dueErrors[0];
                const targetWord = !targetErr ? dueDict[0] : undefined;
                if (!targetErr && !targetWord) return null;

                if (targetErr) {
                  const checkErrRecall = (ans: string) => {
                    const normalized = ans.trim().toLowerCase();
                    const expected = targetErr.drillQuestion.correctAnswer.trim().toLowerCase();
                    const ok =
                      normalized === expected ||
                      (normalized.length >= 3 && expected.includes(normalized));
                    if (onRecallReviewError) {
                      onRecallReviewError(targetErr.id, ok);
                    } else {
                      onFixErrorDrill(targetErr.id, ok);
                    }
                    setHomeRecallResult({
                      isCorrect: ok,
                      msgAr: ok
                        ? `ممتاز! انتقلت مراجعة هذا الخطأ للفاصل التالي (${formatSrsIntervalAr(targetErr.srsIntervalDays || 1)}).`
                        : `الإجابة الصحيحة: ${targetErr.drillQuestion.correctAnswer} — أعيدت المراجعة لغد (بعد يوم واحد) لتثبيتها دون حذف مبكر.`,
                    });
                  };

                  return (
                    <div className="p-4 rounded-xl border border-amber-200 bg-white space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                        <span className="font-bold text-[#0F294A]">
                          خطأ مستحق ({targetErr.fixedCount} من 5) · {formatSrsIntervalAr(targetErr.srsIntervalDays || 1)}
                        </span>
                        <span>{ERROR_CAT_LABELS[targetErr.category]}</span>
                      </div>
                      <div className="font-en text-sm font-bold text-slate-900" dir="ltr">
                        {targetErr.drillQuestion.promptEn}
                      </div>

                      {!homeRecallResult && (
                        <>
                          <div className="space-y-2">
                            <label className="block text-[11px] font-bold text-[#0F294A]">
                              حاول كتابة الإجابة من ذاكرتك أولاً قبل كشف الخيارات:
                            </label>
                            <div className="flex flex-wrap gap-2">
                              <input
                                type="text"
                                dir="ltr"
                                value={homeRecallInput}
                                onChange={(e) => setHomeRecallInput(e.target.value)}
                                placeholder="اكتب الإجابة بالإنجليزية..."
                                className="flex-1 min-w-[180px] px-3 py-2 rounded-xl border border-slate-300 text-xs font-en"
                              />
                              <button
                                type="button"
                                disabled={!homeRecallInput.trim()}
                                onClick={() => checkErrRecall(homeRecallInput)}
                                className="px-4 py-2 rounded-xl bg-emerald-700 text-white text-xs font-bold disabled:opacity-40"
                              >
                                تحقق من تذكّري
                              </button>
                              {!homeRecallShowChoices && (
                                <button
                                  type="button"
                                  onClick={() => setHomeRecallShowChoices(true)}
                                  className="px-3 py-2 rounded-xl border border-slate-300 bg-slate-50 text-xs font-semibold text-slate-700"
                                >
                                  أظهر الخيارات للمساعدة
                                </button>
                              )}
                            </div>
                          </div>

                          {homeRecallShowChoices && (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              {targetErr.drillQuestion.options.map((opt) => (
                                <button
                                  key={opt}
                                  type="button"
                                  onClick={() => checkErrRecall(opt)}
                                  className="p-2.5 rounded-xl border border-slate-200 bg-slate-50 hover:border-[#0F294A] text-xs font-en font-semibold text-left"
                                  dir="ltr"
                                >
                                  {opt}
                                </button>
                              ))}
                            </div>
                          )}
                        </>
                      )}

                      {homeRecallResult && (
                        <div className="space-y-2">
                          <div
                            className={`p-3 rounded-xl text-xs font-semibold ${
                              homeRecallResult.isCorrect
                                ? "bg-emerald-50 text-emerald-900 border border-emerald-200"
                                : "bg-rose-50 text-rose-900 border border-rose-200"
                            }`}
                          >
                            {homeRecallResult.msgAr}
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setHomeRecallInput("");
                              setHomeRecallShowChoices(false);
                              setHomeRecallResult(null);
                            }}
                            className="px-4 py-1.5 rounded-lg bg-[#0F294A] text-white text-xs font-bold"
                          >
                            العنصر التالي
                          </button>
                        </div>
                      )}
                    </div>
                  );
                }

                if (targetWord) {
                  const checkWordRecall = (ans: string) => {
                    const norm = ans.trim().toLowerCase();
                    const ok =
                      norm === targetWord.word.trim().toLowerCase() ||
                      targetWord.arabicMeaning.includes(ans.trim()) ||
                      (norm.length >= 3 && targetWord.word.toLowerCase().includes(norm));
                    if (onRecallWordReview) {
                      onRecallWordReview(targetWord.key, ok);
                    } else {
                      onMarkWordSrs(targetWord.key, ok ? 3 : 1);
                    }
                    setHomeRecallResult({
                      isCorrect: ok,
                      msgAr: ok
                        ? `أحسنت! "${targetWord.word}" — ${targetWord.arabicMeaning}. جُدولت للفاصل الأطول التالي.`
                        : `الكلمة هي "${targetWord.word}" (${targetWord.arabicMeaning}). أعيدت لجدول غد (بعد يوم واحد).`,
                    });
                  };

                  return (
                    <div className="p-4 rounded-xl border border-amber-200 bg-white space-y-3">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-[#0F294A]">
                          مراجعة مفردة مستحقة (تذكّر قبل الكشف)
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            speakEnglish(
                              targetWord.word,
                              user.accent,
                              speechRateFromMode(state.speechSpeed || "normal")
                            )
                          }
                          className="px-3 py-1 rounded-lg bg-[#0F294A] text-white text-xs font-semibold flex items-center gap-1"
                        >
                          <Volume2 className="w-3.5 h-3.5" /> اسمع
                        </button>
                      </div>
                      <div className="text-sm font-bold text-slate-900">
                        ما الكلمة أو العبارة الإنجليزية التي تعني:{" "}
                        <span className="text-emerald-800">«{targetWord.arabicMeaning}»</span>؟
                      </div>
                      {!homeRecallResult ? (
                        <div className="space-y-2">
                          <div className="flex flex-wrap gap-2">
                            <input
                              type="text"
                              dir="ltr"
                              value={homeRecallInput}
                              onChange={(e) => setHomeRecallInput(e.target.value)}
                              placeholder="اكتب الكلمة أو العبارة من ذاكرتك..."
                              className="flex-1 min-w-[180px] px-3 py-2 rounded-xl border border-slate-300 text-xs font-en"
                            />
                            <button
                              type="button"
                              disabled={!homeRecallInput.trim()}
                              onClick={() => checkWordRecall(homeRecallInput)}
                              className="px-4 py-2 rounded-xl bg-emerald-700 text-white text-xs font-bold disabled:opacity-40"
                            >
                              تحقق من تذكّري
                            </button>
                            <button
                              type="button"
                              onClick={() => setHomeRecallShowChoices(true)}
                              className="px-3 py-2 rounded-xl border border-slate-300 bg-slate-50 text-xs font-semibold text-slate-700"
                            >
                              إظهار المعنى والمثال
                            </button>
                          </div>
                          {homeRecallShowChoices && (
                            <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs space-y-1">
                              <div className="font-en font-bold text-[#0F294A]" dir="ltr">
                                {targetWord.word}
                              </div>
                              <div className="font-en text-slate-600" dir="ltr">
                                {targetWord.primaryExample}
                              </div>
                              <div className="flex gap-2 pt-1">
                                <button
                                  type="button"
                                  onClick={() => checkWordRecall(targetWord.word)}
                                  className="px-3 py-1 rounded-lg bg-emerald-700 text-white font-semibold"
                                >
                                  تذكّرتها
                                </button>
                                <button
                                  type="button"
                                  onClick={() => checkWordRecall("")}
                                  className="px-3 py-1 rounded-lg bg-amber-600 text-white font-semibold"
                                >
                                  لم أتذكرها (أعدها لغد)
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="space-y-2">
                          <div
                            className={`p-3 rounded-xl text-xs font-semibold ${
                              homeRecallResult.isCorrect
                                ? "bg-emerald-50 text-emerald-900 border border-emerald-200"
                                : "bg-rose-50 text-rose-900 border border-rose-200"
                            }`}
                          >
                            {homeRecallResult.msgAr}
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setHomeRecallInput("");
                              setHomeRecallShowChoices(false);
                              setHomeRecallResult(null);
                            }}
                            className="px-4 py-1.5 rounded-lg bg-[#0F294A] text-white text-xs font-bold"
                          >
                            العنصر التالي
                          </button>
                        </div>
                      )}
                    </div>
                  );
                }
                return null;
              })()}
            </section>
          )}

          {/* 2. ADAPTIVE DAILY RECOMMENDATION BANNER + OPTIONAL PLACEMENT TRIGGER */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-7 space-y-5">
            {!user.placementCompleted && (
              <div className="p-3.5 rounded-xl border border-blue-200 bg-blue-50/70 flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="text-xs font-extrabold text-[#0F294A]">
                    اختبار تحديد مستوى قصير (قراءة · استماع · مفردات · كتابة)
                  </div>
                  <p className="text-[11px] text-slate-600">
                    يضبط صعوبة التدريب والمراجعة فقط — ولا يؤثر على درجاتك الرسمية المعتمدة.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setPlaceDone(null);
                    setPlaceSection("reading");
                    setPlaceAnswers({});
                    setPlaceListenAnswer("");
                    setPlaceWritingText("");
                    setShowPlacement(true);
                  }}
                  className="px-4 py-2 rounded-xl bg-[#0F294A] text-white text-xs font-bold hover:bg-blue-950"
                >
                  ابدأ تحديد المستوى
                </button>
              </div>
            )}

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
                  اليوم — خطة {user.dailyGoalMinutes} دقائق
                </h1>

                <div className="p-3 rounded-xl border border-emerald-200 bg-emerald-50/60 space-y-1">
                  <div className="text-xs font-extrabold text-emerald-900">
                    {adaptiveRec.focusTitleAr}
                  </div>
                  <p className="text-xs text-slate-700 leading-relaxed">
                    {adaptiveRec.focusReasonAr}
                  </p>
                </div>

                <div className="pt-1 flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5">
                  <button
                    type="button"
                    onClick={handleStartTodayTask}
                    className="w-full sm:w-auto min-h-[48px] px-7 py-3 rounded-xl bg-emerald-700 text-white font-bold text-sm hover:bg-emerald-800 transition-colors flex items-center justify-center gap-2 shadow-md el-card-hover"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    ابدأ مهمة اليوم الآن
                  </button>
                  {onOpenUserGuide && (
                    <button
                      type="button"
                      onClick={onOpenUserGuide}
                      className="w-full sm:w-auto min-h-[48px] px-5 py-3 rounded-xl border border-[#0F294A]/20 bg-slate-50 text-[#0F294A] font-bold text-xs hover:bg-slate-100 transition-colors flex items-center justify-center gap-2 el-card-hover"
                    >
                      <BookOpen className="w-4 h-4 text-emerald-700 shrink-0" />
                      <span>دليل المستخدم</span>
                    </button>
                  )}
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
                      <div className="text-xs font-bold text-slate-900">1. مراجعة مستحقة أولاً (3 دقائق)</div>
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
        </div>
      )}

      {/* ================= TAB 2: MY SUBJECTS (المواد) ================= */}
      {tab === "curriculum" && (
        <div className="space-y-5">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-xl font-bold text-[#0F294A]">
                المواد — {YEAR_LABELS[user.year]} ({SEMESTER_LABELS[user.semester]})
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                المواد المسجلة لسنتك وفصلك الدراسي الحالي مع أساتذة المواد ووحدات التعلم.
              </p>
            </div>
          </div>

          {/* Compact Subject Cards */}
          <div className="space-y-3">
            {studentSubjects.map((sub) => {
              const subLessons = studentLessons.filter((l) => l.subjectId === sub.id);
              const isSelected = selectedSubjectId === sub.id;

              return (
                <div
                  key={sub.id}
                  className="rounded-2xl border border-slate-200 bg-white p-4 transition-all space-y-3"
                >
                  <button
                    type="button"
                    onClick={() => setSelectedSubjectId(isSelected ? "all" : sub.id)}
                    className="w-full flex items-center justify-between text-right gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-slate-100 text-[#0F294A] flex items-center justify-center font-bold text-sm shrink-0">
                        {sub.nameEn.slice(0, 2).toUpperCase()}
                      </div>
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="text-sm font-bold text-slate-900 leading-snug break-words">
                          <BidiText text={sub.nameAr} />
                        </div>
                        <div className="text-[11px] font-en text-slate-500 leading-snug" dir="ltr">
                          {sub.nameEn}
                        </div>
                        <div className="text-xs text-slate-500 pt-0.5">
                          أستاذ المادة: <strong className="text-slate-700">{sub.doctorNameAr}</strong>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`text-xs px-2.5 py-1 rounded-lg font-semibold ${
                          subLessons.length > 0
                            ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                            : "bg-slate-100 text-slate-500 font-bold"
                        }`}
                      >
                        {subLessons.length > 0
                          ? subLessons.length === 1
                            ? "درس واحد"
                            : `${subLessons.length} دروس`
                          : "قريباً"}
                      </span>
                    </div>
                  </button>

                  {/* Units when expanded */}
                  {isSelected && subLessons.length > 0 && (
                    <div className="pt-3 border-t border-slate-100 grid grid-cols-1 md:grid-cols-2 gap-3">
                      {subLessons.map((lesson) => {
                        const unlocked = isUnitUnlocked(lesson);
                        const downloaded = state.downloadedLessonIds.includes(lesson.id);
                        const comp = getLessonCompletion(lesson.id);

                        return (
                          <div
                            key={lesson.id}
                            className={`p-4 rounded-xl border space-y-2.5 ${
                              unlocked
                                ? "bg-slate-50 border-slate-200"
                                : "bg-slate-50/50 border-slate-200 opacity-80"
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <div className="text-xs font-bold text-slate-900">
                                  <BidiText text={lesson.titleAr} />
                                </div>
                                <div className="text-[11px] text-slate-500 font-en">
                                  {lesson.titleEn}
                                </div>
                              </div>
                              {unlocked ? (
                                <LockOpen className="w-4 h-4 text-emerald-700 shrink-0" />
                              ) : (
                                <Lock className="w-4 h-4 text-slate-400 shrink-0" />
                              )}
                            </div>

                            {comp && (
                              <div className="text-[11px] font-semibold text-slate-600 flex justify-between">
                                <span>النتيجة: {comp.overallScore}%</span>
                                <span className={comp.mastered ? "text-emerald-700" : "text-amber-700"}>
                                  {comp.mastered ? "متقن ≥80%" : "يحتاج مراجعة"}
                                </span>
                              </div>
                            )}

                            {unlocked && (
                              <div className="flex items-center gap-2 pt-1">
                                <button
                                  type="button"
                                  onClick={() => onOpenLesson(lesson)}
                                  className="flex-1 min-h-[38px] px-3 py-1.5 rounded-lg bg-[#0F294A] text-white text-xs font-semibold hover:bg-blue-950 flex items-center justify-center gap-1.5"
                                >
                                  <Play className="w-3.5 h-3.5" />
                                  {comp ? "مراجعة الدرس" : "ابدأ الوحدة"}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onDownloadBundle(lesson.id)}
                                  className={`px-3 py-1.5 min-h-[38px] rounded-lg border text-xs font-semibold flex items-center gap-1 ${
                                    downloaded
                                      ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                                  }`}
                                >
                                  <Download className="w-3.5 h-3.5" />
                                  {downloaded ? "محفوظ دون إنترنت" : "حفظ دون إنترنت"}
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {isSelected && subLessons.length === 0 && (
                    <div className="pt-2 text-xs text-slate-500 border-t border-slate-100">
                      قريباً — سيقوم أستاذ المادة برفع وحدات هذا المقرر قريباً.
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ================= TAB 3: STORIES SPLIT (قصص دكتوري vs مكتبة EnglishLab) ================= */}
      {tab === "stories" && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <h2 className="text-xl font-bold text-[#0F294A]">
              القصص — {YEAR_LABELS[user.year]} ({SEMESTER_LABELS[user.semester]})
            </h2>
            <p className="text-xs text-slate-600 mt-1">
              مقسمة إلى قسمين مستقلين: قصص دكتور المادة المخصصة لك، ومكتبة{" "}
              <span className="font-en font-bold" dir="ltr">EnglishLab</span> للتدريب والاستماع.
            </p>
          </div>

          {[
            {
              key: "doctor",
              title: "قصص دكتوري",
              subtitle: "القصص التي أعدّها أو أسندها لك دكتور مادتك",
              entries: doctorSectionStories,
              emptyMsg: "لم يضف أو يسند دكتور مادتك قصصاً خاصة بعد.",
            },
            {
              key: "library",
              title: "مكتبة EnglishLab",
              subtitle: "قصص تدريبية جاهزة ومصنفة حسب مستواك الدراسي",
              entries: librarySectionStories,
              emptyMsg: "لا توجد قصص مكتبة متاحة لهذه السنة حالياً.",
            },
          ].map((sec) => (
            <section key={sec.key} className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                <div>
                  <h3 className="text-base font-bold text-[#0F294A]">{sec.title} ({sec.entries.length})</h3>
                  <p className="text-[11px] text-slate-500">{sec.subtitle}</p>
                </div>
              </div>

              {sec.entries.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-xs text-slate-500">
                  {sec.emptyMsg}
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {sec.entries.map(({ story: st, sourceLabelAr }, idx) => {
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
                        key={`${sec.key}-${st.id}-${idx}`}
                        className="rounded-2xl border border-slate-200 bg-white p-5 flex flex-col justify-between gap-4"
                      >
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-semibold text-emerald-700">
                                {CEFR_ARABIC_LABELS[st.cefr]}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="tabular-nums">
                                {st.listeningTargetSeconds} ثانية
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className={st.storyGraded ? "text-[#0F294A] font-bold" : "text-slate-500"}>
                                {st.storyGraded ? "بدرجة معتمدة" : "تدريب بلا درجة"}
                              </span>
                              {isDemoLesson(st) && (
                                <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 text-[10px] font-bold">
                                  بيانات تجريبية
                                </span>
                              )}
                            </div>
                            {isUnlocked ? (
                              <LockOpen className="w-4 h-4 text-emerald-700 shrink-0" />
                            ) : (
                              <Lock className="w-4 h-4 text-slate-400 shrink-0" />
                            )}
                          </div>

                          <h4 className="text-base font-bold text-slate-900 leading-snug">
                            <BidiText text={st.titleAr} />
                          </h4>
                          <p className="font-en text-xs text-slate-500" dir="ltr">
                            {st.titleEn}
                          </p>
                          <div className="text-[11px] font-bold text-[#0F294A] bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5">
                            المصدر: {sourceLabelAr}
                          </div>

                          <div className="pt-2 border-t border-slate-100 space-y-1.5 text-xs">
                            <div className="text-slate-700">
                              <span className="font-bold text-[#0F294A]">القاعدة: </span>
                              <span className="font-en" dir="ltr">
                                {st.targetGrammarLabel || st.grammarRule.titleAr}
                              </span>
                            </div>
                            <div className="text-slate-600 leading-relaxed">
                              <span className="font-bold text-[#0F294A]">
                                الكلمات الجديدة ({Math.min(8, st.vocabulary.length)}):{" "}
                              </span>
                              <span className="font-en text-slate-800" dir="ltr">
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
                              title="حفظ للعمل دون إنترنت"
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
                              ? `فتح القصة الآن (${cost} نقطة)`
                              : `مقفلة · تحتاج ${cost} نقطة (لديك ${user.xp})`}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          ))}
        </div>
      )}

      {/* ================= TAB 4: REVIEW HUB (المراجعة) ================= */}
      {tab === "errors" && (
        <div className="space-y-5">
          {/* Sub-navigation for the 3 Review Sections */}
          <section className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-xl font-bold text-[#0F294A]">
                  المراجعة
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  أخطاؤك المتكررة مع التدريب، القاموس، وخريطة القواعد.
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

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <button
                type="button"
                onClick={() => setReviewSection("srs")}
                className={`min-h-[46px] px-3 py-2.5 rounded-xl border text-right transition-colors flex items-center justify-between gap-2 ${
                  reviewSection === "srs"
                    ? "bg-[#0F294A] border-[#0F294A] text-white"
                    : "bg-slate-50 border-slate-200 text-slate-700 hover:border-[#0F294A]"
                }`}
              >
                <span className="flex items-center gap-1.5 text-xs font-bold">
                  <ShieldAlert className="w-4 h-4 shrink-0" />
                  1. الأخطاء المتكررة
                </span>
                <span
                  className={`font-mono-num text-[11px] font-bold ${
                    reviewSection === "srs" ? "text-emerald-300" : "text-slate-500"
                  }`}
                >
                  {dueErrors.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setReviewSection("my_words")}
                className={`min-h-[46px] px-3 py-2.5 rounded-xl border text-right transition-colors flex items-center justify-between gap-2 ${
                  reviewSection === "my_words"
                    ? "bg-[#0F294A] border-[#0F294A] text-white"
                    : "bg-slate-50 border-slate-200 text-slate-700 hover:border-[#0F294A]"
                }`}
              >
                <span className="flex items-center gap-1.5 text-xs font-bold">
                  <BookMarked className="w-4 h-4 shrink-0" />
                  2. كلماتي
                </span>
                <span
                  className={`font-mono-num text-[11px] font-bold ${
                    reviewSection === "my_words" ? "text-emerald-300" : "text-slate-500"
                  }`}
                >
                  {savedUnifiedWords.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setReviewSection("dictionary")}
                className={`min-h-[46px] px-3 py-2.5 rounded-xl border text-right transition-colors flex items-center justify-between gap-2 ${
                  reviewSection === "dictionary"
                    ? "bg-[#0F294A] border-[#0F294A] text-white"
                    : "bg-slate-50 border-slate-200 text-slate-700 hover:border-[#0F294A]"
                }`}
              >
                <span className="flex items-center gap-1.5 text-xs font-bold">
                  <BookText className="w-4 h-4 shrink-0" />
                  3. القاموس
                </span>
                <span
                  className={`font-mono-num text-[11px] font-bold ${
                    reviewSection === "dictionary" ? "text-emerald-300" : "text-slate-500"
                  }`}
                >
                  {unifiedDictionary.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setReviewSection("grammar")}
                className={`min-h-[46px] px-3 py-2.5 rounded-xl border text-right transition-colors flex items-center justify-between gap-2 ${
                  reviewSection === "grammar"
                    ? "bg-[#0F294A] border-[#0F294A] text-white"
                    : "bg-slate-50 border-slate-200 text-slate-700 hover:border-[#0F294A]"
                }`}
              >
                <span className="flex items-center gap-1.5 text-xs font-bold">
                  <Layers className="w-4 h-4 shrink-0" />
                  4. خريطة القواعد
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

          {/* SECTION 1: SPACED ERROR MASTERY REVIEW (1 -> 3 -> 7 -> 14 -> 30 DAYS) */}
          {reviewSection === "srs" && (
            <div className="space-y-6">
              <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-lg font-bold text-[#0F294A]">
                      بنك أخطائي الشخصي — المراجعة المتباعدة (1 / 3 / 7 / 14 / 30 يوماً)
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      يختفي الخطأ فقط بعد إتقانه على فترات متباعدة (يوم ← 3 أيام ← أسبوع ← أسبوعين ← شهر). عند الخطأ يعود إلى غد دون حذف مبكر، مع التذكّر قبل كشف الخيارات.
                    </p>
                  </div>
                  <span className="font-mono-num text-xs font-bold text-emerald-700">
                    تم إتقان وإخفاء {myErrors.filter((e) => e.mastered || e.fixedCount >= 5).length} / {myErrors.length}
                  </span>
                </div>

                {activeErrors.length === 0 ? (
                  <div className="p-6 rounded-2xl border border-emerald-200 bg-emerald-50/60 text-center space-y-1.5">
                    <div className="text-sm font-bold text-emerald-900">
                      ممتاز! لا توجد أخطاء نشطة حالياً
                    </div>
                    <p className="text-xs text-slate-600">
                      أتممت إصلاح أخطائك المتكررة بنجاح، ويمكنك متابعة دروسك أو مراجعة قسم كلماتي.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {activeErrors.map((err, index) => {
                      const pct = Math.min(100, Math.round((err.fixedCount / 5) * 100));
                      const isDrilling = activeDrillId === err.id;
                      const currentDays = err.srsIntervalDays || 1;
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
                                <span className="text-amber-800 font-bold">
                                  الجدول الحالي: {formatSrsIntervalAr(currentDays)}
                                </span>
                              </div>
                              <h4 className="text-sm font-bold text-slate-900">{err.titleAr}</h4>
                              <p className="text-xs text-slate-600">{err.explanationAr}</p>
                            </div>

                            <div className="flex items-center gap-3 shrink-0">
                              <div className="w-32 space-y-1">
                                <div className="flex justify-between text-[11px] font-bold">
                                  <span className="text-slate-600">مراحل الثبات</span>
                                  <span className="font-mono-num text-[#0F294A]">
                                    {err.fixedCount} من 5
                                  </span>
                                </div>
                                <div className="h-2 rounded-full bg-slate-200 overflow-hidden">
                                  <div
                                    className="h-full bg-amber-500 transition-all"
                                    style={{ width: `${pct}%` }}
                                  />
                                </div>
                              </div>

                              <button
                                type="button"
                                onClick={() => {
                                  setActiveDrillId(isDrilling ? null : err.id);
                                  setDrillRecallInput("");
                                  setDrillShowChoices(false);
                                  setDrillSelected("");
                                  setDrillResult(null);
                                }}
                                className="min-h-[40px] px-4 py-2 rounded-xl bg-[#0F294A] text-white text-xs font-semibold hover:bg-blue-950"
                              >
                                {isDrilling ? "إغلاق التدريب" : "تذكّر وتدرّب"}
                              </button>
                            </div>
                          </div>

                          {isDrilling && (
                            <div className="p-4 rounded-xl bg-white border border-slate-200 space-y-3">
                              <div className="text-xs font-bold text-[#0F294A]">
                                التذكّر النشط أولاً — اكتب التصحيح من ذاكرتك قبل كشف الخيارات:
                              </div>
                              <div className="font-en text-sm font-semibold text-slate-900" dir="ltr">
                                {err.drillQuestion.promptEn}
                              </div>

                              {!drillResult && (
                                <div className="flex flex-wrap gap-2">
                                  <input
                                    type="text"
                                    dir="ltr"
                                    value={drillRecallInput}
                                    onChange={(e) => setDrillRecallInput(e.target.value)}
                                    placeholder="اكتب الكلمة أو العبارة الصحيحة..."
                                    className="flex-1 min-w-[180px] px-3 py-2 rounded-xl border border-slate-300 text-xs font-en"
                                  />
                                  <button
                                    type="button"
                                    disabled={!drillRecallInput.trim()}
                                    onClick={() => {
                                      const norm = drillRecallInput.trim().toLowerCase();
                                      const expected = err.drillQuestion.correctAnswer
                                        .trim()
                                        .toLowerCase();
                                      const ok =
                                        norm === expected ||
                                        (norm.length >= 3 && expected.includes(norm));
                                      setDrillResult(ok ? "correct" : "wrong");
                                      if (onRecallReviewError) {
                                        onRecallReviewError(err.id, ok);
                                      } else {
                                        onFixErrorDrill(err.id, ok);
                                      }
                                    }}
                                    className="px-4 py-2 rounded-xl bg-emerald-700 text-white text-xs font-semibold disabled:opacity-40"
                                  >
                                    تحقق من تذكّري
                                  </button>
                                  {!drillShowChoices && (
                                    <button
                                      type="button"
                                      onClick={() => setDrillShowChoices(true)}
                                      className="px-3 py-2 rounded-xl border border-slate-300 bg-slate-50 text-xs font-semibold text-slate-700"
                                    >
                                      كشف الخيارات
                                    </button>
                                  )}
                                </div>
                              )}

                              {(drillShowChoices || drillResult !== null) && (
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
                              )}

                              {!drillResult && drillShowChoices && (
                                <button
                                  type="button"
                                  disabled={!drillSelected}
                                  onClick={() => {
                                    const ok = drillSelected === err.drillQuestion.correctAnswer;
                                    setDrillResult(ok ? "correct" : "wrong");
                                    if (onRecallReviewError) {
                                      onRecallReviewError(err.id, ok);
                                    } else {
                                      onFixErrorDrill(err.id, ok);
                                    }
                                  }}
                                  className="px-4 py-2 rounded-xl bg-emerald-700 text-white text-xs font-semibold disabled:opacity-40"
                                >
                                  تحقق وثبّت الإصلاح
                                </button>
                              )}

                              {drillResult && (
                                <div
                                  className={`text-xs p-2.5 rounded-lg ${
                                    drillResult === "correct"
                                      ? "bg-emerald-50 text-emerald-800"
                                      : "bg-amber-50 text-amber-900"
                                  }`}
                                >
                                  {drillResult === "correct"
                                    ? err.fixedCount + 1 >= 5
                                      ? "ممتاز! أكملت فترات التثبيت الخمس بنجاح."
                                      : `ممتاز! تقدمت للمرحلة ${err.fixedCount + 1} من 5.`
                                    : `أعيدت للجدول الأول (بعد يوم واحد) لتثبيتها أكثر — الصواب: ${err.drillQuestion.correctAnswer}. ${err.drillQuestion.explanationAr}`}
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>
          )}

          {/* SECTION 2: MY WORDS & READY PHRASES (كلماتي ببطاقات وبحث وتدريب تذكّر أولاً) */}
          {reviewSection === "my_words" && (
            <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-lg font-bold text-[#0F294A] flex items-center gap-2">
                    <BookMarked className="w-5 h-5 text-emerald-700" />
                    كلماتي وعباراتي الجاهزة ({savedUnifiedWords.length})
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    كلماتك والعبارات الجاهزة الكاملة مع البحث السريع والنطق والتدريب من الذاكرة أولاً.
                  </p>
                </div>

                {savedUnifiedWords.length >= 2 && (
                  <button
                    type="button"
                    onClick={() => {
                      setMyWordsPracticeActive((v) => !v);
                      setMyWordsPracticeIdx(0);
                      setMyWordsPracticeInput("");
                      setMyWordsPracticeShowChoices(false);
                      setMyWordsPracticePicked(null);
                    }}
                    className="min-h-[40px] px-4 py-2 rounded-xl bg-emerald-700 text-white text-xs font-bold hover:bg-emerald-800 flex items-center gap-1.5"
                  >
                    <Sparkles className="w-4 h-4" />
                    {myWordsPracticeActive ? "إغلاق التدريب" : "تدريب تذكّر سريع"}
                  </button>
                )}
              </div>

              {/* Quick Practice Drill on Saved Words — Active Recall First */}
              {myWordsPracticeActive && savedUnifiedWords.length >= 2 && (() => {
                const current =
                  savedUnifiedWords[myWordsPracticeIdx % savedUnifiedWords.length];
                const distractors = unifiedDictionary
                  .filter((w) => w.key !== current.key && w.arabicMeaning !== current.arabicMeaning)
                  .slice(0, 3)
                  .map((w) => w.arabicMeaning);
                const choices = [current.arabicMeaning, ...distractors].sort((a, b) =>
                  a.localeCompare(b, "ar")
                );
                return (
                  <div className="p-4 sm:p-5 rounded-2xl border-2 border-emerald-200 bg-emerald-50/40 space-y-4">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-[#0F294A]">
                        تذكّر من الذاكرة ({(myWordsPracticeIdx % savedUnifiedWords.length) + 1} من {savedUnifiedWords.length})
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          speakEnglish(
                            current.word,
                            user.accent,
                            speechRateFromMode(state.speechSpeed || "normal")
                          )
                        }
                        className="px-3 py-1.5 rounded-lg bg-[#0F294A] text-white font-semibold flex items-center gap-1.5"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                        اسمع الكلمة
                      </button>
                    </div>

                    <div className="text-center py-2">
                      <div className="text-xs font-bold text-slate-600 mb-1">
                        اكتب الكلمة الإنجليزية المطابقة للمعنى من ذاكرتك قبل إظهار الكلمة أو الخيارات:
                      </div>
                      <div className="text-lg font-extrabold text-[#0F294A]">
                        «{current.arabicMeaning}»
                      </div>
                      {myWordsPracticeShowChoices || myWordsPracticePicked ? (
                        <div className="font-en text-sm font-bold text-emerald-800 mt-1" dir="ltr">
                          {current.word} {current.ipa ? `· ${current.ipa}` : ""}
                        </div>
                      ) : null}
                    </div>

                    {!myWordsPracticePicked && (
                      <div className="flex flex-wrap gap-2">
                        <input
                          type="text"
                          dir="ltr"
                          value={myWordsPracticeInput}
                          onChange={(e) => setMyWordsPracticeInput(e.target.value)}
                          placeholder="اكتب الكلمة الإنجليزية من ذاكرتك..."
                          className="flex-1 min-w-[180px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-en"
                        />
                        <button
                          type="button"
                          disabled={!myWordsPracticeInput.trim()}
                          onClick={() => {
                            const ok =
                              myWordsPracticeInput.trim().toLowerCase() ===
                              current.word.trim().toLowerCase();
                            setMyWordsPracticePicked(ok ? current.arabicMeaning : "__wrong_recall__");
                            if (onRecallWordReview) {
                              onRecallWordReview(current.key, ok);
                            } else {
                              onMarkWordSrs(current.key, ok ? 3 : 1);
                            }
                          }}
                          className="px-4 py-2 rounded-xl bg-emerald-700 text-white text-xs font-bold disabled:opacity-40"
                        >
                          تحقق من تذكّري
                        </button>
                        {!myWordsPracticeShowChoices && (
                          <button
                            type="button"
                            onClick={() => setMyWordsPracticeShowChoices(true)}
                            className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700"
                          >
                            أظهر الكلمة والخيارات
                          </button>
                        )}
                      </div>
                    )}

                    {(myWordsPracticeShowChoices || myWordsPracticePicked) && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {choices.map((ch) => {
                          const isPicked = myWordsPracticePicked === ch;
                          const isCorrect = ch === current.arabicMeaning;
                          return (
                            <button
                              key={ch}
                              type="button"
                              disabled={Boolean(myWordsPracticePicked)}
                              onClick={() => {
                                setMyWordsPracticePicked(ch);
                                if (onRecallWordReview) {
                                  onRecallWordReview(current.key, isCorrect);
                                } else {
                                  onMarkWordSrs(current.key, isCorrect ? 3 : 1);
                                }
                              }}
                              className={`p-3 rounded-xl border text-xs font-bold text-right ${
                                myWordsPracticePicked && isCorrect
                                  ? "bg-emerald-100 border-emerald-500 text-emerald-950"
                                  : myWordsPracticePicked && isPicked
                                  ? "bg-rose-50 border-rose-400 text-rose-900"
                                  : "bg-white border-slate-200 hover:border-[#0F294A]"
                              }`}
                            >
                              {ch}
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {myWordsPracticePicked && (
                      <div className="flex items-center justify-between pt-2">
                        <span className="text-xs font-bold text-slate-700">
                          {myWordsPracticePicked === current.arabicMeaning
                            ? "أحسنت! انتقلت للفاصل المتباعد التالي."
                            : `الصواب: ${current.word} (${current.arabicMeaning}) — أعيدت لجدول غد.`}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setMyWordsPracticeIdx((i) => i + 1);
                            setMyWordsPracticeInput("");
                            setMyWordsPracticeShowChoices(false);
                            setMyWordsPracticePicked(null);
                          }}
                          className="px-4 py-2 rounded-xl bg-[#0F294A] text-white text-xs font-bold"
                        >
                          التالي
                        </button>
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Filter Tabs + Search in My Words */}
              <div className="flex flex-wrap items-center gap-2">
                {(
                  [
                    { id: "all", label: `الكل (${savedUnifiedWords.length})` },
                    {
                      id: "word",
                      label: `الكلمات (${savedUnifiedWords.filter((w) => w.entryKind !== "phrase").length})`,
                    },
                    {
                      id: "phrase",
                      label: `العبارات الجاهزة (${savedUnifiedWords.filter((w) => w.entryKind === "phrase").length})`,
                    },
                  ] as const
                ).map((tabItem) => (
                  <button
                    key={tabItem.id}
                    type="button"
                    onClick={() => setMyWordsKindFilter(tabItem.id)}
                    className={`px-3 py-1.5 rounded-xl border text-xs font-bold transition-colors ${
                      myWordsKindFilter === tabItem.id
                        ? "bg-[#0F294A] border-[#0F294A] text-white"
                        : "bg-slate-50 border-slate-200 text-slate-700 hover:border-[#0F294A]"
                    }`}
                  >
                    {tabItem.label}
                  </button>
                ))}
              </div>

              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={myWordsSearch}
                  onChange={(e) => setMyWordsSearch(e.target.value)}
                  placeholder="ابحث داخل كلماتي وعباراتي بالعربية أو الإنجليزية..."
                  className="w-full pr-10 pl-3 py-2.5 rounded-xl border border-slate-300 bg-slate-50 text-xs text-slate-900 focus:outline-none focus:border-[#0F294A]"
                />
              </div>

              {filteredMyWords.length === 0 ? (
                <div className="p-6 rounded-2xl border border-dashed border-slate-300 text-center space-y-2">
                  <p className="text-sm font-semibold text-slate-700">
                    {savedUnifiedWords.length === 0
                      ? "لا توجد كلمات أو عبارات محفوظة في كلماتي بعد."
                      : "لا توجد عناصر تطابق بحثك."}
                  </p>
                  <p className="text-xs text-slate-500">
                    اضغط أي كلمة أو عبارة جاهزة داخل الدرس أو القصة ثم اختر «حفظ في كلماتي» لتظهر هنا.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {filteredMyWords.map((item) => (
                    <UnifiedWordCard
                      key={item.key}
                      item={item}
                      defaultAccent={user.accent}
                      onSaveToReview={onSaveWordToReview}
                      onSavePhrase={
                        onSavePhraseToDictionary
                          ? (phraseEn, phraseAr, src) =>
                              onSavePhraseToDictionary(phraseEn, phraseAr, src)
                          : undefined
                      }
                      phraseAlreadySaved={
                        item.readyPhraseEn
                          ? savedPhrasesSet.has(item.readyPhraseEn.trim().toLowerCase())
                          : false
                      }
                      onUpdateStatus={onUpdateWordStatus}
                      onMarkSrs={onMarkWordSrs}
                      onRecordPronunciation={onRecordWordPronunciation}
                    />
                  ))}
                </div>
              )}
            </section>
          )}

          {/* SECTION 2: COMPREHENSIVE OFFLINE DICTIONARY */}
          {reviewSection === "dictionary" && (
            <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-lg font-bold text-[#0F294A] flex items-center gap-2">
                    <BookText className="w-5 h-5 text-emerald-700" />
                    القاموس (من المواد والقصص والحوار)
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    يجمع تلقائياً كل كلمة وردت في المواد والقصص والحوار دون تكرار مع المعنى، النطق الإنجليزي، المثال الأصلي، والمتلازمات اللفظية.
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
                    placeholder="ابحث فوراً بالعربية أو الإنجليزية (مثال: market، جواز سفر)..."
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
                      المستوى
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
                      <option value="A1">مبتدئ</option>
                      <option value="A2">مبتدئ متقدم</option>
                      <option value="B1">متوسط</option>
                      <option value="B2">فوق المتوسط</option>
                      <option value="C1">متقدم</option>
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
                        onSavePhrase={
                          onSavePhraseToDictionary
                            ? (phraseEn, phraseAr, src) =>
                                onSavePhraseToDictionary(phraseEn, phraseAr, src)
                            : undefined
                        }
                        phraseAlreadySaved={
                          item.readyPhraseEn
                            ? savedPhrasesSet.has(item.readyPhraseEn.trim().toLowerCase())
                            : false
                        }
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
                    <option value="1">السنة الأولى</option>
                    <option value="2">السنة الثانية</option>
                    <option value="3">السنة الثالثة</option>
                    <option value="4">السنة الرابعة</option>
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
                                  <span className="font-bold text-slate-600">
                                    {CEFR_ARABIC_LABELS[rule.cefr]} · {rule.linkedLessonTitleAr}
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

      {/* ================= TAB 5: PROGRESS (تقدمي) ================= */}
      {tab === "progress" && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-bold text-[#0F294A]">تقدمي</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                مستواك ونقاطك والأيام المتتالية والأخطاء قيد الإصلاح والوحدات المحفوظة للعمل دون إنترنت.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setPlaceDone(null);
                  setPlaceSection("reading");
                  setPlaceAnswers({});
                  setPlaceListenAnswer("");
                  setPlaceWritingText("");
                  setShowPlacement(true);
                }}
                className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-[#0F294A] hover:bg-slate-50 flex items-center gap-1.5"
              >
                <GraduationCap className="w-4 h-4 text-emerald-700" />
                اختبار تحديد المستوى
              </button>
              <button
                type="button"
                onClick={() => {
                  setSimSubmitted(null);
                  setShowWeeklySim(true);
                }}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-[#0F294A] text-white text-xs font-bold hover:bg-blue-950 flex items-center gap-1.5"
              >
                <Clock className="w-4 h-4" />
                المحاكاة الأسبوعية
              </button>
            </div>
          </div>

          {/* Top 5 Metrics: المستوى والنقاط والأيام المتتالية والأخطاء قيد الإصلاح والوحدات المحفوظة للعمل دون إنترنت */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div className="p-4 rounded-2xl border border-slate-200 bg-white">
              <div className="text-[11px] text-slate-500 font-semibold">المستوى الحالي</div>
              <div className="text-sm font-bold text-[#0F294A] mt-1.5 truncate">
                {CEFR_ARABIC_LABELS[user.cefr]}
              </div>
            </div>
            <div className="p-4 rounded-2xl border border-slate-200 bg-white">
              <div className="text-[11px] text-slate-500 font-semibold">نقاطي</div>
              <div className="font-mono-num text-2xl font-extrabold text-emerald-700 mt-1">
                {user.xp}
              </div>
            </div>
            <div className="p-4 rounded-2xl border border-slate-200 bg-white">
              <div className="text-[11px] text-slate-500 font-semibold">أيام متتالية</div>
              <div className="font-mono-num text-2xl font-extrabold text-amber-600 mt-1">
                {user.streak}
              </div>
            </div>
            <div className="p-4 rounded-2xl border border-slate-200 bg-white">
              <div className="text-[11px] text-slate-500 font-semibold">أخطاء قيد الإصلاح</div>
              <div className="font-mono-num text-2xl font-extrabold text-rose-600 mt-1">
                {myErrors.filter((e) => !e.mastered).length}
              </div>
            </div>
            <div className="p-4 rounded-2xl border border-slate-200 bg-white col-span-2 sm:col-span-1">
              <div className="text-[11px] text-slate-500 font-semibold">الوحدات المحفوظة للعمل دون إنترنت</div>
              <div className="font-mono-num text-2xl font-extrabold text-blue-800 mt-1">
                {state.downloadedLessonIds.length}
              </div>
            </div>
          </div>

          {/* Visual Skill Map */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-lg font-bold text-[#0F294A] flex items-center gap-2">
                  <Compass className="w-5 h-5 text-emerald-700" />
                  خريطة المهارات — «أقدر»
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  تُنجز كل مهارة بإتمام الدرس أو الحوار المرتبط بها بتقدير ≥ 80%
                </p>
              </div>
              <div className="text-xs font-bold text-[#0F294A]">
                مستواك الحالي: <span>{CEFR_ARABIC_LABELS[user.cefr]}</span>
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
                      <span className="text-sm font-extrabold text-[#0F294A]">
                        {CEFR_ARABIC_LABELS[lvl]}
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

          {/* 7-Skill Personal Card & Weekly Goal + Self Evaluation (Zero classmate comparison) */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Personal 7-Skill Card */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold text-[#0F294A]">
                    بطاقة مهاراتي السبع (تتبّع شخصي دون مقارنة بالآخرين)
                  </h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    مستوى التدريب الحالي:{" "}
                    <strong className="text-[#0F294A]">
                      {skillProfile.trainingTier === "challenge"
                        ? "متقدم إضافي"
                        : skillProfile.trainingTier === "support"
                        ? "تمهيدي مساند"
                        : "قياسي متوازن"}
                    </strong>{" "}
                    (للتدريب فقط دون تأثير على الدرجة المعتمدة)
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {SEVEN_SKILL_META.map((sk) => {
                  const snap = skillProfile.skills[sk.key];
                  return (
                    <div
                      key={sk.key}
                      className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 space-y-1.5"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-[#0F294A]">{sk.labelAr}</span>
                        <span className="font-mono-num font-extrabold text-slate-900">
                          {snap.score}%
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-slate-200 overflow-hidden">
                        <div
                          className={`h-full ${
                            snap.score >= 80
                              ? "bg-emerald-600"
                              : snap.score >= 60
                              ? "bg-[#0F294A]"
                              : "bg-amber-500"
                          }`}
                          style={{ width: `${snap.score}%` }}
                        />
                      </div>
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-slate-600 font-semibold">
                          {scoreToLevelLabelAr(snap.score)}
                        </span>
                        <span
                          className={`font-bold flex items-center gap-0.5 ${
                            snap.trend === "up"
                              ? "text-emerald-700"
                              : snap.trend === "down"
                              ? "text-rose-700"
                              : "text-slate-500"
                          }`}
                        >
                          {snap.trend === "up" ? (
                            <>
                              <TrendingUp className="w-3 h-3" /> صعوداً
                            </>
                          ) : snap.trend === "down" ? (
                            <>
                              <TrendingDown className="w-3 h-3" /> تراجع
                            </>
                          ) : (
                            "→ ثابت"
                          )}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Badges & Last Recording */}
              <div className="pt-2 border-t border-slate-100 space-y-2.5">
                <div className="flex flex-wrap gap-2">
                  {user.badges.map((b) => (
                    <span
                      key={b}
                      className="px-3 py-1 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-[#0F294A] flex items-center gap-1"
                    >
                      <Flame className="w-3.5 h-3.5 text-amber-500" /> {b}
                    </span>
                  ))}
                </div>
                {state.lastRecording && (
                  <div className="p-3 rounded-xl border border-slate-200 bg-slate-50 space-y-1 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-[#0F294A]">آخر تسجيل نطقي محفوظ</span>
                      <span className="font-mono-num font-bold text-emerald-700">
                        {state.lastRecording.score}%
                      </span>
                    </div>
                    <p className="font-en text-slate-800">“{state.lastRecording.text}”</p>
                  </div>
                )}
              </div>
            </section>

            {/* Weekly Goal & End-of-Week Can-Do Self Evaluation */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold text-[#0F294A] flex items-center gap-2">
                    <Award className="w-5 h-5 text-emerald-700" />
                    هدفي الأسبوعي وتقييم «أقدر أن...»
                  </h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    اختر هدفك الشخصي لهذا الأسبوع وقيّم إنجازك في نهايته بكل صراحة.
                  </p>
                </div>
                <span className="font-mono-num text-xs font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-lg border border-emerald-200">
                  {Math.min(currentWeeklyGoalMeta.targetCount, weeklyProgressCount)} /{" "}
                  {currentWeeklyGoalMeta.targetCount}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {WEEKLY_GOAL_OPTIONS.map((opt) => {
                  const active = currentWeeklyGoalId === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onUpdateWeeklyGoal && onUpdateWeeklyGoal(opt.id)}
                      className={`p-3 rounded-xl border text-right space-y-0.5 transition-colors ${
                        active
                          ? "border-[#0F294A] bg-blue-50/70 text-[#0F294A]"
                          : "border-slate-200 bg-slate-50 text-slate-700 hover:border-[#0F294A]"
                      }`}
                    >
                      <div className="text-xs font-bold">{opt.labelAr}</div>
                      <div className="text-[11px] text-slate-500">{opt.descAr}</div>
                    </button>
                  );
                })}
              </div>

              <div className="pt-2 border-t border-slate-100 space-y-3">
                <div className="text-xs font-bold text-[#0F294A]">
                  تقييم نهاية الأسبوع (عبارات «أقدر أن...»):
                </div>
                {[
                  {
                    id: "cd-1",
                    statementAr: "أقدر أن أفهم الفكرة الرئيسية للدرس أو القصة دون ترجمة كل كلمة.",
                  },
                  {
                    id: "cd-2",
                    statementAr: "أقدر أن أكتب فقرة قصيرة واضحة وأصحّح أخطائي الأساسية بنفسي.",
                  },
                  {
                    id: "cd-3",
                    statementAr: "أقدر أن أردّ في حوار قصير أو أنقل المعنى بالعربية والإنجليزية.",
                  },
                ].map((item) => {
                  const val = canDoRatings[item.id];
                  return (
                    <div
                      key={item.id}
                      className="p-3 rounded-xl border border-slate-200 bg-slate-50/60 space-y-2"
                    >
                      <div className="text-xs font-semibold text-slate-800">{item.statementAr}</div>
                      <div className="flex flex-wrap gap-1.5">
                        {(
                          [
                            { k: "yes", label: "نعم أتقنتها" },
                            { k: "partly", label: "إلى حد ما" },
                            { k: "need_more", label: "أحتاج تدريباً أكثر" },
                          ] as const
                        ).map((r) => (
                          <button
                            key={r.k}
                            type="button"
                            onClick={() =>
                              setCanDoRatings((prev) => ({ ...prev, [item.id]: r.k }))
                            }
                            className={`px-3 py-1 rounded-lg border text-[11px] font-bold ${
                              val === r.k
                                ? r.k === "yes"
                                  ? "bg-emerald-700 border-emerald-700 text-white"
                                  : r.k === "partly"
                                  ? "bg-[#0F294A] border-[#0F294A] text-white"
                                  : "bg-amber-600 border-amber-600 text-white"
                                : "bg-white border-slate-200 text-slate-700"
                            }`}
                          >
                            {r.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    disabled={Object.keys(canDoRatings).length < 3}
                    onClick={() => {
                      if (onSubmitWeeklySelfEval) {
                        const checks: WeeklyCanDoCheck[] = [
                          {
                            id: "cd-1",
                            statementAr: "أقدر أن أفهم الفكرة الرئيسية للدرس أو القصة دون ترجمة كل كلمة.",
                            rating: canDoRatings["cd-1"] || "partly",
                          },
                          {
                            id: "cd-2",
                            statementAr: "أقدر أن أكتب فقرة قصيرة واضحة وأصحّح أخطائي الأساسية بنفسي.",
                            rating: canDoRatings["cd-2"] || "partly",
                          },
                          {
                            id: "cd-3",
                            statementAr: "أقدر أن أردّ في حوار قصير أو أنقل المعنى بالعربية والإنجليزية.",
                            rating: canDoRatings["cd-3"] || "partly",
                          },
                        ];
                        onSubmitWeeklySelfEval(currentWeeklyGoalId, checks);
                        setWeeklyEvalSavedMsg("تم حفظ تقييمك الشخصي الأسبوعي بنجاح.");
                      }
                    }}
                    className="px-4 py-2 rounded-xl bg-emerald-700 text-white text-xs font-bold disabled:opacity-40"
                  >
                    حفظ التقييم الأسبوعي
                  </button>
                  {weeklyEvalSavedMsg && (
                    <span className="text-xs font-bold text-emerald-700">
                      {weeklyEvalSavedMsg}
                    </span>
                  )}
                </div>
              </div>
            </section>
          </div>

          {/* Offline Saved Bundles List (قائمة المحفوظ دون إنترنت) */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-[#0F294A] flex items-center gap-2">
                  <Download className="w-5 h-5 text-emerald-700" />
                  قائمة المحفوظ دون إنترنت ({downloadedBundles.length})
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  تستطيع فتح أي درس أو قصة محفوظة في أي وقت دون اتصال وحذفها متى شئت.
                </p>
              </div>
              <span className="font-mono-num text-xs font-bold text-[#0F294A] bg-slate-100 px-3 py-1 rounded-lg">
                الحجم الإجمالي: {totalDownloadedKb} كيلوبايت
              </span>
            </div>

            {downloadedBundles.length === 0 ? (
              <div className="p-4 rounded-xl border border-dashed border-slate-300 text-xs text-slate-500 text-center">
                لم تحفظ أي درس أو قصة دون إنترنت بعد. افتح أي درس واضغط زر «حفظ دون إنترنت».
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {downloadedBundles.map((bundle) => (
                  <div
                    key={bundle.id}
                    className="p-3.5 rounded-xl border border-emerald-200 bg-emerald-50/40 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900 truncate">{bundle.titleAr}</div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {bundle.kind === "story" ? "قصة" : "درس مقرر"} · الحجم:{" "}
                        <span className="font-mono-num font-semibold">
                          {bundle.bundleSizeKb || 42} كيلوبايت
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onOpenLesson(bundle)}
                        className="px-3 py-1.5 rounded-lg bg-[#0F294A] text-white font-semibold"
                      >
                        فتح
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemoveBundle(bundle.id)}
                        className="p-1.5 rounded-lg border border-rose-200 bg-white text-rose-700 hover:bg-rose-50"
                        title="حذف من المحفوظ دون إنترنت"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Personal Monthly Archive Tree */}
          <ArchiveTreeView
            user={user}
            entries={state.archiveEntries}
            manualFolders={state.manualFolders}
            lockedSemesters={state.lockedSemesters}
          />
        </div>
      )}

      {/* ================= TAB 6: ACCOUNT (حسابي) ================= */}
      {tab === "account" && (
        <div className="space-y-5">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5">
            <div className="flex items-center gap-3 border-b border-slate-100 pb-4">
              <div className="w-12 h-12 rounded-2xl bg-[#0F294A] text-white flex items-center justify-center shrink-0">
                <UserCheck className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-xl font-bold text-[#0F294A]">حسابي</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  بياناتك وتفضيلات المذاكرة والصوت
                </p>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5 text-xs">
              <div className="text-base font-bold text-slate-900">{user.nameAr}</div>
              <div className="text-slate-600 font-semibold">
                {YEAR_LABELS[user.year]} · {SEMESTER_LABELS[user.semester]} ·{" "}
                <strong className="text-[#0F294A]">طالب</strong>
              </div>
            </div>

            <div className="p-4 rounded-xl border border-slate-200 bg-white flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-700">حالة الاتصال:</span>
              <span
                className={`flex items-center gap-1.5 font-bold ${
                  isOnline ? "text-emerald-700" : "text-amber-700"
                }`}
              >
                {isOnline ? <Wifi className="w-4 h-4" /> : <WifiOff className="w-4 h-4" />}
                {isOnline ? "متصل" : "غير متصل (محفوظ في جهازك)"}
              </span>
            </div>

            {/* Study, Font & Audio Preferences */}
            <div className="space-y-3 pt-2 border-t border-slate-100">
              <h3 className="text-sm font-bold text-[#0F294A]">تفضيلات المذاكرة والخط والصوت</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                    حجم الخط
                  </label>
                  <select
                    value={state.fontScale || "normal"}
                    onChange={(e) => onUpdateFontScale(e.target.value as FontScaleMode)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold"
                  >
                    <option value="normal">عادي</option>
                    <option value="large">كبير</option>
                    <option value="xlarge">كبير جداً</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                    سرعة الصوت
                  </label>
                  <select
                    value={state.speechSpeed || "normal"}
                    onChange={(e) =>
                      onUpdateSpeechSpeed(e.target.value as SpeechSpeedMode)
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold"
                  >
                    <option value="normal">عادي (سرعة طبيعية)</option>
                    <option value="slow">بطيء (للتعلم)</option>
                  </select>
                </div>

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
            </div>

            {/* Subtle Voice Note & Test Button */}
            <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-slate-600 flex items-center gap-2">
                <Volume2 className="w-4 h-4 text-[#0F294A] shrink-0" />
                <span>
                  الصوت الإنجليزي على الجهاز:{" "}
                  <strong className="text-slate-800">
                    {state.voiceCheck?.hasUS || state.voiceCheck?.hasUK
                      ? "متاح ويعمل دون إنترنت"
                      : "جاهز للتشغيل المباشر"}
                  </strong>
                </span>
              </div>
              <button
                type="button"
                onClick={onOpenVoiceCheck}
                className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-[#0F294A] hover:bg-slate-50 whitespace-nowrap"
              >
                تجربة الصوت
              </button>
            </div>

            {/* Install App Card */}
            <PWAInstallButton variant="card" />

            {/* User Guide & Help / Support Card */}
            {onOpenUserGuide && (
              <button
                type="button"
                onClick={onOpenUserGuide}
                className="w-full min-h-[46px] px-4 py-2.5 rounded-xl border border-emerald-300 bg-emerald-50 text-xs font-extrabold text-[#0F294A] hover:bg-emerald-100 flex items-center justify-center gap-2 el-card-hover"
              >
                <BookOpen className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>دليل المستخدم (شرح تفاعلي للخطوات)</span>
              </button>
            )}

            <div className="space-y-2">
              <button
                type="button"
                onClick={() => setShowSupportHelp((v) => !v)}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-300 bg-slate-50 text-xs font-bold text-[#0F294A] hover:bg-slate-100 flex items-center justify-center gap-2"
              >
                <HelpCircle className="w-4 h-4 text-emerald-700" />
                عندي مشكلة
              </button>
              {showSupportHelp && (
                <div className="p-4 rounded-xl border border-amber-200 bg-amber-50 text-xs font-bold text-amber-950 text-center el-tab-enter">
                  الطالب يراجع دكتور المادة، والدكتور يراجع رئيس القسم.
                </div>
              )}
            </div>

            {onLogout && (
              <button
                type="button"
                onClick={onLogout}
                className="w-full min-h-[48px] rounded-xl bg-rose-600 text-white text-xs font-bold hover:bg-rose-700 transition-colors flex items-center justify-center gap-2"
              >
                <LogOut className="w-4 h-4" />
                تسجيل الخروج / تبديل الكود
              </button>
            )}
          </div>
        </div>
      )}

      {/* ================= PLACEMENT TEST MODAL (4 SKILLS: READING, LISTENING, VOCAB, WRITING) ================= */}
      {showPlacement && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-[#0F294A] flex items-center gap-2">
                  <GraduationCap className="w-5 h-5 text-emerald-700" />
                  تحديد المستوى السريع (4 أقسام قصيرة)
                </h3>
                <p className="text-[11px] text-emerald-800 font-semibold mt-0.5">
                  يضبط صعوبة التدريب والمراجعة فقط — ولا يؤثر على درجاتك الرسمية المعتمدة.
                </p>
              </div>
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
                <div className="text-2xl font-extrabold text-emerald-700">
                  {CEFR_ARABIC_LABELS[placeDone.cefr]} ({placeDone.score}%)
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                  <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                    <div className="text-slate-500">القراءة</div>
                    <div className="font-mono-num font-bold text-[#0F294A]">{placeDone.domains.reading}%</div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                    <div className="text-slate-500">الاستماع</div>
                    <div className="font-mono-num font-bold text-[#0F294A]">{placeDone.domains.listening}%</div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                    <div className="text-slate-500">المفردات</div>
                    <div className="font-mono-num font-bold text-[#0F294A]">{placeDone.domains.vocabulary}%</div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                    <div className="text-slate-500">الكتابة</div>
                    <div className="font-mono-num font-bold text-[#0F294A]">{placeDone.domains.writing}%</div>
                  </div>
                </div>
                <p className="text-xs text-slate-700">
                  تم ضبط مستوى التدريب اليومي على مسار:{" "}
                  <strong>
                    {placeDone.tier === "challenge"
                      ? "متقدم إضافي"
                      : placeDone.tier === "support"
                      ? "تمهيدي مساند"
                      : "قياسي متوازن"}
                  </strong>{" "}
                  دون المساس بالدرجات المعتمدة.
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
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-[11px] font-bold">
                  {(
                    [
                      { id: "reading", label: "1. القراءة" },
                      { id: "listening", label: "2. الاستماع" },
                      { id: "vocabulary", label: "3. المفردات" },
                      { id: "writing", label: "4. الكتابة" },
                    ] as const
                  ).map((sec) => (
                    <div
                      key={sec.id}
                      className={`p-2 rounded-lg text-center border ${
                        placeSection === sec.id
                          ? "bg-[#0F294A] border-[#0F294A] text-white"
                          : "bg-slate-50 border-slate-200 text-slate-500"
                      }`}
                    >
                      {sec.label}
                    </div>
                  ))}
                </div>

                {placeSection === "reading" && (
                  <div className="space-y-3">
                    {placementReadingQs.map((q, idx) => (
                      <div key={q.id} className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2">
                        <div className="text-xs font-semibold text-slate-600">{idx + 1}. {q.promptAr}</div>
                        <div className="font-en text-sm font-bold text-[#0F294A]" dir="ltr">{q.promptEn}</div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                          {q.options.map((o) => (
                            <button
                              key={o}
                              type="button"
                              onClick={() => setPlaceAnswers((p) => ({ ...p, [q.id]: o }))}
                              className={`p-2.5 rounded-xl border text-xs font-en font-semibold ${
                                placeAnswers[q.id] === o
                                  ? "bg-blue-50 border-[#0F294A] text-[#0F294A]"
                                  : "bg-white border-slate-200"
                              }`}
                            >
                              {o}
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                    <div className="flex justify-end">
                      <button
                        type="button"
                        disabled={placementReadingQs.some((q) => !placeAnswers[q.id])}
                        onClick={() => setPlaceSection("listening")}
                        className="px-5 py-2 rounded-xl bg-[#0F294A] text-white text-xs font-bold disabled:opacity-40"
                      >
                        التالي: الاستماع
                      </button>
                    </div>
                  </div>
                )}

                {placeSection === "listening" && (
                  <div className="space-y-3">
                    <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#0F294A]">
                          {PLACEMENT_LISTENING_ITEM.promptAr}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            speakEnglish(
                              PLACEMENT_LISTENING_ITEM.audioEn,
                              user.accent,
                              speechRateFromMode(state.speechSpeed || "normal")
                            )
                          }
                          className="px-3.5 py-2 rounded-xl bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5"
                        >
                          <Volume2 className="w-4 h-4" /> تشغيل الجملة
                        </button>
                      </div>
                      <div className="space-y-1.5">
                        {PLACEMENT_LISTENING_ITEM.options.map((opt) => (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => setPlaceListenAnswer(opt)}
                            className={`w-full p-3 rounded-xl border text-xs font-bold text-right ${
                              placeListenAnswer === opt
                                ? "bg-blue-50 border-[#0F294A] text-[#0F294A]"
                                : "bg-white border-slate-200"
                            }`}
                          >
                            {opt}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="flex justify-between">
                      <button
                        type="button"
                        onClick={() => setPlaceSection("reading")}
                        className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold"
                      >
                        السابق
                      </button>
                      <button
                        type="button"
                        disabled={!placeListenAnswer}
                        onClick={() => setPlaceSection("vocabulary")}
                        className="px-5 py-2 rounded-xl bg-[#0F294A] text-white text-xs font-bold disabled:opacity-40"
                      >
                        التالي: المفردات
                      </button>
                    </div>
                  </div>
                )}

                {placeSection === "vocabulary" && (
                  <div className="space-y-3">
                    {placementVocabQs.map((q, idx) => (
                      <div key={q.id} className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2">
                        <div className="text-xs font-semibold text-slate-600">{idx + 1}. {q.promptAr}</div>
                        <div className="font-en text-sm font-bold text-[#0F294A]" dir="ltr">{q.promptEn}</div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                          {q.options.map((o) => (
                            <button
                              key={o}
                              type="button"
                              onClick={() => setPlaceAnswers((p) => ({ ...p, [q.id]: o }))}
                              className={`p-2.5 rounded-xl border text-xs font-en font-semibold ${
                                placeAnswers[q.id] === o
                                  ? "bg-blue-50 border-[#0F294A] text-[#0F294A]"
                                  : "bg-white border-slate-200"
                              }`}
                            >
                              {o}
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                    <div className="flex justify-between">
                      <button
                        type="button"
                        onClick={() => setPlaceSection("listening")}
                        className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold"
                      >
                        السابق
                      </button>
                      <button
                        type="button"
                        disabled={placementVocabQs.some((q) => !placeAnswers[q.id])}
                        onClick={() => setPlaceSection("writing")}
                        className="px-5 py-2 rounded-xl bg-[#0F294A] text-white text-xs font-bold disabled:opacity-40"
                      >
                        التالي: الكتابة القصيرة
                      </button>
                    </div>
                  </div>
                )}

                {placeSection === "writing" && (
                  <div className="space-y-3">
                    <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-2">
                      <div className="text-xs font-bold text-[#0F294A]">
                        اكتب جملة واحدة قصيرة بالإنجليزية تصف فيها هدفك الدراسي باستخدام كلمة{" "}
                        <span className="font-en underline">study</span> أو{" "}
                        <span className="font-en underline">English</span>:
                      </div>
                      <textarea
                        rows={3}
                        dir="ltr"
                        value={placeWritingText}
                        onChange={(e) => setPlaceWritingText(e.target.value)}
                        placeholder="Example: I study English every day to speak confidently."
                        className="w-full p-3 rounded-xl border border-slate-300 bg-white text-xs font-en"
                      />
                    </div>
                    <div className="flex justify-between">
                      <button
                        type="button"
                        onClick={() => setPlaceSection("vocabulary")}
                        className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold"
                      >
                        السابق
                      </button>
                      <button
                        type="button"
                        disabled={placeWritingText.trim().length < 6}
                        onClick={handleFinishPlacement}
                        className="px-5 py-2 rounded-xl bg-emerald-700 text-white text-xs font-bold disabled:opacity-40"
                      >
                        اعتماد مستوى التدريب
                      </button>
                    </div>
                  </div>
                )}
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
                  <span>{CEFR_ARABIC_LABELS[activeGrammarRule.cefr]}</span> ·{" "}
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
