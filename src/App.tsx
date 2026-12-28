import { useEffect, useMemo, useState } from "react";
import {
  Archive,
  ArrowLeft,
  BarChart3,
  BookOpen,
  Compass,
  Headphones,
  Home,
  Layers,
  Settings,
  ShieldAlert,
  Sparkles,
  UserCheck,
  WifiOff,
  X,
} from "lucide-react";
import { getCurrentMonthMeta, SEMESTER_LABELS, YEAR_LABELS } from "./data/seedData";
import {
  AccentType,
  ArchiveEntry,
  CefrLevel,
  DictionaryEntry,
  DictionaryMasteryStatus,
  EnglishLabState,
  ErrorBankItem,
  FontScaleMode,
  LastRecordingSnapshot,
  LessonCompletionRecord,
  LessonPackage,
  ManualArchiveFolder,
  SrsIntervalDays,
  Subject,
  UserAccount,
  VocabItem,
  VoiceCheckState,
  WeeklyCanDoCheck,
  WeeklyGoalOption,
} from "./types/englishlab";
import {
  addDaysISO,
  buildAutoArchiveForCompletion,
  loadState,
  saveState,
  upsertErrorBankItems,
} from "./services/storageService";
import {
  buildComprehensiveDictionary,
  getWordCollocation,
  UnifiedDictionaryWord,
} from "./services/contextualLearningService";
import {
  advanceSrsSchedule,
  computeStudentSkillProfile,
  formatSrsIntervalAr,
  SRS_SCHEDULE_DAYS,
  updateProfileWithSignals,
  WEEKLY_GOAL_OPTIONS,
} from "./services/learningEngineService";
import { inspectDeviceVoices, SpeechSpeedMode } from "./services/speechService";
import {
  FirebaseRuntimeStatus,
  getFirebaseRuntimeStatus,
  subscribeToFirebaseAuth,
  syncArchiveEntryToFirestore,
  syncErrorBankItemToFirestore,
  syncProgressToFirestore,
  testFirestoreConnection,
  uploadCourseSourceToStorage,
} from "./services/firebaseService";
import { StudentTab, StudentViews } from "./components/StudentViews";
import { StaffTab, StaffViews } from "./components/StaffViews";
import { LessonPlayerModal } from "./components/LessonPlayerModal";
import { VoiceCheckModal } from "./components/VoiceCheckModal";
import { PWAInstallButton } from "./components/PWAInstallButton";
import { GuideSectionId, UserGuideModal } from "./components/UserGuideModal";

function isHeadAccount(acc?: UserAccount): boolean {
  if (!acc) return false;
  return (
    acc.code === "HEAD-001" ||
    acc.isHeadOfDept === true ||
    acc.badges?.includes("رئيس القسم") === true
  );
}

export default function App() {
  const [state, setState] = useState<EnglishLabState>(() => loadState());
  const [studentTab, setStudentTab] = useState<StudentTab>("home");
  const [staffTab, setStaffTab] = useState<StaffTab>(() => {
    const initial = loadState();
    const acc =
      initial.accounts.find((a) => a.code === initial.currentUserCode) ||
      initial.accounts[0];
    return isHeadAccount(acc)
      ? "manage"
      : acc?.role === "admin"
      ? "analytics"
      : "my_subject";
  });
  const [activeLesson, setActiveLesson] = useState<{
    lesson: LessonPackage;
    remediateIds?: string[];
  } | null>(null);
  const [showVoiceCheck, setShowVoiceCheck] = useState<boolean>(() => {
    const initial = loadState();
    const acc =
      initial.accounts.find((a) => a.code === initial.currentUserCode) ||
      initial.accounts[0];
    return acc.role === "student" && !initial.voiceCheck?.completed;
  });
  const [codeInput, setCodeInput] = useState("");
  const [codeError, setCodeError] = useState("");
  const [browserOnline, setBrowserOnline] = useState<boolean>(
    typeof navigator !== "undefined" ? navigator.onLine : true
  );
  const [serverHealth, setServerHealth] = useState<{
    geminiConfigured: boolean;
    model: string;
  } | null>(null);
  const [firebaseStatus, setFirebaseStatus] = useState<FirebaseRuntimeStatus>(() =>
    getFirebaseRuntimeStatus()
  );
  const [showUserGuide, setShowUserGuide] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const isOnline = browserOnline && state.isOnlineSimulated;

  useEffect(() => {
    saveState(state);
  }, [state]);

  useEffect(() => {
    const scale = state.fontScale || "normal";
    document.documentElement.style.fontSize =
      scale === "xlarge" ? "19px" : scale === "large" ? "17.5px" : "16px";
  }, [state.fontScale]);

  useEffect(() => {
    void testFirestoreConnection().then(setFirebaseStatus);
    const unsub = subscribeToFirebaseAuth(() => {
      setFirebaseStatus(getFirebaseRuntimeStatus());
    });
    return unsub;
  }, []);

  useEffect(() => {
    const onUp = () => setBrowserOnline(true);
    const onDown = () => setBrowserOnline(false);
    window.addEventListener("online", onUp);
    window.addEventListener("offline", onDown);
    return () => {
      window.removeEventListener("online", onUp);
      window.removeEventListener("offline", onDown);
    };
  }, []);

  useEffect(() => {
    if (!isOnline) return;
    fetch("/api/health")
      .then((r) => r.json())
      .then((d) => setServerHealth(d))
      .catch(() => setServerHealth(null));
  }, [isOnline]);

  // Auto-flush offline sync queue when returning online
  const flushOfflineSyncQueue = () => {
    setState((prev) => ({
      ...prev,
      syncQueue: [],
      completions: prev.completions.map((c) => ({ ...c, synced: true })),
      archiveEntries: prev.archiveEntries.map((a) => ({ ...a, synced: true })),
    }));
    showToast(
      firebaseStatus.configured
        ? "تمت مزامنة السجلات والأرشيف بنجاح."
        : "تمت مزامنة السجلات والأرشيف المحلي بنجاح."
    );
  };

  useEffect(() => {
    if (isOnline && state.syncQueue.length > 0) {
      const timer = setTimeout(() => {
        flushOfflineSyncQueue();
      }, 900);
      return () => clearTimeout(timer);
    }
  }, [isOnline, state.syncQueue.length]);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg((cur) => (cur === msg ? null : cur)), 3500);
  };

  const isLoggedIn = Boolean(
    state.currentUserCode &&
    state.accounts.some((a) => a.code.toUpperCase() === state.currentUserCode.toUpperCase())
  );

  const currentUser: UserAccount = useMemo(() => {
    return (
      state.accounts.find((a) => a.code.toUpperCase() === state.currentUserCode?.toUpperCase()) ||
      state.accounts[0]
    );
  }, [state.accounts, state.currentUserCode]);

  const handleLogout = () => {
    setState((prev) => ({ ...prev, currentUserCode: "" }));
    setCodeInput("");
    showToast("تم تسجيل الخروج بنجاح.");
  };

  const geminiRemaining = Math.max(
    0,
    state.geminiQuota.dailyLimit - state.geminiQuota.usedToday
  );

  const switchRoleCode = (code: string) => {
    const normalized = code.trim().toUpperCase();
    const found = state.accounts.find((a) => a.code.toUpperCase() === normalized);
    if (!found || found.isActive === false) {
      setCodeError("الكود غير صحيح أو موقوف. استلم كودك من رئيس القسم.");
      return;
    }
    setCodeError("");
    setState((prev) => ({ ...prev, currentUserCode: found.code }));
    if (found.role === "student") {
      setStudentTab("home");
      if (!state.voiceCheck?.completed) {
        setShowVoiceCheck(true);
      }
    } else if (isHeadAccount(found)) {
      setStaffTab("manage");
    } else if (found.role === "admin") {
      setStaffTab("analytics");
    } else {
      setStaffTab("my_subject");
    }
    showToast(`تم تسجيل الدخول بحساب: ${found.nameAr}`);
  };

  const handleConsumeGeminiQuota = (
    cacheKey?: string,
    cacheValue?: unknown,
    fromCache?: boolean
  ) => {
    setState((prev) => {
      const nextCache =
        cacheKey && cacheValue !== undefined
          ? { ...prev.geminiCache, [cacheKey]: cacheValue }
          : prev.geminiCache;
      return {
        ...prev,
        geminiCache: nextCache,
        geminiQuota: {
          ...prev.geminiQuota,
          usedToday: fromCache
            ? prev.geminiQuota.usedToday
            : Math.min(prev.geminiQuota.dailyLimit, prev.geminiQuota.usedToday + 1),
          cacheHits: fromCache ? prev.geminiQuota.cacheHits + 1 : prev.geminiQuota.cacheHits,
        },
      };
    });
  };

  const unifiedDictionary = useMemo(
    () => buildComprehensiveDictionary(state, currentUser.code),
    [state, currentUser.code]
  );

  const upsertDictionaryFromUnified = (
    wordKey: string,
    updater: (existing: DictionaryEntry | undefined, blueprint?: UnifiedDictionaryWord) => DictionaryEntry
  ) => {
    const normalized = wordKey.trim().toLowerCase();
    const blueprint = unifiedDictionary.find((u) => u.key === normalized);
    setState((prev) => {
      const idx = prev.dictionary.findIndex(
        (d) => d.word.trim().toLowerCase() === normalized
      );
      const existing = idx >= 0 ? prev.dictionary[idx] : undefined;
      if (!existing && !blueprint) return prev;
      const updated = updater(existing, blueprint);
      if (idx >= 0) {
        const nextDict = [...prev.dictionary];
        nextDict[idx] = updated;
        return { ...prev, dictionary: nextDict };
      }
      return { ...prev, dictionary: [updated, ...prev.dictionary] };
    });
  };

  const handleAddToDictionary = (
    vocab: VocabItem,
    lesson: LessonPackage,
    silent = false
  ) => {
    const normalized = vocab.word.trim().toLowerCase();
    const subj = state.subjects.find((s) => s.id === lesson.subjectId);
    const sourceRef = {
      lessonId: lesson.id,
      lessonTitleAr: lesson.titleAr,
      subjectNameAr:
        subj?.nameAr || lesson.storySectionAr || "مقرر جامعي",
      year: lesson.year,
      cefr: lesson.cefr,
      kind: lesson.kind,
      example: vocab.example,
    };
    const coll =
      vocab.collocationEn && vocab.collocationAr
        ? { en: vocab.collocationEn, ar: vocab.collocationAr }
        : getWordCollocation(vocab.word, vocab.partOfSpeech);

    let alreadySaved = false;
    setState((prev) => {
      const idx = prev.dictionary.findIndex(
        (d) => d.word.trim().toLowerCase() === normalized
      );
      if (idx >= 0) {
        alreadySaved = prev.dictionary[idx].savedByStudent !== false;
        const existing = prev.dictionary[idx];
        const prevSources = existing.sources || [];
        const hasSource = prevSources.some((s) => s.lessonId === lesson.id);
        const nextDict = [...prev.dictionary];
        nextDict[idx] = {
          ...existing,
          savedByStudent: true,
          partOfSpeech: existing.partOfSpeech || vocab.partOfSpeech,
          collocationEn: existing.collocationEn || coll.en,
          collocationAr: existing.collocationAr || coll.ar,
          sources: hasSource ? prevSources : [...prevSources, sourceRef],
        };
        return { ...prev, dictionary: nextDict };
      }
      return {
        ...prev,
        dictionary: [
          {
            id: `dict-${Date.now().toString(36)}`,
            word: vocab.word,
            ipa: vocab.ipa,
            partOfSpeech: vocab.partOfSpeech,
            arabicMeaning: vocab.arabicMeaning,
            example: vocab.example,
            collocationEn: coll.en,
            collocationAr: coll.ar,
            year: lesson.year,
            cefr: lesson.cefr,
            sourceLessonTitle: lesson.titleAr,
            sources: [sourceRef],
            masteryStatus: "learning",
            savedByStudent: true,
            srsIntervalDays: 1,
            nextReviewDate: addDaysISO(1),
            reviewCount: 0,
          },
          ...prev.dictionary,
        ],
      };
    });
    if (!silent) {
      showToast(
        alreadySaved
          ? `"${vocab.word}" محفوظة مسبقاً في قاموسك (بدون تكرار).`
          : `تمت إضافة "${vocab.word}" إلى مراجعتك وكلماتك.`
      );
    }
  };

  const handleSaveWordToReview = (item: UnifiedDictionaryWord) => {
    upsertDictionaryFromUnified(item.key, (existing) => ({
      id: existing?.id || `dict-${Date.now().toString(36)}`,
      word: existing?.word || item.word,
      ipa: existing?.ipa || item.ipa,
      partOfSpeech: existing?.partOfSpeech || item.partOfSpeech,
      arabicMeaning: existing?.arabicMeaning || item.arabicMeaning,
      example: existing?.example || item.primaryExample,
      collocationEn: existing?.collocationEn || item.collocationEn,
      collocationAr: existing?.collocationAr || item.collocationAr,
      year: existing?.year || item.year,
      cefr: existing?.cefr || item.cefr,
      sourceLessonTitle:
        existing?.sourceLessonTitle ||
        item.sources[0]?.lessonTitleAr ||
        "القاموس الشامل",
      sources: existing?.sources?.length ? existing.sources : item.sources,
      masteryStatus: existing?.masteryStatus || "learning",
      savedByStudent: true,
      srsIntervalDays: existing?.srsIntervalDays || 1,
      nextReviewDate: existing?.nextReviewDate || addDaysISO(1),
      reviewCount: existing?.reviewCount || 0,
      lastPronunciationScore: existing?.lastPronunciationScore,
    }));
    showToast(`أضيفت "${item.word}" إلى مراجعتك اليومية.`);
  };

  const handleUpdateWordStatus = (
    wordKey: string,
    status: DictionaryMasteryStatus
  ) => {
    upsertDictionaryFromUnified(wordKey, (existing, blueprint) => ({
      id: existing?.id || `dict-${Date.now().toString(36)}`,
      word: existing?.word || blueprint!.word,
      ipa: existing?.ipa || blueprint!.ipa,
      partOfSpeech: existing?.partOfSpeech || blueprint!.partOfSpeech,
      arabicMeaning: existing?.arabicMeaning || blueprint!.arabicMeaning,
      example: existing?.example || blueprint!.primaryExample,
      collocationEn: existing?.collocationEn || blueprint!.collocationEn,
      collocationAr: existing?.collocationAr || blueprint!.collocationAr,
      year: existing?.year || blueprint!.year,
      cefr: existing?.cefr || blueprint!.cefr,
      sourceLessonTitle:
        existing?.sourceLessonTitle ||
        blueprint!.sources[0]?.lessonTitleAr ||
        "القاموس الشامل",
      sources: existing?.sources?.length ? existing.sources : blueprint!.sources,
      masteryStatus: status,
      savedByStudent: existing ? existing.savedByStudent !== false : false,
      srsIntervalDays: existing?.srsIntervalDays || 1,
      nextReviewDate:
        existing?.nextReviewDate || addDaysISO(status === "mastered" ? 7 : 1),
      reviewCount: existing?.reviewCount || 0,
      lastPronunciationScore: existing?.lastPronunciationScore,
    }));
  };

  const handleSavePhraseToDictionary = (
    phraseEn: string,
    phraseAr: string,
    sourceTitle: string,
    year?: 1 | 2 | 3 | 4,
    cefr?: CefrLevel
  ) => {
    const cleanEn = phraseEn.trim();
    if (!cleanEn) return;
    const normalized = cleanEn.toLowerCase();
    let existed = false;
    setState((prev) => {
      const idx = prev.dictionary.findIndex(
        (d) => d.word.trim().toLowerCase() === normalized
      );
      if (idx >= 0) {
        existed = prev.dictionary[idx].savedByStudent !== false;
        const nextDict = [...prev.dictionary];
        nextDict[idx] = {
          ...nextDict[idx],
          entryKind: "phrase",
          readyPhraseEn: cleanEn,
          readyPhraseAr: phraseAr || nextDict[idx].arabicMeaning,
          savedByStudent: true,
        };
        return { ...prev, dictionary: nextDict };
      }
      return {
        ...prev,
        dictionary: [
          {
            id: `phrase-${Date.now().toString(36)}`,
            word: cleanEn,
            ipa: "",
            partOfSpeech: "عبارة جاهزة",
            arabicMeaning: phraseAr || "عبارة جاهزة للحفظ والاستخدام",
            example: cleanEn,
            collocationEn: cleanEn,
            collocationAr: phraseAr,
            readyPhraseEn: cleanEn,
            readyPhraseAr: phraseAr,
            entryKind: "phrase",
            year: year || currentUser.year,
            cefr: cefr || currentUser.cefr,
            sourceLessonTitle: sourceTitle,
            masteryStatus: "learning",
            savedByStudent: true,
            srsIntervalDays: 1,
            srsStepIndex: 0,
            nextReviewDate: addDaysISO(1),
            reviewCount: 0,
          },
          ...prev.dictionary,
        ],
      };
    });
    showToast(
      existed
        ? `"${cleanEn}" محفوظة مسبقاً في كلماتي.`
        : `تم حفظ العبارة "${cleanEn}" في كلماتي للاستخدام والمراجعة.`
    );
  };

  const handleMarkWordSrs = (wordKey: string, days: SrsIntervalDays) => {
    const stepIdx = Math.max(0, SRS_SCHEDULE_DAYS.indexOf(days));
    upsertDictionaryFromUnified(wordKey, (existing, blueprint) => ({
      id: existing?.id || `dict-${Date.now().toString(36)}`,
      word: existing?.word || blueprint!.word,
      ipa: existing?.ipa || blueprint!.ipa,
      partOfSpeech: existing?.partOfSpeech || blueprint!.partOfSpeech,
      arabicMeaning: existing?.arabicMeaning || blueprint!.arabicMeaning,
      example: existing?.example || blueprint!.primaryExample,
      collocationEn: existing?.collocationEn || blueprint!.collocationEn,
      collocationAr: existing?.collocationAr || blueprint!.collocationAr,
      readyPhraseEn: existing?.readyPhraseEn || blueprint?.readyPhraseEn,
      readyPhraseAr: existing?.readyPhraseAr || blueprint?.readyPhraseAr,
      entryKind: existing?.entryKind || blueprint?.entryKind,
      year: existing?.year || blueprint!.year,
      cefr: existing?.cefr || blueprint!.cefr,
      sourceLessonTitle:
        existing?.sourceLessonTitle ||
        blueprint!.sources[0]?.lessonTitleAr ||
        "القاموس الشامل",
      sources: existing?.sources?.length ? existing.sources : blueprint!.sources,
      masteryStatus:
        days >= 14 ? "mastered" : existing?.masteryStatus || "learning",
      savedByStudent: true,
      srsIntervalDays: days,
      srsStepIndex: stepIdx,
      nextReviewDate: addDaysISO(days),
      reviewCount: (existing?.reviewCount || 0) + 1,
      lastPronunciationScore: existing?.lastPronunciationScore,
    }));
    showToast(`تمت جدولة المراجعة ${formatSrsIntervalAr(days)}.`);
  };

  const handleRecallReviewError = (errorId: string, isCorrect: boolean) => {
    setState((prev) => ({
      ...prev,
      errorBank: prev.errorBank.map((e) => {
        if (e.id !== errorId) return e;
        const sched = advanceSrsSchedule(e.srsIntervalDays, e.srsStepIndex, isCorrect);
        const nextFixed = isCorrect ? Math.min(5, (e.fixedCount || 0) + 1) : 0;
        const graduated = sched.graduated && nextFixed >= 5;
        return {
          ...e,
          fixedCount: nextFixed,
          srsIntervalDays: sched.nextDays,
          srsStepIndex: sched.nextStepIndex,
          mastered: graduated,
          lastSeenAt: new Date().toISOString().slice(0, 10),
          nextReviewAt: addDaysISO(sched.nextDays),
        };
      }),
    }));
  };

  const handleRecallWordReview = (wordKey: string, isCorrect: boolean) => {
    const normalized = wordKey.trim().toLowerCase();
    const existing = state.dictionary.find(
      (d) => d.word.trim().toLowerCase() === normalized
    );
    const sched = advanceSrsSchedule(
      existing?.srsIntervalDays,
      existing?.srsStepIndex,
      isCorrect
    );
    upsertDictionaryFromUnified(wordKey, (cur, blueprint) => ({
      id: cur?.id || `dict-${Date.now().toString(36)}`,
      word: cur?.word || blueprint!.word,
      ipa: cur?.ipa || blueprint!.ipa,
      partOfSpeech: cur?.partOfSpeech || blueprint!.partOfSpeech,
      arabicMeaning: cur?.arabicMeaning || blueprint!.arabicMeaning,
      example: cur?.example || blueprint!.primaryExample,
      collocationEn: cur?.collocationEn || blueprint!.collocationEn,
      collocationAr: cur?.collocationAr || blueprint!.collocationAr,
      readyPhraseEn: cur?.readyPhraseEn || blueprint?.readyPhraseEn,
      readyPhraseAr: cur?.readyPhraseAr || blueprint?.readyPhraseAr,
      entryKind: cur?.entryKind || blueprint?.entryKind,
      year: cur?.year || blueprint!.year,
      cefr: cur?.cefr || blueprint!.cefr,
      sourceLessonTitle:
        cur?.sourceLessonTitle ||
        blueprint!.sources[0]?.lessonTitleAr ||
        "القاموس الشامل",
      sources: cur?.sources?.length ? cur.sources : blueprint!.sources,
      masteryStatus: !isCorrect
        ? "learning"
        : sched.graduated
        ? "mastered"
        : "learning",
      savedByStudent: true,
      srsIntervalDays: sched.nextDays,
      srsStepIndex: sched.nextStepIndex,
      nextReviewDate: addDaysISO(sched.nextDays),
      reviewCount: (cur?.reviewCount || 0) + 1,
      lastPronunciationScore: cur?.lastPronunciationScore,
    }));
  };

  const handleRecordWordPronunciation = (
    wordKey: string,
    score: number,
    spokenText?: string,
    missedWords?: string[]
  ) => {
    upsertDictionaryFromUnified(wordKey, (existing, blueprint) => ({
      id: existing?.id || `dict-${Date.now().toString(36)}`,
      word: existing?.word || blueprint!.word,
      ipa: existing?.ipa || blueprint!.ipa,
      partOfSpeech: existing?.partOfSpeech || blueprint!.partOfSpeech,
      arabicMeaning: existing?.arabicMeaning || blueprint!.arabicMeaning,
      example: existing?.example || blueprint!.primaryExample,
      collocationEn: existing?.collocationEn || blueprint!.collocationEn,
      collocationAr: existing?.collocationAr || blueprint!.collocationAr,
      year: existing?.year || blueprint!.year,
      cefr: existing?.cefr || blueprint!.cefr,
      sourceLessonTitle:
        existing?.sourceLessonTitle ||
        blueprint!.sources[0]?.lessonTitleAr ||
        "القاموس الشامل",
      sources: existing?.sources?.length ? existing.sources : blueprint!.sources,
      masteryStatus: existing?.masteryStatus || (score >= 85 ? "learning" : "new"),
      savedByStudent: existing ? existing.savedByStudent !== false : false,
      srsIntervalDays: existing?.srsIntervalDays || 1,
      nextReviewDate: existing?.nextReviewDate || addDaysISO(1),
      reviewCount: existing?.reviewCount || 0,
      lastPronunciationScore: score,
    }));
    if (spokenText && spokenText.trim()) {
      setState((prev) => ({
        ...prev,
        lastRecording: {
          text: spokenText.trim(),
          score,
          missedWords: missedWords || [],
          accent: currentUser.accent,
          recordedAt: new Date().toISOString(),
          sourceTitleAr: `نطق كلمة: ${wordKey}`,
        },
      }));
    }
  };

  const handleSaveLastRecording = (snapshot: LastRecordingSnapshot) => {
    setState((prev) => ({
      ...prev,
      lastRecording: snapshot,
    }));
  };

  const handleSaveVoiceCheck = (
    result: VoiceCheckState,
    chosenAccent: AccentType,
    chosenSpeed: SpeechSpeedMode
  ) => {
    setState((prev) => ({
      ...prev,
      voiceCheck: result,
      speechSpeed: chosenSpeed,
      accounts: prev.accounts.map((a) =>
        a.code === currentUser.code ? { ...a, accent: chosenAccent } : a
      ),
    }));
    setShowVoiceCheck(false);
    showToast("تم حفظ إعدادات الصوت الإنجليزي والسرعة بنجاح (يعمل دون إنترنت من جهازك).");
  };

  const handleCompleteGrammarDrill = (ruleId: string, passed: boolean) => {
    setState((prev) => ({
      ...prev,
      grammarProgress: {
        ...(prev.grammarProgress || {}),
        [ruleId]: passed ? "mastered" : "learning",
      },
    }));
    showToast(
      passed
        ? "ممتاز! تحولت القاعدة في خريطة القواعد إلى حالة الإتقان."
        : "تم تسجيل تدريبك على القاعدة — يمكنك إعادة المحاولة لتثبيت الإتقان."
    );
  };

  const handleCompleteLesson = (
    record: LessonCompletionRecord,
    newErrors: Omit<
      ErrorBankItem,
      "id" | "occurrences" | "fixedCount" | "mastered" | "lastSeenAt" | "nextReviewAt"
    >[],
    xpEarned: number
  ) => {
    const lesson = state.lessons.find((l) => l.id === record.lessonId);
    if (!lesson) return;
    const autoArch: ArchiveEntry = {
      ...buildAutoArchiveForCompletion(
        currentUser,
        lesson,
        record.subjectNameAr,
        record
      ),
      isDemo: false,
    };

    setState((prev) => {
      const updatedAccounts = prev.accounts.map((acc) => {
        if (acc.code !== currentUser.code) return acc;
        return {
          ...acc,
          xp: acc.xp + xpEarned,
          streak: acc.streak + (prev.dailyPlanCompletedSteps.length === 0 ? 1 : 0),
        };
      });

      const countsForOfficialGrade =
        record.countsForGrade !== false && !record.isPractice;

      const updatedCohort = prev.cohortStudents.map((st) => {
        if (st.code !== currentUser.code) return st;
        if (!countsForOfficialGrade) {
          return {
            ...st,
            xp: st.xp + xpEarned,
          };
        }
        return {
          ...st,
          xp: st.xp + xpEarned,
          avgScore: Math.round((st.avgScore + record.overallScore) / 2),
          avgPronunciation: Math.round((st.avgPronunciation + record.pronunciationScore) / 2),
          avgDialogue: Math.round((st.avgDialogue + record.dialogueScore) / 2),
          avgSummary: Math.round((st.avgSummary + record.summaryScore) / 2),
          masteryCount: record.mastered ? st.masteryCount + 1 : st.masteryCount,
        };
      });

      const nextErrors = upsertErrorBankItems(prev.errorBank, newErrors);
      const baseProfile = computeStudentSkillProfile(prev, currentUser.code);
      const updatedProfile = updateProfileWithSignals(baseProfile, {
        writing: record.writingScore ?? record.summaryScore,
        reading: record.readingScore ?? record.quizScore,
        listening: record.quizScore,
        speaking: record.dialogueScore,
        pronunciation: record.pronunciationScore,
        vocabulary: record.vocabScore ?? record.quizScore,
        dictation: record.dictationScore ?? Math.max(55, record.summaryScore),
      });

      if (firebaseStatus.configured && firebaseStatus.authUid && isOnline) {
        void syncProgressToFirestore(record, firebaseStatus.authUid).catch(() => {});
        void syncArchiveEntryToFirestore(autoArch, firebaseStatus.authUid).catch(() => {});
        for (const errItem of nextErrors.slice(0, newErrors.length)) {
          void syncErrorBankItemToFirestore(errItem, firebaseStatus.authUid).catch(() => {});
        }
      }
      return {
        ...prev,
        accounts: updatedAccounts,
        cohortStudents: updatedCohort,
        completions: [...prev.completions, record],
        errorBank: nextErrors,
        studentProfiles: {
          ...(prev.studentProfiles || {}),
          [currentUser.code]: updatedProfile,
        },
        archiveEntries: [autoArch, ...prev.archiveEntries],
        syncQueue: isOnline
          ? prev.syncQueue
          : [
              ...prev.syncQueue,
              {
                id: `sq-${Date.now().toString(36)}`,
                labelAr: `تقرير ${record.lessonTitleAr}`,
                createdAt: new Date().toISOString(),
                kind: "archive",
              },
            ],
      };
    });
    showToast(
      record.isPractice || record.countsForGrade === false
        ? `تم إتمام التدريب (${record.overallScore}%) دون تعديل الدرجة المعتمدة.`
        : record.mastered
        ? `ممتاز! حققت ${record.overallScore}% وتم أرشفة الإنجاز في مجلد الشهر.`
        : `تم حفظ محاولتك (${record.overallScore}%) وإضافة الأخطاء لبنك أخطائك.`
    );
  };

  const handleSaveRawToArchive = (rawText: string, subject: Subject, unitTitle: string) => {
    const monthMeta = getCurrentMonthMeta();
    const entry: ArchiveEntry = {
      id: `arch-raw-${Date.now().toString(36)}`,
      academicYear: monthMeta.academicYear,
      year: subject.year,
      semester: subject.semester,
      monthKey: monthMeta.key,
      monthLabelAr: monthMeta.labelAr,
      subjectId: subject.id,
      subjectNameAr: subject.nameEn,
      unitOrReportName: unitTitle,
      itemType: "raw_source",
      version: 1,
      authorCode: currentUser.code,
      authorNameAr: currentUser.nameAr,
      createdAt: new Date().toISOString(),
      synced: isOnline,
      payloadSummaryAr: "ملف الدكتور الأصلي المحفوظ تلقائياً قبل التحويل التفاعلي.",
      rawTextSnapshot: rawText,
      isDemo: false,
    };
    if (firebaseStatus.configured && firebaseStatus.authUid && isOnline) {
      void uploadCourseSourceToStorage(
        subject.year,
        subject.semester,
        subject.id,
        `${entry.id}.txt`,
        rawText
      ).catch(() => {});
      void syncArchiveEntryToFirestore(entry, firebaseStatus.authUid).catch(() => {});
    }
    setState((prev) => ({
      ...prev,
      archiveEntries: [entry, ...prev.archiveEntries],
    }));
  };

  const handlePublishLesson = (lesson: LessonPackage) => {
    const monthMeta = getCurrentMonthMeta();
    const subj = state.subjects.find((s) => s.id === lesson.subjectId);
    const existingIdx = state.lessons.findIndex((l) => l.id === lesson.id);
    const existingVersions = state.lessons.filter(
      (l) => l.subjectId === lesson.subjectId && l.titleEn === lesson.titleEn && l.id !== lesson.id
    ).length;
    const version = existingIdx >= 0 ? state.lessons[existingIdx].version : existingVersions + 1;
    const resolvedStatus: "draft" | "published" =
      lesson.approvalStatus === "draft" ? "draft" : "published";
    const finalLesson: LessonPackage = {
      ...lesson,
      version,
      isDemo: false,
      reviewedByStaff: true,
      approvalStatus: resolvedStatus,
    };

    const archEntry: ArchiveEntry | null =
      resolvedStatus === "published"
        ? {
            id: `arch-les-${Date.now().toString(36)}`,
            academicYear: monthMeta.academicYear,
            year: finalLesson.year,
            semester: finalLesson.semester,
            monthKey: monthMeta.key,
            monthLabelAr: monthMeta.labelAr,
            subjectId: finalLesson.subjectId,
            subjectNameAr: subj?.nameEn || "Course",
            unitOrReportName: `${finalLesson.titleAr} (v${version})`,
            itemType: "lesson_version",
            version,
            authorCode: currentUser.code,
            authorNameAr: currentUser.nameAr,
            createdAt: new Date().toISOString(),
            synced: isOnline,
            payloadSummaryAr: `وحدة تفاعلية منشورة للطلاب بواسطة ${currentUser.nameAr} (${finalLesson.questions.length} أسئلة).`,
            lessonSnapshot: finalLesson,
            isDemo: false,
          }
        : null;

    setState((prev) => ({
      ...prev,
      lessons:
        existingIdx >= 0
          ? prev.lessons.map((l) => (l.id === finalLesson.id ? finalLesson : l))
          : [finalLesson, ...prev.lessons],
      archiveEntries: archEntry ? [archEntry, ...prev.archiveEntries] : prev.archiveEntries,
    }));
    showToast(
      resolvedStatus === "draft"
        ? `تم حفظ "${finalLesson.titleAr}" كمسودة (غير ظاهرة للطلاب).`
        : `تم نشر "${finalLesson.titleAr}" للطلاب وإضافتها لأرشيف ${monthMeta.labelAr}`
    );
  };

  if (!isLoggedIn) {
    return (
      <div className="relative min-h-screen w-full max-w-full overflow-x-clip bg-gradient-to-br from-[#061224] via-[#0F294A] to-[#0A1F38] flex items-center justify-center p-4 sm:p-6 lg:p-10">
        {/* Ambient optical light fields for frosted glass depth */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-hidden"
        >
          <div className="absolute -top-28 -right-24 w-80 h-80 sm:w-[460px] sm:h-[460px] rounded-full bg-emerald-400/20 blur-3xl" />
          <div className="absolute -bottom-32 -left-24 w-80 h-80 sm:w-[480px] sm:h-[480px] rounded-full bg-sky-400/18 blur-3xl" />
          <div className="absolute top-1/3 left-1/3 w-64 h-64 rounded-full bg-amber-300/10 blur-3xl" />
          <div className="absolute inset-0 bg-[linear-gradient(to_right,rgba(255,255,255,0.035)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.035)_1px,transparent_1px)] bg-[size:48px_48px]" />
        </div>

        {/* Luxury Glassmorphic Bento Grid */}
        <div className="relative z-10 w-full max-w-4xl grid grid-cols-1 md:grid-cols-12 gap-4 items-stretch">
          {/* Primary Glass Login Card */}
          <div className="md:col-span-7 order-1 min-w-0 rounded-[28px] bg-white/[0.92] backdrop-blur-2xl border border-white/60 shadow-[0_28px_80px_-24px_rgba(3,12,26,0.72)] p-6 sm:p-8 flex flex-col justify-between gap-6 el-stagger-1">
            <div className="flex flex-col sm:flex-row sm:items-center gap-4 text-center sm:text-right">
              <div className="w-16 h-16 sm:w-[72px] sm:h-[72px] mx-auto sm:mx-0 rounded-2xl bg-white border border-slate-200/80 shadow-sm p-1.5 flex items-center justify-center shrink-0">
                <img
                  src="/department-header-icon.png"
                  alt="قسم اللغة الإنجليزية - جامعة إب"
                  className="w-full h-full object-contain rounded-xl"
                />
              </div>
              <div className="min-w-0">
                <div className="text-2xl sm:text-3xl font-extrabold text-[#0F294A] tracking-tight font-en leading-tight">
                  EnglishLab
                </div>
                <p className="text-xs sm:text-sm text-slate-600 font-semibold mt-1">
                  منصة تعلم اللغة الإنجليزية الجامعية
                  <span aria-hidden="true" className="mx-1.5 text-slate-300">
                    ·
                  </span>
                  <span className="text-slate-500">جامعة إب</span>
                </p>
              </div>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                switchRoleCode(codeInput);
                setCodeInput("");
              }}
              className="space-y-4 text-right"
            >
              <div className="space-y-2">
                <label
                  htmlFor="login-code-input"
                  className="text-xs font-bold text-slate-700 block"
                >
                  أدخل كودك الجامعي
                </label>
                <input
                  id="login-code-input"
                  type="text"
                  value={codeInput}
                  onChange={(e) => setCodeInput(e.target.value)}
                  placeholder="أدخل الكود هنا..."
                  autoComplete="username"
                  className="w-full min-h-[52px] px-4 py-3.5 rounded-2xl border border-slate-200 bg-white/95 text-base font-mono-num uppercase text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-4 focus:ring-[#0F294A]/10 focus:border-[#0F294A] transition-all"
                />
              </div>

              {codeError && (
                <div
                  role="alert"
                  className="p-3.5 rounded-2xl border border-rose-200 bg-rose-50/95 text-xs text-rose-800 font-semibold"
                >
                  {codeError}
                </div>
              )}

              <button
                type="submit"
                className="w-full min-h-[52px] px-5 py-3 rounded-2xl bg-[#0F294A] text-white font-bold text-base hover:bg-[#13355f] active:scale-[0.99] transition-all shadow-[0_14px_30px_-10px_rgba(15,41,74,0.65)] flex items-center justify-center gap-2 whitespace-nowrap"
              >
                <span>دخول المنصة</span>
                <ArrowLeft className="w-4 h-4 shrink-0" />
              </button>
            </form>

            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <PWAInstallButton variant="login" />
                <button
                  type="button"
                  onClick={() => setShowUserGuide(true)}
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-2xl border border-slate-200/90 bg-slate-50/90 text-[#0F294A] text-xs font-bold hover:bg-white flex items-center justify-center gap-2 transition-colors whitespace-nowrap el-card-hover"
                >
                  <BookOpen className="w-4 h-4 text-emerald-700 shrink-0" />
                  <span>دليل المستخدم</span>
                </button>
              </div>

              <div className="text-xs text-slate-500 border-t border-slate-200/70 pt-3.5 leading-relaxed text-center sm:text-right">
                كودك تستلمه من رئيس القسم
                <span aria-hidden="true" className="mx-1.5 text-slate-300">
                  ·
                </span>
                يعمل دون إنترنت بالكامل على جوالك
              </div>
            </div>
          </div>

          {/* Dark Frosted Glass Bento Showcase */}
          <div className="md:col-span-5 order-2 min-w-0 grid grid-cols-2 gap-4 el-stagger-2">
            {/* Hero Highlight Glass Tile */}
            <div className="col-span-2 rounded-[26px] bg-white/[0.08] backdrop-blur-2xl border border-white/15 p-6 flex flex-col justify-between gap-4 shadow-[0_20px_50px_-20px_rgba(0,0,0,0.5)]">
              <div className="text-[11px] font-semibold text-emerald-200/95 tracking-wide">
                قسم اللغة الإنجليزية
                <span aria-hidden="true" className="mx-1.5 text-white/30">
                  ·
                </span>
                مختبر تفاعلي
              </div>
              <div className="space-y-2.5">
                <h1 className="text-xl sm:text-2xl font-extrabold text-white leading-snug text-balance">
                  مقرّرك الجامعي في تجربة تعلّم حديثة
                </h1>
                <p className="text-xs sm:text-[13px] text-slate-200/90 leading-relaxed">
                  حوّل محاضرات المقرر إلى دروس استماع ومفردات وحوار تفاعلي مع تقييم فوري ومتابعة مستمرة لكل طالب.
                </p>
              </div>
            </div>

            {/* Mini Glass Tile 1 */}
            <div className="col-span-1 rounded-[22px] bg-white/[0.07] backdrop-blur-xl border border-white/15 p-4 flex flex-col justify-between gap-3 hover:bg-white/[0.11] transition-colors">
              <div className="w-10 h-10 rounded-xl bg-emerald-400/15 border border-emerald-300/25 text-emerald-200 flex items-center justify-center shrink-0">
                <Headphones className="w-5 h-5" />
              </div>
              <div className="space-y-1 min-w-0">
                <div className="text-sm font-bold text-white leading-tight">
                  استماع ونطق
                </div>
                <p className="text-[11px] text-slate-300/90 leading-relaxed">
                  صوت واضح وسرعة بطيئة للتدريب
                </p>
              </div>
            </div>

            {/* Mini Glass Tile 2 */}
            <div className="col-span-1 rounded-[22px] bg-white/[0.07] backdrop-blur-xl border border-white/15 p-4 flex flex-col justify-between gap-3 hover:bg-white/[0.11] transition-colors">
              <div className="w-10 h-10 rounded-xl bg-sky-400/15 border border-sky-300/25 text-sky-200 flex items-center justify-center shrink-0">
                <WifiOff className="w-5 h-5" />
              </div>
              <div className="space-y-1 min-w-0">
                <div className="text-sm font-bold text-white leading-tight">
                  دون إنترنت
                </div>
                <p className="text-[11px] text-slate-300/90 leading-relaxed">
                  حفظ محلي ومذاكرة في أي وقت
                </p>
              </div>
            </div>

            {/* Bottom Wide Glass Tile */}
            <div className="col-span-2 rounded-[22px] bg-white/[0.07] backdrop-blur-xl border border-white/15 p-4 flex items-center gap-3.5 hover:bg-white/[0.11] transition-colors">
              <div className="w-10 h-10 rounded-xl bg-amber-300/15 border border-amber-200/25 text-amber-200 flex items-center justify-center shrink-0">
                <Layers className="w-5 h-5" />
              </div>
              <div className="min-w-0 space-y-0.5">
                <div className="text-sm font-bold text-white leading-tight">
                  بنك الأخطاء والأرشيف الشهري
                </div>
                <p className="text-[11px] text-slate-300/90 leading-relaxed">
                  مراجعة مركّزة
                  <span aria-hidden="true" className="mx-1.5 text-white/30">
                    ·
                  </span>
                  تنظيم تلقائي حسب المستوى والفصل
                </p>
              </div>
            </div>
          </div>
        </div>

        {showUserGuide && (
          <UserGuideModal
            initialSection="student"
            onClose={() => setShowUserGuide(false)}
          />
        )}
      </div>
    );
  }

  const isHead = isHeadAccount(currentUser);

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-clip bg-slate-50 text-slate-900 pb-24 md:pb-8">
      {state.isAppFrozen && currentUser.role !== "admin" && (
        <div className="fixed inset-0 z-50 bg-slate-900/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 text-center space-y-4 shadow-2xl border border-rose-200">
            <div className="w-14 h-14 bg-rose-100 text-rose-600 rounded-2xl flex items-center justify-center mx-auto">
              <ShieldAlert className="w-8 h-8" />
            </div>
            <h2 className="text-xl font-bold text-slate-900">التطبيق متوقف مؤقتاً</h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              التطبيق متوقف مؤقتاً في الوقت الحالي. يرجى مراجعة إدارة القسم أو العودة لاحقاً.
            </p>
            <button
              type="button"
              onClick={handleLogout}
              className="w-full py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition-colors"
            >
              تسجيل الخروج
            </button>
          </div>
        </div>
      )}
      {/* TOP BAR (Strict 3-zone header: Brand — Nav Links — Single Primary Action) */}
      <header className="sticky top-0 z-30 h-14 w-full bg-white/95 backdrop-blur-md border-b border-slate-200 px-2.5 sm:px-6">
        <div className="max-w-7xl mx-auto h-full flex items-center justify-between gap-2 sm:gap-6 min-w-0">
          {/* Zone 1: Wordmark + Department Icon */}
          <button
            type="button"
            onClick={() =>
              currentUser.role === "student"
                ? setStudentTab("home")
                : setStaffTab(
                    isHead
                      ? "manage"
                      : currentUser.role === "admin"
                      ? "analytics"
                      : "my_subject"
                  )
            }
            className="text-base sm:text-xl font-extrabold tracking-tight text-[#0F294A] whitespace-nowrap shrink-0 flex items-center gap-1.5 sm:gap-2"
          >
            <img
              src="/department-header-icon.png"
              alt="شعار قسم اللغة الإنجليزية"
              className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl border border-slate-200 bg-white p-0.5 object-contain shrink-0"
            />
            <span className="font-en">EnglishLab</span>
          </button>

          {/* Zone 2: Desktop Navigation */}
          {currentUser.role === "student" ? (
            <nav className="hidden md:flex items-center gap-6 text-sm font-semibold text-slate-600">
              {(
                [
                  { id: "home", label: "اليوم" },
                  { id: "curriculum", label: "المواد" },
                  { id: "stories", label: "القصص" },
                  { id: "errors", label: "المراجعة" },
                  { id: "progress", label: "تقدمي" },
                ] as Array<{ id: StudentTab; label: string }>
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setStudentTab(item.id)}
                  className={`py-1 whitespace-nowrap shrink-0 border-b-2 transition-colors ${
                    studentTab === item.id
                      ? "border-[#0F294A] text-[#0F294A]"
                      : "border-transparent hover:text-slate-900"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </nav>
          ) : (
            <nav className="hidden md:flex items-center gap-5 text-sm font-semibold text-slate-600">
              {(
                (isHead
                  ? [
                      { id: "manage", label: "شؤون القسم" },
                      { id: "analytics", label: "متابعة طلابي" },
                      { id: "my_subject", label: "مادتي" },
                      { id: "account", label: "حسابي" },
                    ]
                  : currentUser.role === "doctor"
                  ? [
                      { id: "my_subject", label: "مادتي" },
                      { id: "analytics", label: "متابعة طلابي" },
                      { id: "account", label: "حسابي" },
                    ]
                  : [
                      { id: "analytics", label: "الاطلاع" },
                      { id: "archive", label: "الأرشيف" },
                      { id: "account", label: "حسابي" },
                    ]) as Array<{ id: StaffTab; label: string }>
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setStaffTab(item.id)}
                  className={`py-1 whitespace-nowrap shrink-0 border-b-2 transition-colors ${
                    staffTab === item.id
                      ? "border-[#0F294A] text-[#0F294A]"
                      : "border-transparent hover:text-slate-900"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </nav>
          )}

          {/* Zone 3: PWA Install + Account Button (Name & Role / Year+Semester Only, NO Codes) */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 min-w-0">
            <PWAInstallButton />
            <button
              type="button"
              onClick={() =>
                currentUser.role === "student"
                  ? setStudentTab("account")
                  : setStaffTab("account")
              }
              className="min-h-[34px] sm:min-h-[38px] px-2 sm:px-3.5 py-1 sm:py-1.5 rounded-xl bg-[#0F294A] text-white text-[11px] sm:text-xs font-semibold hover:bg-blue-950 whitespace-nowrap shrink-0 flex items-center gap-1 sm:gap-1.5 max-w-[104px] min-[360px]:max-w-[138px] sm:max-w-none"
            >
              <UserCheck className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate max-w-[92px] min-[400px]:max-w-[125px] sm:max-w-[180px]">
                {currentUser.nameAr}
              </span>
              <span className="text-[11px] opacity-80 font-normal hidden sm:inline">
                (
                {isHead
                  ? "رئيس القسم"
                  : currentUser.role === "admin"
                  ? "مشرف"
                  : currentUser.role === "doctor"
                  ? "أستاذ المادة"
                  : `${YEAR_LABELS[currentUser.year]} · ${SEMESTER_LABELS[currentUser.semester]}`}
                )
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* MAIN CONTENT CONTAINER */}
      <main className="max-w-7xl w-full mx-auto px-3 sm:px-6 py-4 sm:py-7 min-w-0">
        {currentUser.role === "student" ? (
          <StudentViews
            tab={studentTab}
            state={state}
            user={currentUser}
            isOnline={isOnline}
            unifiedDictionary={unifiedDictionary}
            onChangeTab={setStudentTab}
            onOpenLesson={(lesson, remediateIds) =>
              setActiveLesson({ lesson, remediateIds })
            }
            onDownloadBundle={(lessonId) => {
              setState((prev) => ({
                ...prev,
                downloadedLessonIds: prev.downloadedLessonIds.includes(lessonId)
                  ? prev.downloadedLessonIds
                  : [...prev.downloadedLessonIds, lessonId],
              }));
              showToast("تم الحفظ دون إنترنت على جهازك بنجاح.");
            }}
            onRemoveBundle={(lessonId) => {
              setState((prev) => ({
                ...prev,
                downloadedLessonIds: prev.downloadedLessonIds.filter((id) => id !== lessonId),
              }));
              showToast("تم حذف الدرس من قائمة المحفوظ دون إنترنت.");
            }}
            onUnlockStory={(storyId, costXp) => {
              setState((prev) => ({
                ...prev,
                unlockedStoryIds: [...prev.unlockedStoryIds, storyId],
                accounts: prev.accounts.map((a) =>
                  a.code === currentUser.code
                    ? { ...a, xp: Math.max(0, a.xp - costXp) }
                    : a
                ),
              }));
              showToast("تم فتح القصة الجديدة! يمكنك بدء الاستماع والحوار الآن.");
            }}
            onFixErrorDrill={handleRecallReviewError}
            onRecallReviewError={handleRecallReviewError}
            onRecallWordReview={handleRecallWordReview}
            onSaveWordToReview={handleSaveWordToReview}
            onSavePhraseToDictionary={(phraseEn, phraseAr, src) =>
              handleSavePhraseToDictionary(
                phraseEn,
                phraseAr,
                src.sources[0]?.lessonTitleAr || "كلماتي",
                src.year,
                src.cefr
              )
            }
            onUpdateWordStatus={handleUpdateWordStatus}
            onMarkWordSrs={handleMarkWordSrs}
            onRecordWordPronunciation={handleRecordWordPronunciation}
            onCompleteGrammarDrill={handleCompleteGrammarDrill}
            onCompletePlacement={(
              newCefr: CefrLevel,
              score: number,
              domainScores?: {
                reading: number;
                listening: number;
                vocabulary: number;
                writing: number;
              },
              trainingTier?: "support" | "standard" | "challenge"
            ) => {
              setState((prev) => {
                const curProfile = computeStudentSkillProfile(prev, currentUser.code);
                const nextProfile = domainScores
                  ? {
                      ...updateProfileWithSignals(curProfile, {
                        reading: domainScores.reading,
                        listening: domainScores.listening,
                        vocabulary: domainScores.vocabulary,
                        writing: domainScores.writing,
                      }),
                      placementDomainScores: domainScores,
                      trainingTier: trainingTier || curProfile.trainingTier || "standard",
                    }
                  : {
                      ...curProfile,
                      trainingTier: trainingTier || curProfile.trainingTier || "standard",
                    };
                return {
                  ...prev,
                  accounts: prev.accounts.map((a) =>
                    a.code === currentUser.code
                      ? { ...a, cefr: newCefr, placementCompleted: true }
                      : a
                  ),
                  cohortStudents: prev.cohortStudents.map((s) =>
                    s.code === currentUser.code ? { ...s, cefr: newCefr } : s
                  ),
                  studentProfiles: {
                    ...(prev.studentProfiles || {}),
                    [currentUser.code]: nextProfile,
                  },
                };
              });
              const levelLabel =
                newCefr === "A1"
                  ? "مبتدئ"
                  : newCefr === "A2"
                  ? "مبتدئ متقدم"
                  : newCefr === "B1"
                  ? "متوسط"
                  : newCefr === "B2"
                  ? "فوق المتوسط"
                  : "متقدم";
              showToast(`تم ضبط مستوى التدريب: ${levelLabel} (${score}%)`);
            }}
            onUpdateWeeklyGoal={(goalId: WeeklyGoalOption) => {
              const meta = WEEKLY_GOAL_OPTIONS.find((g) => g.id === goalId);
              setState((prev) => {
                const cur = computeStudentSkillProfile(prev, currentUser.code);
                return {
                  ...prev,
                  studentProfiles: {
                    ...(prev.studentProfiles || {}),
                    [currentUser.code]: {
                      ...cur,
                      weeklyGoal: {
                        goalId,
                        targetCount: meta?.targetCount || 3,
                        startedAt: new Date().toISOString().slice(0, 10),
                      },
                    },
                  },
                };
              });
              showToast(`تم اعتماد هدفك الأسبوعي: ${meta?.labelAr || ""}`);
            }}
            onSubmitWeeklySelfEval={(goalId: WeeklyGoalOption, checks: WeeklyCanDoCheck[]) => {
              const now = new Date();
              const weekKey = `${now.getFullYear()}-W${Math.ceil(now.getDate() / 7)}`;
              setState((prev) => {
                const cur = computeStudentSkillProfile(prev, currentUser.code);
                return {
                  ...prev,
                  studentProfiles: {
                    ...(prev.studentProfiles || {}),
                    [currentUser.code]: {
                      ...cur,
                      weeklySelfEvals: [
                        {
                          weekKey,
                          goalId,
                          canDoChecks: checks,
                          completedAt: now.toISOString(),
                        },
                        ...(cur.weeklySelfEvals || []),
                      ],
                    },
                  },
                };
              });
              showToast("تم حفظ تقييمك الأسبوعي الشخصي.");
            }}
            onSaveWeeklySim={(examScore, speakingScore, notesAr) => {
              setState((prev) => ({
                ...prev,
                weeklySimResults: [
                  {
                    id: `wsim-${Date.now().toString(36)}`,
                    date: new Date().toISOString().slice(0, 10),
                    examScore,
                    speakingScore,
                    notesAr,
                  },
                  ...prev.weeklySimResults,
                ],
              }));
              showToast("تم حفظ نتيجة المحاكاة الأسبوعية بنجاح.");
            }}
            onUpdateStudentPrefs={(prefs: {
              year?: 1 | 2 | 3 | 4;
              semester?: 1 | 2;
              dailyGoalMinutes?: number;
              accent?: AccentType;
              dailyReminderTime?: string;
            }) => {
              setState((prev) => ({
                ...prev,
                dailyReminderTime: prefs.dailyReminderTime ?? prev.dailyReminderTime,
                accounts: prev.accounts.map((a) =>
                  a.code === currentUser.code
                    ? {
                        ...a,
                        year: prefs.year ?? a.year,
                        semester: prefs.semester ?? a.semester,
                        dailyGoalMinutes: prefs.dailyGoalMinutes ?? a.dailyGoalMinutes,
                        accent: prefs.accent ?? a.accent,
                      }
                    : a
                ),
              }));
            }}
            onToggleDailyStep={(stepKey) => {
              setState((prev) => ({
                ...prev,
                dailyPlanCompletedSteps: prev.dailyPlanCompletedSteps.includes(stepKey)
                  ? prev.dailyPlanCompletedSteps
                  : [...prev.dailyPlanCompletedSteps, stepKey],
              }));
            }}
            onUpdateSpeechSpeed={(speed) =>
              setState((prev) => ({ ...prev, speechSpeed: speed }))
            }
            onUpdateFontScale={(scale: FontScaleMode) => {
              setState((prev) => ({ ...prev, fontScale: scale }));
              showToast("تم تحديث حجم الخط.");
            }}
            onSaveLastRecording={handleSaveLastRecording}
            onOpenVoiceCheck={() => setShowVoiceCheck(true)}
            onOpenUserGuide={() => setShowUserGuide(true)}
            onLogout={handleLogout}
          />
        ) : (
          <StaffViews
            tab={staffTab}
            state={state}
            user={currentUser}
            isOnline={isOnline}
            serverHealth={serverHealth}
            firebaseStatus={firebaseStatus}
            onRefreshFirebaseStatus={setFirebaseStatus}
            onFlushSyncQueue={flushOfflineSyncQueue}
            onNotify={showToast}
            onConsumeGeminiQuota={handleConsumeGeminiQuota}
            onSaveRawToArchive={handleSaveRawToArchive}
            onPublishLesson={handlePublishLesson}
            onPreviewLesson={(lesson) => setActiveLesson({ lesson })}
            onToggleLessonHidden={(lessonId) => {
              setState((prev) => ({
                ...prev,
                lessons: prev.lessons.map((l) =>
                  l.id === lessonId ? { ...l, hiddenByStaff: !l.hiddenByStaff } : l
                ),
              }));
              showToast("تم تحديث حالة ظهور الدرس للطلاب.");
            }}
            onUpdateLesson={(updatedLesson) => {
              setState((prev) => ({
                ...prev,
                lessons: prev.lessons.map((l) =>
                  l.id === updatedLesson.id ? updatedLesson : l
                ),
              }));
              showToast(`تم حفظ تعديلات "${updatedLesson.titleAr}".`);
            }}
            onDeleteLesson={(lessonId) => {
              setState((prev) => ({
                ...prev,
                lessons: prev.lessons.filter((l) => l.id !== lessonId),
              }));
              showToast("تم حذف المسودة بنجاح.");
            }}
            onPublishDraftLesson={(lessonId) => {
              const target = state.lessons.find((l) => l.id === lessonId);
              if (!target) return;
              handlePublishLesson({ ...target, approvalStatus: "published" });
            }}
            onAssignLibraryStory={(storyId, subjectId) => {
              setState((prev) => {
                const currentList = prev.doctorAssignedLibraryStories || [];
                const exists = currentList.some(
                  (a) =>
                    a.storyId === storyId &&
                    a.subjectId === subjectId &&
                    a.doctorCode === currentUser.code
                );
                const nextList = exists
                  ? currentList.filter(
                      (a) =>
                        !(
                          a.storyId === storyId &&
                          a.subjectId === subjectId &&
                          a.doctorCode === currentUser.code
                        )
                    )
                  : [
                      ...currentList,
                      {
                        storyId,
                        subjectId,
                        doctorCode: currentUser.code,
                        doctorNameAr: currentUser.nameAr,
                        assignedAt: new Date().toISOString().slice(0, 10),
                      },
                    ];
                return {
                  ...prev,
                  doctorAssignedLibraryStories: nextList,
                };
              });
              showToast("تم تحديث إسناد قصة المكتبة لطلاب مادتك.");
            }}
            onLogout={handleLogout}
            onChangeTab={setStaffTab}
            onToggleAppFreeze={() => {
              setState((prev) => ({ ...prev, isAppFrozen: !prev.isAppFrozen }));
              showToast(
                state.isAppFrozen
                  ? "تم إلغاء تجميد التطبيق وإعادة تفعيله للجميع."
                  : "تم تجميد التطبيق كلياً بنجاح."
              );
            }}
            onAddSubject={(sub) => {
              setState((prev) => ({
                ...prev,
                subjects: [{ ...sub, isDemo: false }, ...prev.subjects],
                accounts: sub.doctorCode
                  ? prev.accounts.map((a) =>
                      a.code === sub.doctorCode
                        ? {
                            ...a,
                            assignedSubjectIds: Array.from(
                              new Set([...(a.assignedSubjectIds || []), sub.id])
                            ),
                          }
                        : a
                    )
                  : prev.accounts,
              }));
              showToast(`تمت إضافة مادة "${sub.nameEn}"`);
            }}
            onDeleteSubject={(subId) => {
              setState((prev) => ({
                ...prev,
                subjects: prev.subjects.filter((s) => s.id !== subId),
                accounts: prev.accounts.map((a) => ({
                  ...a,
                  assignedSubjectIds: (a.assignedSubjectIds || []).filter((id) => id !== subId),
                })),
              }));
              showToast("تم حذف المادة.");
            }}
            onUpdateSubject={(sub) => {
              setState((prev) => ({
                ...prev,
                subjects: prev.subjects.map((s) => (s.id === sub.id ? sub : s)),
                accounts: prev.accounts.map((a) => {
                  const curIds = a.assignedSubjectIds || [];
                  if (a.code === sub.doctorCode) {
                    return {
                      ...a,
                      assignedSubjectIds: curIds.includes(sub.id) ? curIds : [...curIds, sub.id],
                    };
                  }
                  if (curIds.includes(sub.id)) {
                    return {
                      ...a,
                      assignedSubjectIds: curIds.filter((id) => id !== sub.id),
                    };
                  }
                  return a;
                }),
              }));
              showToast(`تم تحديث مادة "${sub.nameEn}" بنجاح.`);
            }}
            onAssignDoctorSubjects={(doctorCode, subjectIds) => {
              const doc = state.accounts.find((a) => a.code === doctorCode);
              if (!doc) return;
              const selectedSet = new Set(subjectIds);
              setState((prev) => ({
                ...prev,
                accounts: prev.accounts.map((a) =>
                  a.code === doctorCode
                    ? { ...a, assignedSubjectIds: subjectIds }
                    : a
                ),
                subjects: prev.subjects.map((s) => {
                  if (selectedSet.has(s.id)) {
                    return { ...s, doctorCode: doc.code, doctorNameAr: doc.nameAr };
                  }
                  if (s.doctorCode === doc.code && !selectedSet.has(s.id)) {
                    return { ...s, doctorCode: "", doctorNameAr: "غير معيّن" };
                  }
                  return s;
                }),
              }));
              showToast(`تم تحديث مواد ${doc.nameAr} (${subjectIds.length} مواد).`);
            }}
            onToggleCodeActive={(code) => {
              setState((prev) => ({
                ...prev,
                accounts: prev.accounts.map((a) =>
                  a.code === code ? { ...a, isActive: a.isActive === false ? true : false } : a
                ),
              }));
              showToast(`تم تغيير حالة الكود ${code}.`);
            }}
            onReissueCode={(oldCode) => {
              const target = state.accounts.find((a) => a.code === oldCode);
              if (!target) return null;
              const prefix = target.role === "doctor" ? "DOC" : "STU";
              let seq = 100 + state.accounts.length;
              let newCode = `${prefix}-${seq}`;
              const used = new Set(state.accounts.map((a) => a.code.toUpperCase()));
              while (used.has(newCode)) {
                seq++;
                newCode = `${prefix}-${seq}`;
              }

              const clonedAcc: UserAccount = {
                ...target,
                code: newCode,
                isActive: true,
                badges: target.badges.filter((b) => b !== "كود مستبدل"),
              };

              setState((prev) => ({
                ...prev,
                accounts: [
                  clonedAcc,
                  ...prev.accounts.map((a) =>
                    a.code === oldCode
                      ? {
                          ...a,
                          isActive: false,
                          badges: a.badges.includes("كود مستبدل")
                            ? a.badges
                            : [...a.badges, "كود مستبدل"],
                        }
                      : a
                  ),
                ],
                cohortStudents: prev.cohortStudents.map((st) =>
                  st.code === oldCode ? { ...st, code: newCode } : st
                ),
                completions: prev.completions.map((c) =>
                  c.studentCode === oldCode ? { ...c, studentCode: newCode } : c
                ),
                errorBank: prev.errorBank.map((e) =>
                  e.studentCode === oldCode ? { ...e, studentCode: newCode } : e
                ),
                archiveEntries: prev.archiveEntries.map((ar) =>
                  ar.authorCode === oldCode ? { ...ar, authorCode: newCode } : ar
                ),
                subjects: prev.subjects.map((sub) =>
                  sub.doctorCode === oldCode ? { ...sub, doctorCode: newCode } : sub
                ),
                lessons: prev.lessons.map((les) =>
                  les.authorCode === oldCode ? { ...les, authorCode: newCode } : les
                ),
                studentProfiles: prev.studentProfiles?.[oldCode]
                  ? {
                      ...prev.studentProfiles,
                      [newCode]: prev.studentProfiles[oldCode],
                    }
                  : prev.studentProfiles,
              }));
              showToast(`تم إصدار الكود الجديد ${newCode} وإيقاف ${oldCode} فوراً مع حفظ كامل السجل.`);
              return newCode;
            }}
            onUpdateStudentAccount={(code, updates) => {
              setState((prev) => ({
                ...prev,
                accounts: prev.accounts.map((a) =>
                  a.code === code
                    ? {
                        ...a,
                        nameAr: updates.nameAr,
                        year: updates.year,
                        semester: updates.semester,
                      }
                    : a
                ),
                cohortStudents: prev.cohortStudents.map((st) =>
                  st.code === code
                    ? {
                        ...st,
                        nameAr: updates.nameAr,
                        year: updates.year,
                        semester: updates.semester,
                      }
                    : st
                ),
              }));
              showToast("تم تعديل بيانات الطالب دون تغيير كوده أو فقدان درجاته.");
            }}
            onRecordBackupDownloaded={(isoDate) => {
              setState((prev) => ({ ...prev, lastBackupAt: isoDate }));
            }}
            onPromoteCohort={(sourceYear) => {
              const nextYear = (sourceYear + 1) as 2 | 3 | 4;
              const promotedCodes = new Set(
                state.accounts
                  .filter(
                    (a) => a.role === "student" && a.year === sourceYear && a.isActive !== false
                  )
                  .map((a) => a.code)
              );
              const monthMeta = getCurrentMonthMeta();
              const cohortSnapshotEntry: ArchiveEntry = {
                id: `arch-promo-${Date.now().toString(36)}`,
                academicYear: state.academicYearLabel || monthMeta.academicYear,
                year: sourceYear,
                semester: 2,
                monthKey: monthMeta.key,
                monthLabelAr: monthMeta.labelAr,
                subjectId: "cohort-promotion",
                subjectNameAr: `ترحيل ${YEAR_LABELS[sourceYear]}`,
                unitOrReportName: `أرشيف درجات ${YEAR_LABELS[sourceYear]} (${promotedCodes.size} طالب)`,
                itemType: "student_report",
                version: 1,
                authorCode: currentUser.code,
                authorNameAr: currentUser.nameAr,
                createdAt: new Date().toISOString(),
                synced: isOnline,
                payloadSummaryAr: `حُفظت سجلات ${YEAR_LABELS[sourceYear]} منفصلة قبل نقل الطلاب إلى ${YEAR_LABELS[nextYear]}.`,
              };

              setState((prev) => ({
                ...prev,
                accounts: prev.accounts.map((a) =>
                  promotedCodes.has(a.code) ? { ...a, year: nextYear, semester: 1 } : a
                ),
                cohortStudents: prev.cohortStudents.map((st) =>
                  promotedCodes.has(st.code)
                    ? {
                        ...st,
                        year: nextYear,
                        semester: 1,
                        completionPct: 0,
                        avgScore: 0,
                        avgPronunciation: 0,
                        avgDialogue: 0,
                        avgSummary: 0,
                        masteryCount: 0,
                      }
                    : st
                ),
                completions: prev.completions.map((c) =>
                  promotedCodes.has(c.studentCode) && !c.archivedCohort
                    ? {
                        ...c,
                        archivedCohort: true,
                        academicYear: prev.academicYearLabel || monthMeta.academicYear,
                      }
                    : c
                ),
                archiveEntries: [cohortSnapshotEntry, ...prev.archiveEntries],
              }));
              showToast(`تم نقل ${promotedCodes.size} طالب إلى ${YEAR_LABELS[nextYear]} وحفظ درجاتهم السابقة في الأرشيف.`);
            }}
            onUpdateFontScale={(scale) => {
              setState((prev) => ({ ...prev, fontScale: scale }));
              showToast("تم تحديث حجم الخط.");
            }}
            onUpdateSpeechSpeed={(speed) => {
              setState((prev) => ({ ...prev, speechSpeed: speed }));
              showToast("تم تحديث سرعة الصوت.");
            }}
            onBulkAddStudents={(students) => {
              setState((prev) => {
                const existingCodes = new Set(prev.accounts.map((a) => a.code.toUpperCase()));
                const newStudents = students
                  .filter((s) => !existingCodes.has(s.code.toUpperCase()))
                  .map((s) => ({ ...s, isDemo: false }));
                const newCohort = newStudents.map((acc) => ({
                  code: acc.code,
                  nameAr: acc.nameAr,
                  year: acc.year,
                  semester: acc.semester,
                  cefr: acc.cefr,
                  xp: 0,
                  streak: 0,
                  completionPct: 0,
                  avgScore: 0,
                  avgPronunciation: 0,
                  avgDialogue: 0,
                  avgSummary: 0,
                  masteryCount: 0,
                  isDemo: false,
                }));
                return {
                  ...prev,
                  accounts: [...newStudents, ...prev.accounts],
                  cohortStudents: [...newCohort, ...prev.cohortStudents],
                };
              });
              showToast(`تم استيراد ${students.length} طالب بنجاح.`);
            }}
            onAddStudentCode={(acc) => {
              const cleanAcc: UserAccount = { ...acc, isDemo: false };
              setState((prev) => ({
                ...prev,
                accounts: [cleanAcc, ...prev.accounts],
                cohortStudents: [
                  {
                    code: cleanAcc.code,
                    nameAr: cleanAcc.nameAr,
                    year: cleanAcc.year,
                    semester: cleanAcc.semester,
                    cefr: cleanAcc.cefr,
                    xp: 0,
                    streak: 0,
                    completionPct: 0,
                    avgScore: 0,
                    avgPronunciation: 0,
                    avgDialogue: 0,
                    avgSummary: 0,
                    masteryCount: 0,
                    isDemo: false,
                  },
                  ...prev.cohortStudents,
                ],
              }));
              showToast(`تم إصدار كود ${cleanAcc.code} للطالب ${cleanAcc.nameAr}`);
            }}
            onPublishStory={(story) => {
              const monthMeta = getCurrentMonthMeta();
              const resolvedStatus: "draft" | "published" =
                story.approvalStatus === "draft" ? "draft" : "published";
              const cleanStory: LessonPackage = {
                ...story,
                isDemo: false,
                approvalStatus: resolvedStatus,
                reviewedByStaff: true,
              };
              const arch: ArchiveEntry | null =
                resolvedStatus === "published"
                  ? {
                      id: `arch-st-${Date.now().toString(36)}`,
                      academicYear: monthMeta.academicYear,
                      year: cleanStory.year,
                      semester: cleanStory.semester,
                      monthKey: monthMeta.key,
                      monthLabelAr: monthMeta.labelAr,
                      subjectId: cleanStory.subjectId,
                      subjectNameAr: `القصص: ${cleanStory.storySectionAr || "قصصي"}`,
                      unitOrReportName: `${cleanStory.titleAr} (${cleanStory.storyCefrRange || cleanStory.cefr})`,
                      itemType: "story_pack",
                      version: 1,
                      authorCode: currentUser.code,
                      authorNameAr: currentUser.nameAr,
                      createdAt: new Date().toISOString(),
                      synced: isOnline,
                      payloadSummaryAr: `قصة تفاعلية (${cleanStory.listeningTargetSeconds}ث · ${cleanStory.vocabulary.length} مفردات · القاعدة: ${cleanStory.targetGrammarLabel || cleanStory.grammarRule.titleAr}).`,
                      lessonSnapshot: cleanStory,
                      isDemo: false,
                    }
                  : null;
              setState((prev) => {
                const exists = prev.lessons.some((l) => l.id === cleanStory.id);
                return {
                  ...prev,
                  lessons: exists
                    ? prev.lessons.map((l) => (l.id === cleanStory.id ? cleanStory : l))
                    : [cleanStory, ...prev.lessons],
                  unlockedStoryIds: prev.unlockedStoryIds.includes(cleanStory.id)
                    ? prev.unlockedStoryIds
                    : [...prev.unlockedStoryIds, cleanStory.id],
                  archiveEntries: arch ? [arch, ...prev.archiveEntries] : prev.archiveEntries,
                };
              });
              showToast(
                resolvedStatus === "draft"
                  ? `تم حفظ القصة "${cleanStory.titleAr}" كمسودة في قصصي.`
                  : `تم نشر القصة "${cleanStory.titleAr}" لطلابك وأرشفتها في ${monthMeta.labelAr}`
              );
            }}
            onCreateManualFolder={(folder: ManualArchiveFolder) => {
              setState((prev) => ({
                ...prev,
                manualFolders: [folder, ...prev.manualFolders],
              }));
              showToast(`تم إنشاء المجلد "${folder.folderName}"`);
            }}
            onRenameArchiveEntry={(entryId, newName) => {
              setState((prev) => ({
                ...prev,
                archiveEntries: prev.archiveEntries.map((e) =>
                  e.id === entryId ? { ...e, unitOrReportName: newName } : e
                ),
              }));
              showToast("تمت إعادة تسمية العنصر في الأرشيف.");
            }}
            onMoveArchiveEntry={(entryId, monthKey, monthLabel) => {
              setState((prev) => ({
                ...prev,
                archiveEntries: prev.archiveEntries.map((e) =>
                  e.id === entryId ? { ...e, monthKey, monthLabelAr: monthLabel } : e
                ),
              }));
              showToast(`تم النقل إلى ${monthLabel}`);
            }}
            onDeleteArchiveEntry={(entryId) => {
              setState((prev) => ({
                ...prev,
                archiveEntries: prev.archiveEntries.filter((e) => e.id !== entryId),
              }));
              showToast("تم الحذف من الأرشيف.");
            }}
            onRestoreArchiveVersion={(entry) => {
              if (!entry.lessonSnapshot) return;
              const restored = {
                ...entry.lessonSnapshot,
                id: `les-restored-${Date.now().toString(36)}`,
                version: entry.version + 1,
                publishedAt: new Date().toISOString().slice(0, 10),
              };
              setState((prev) => ({
                ...prev,
                lessons: [restored, ...prev.lessons],
              }));
              showToast(`تم استرجاع النسخة v${entry.version} كوحدة نشطة للطلاب.`);
            }}
            onToggleLockSemester={(semesterKey) => {
              setState((prev) => ({
                ...prev,
                lockedSemesters: prev.lockedSemesters.includes(semesterKey)
                  ? prev.lockedSemesters.filter((k) => k !== semesterKey)
                  : [...prev.lockedSemesters, semesterKey],
              }));
              showToast("تم تحديث حالة قفل الفصل في الأرشيف.");
            }}
            onImportBackup={(jsonText) => {
              try {
                const parsed = JSON.parse(jsonText) as EnglishLabState;
                if (parsed && Array.isArray(parsed.lessons) && Array.isArray(parsed.archiveEntries)) {
                  setState(parsed);
                  showToast("تمت استعادة النسخة الاحتياطية الكاملة بنجاح.");
                } else {
                  showToast("ملف النسخة الاحتياطية غير مطابق.");
                }
              } catch {
                showToast("تعذّر قراءة ملف النسخة الاحتياطية.");
              }
            }}
            onOpenUserGuide={() => setShowUserGuide(true)}
          />
        )}
      </main>

      {/* MOBILE BOTTOM TAB BAR (Thumb Zone, total sticky <= 15% height) */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 w-full max-w-full z-30 h-16 pb-safe bg-white/95 backdrop-blur-md border-t border-slate-200">
        {currentUser.role === "student" ? (
          <div className="grid grid-cols-5 h-full w-full items-center">
            {(
              [
                { id: "home", label: "اليوم", icon: Home },
                { id: "curriculum", label: "المواد", icon: BookOpen },
                { id: "stories", label: "القصص", icon: Headphones },
                { id: "errors", label: "المراجعة", icon: ShieldAlert },
                { id: "progress", label: "تقدمي", icon: Compass },
              ] as Array<{ id: StudentTab; label: string; icon: typeof Home }>
            ).map((t) => {
              const Icon = t.icon;
              const active = studentTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setStudentTab(t.id)}
                  className={`flex flex-col items-center justify-center h-full text-[10px] font-semibold ${
                    active ? "text-[#0F294A]" : "text-slate-500"
                  }`}
                >
                  <Icon className={`w-5 h-5 ${active ? "text-emerald-700" : ""}`} />
                  <span className="mt-0.5 truncate max-w-full px-0.5">{t.label}</span>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="grid grid-cols-3 h-full w-full items-center">
            {(
              (isHead
                ? [
                    { id: "manage", label: "شؤون القسم", icon: Settings },
                    { id: "analytics", label: "متابعة طلابي", icon: BarChart3 },
                    { id: "my_subject", label: "مادتي", icon: BookOpen },
                  ]
                : currentUser.role === "doctor"
                ? [
                    { id: "my_subject", label: "مادتي", icon: BookOpen },
                    { id: "analytics", label: "متابعة طلابي", icon: BarChart3 },
                    { id: "account", label: "حسابي", icon: UserCheck },
                  ]
                : [
                    { id: "analytics", label: "الاطلاع", icon: BarChart3 },
                    { id: "archive", label: "الأرشيف", icon: Archive },
                    { id: "account", label: "حسابي", icon: UserCheck },
                  ]
              ) as Array<{ id: StaffTab; label: string; icon: typeof BarChart3 }>
            ).map((t) => {
              const Icon = t.icon;
              const active = staffTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setStaffTab(t.id)}
                  className={`flex flex-col items-center justify-center h-full min-w-0 text-[10px] font-semibold ${
                    active ? "text-[#0F294A]" : "text-slate-500"
                  }`}
                >
                  <Icon className={`w-5 h-5 shrink-0 ${active ? "text-emerald-700" : ""}`} />
                  <span className="mt-0.5 truncate max-w-full px-0.5">{t.label}</span>
                </button>
              );
            })}
          </div>
        )}
      </nav>

      {/* INTERACTIVE LESSON / STORY PLAYER MODAL */}
      {activeLesson && (
        <LessonPlayerModal
          lesson={activeLesson.lesson}
          subjectNameAr={
            state.subjects.find((s) => s.id === activeLesson.lesson.subjectId)?.nameAr ||
            activeLesson.lesson.storySectionAr ||
            "مقرر جامعي"
          }
          user={currentUser}
          isOnline={isOnline}
          geminiRemaining={geminiRemaining}
          geminiCache={state.geminiCache}
          dictionary={state.dictionary}
          unifiedDictionary={unifiedDictionary}
          remediateQuestionIds={activeLesson.remediateIds}
          initialSpeedMode={state.speechSpeed || "normal"}
          trainingTier={
            state.studentProfiles?.[currentUser.code]?.trainingTier || "standard"
          }
          isDownloaded={state.downloadedLessonIds.includes(activeLesson.lesson.id)}
          attemptsUsed={
            state.completions.filter(
              (c) =>
                c.studentCode === currentUser.code &&
                c.lessonId === activeLesson.lesson.id &&
                !c.isPractice
            ).length
          }
          onToggleDownload={(lessonId) => {
            setState((prev) => {
              const exists = prev.downloadedLessonIds.includes(lessonId);
              return {
                ...prev,
                downloadedLessonIds: exists
                  ? prev.downloadedLessonIds.filter((id) => id !== lessonId)
                  : [...prev.downloadedLessonIds, lessonId],
              };
            });
            showToast(
              state.downloadedLessonIds.includes(activeLesson.lesson.id)
                ? "تم حذف الدرس من المحفوظ دون إنترنت."
                : "تم الحفظ دون إنترنت على جهازك بنجاح."
            );
          }}
          onClose={() => setActiveLesson(null)}
          onAddToDictionary={handleAddToDictionary}
          onSavePhraseToDictionary={(phraseEn, phraseAr, lessonObj) =>
            handleSavePhraseToDictionary(
              phraseEn,
              phraseAr,
              lessonObj.titleAr,
              lessonObj.year,
              lessonObj.cefr
            )
          }
          onUpdateWordStatus={handleUpdateWordStatus}
          onMarkWordSrs={handleMarkWordSrs}
          onRecordWordPronunciation={handleRecordWordPronunciation}
          onSaveLastRecording={handleSaveLastRecording}
          onCompleteGrammarDrill={handleCompleteGrammarDrill}
          onConsumeGeminiQuota={handleConsumeGeminiQuota}
          onCompleteLesson={handleCompleteLesson}
        />
      )}

      {/* FIRST-ENTRY & ON-DEMAND DEVICE VOICE CHECK MODAL (US / UK Web Speech) */}
      {showVoiceCheck && (
        <VoiceCheckModal
          initialAccent={currentUser.accent}
          initialSpeed={state.speechSpeed || "normal"}
          onSaveResult={handleSaveVoiceCheck}
          onClose={() => {
            const dev = inspectDeviceVoices();
            setState((prev) => ({
              ...prev,
              voiceCheck: prev.voiceCheck || {
                completed: true,
                testedAt: new Date().toISOString(),
                hasUS: dev.hasUS,
                hasUK: dev.hasUK,
                usVoiceName: dev.usVoiceName,
                ukVoiceName: dev.ukVoiceName,
                preferredAccent: currentUser.accent,
              },
            }));
            setShowVoiceCheck(false);
          }}
        />
      )}

      {showUserGuide && (
        <UserGuideModal
          initialSection={
            (isHead ? "head" : currentUser.role === "doctor" ? "doctor" : "student") as GuideSectionId
          }
          onClose={() => setShowUserGuide(false)}
        />
      )}

      {/* NON-BLOCKING TOAST */}
      {toastMsg && (
        <div className="fixed bottom-16 md:bottom-6 left-4 right-4 sm:left-auto sm:right-6 z-40 max-w-md bg-[#0F294A] text-white px-4 py-3 rounded-xl shadow-lg text-xs font-semibold flex items-center justify-between gap-3">
          <span>{toastMsg}</span>
          <button
            type="button"
            onClick={() => setToastMsg(null)}
            className="text-white/70 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
}
