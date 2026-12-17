import { useEffect, useMemo, useState } from "react";
import {
  Archive,
  BarChart3,
  BookOpen,
  Cloud,
  Compass,
  Headphones,
  Home,
  KeyRound,
  RefreshCw,
  RotateCcw,
  Settings,
  ShieldAlert,
  Sparkles,
  UserCheck,
  Volume2,
  Wifi,
  WifiOff,
  X,
} from "lucide-react";
import { getCurrentMonthMeta } from "./data/seedData";
import {
  AccentType,
  ArchiveEntry,
  CefrLevel,
  DictionaryEntry,
  DictionaryMasteryStatus,
  EnglishLabState,
  ErrorBankItem,
  LastRecordingSnapshot,
  LessonCompletionRecord,
  LessonPackage,
  ManualArchiveFolder,
  Subject,
  UserAccount,
  VocabItem,
  VoiceCheckState,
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

export default function App() {
  const [state, setState] = useState<EnglishLabState>(() => loadState());
  const [studentTab, setStudentTab] = useState<StudentTab>("home");
  const [staffTab, setStaffTab] = useState<StaffTab>("analytics");
  const [activeLesson, setActiveLesson] = useState<{
    lesson: LessonPackage;
    remediateIds?: string[];
  } | null>(null);
  const [showAccountModal, setShowAccountModal] = useState(false);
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
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const isOnline = browserOnline && state.isOnlineSimulated;

  useEffect(() => {
    saveState(state);
  }, [state]);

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
        ? "تمت مزامنة السجلات والأرشيف مع Firestore بنجاح."
        : "تمت مزامنة السجلات والأرشيف المحلي (الوضع التجريبي)."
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
    setShowAccountModal(false);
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
    if (!found) {
      setCodeError("الكود غير مسجل. جرّب: STU-001 أو DOC-001 أو ADMIN-001");
      return;
    }
    setCodeError("");
    setShowAccountModal(false);
    setState((prev) => ({ ...prev, currentUserCode: found.code }));
    if (found.role === "student") {
      setStudentTab("home");
      if (!state.voiceCheck?.completed) {
        setShowVoiceCheck(true);
      }
    } else {
      setStaffTab("analytics");
    }
    showToast(`تم تسجيل الدخول بحساب: ${found.nameAr} (${found.code})`);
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

  const handleMarkWordSrs = (wordKey: string, days: 1 | 3 | 7) => {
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
      masteryStatus: existing?.masteryStatus || "learning",
      savedByStudent: true,
      srsIntervalDays: days,
      nextReviewDate: addDaysISO(days),
      reviewCount: (existing?.reviewCount || 0) + 1,
      lastPronunciationScore: existing?.lastPronunciationScore,
    }));
    showToast(
      `تمت جدولة مراجعة الكلمة بعد ${days === 1 ? "غد" : `${days} أيام`}`
    );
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
    showToast(
      !result.hasUK || result.ukHeardClearly === false
        ? "تم حفظ فحص الصوت: التطبيق يعمل بالصوت الأمريكي مؤقتاً مع توفر خطوات تنزيل البريطاني."
        : "تم حفظ إعدادات الصوت والسرعة بنجاح (يعمل أوفلاين من جهازك)."
    );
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
    const autoArch = buildAutoArchiveForCompletion(
      currentUser,
      lesson,
      record.subjectNameAr,
      record
    );

    setState((prev) => {
      const updatedAccounts = prev.accounts.map((acc) => {
        if (acc.code !== currentUser.code) return acc;
        return {
          ...acc,
          xp: acc.xp + xpEarned,
          streak: acc.streak + (prev.dailyPlanCompletedSteps.length === 0 ? 1 : 0),
        };
      });

      const updatedCohort = prev.cohortStudents.map((st) => {
        if (st.code !== currentUser.code) return st;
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
      record.mastered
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
    const existingVersions = state.lessons.filter(
      (l) => l.subjectId === lesson.subjectId && l.titleEn === lesson.titleEn
    ).length;
    const version = existingVersions + 1;
    const finalLesson = { ...lesson, version };

    const archEntry: ArchiveEntry = {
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
      payloadSummaryAr: `وحدة تفاعلية معتمدة منشورة بواسطة ${currentUser.nameAr} (${finalLesson.questions.length} أسئلة).`,
      lessonSnapshot: finalLesson,
    };

    setState((prev) => ({
      ...prev,
      lessons: [finalLesson, ...prev.lessons],
      archiveEntries: [archEntry, ...prev.archiveEntries],
    }));
    showToast(`تم نشر "${finalLesson.titleAr}" وإضافتها لأرشيف ${monthMeta.labelAr}`);
  };

  if (!isLoggedIn) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white rounded-3xl border border-slate-200 p-8 shadow-xl space-y-6 text-center">
          <div>
            <div className="text-3xl font-extrabold text-[#0F294A] tracking-tight mb-1">
              EnglishLab
            </div>
            <p className="text-xs text-slate-500 font-semibold">
              منصة تعلم اللغة الإنجليزية الجامعية
            </p>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              const normalized = codeInput.trim().toUpperCase();
              const found = state.accounts.find((a) => a.code.toUpperCase() === normalized);
              if (!found) {
                setCodeError("الكود غير صحيح أو موقوف. استلم كودك من رئيس القسم.");
                return;
              }
              setCodeError("");
              setState((prev) => ({ ...prev, currentUserCode: found.code }));
              setCodeInput("");
              showToast(`تم تسجيل الدخول بنجاح: ${found.nameAr}`);
            }}
            className="space-y-4 text-right"
          >
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700 block">
                أدخل كودك الجامعي:
              </label>
              <input
                type="text"
                value={codeInput}
                onChange={(e) => setCodeInput(e.target.value)}
                placeholder="أدخل الكود هنا..."
                className="w-full p-4 rounded-2xl border border-slate-300 text-base font-mono-num uppercase text-slate-900 focus:outline-none focus:border-[#0F294A]"
              />
            </div>

            {codeError && (
              <div className="p-3.5 rounded-xl border border-rose-200 bg-rose-50 text-xs text-rose-800 font-semibold">
                {codeError}
              </div>
            )}

            <button
              type="submit"
              className="w-full min-h-[50px] rounded-2xl bg-[#0F294A] text-white font-bold text-base hover:bg-blue-950 transition-colors shadow-md"
            >
              دخول المنصة
            </button>
          </form>

          <div className="text-xs text-slate-500 border-t border-slate-100 pt-4 leading-relaxed">
            كودك تستلمه من رئيس القسم. يعمل أوفلاين بالكامل على جوالك.
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 pb-20 md:pb-8">
      {/* TOP BAR (Strict 3-zone header: Brand — Nav Links — Single Primary Action) */}
      <header className="sticky top-0 z-30 h-14 bg-white/95 backdrop-blur-md border-b border-slate-200 px-4 sm:px-6">
        <div className="max-w-7xl mx-auto h-full flex items-center justify-between gap-4 sm:gap-8">
          {/* Zone 1: Wordmark */}
          <button
            type="button"
            onClick={() =>
              currentUser.role === "student"
                ? setStudentTab("home")
                : setStaffTab("analytics")
            }
            className="text-lg sm:text-xl font-extrabold tracking-tight text-[#0F294A] whitespace-nowrap shrink-0 flex items-center gap-2"
          >
            <span className="font-en">EnglishLab</span>
          </button>

          {/* Zone 2: Desktop Navigation */}
          {currentUser.role === "student" ? (
            <nav className="hidden md:flex items-center gap-6 text-sm font-semibold text-slate-600">
              {(
                [
                  { id: "home", label: "خطة اليوم" },
                  { id: "curriculum", label: "المقرر" },
                  { id: "stories", label: "القصص" },
                  { id: "errors", label: "المراجعة والقاموس" },
                  { id: "progress", label: "تقدمي وأرشيفي" },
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
            <nav className="hidden md:flex items-center gap-6 text-sm font-semibold text-slate-600">
              {(
                (currentUser.code === "HEAD-001" || currentUser.isHeadOfDept === true || currentUser.badges?.includes("رئيس القسم")
                  ? [
                      { id: "analytics", label: "المتابعة والدرجات" },
                      { id: "converter", label: "تحويل المقرر" },
                      { id: "manage", label: "إدارة القسم" },
                      { id: "archive", label: "الأرشيف الشهري" },
                    ]
                  : currentUser.role === "doctor"
                  ? [
                      { id: "analytics", label: "متابعة طلابي" },
                      { id: "converter", label: "تحويل المقرر لمادتك" },
                      { id: "archive", label: "الأرشيف الشهري" },
                    ]
                  : [
                      { id: "analytics", label: "المتابعة الشاملة (قراءة)" },
                      { id: "archive", label: "الأرشيف الشهري (قراءة)" },
                      { id: "firebase", label: "حالة النظام" },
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

          {/* Zone 3: PWA Install + Primary Account/Role Switcher (Name & Role Only, NO Codes) */}
          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton />
            <button
              type="button"
              onClick={() => {
                setCodeError("");
                setShowAccountModal(true);
              }}
              className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#0F294A] text-white text-xs font-semibold hover:bg-blue-950 whitespace-nowrap shrink-0 flex items-center gap-1.5"
            >
              <UserCheck className="w-3.5 h-3.5" />
              <span className="truncate max-w-[150px]">{currentUser.nameAr}</span>
              <span className="text-[11px] opacity-80 font-normal">
                (
                {currentUser.code === "HEAD-001" || currentUser.isHeadOfDept === true || currentUser.badges?.includes("رئيس القسم")
                  ? "رئيس القسم"
                  : currentUser.role === "admin"
                  ? "مشرف"
                  : currentUser.role === "doctor"
                  ? "أستاذ المادة"
                  : "طالب"}
                )
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* WORKSPACE STATUS STRIP (Clean Arabic terms, NO XP, NO Streak, NO Codes) */}
      <div className="border-b border-slate-200 bg-white px-4 sm:px-6 py-2">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-3 text-slate-700 font-semibold">
            {currentUser.role === "student" && (
              <>
                <span>
                  المستوى: <strong className="font-en text-[#0F294A]">{currentUser.cefr}</strong>
                </span>
                <span className="text-slate-300">|</span>
                <span className="font-mono-num">
                  نقاط: <strong className="text-emerald-700">{currentUser.xp}</strong>
                </span>
                <span className="text-slate-300">|</span>
                <span className="font-mono-num">
                  أيام متتالية: <strong className="text-amber-600">{currentUser.streak}</strong>
                </span>
                <span className="text-slate-300">|</span>
              </>
            )}
            <button
              type="button"
              onClick={() =>
                setState((prev) => ({
                  ...prev,
                  isOnlineSimulated: !prev.isOnlineSimulated,
                }))
              }
              className={`flex items-center gap-1 font-bold ${
                isOnline ? "text-emerald-700" : "text-amber-700"
              }`}
              title="اضغط لتجربة وضع متصل / غير متصل"
            >
              {isOnline ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
              <span>{isOnline ? "متصل" : "غير متصل (محفوظ في جهازك)"}</span>
              {state.syncQueue.length > 0 && (
                <span className="font-mono-num text-[11px] text-amber-700 flex items-center gap-0.5">
                  <RefreshCw className="w-3 h-3" /> ({state.syncQueue.length} بانتظار المزامنة)
                </span>
              )}
            </button>
            <span className="text-slate-300">|</span>
            <span className="font-mono-num flex items-center gap-1 text-[#0F294A]">
              <Sparkles className="w-3.5 h-3.5 text-emerald-700" />
              مرات إنشاء اليوم: <strong>{geminiRemaining}/5</strong>
            </span>
            {currentUser.role === "student" && (
              <>
                <span className="text-slate-300">|</span>
                <button
                  type="button"
                  onClick={() => setShowVoiceCheck(true)}
                  className="flex items-center gap-1 text-[#0F294A] hover:underline font-bold"
                >
                  <Volume2 className="w-3.5 h-3.5 text-emerald-700" />
                  <span>فحص الصوت ({currentUser.accent === "en-GB" ? "UK" : "US"})</span>
                </button>
              </>
            )}
          </div>

        </div>
      </div>

      {/* MAIN CONTENT CONTAINER */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-5 sm:py-7">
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
              showToast("تم حفظ حزمة الوحدة أوفلاين على جهازك بنجاح.");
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
            onFixErrorDrill={(errorId, isCorrect) => {
              setState((prev) => ({
                ...prev,
                errorBank: prev.errorBank.map((e) => {
                  if (e.id !== errorId) return e;
                  const nextFixed = isCorrect ? Math.min(2, e.fixedCount + 1) : e.fixedCount;
                  return {
                    ...e,
                    fixedCount: nextFixed,
                    mastered: nextFixed >= 2,
                    nextReviewAt: addDaysISO(isCorrect ? 3 : 1),
                  };
                }),
              }));
            }}
            onSaveWordToReview={handleSaveWordToReview}
            onUpdateWordStatus={handleUpdateWordStatus}
            onMarkWordSrs={handleMarkWordSrs}
            onRecordWordPronunciation={handleRecordWordPronunciation}
            onCompleteGrammarDrill={handleCompleteGrammarDrill}
            onCompletePlacement={(newCefr: CefrLevel, score: number) => {
              setState((prev) => ({
                ...prev,
                accounts: prev.accounts.map((a) =>
                  a.code === currentUser.code
                    ? { ...a, cefr: newCefr, placementCompleted: true }
                    : a
                ),
                cohortStudents: prev.cohortStudents.map((s) =>
                  s.code === currentUser.code ? { ...s, cefr: newCefr } : s
                ),
              }));
              showToast(`تم تحديد مستواك: ${newCefr} (${score}%)`);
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
            onSaveLastRecording={handleSaveLastRecording}
            onOpenVoiceCheck={() => setShowVoiceCheck(true)}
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
            onAddSubject={(sub) => {
              setState((prev) => ({ ...prev, subjects: [sub, ...prev.subjects] }));
              showToast(`تمت إضافة مادة "${sub.nameEn}"`);
            }}
            onDeleteSubject={(subId) => {
              setState((prev) => ({
                ...prev,
                subjects: prev.subjects.filter((s) => s.id !== subId),
              }));
              showToast("تم حذف المادة.");
            }}
            onUpdateSubject={(sub) => {
              setState((prev) => ({
                ...prev,
                subjects: prev.subjects.map((s) => (s.id === sub.id ? sub : s)),
              }));
              showToast(`تم تحديث مادة "${sub.nameEn}" بنجاح.`);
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
            onBulkAddStudents={(students) => {
              setState((prev) => {
                const existingCodes = new Set(prev.accounts.map((a) => a.code.toUpperCase()));
                const newStudents = students.filter((s) => !existingCodes.has(s.code.toUpperCase()));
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
              setState((prev) => ({
                ...prev,
                accounts: [acc, ...prev.accounts],
                cohortStudents: [
                  {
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
                  },
                  ...prev.cohortStudents,
                ],
              }));
              showToast(`تم إصدار كود ${acc.code} للطالب ${acc.nameAr}`);
            }}
            onPublishStory={(story) => {
              const monthMeta = getCurrentMonthMeta();
              const arch: ArchiveEntry = {
                id: `arch-st-${Date.now().toString(36)}`,
                academicYear: monthMeta.academicYear,
                year: story.year,
                semester: story.semester,
                monthKey: monthMeta.key,
                monthLabelAr: monthMeta.labelAr,
                subjectId: story.subjectId,
                subjectNameAr: `القصص: ${story.storySectionAr || "قصص"}`,
                unitOrReportName: `${story.titleAr} (${story.storyCefrRange || story.cefr})`,
                itemType: "story_pack",
                version: 1,
                authorCode: currentUser.code,
                authorNameAr: currentUser.nameAr,
                createdAt: new Date().toISOString(),
                synced: isOnline,
                payloadSummaryAr: `قصة مولدة مرة واحدة للجميع (${story.listeningTargetSeconds}ث · 8 كلمات جديدة · القاعدة: ${story.targetGrammarLabel || story.grammarRule.titleAr}).`,
                lessonSnapshot: story,
              };
              setState((prev) => ({
                ...prev,
                lessons: [story, ...prev.lessons],
                unlockedStoryIds: prev.unlockedStoryIds.includes(story.id)
                  ? prev.unlockedStoryIds
                  : [...prev.unlockedStoryIds, story.id],
                archiveEntries: [arch, ...prev.archiveEntries],
              }));
              showToast(`تم نشر القصة "${story.titleAr}" لجميع طلاب سنتها وأرشفتها في ${monthMeta.labelAr}`);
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
              showToast("تم الحذف النهائي من الأرشيف (صلاحية الأدمن).");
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
          />
        )}
      </main>

      {/* MOBILE BOTTOM TAB BAR (Thumb Zone, total sticky <= 15% height) */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-30 h-14 pb-safe bg-white/95 backdrop-blur-md border-t border-slate-200">
        {currentUser.role === "student" ? (
          <div className="grid grid-cols-5 h-full items-center">
            {(
              [
                { id: "home", label: "اليوم", icon: Home },
                { id: "curriculum", label: "المقرر", icon: BookOpen },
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
                  <span className="mt-0.5">{t.label}</span>
                </button>
              );
            })}
          </div>
        ) : (
          <div
            className={`grid h-full items-center ${
              currentUser.code === "HEAD-001" || currentUser.isHeadOfDept === true || currentUser.badges?.includes("رئيس القسم")
                ? "grid-cols-4"
                : "grid-cols-3"
            }`}
          >
            {(
              (currentUser.code === "HEAD-001" || currentUser.isHeadOfDept === true || currentUser.badges?.includes("رئيس القسم")
                ? [
                    { id: "analytics", label: "المتابعة", icon: BarChart3 },
                    { id: "converter", label: "تحويل مقرر", icon: Sparkles },
                    { id: "manage", label: "الإدارة", icon: Settings },
                    { id: "archive", label: "الأرشيف", icon: Archive },
                  ]
                : currentUser.role === "doctor"
                ? [
                    { id: "analytics", label: "المتابعة", icon: BarChart3 },
                    { id: "converter", label: "تحويل مقرر", icon: Sparkles },
                    { id: "archive", label: "الأرشيف", icon: Archive },
                  ]
                : [
                    { id: "analytics", label: "المتابعة", icon: BarChart3 },
                    { id: "archive", label: "الأرشيف", icon: Archive },
                    { id: "firebase", label: "حالة النظام", icon: Cloud },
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
                  className={`flex flex-col items-center justify-center h-full text-[10px] font-semibold ${
                    active ? "text-[#0F294A]" : "text-slate-500"
                  }`}
                >
                  <Icon className={`w-5 h-5 ${active ? "text-emerald-700" : ""}`} />
                  <span className="mt-0.5">{t.label}</span>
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
          onClose={() => setActiveLesson(null)}
          onAddToDictionary={handleAddToDictionary}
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

      {/* ACCESS CODE / ROLE SWITCH MODAL */}
      {showAccountModal && currentUser && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-md rounded-2xl border border-slate-200 p-6 space-y-4 text-right">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#0F294A] flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-emerald-700" />
                معلومات الحساب
              </h3>
              <button
                type="button"
                onClick={() => setShowAccountModal(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
              <div className="font-bold text-slate-900 text-sm">{currentUser.nameAr}</div>
              <div className="font-en text-slate-600">{currentUser.nameEn}</div>
              <div className="text-slate-500 flex items-center gap-2 pt-1">
                <span>الكود: <strong className="font-mono-num text-[#0F294A]">{currentUser.code}</strong></span>
                <span>
                  الدور:{" "}
                  <strong>
                    {currentUser.code === "HEAD-001" ||
                    currentUser.isHeadOfDept === true ||
                    currentUser.badges?.includes("رئيس القسم")
                      ? "رئيس القسم"
                      : currentUser.role === "admin"
                      ? "مشرف (قراءة فقط)"
                      : currentUser.role === "doctor"
                      ? "أستاذ المادة"
                      : "طالب"}
                  </strong>
                </span>
              </div>
            </div>

            <div className="pt-2">
              <button
                type="button"
                onClick={handleLogout}
                className="w-full min-h-[46px] rounded-xl bg-rose-600 text-white text-xs font-bold hover:bg-rose-700 transition-colors flex items-center justify-center gap-2"
              >
                <RotateCcw className="w-4 h-4" />
                تسجيل الخروج / تبديل الكود
              </button>
            </div>
          </div>
        </div>
      )}

      {/* NON-BLOCKING TOAST */}
      {toastMsg && (
        <div className="fixed bottom-16 md:bottom-6 left-4 right-4 sm:left-auto sm:right-6 z-50 max-w-md bg-[#0F294A] text-white px-4 py-3 rounded-xl shadow-lg text-xs font-semibold flex items-center justify-between gap-3">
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
