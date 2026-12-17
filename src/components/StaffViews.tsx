import React, { useMemo, useState } from "react";
import {
  Archive,
  BarChart3,
  BookPlus,
  CheckCircle2,
  Eye,
  KeyRound,
  Plus,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  Users,
} from "lucide-react";
import { MONTH_OPTIONS, SEMESTER_LABELS, YEAR_LABELS } from "../data/seedData";
import {
  ArchiveEntry,
  CefrLevel,
  EnglishLabState,
  LessonPackage,
  ManualArchiveFolder,
  Subject,
  UserAccount,
} from "../types/englishlab";
import { ArchiveTreeView } from "./ArchiveTreeView";
import { CourseConverterPanel } from "./CourseConverterPanel";
import { AdminFirebaseSettings } from "./AdminFirebaseSettings";
import { exportJsonDownload } from "../services/storageService";
import { buildLocalFallbackStory, hashString } from "../services/geminiClient";
import { FirebaseRuntimeStatus } from "../services/firebaseService";

export type StaffTab = "analytics" | "converter" | "manage" | "archive" | "firebase";

interface StaffViewsProps {
  tab: StaffTab;
  state: EnglishLabState;
  user: UserAccount;
  isOnline: boolean;
  serverHealth: { geminiConfigured: boolean; model: string } | null;
  firebaseStatus: FirebaseRuntimeStatus;
  onRefreshFirebaseStatus: (next: FirebaseRuntimeStatus) => void;
  onFlushSyncQueue: () => void;
  onNotify: (msg: string) => void;
  onConsumeGeminiQuota: (cacheKey?: string, cacheValue?: unknown, fromCache?: boolean) => void;
  onSaveRawToArchive: (rawText: string, subject: Subject, unitTitle: string) => void;
  onPublishLesson: (lesson: LessonPackage) => void;
  onPreviewLesson: (lesson: LessonPackage) => void;
  onAddSubject: (subject: Subject) => void;
  onDeleteSubject: (subjectId: string) => void;
  onAddStudentCode: (acc: UserAccount) => void;
  onPublishStory: (story: LessonPackage) => void;
  onCreateManualFolder: (folder: ManualArchiveFolder) => void;
  onRenameArchiveEntry: (entryId: string, newName: string) => void;
  onMoveArchiveEntry: (entryId: string, monthKey: string, monthLabel: string) => void;
  onDeleteArchiveEntry: (entryId: string) => void;
  onRestoreArchiveVersion: (entry: ArchiveEntry) => void;
  onToggleLockSemester: (semesterKey: string) => void;
  onImportBackup: (jsonText: string) => void;
}

export const StaffViews: React.FC<StaffViewsProps> = ({
  tab,
  state,
  user,
  isOnline,
  serverHealth,
  firebaseStatus,
  onRefreshFirebaseStatus,
  onFlushSyncQueue,
  onNotify,
  onConsumeGeminiQuota,
  onSaveRawToArchive,
  onPublishLesson,
  onPreviewLesson,
  onAddSubject,
  onDeleteSubject,
  onAddStudentCode,
  onPublishStory,
  onCreateManualFolder,
  onRenameArchiveEntry,
  onMoveArchiveEntry,
  onDeleteArchiveEntry,
  onRestoreArchiveVersion,
  onToggleLockSemester,
  onImportBackup,
}) => {
  const isAdmin = user.role === "admin";
  const [filterYear, setFilterYear] = useState<string>(isAdmin ? "all" : String(user.year));
  const [filterSemester, setFilterSemester] = useState<string>("all");
  const [filterMonth, setFilterMonth] = useState<string>("all");
  const [filterSubject, setFilterSubject] = useState<string>("all");

  // Add Subject form (Admin)
  const [newSubEn, setNewSubEn] = useState("");
  const [newSubAr, setNewSubAr] = useState("");
  const [newSubYear, setNewSubYear] = useState<1 | 2 | 3 | 4>(1);
  const [newSubSem, setNewSubSem] = useState<1 | 2>(1);
  const [newSubDoc, setNewSubDoc] = useState("د. طارق الهمداني");

  // Add Student Code form (Admin)
  const [newStuCode, setNewStuCode] = useState("");
  const [newStuName, setNewStuName] = useState("");
  const [newStuYear, setNewStuYear] = useState<1 | 2 | 3 | 4>(1);

  // AI Story & Course-Simulation Generator (Admin/Doctor — generated once for all students)
  const curriculumUnits = useMemo(
    () => state.lessons.filter((l) => l.kind === "curriculum"),
    [state.lessons]
  );
  const [genStoryType, setGenStoryType] = useState<"sami" | "thriller" | "course_sim">("sami");
  const [genYear, setGenYear] = useState<1 | 2 | 3 | 4>(1);
  const [genCefrRange, setGenCefrRange] = useState("A1-A2");
  const [genTargetWords, setGenTargetWords] = useState(
    "market, street, corner, straight, turn, station, narrow, reach"
  );
  const [genTargetGrammar, setGenTargetGrammar] = useState("Past Simple + Asking Directions");
  const [genSeconds, setGenSeconds] = useState(75);
  const [genSituation, setGenSituation] = useState("Sami asks for directions in the old market");
  const [genCourseUnitId, setGenCourseUnitId] = useState<string>(curriculumUnits[0]?.id || "");
  const [generatingStory, setGeneratingStory] = useState(false);
  const [storyGenNotice, setStoryGenNotice] = useState<string | null>(null);
  const [draftStory, setDraftStory] = useState<LessonPackage | null>(null);
  const [storyPublishedDone, setStoryPublishedDone] = useState(false);

  const geminiRemaining = Math.max(
    0,
    state.geminiQuota.dailyLimit - state.geminiQuota.usedToday
  );

  const visibleSubjects = useMemo(() => {
    return state.subjects.filter((s) => {
      if (!isAdmin && user.assignedSubjectIds && !user.assignedSubjectIds.includes(s.id)) {
        return false;
      }
      if (filterYear !== "all" && String(s.year) !== filterYear) return false;
      if (filterSemester !== "all" && String(s.semester) !== filterSemester) return false;
      return true;
    });
  }, [state.subjects, isAdmin, user, filterYear, filterSemester]);

  const visibleCohort = useMemo(() => {
    return state.cohortStudents.filter((st) => {
      if (!isAdmin && user.assignedYears && !user.assignedYears.includes(st.year)) {
        return false;
      }
      if (filterYear !== "all" && String(st.year) !== filterYear) return false;
      if (filterSemester !== "all" && String(st.semester) !== filterSemester) return false;
      return true;
    });
  }, [state.cohortStudents, isAdmin, user, filterYear, filterSemester]);

  const cohortAverages = useMemo(() => {
    if (visibleCohort.length === 0) {
      return { completion: 0, score: 0, pron: 0, dialogue: 0, summary: 0 };
    }
    const n = visibleCohort.length;
    return {
      completion: Math.round(visibleCohort.reduce((a, b) => a + b.completionPct, 0) / n),
      score: Math.round(visibleCohort.reduce((a, b) => a + b.avgScore, 0) / n),
      pron: Math.round(visibleCohort.reduce((a, b) => a + b.avgPronunciation, 0) / n),
      dialogue: Math.round(visibleCohort.reduce((a, b) => a + b.avgDialogue, 0) / n),
      summary: Math.round(visibleCohort.reduce((a, b) => a + b.avgSummary, 0) / n),
    };
  }, [visibleCohort]);

  const top3CollectiveErrors = useMemo(() => {
    const counts: Record<string, { title: string; cat: string; total: number }> = {};
    for (const err of state.errorBank) {
      if (!counts[err.titleAr]) {
        counts[err.titleAr] = { title: err.titleAr, cat: err.category, total: 0 };
      }
      counts[err.titleAr].total += err.occurrences;
    }
    return Object.values(counts)
      .sort((a, b) => b.total - a.total)
      .slice(0, 3);
  }, [state.errorBank]);

  const handleCreateSubject = () => {
    if (!newSubEn.trim() || !newSubAr.trim()) return;
    onAddSubject({
      id: `sub-${Date.now().toString(36)}`,
      nameEn: newSubEn.trim(),
      nameAr: newSubAr.trim(),
      year: newSubYear,
      semester: newSubSem,
      doctorCode: "DOC-001",
      doctorNameAr: newSubDoc.trim() || "د. طارق الهمداني",
      cefrTarget: newSubYear === 1 ? "A2" : newSubYear === 2 ? "B1" : "B2",
      descriptionAr: `مقرر جامعي مرن للسنة ${YEAR_LABELS[newSubYear]}.`,
    });
    setNewSubEn("");
    setNewSubAr("");
  };

  const handleCreateStudentCode = () => {
    if (!newStuCode.trim() || !newStuName.trim()) return;
    onAddStudentCode({
      code: newStuCode.trim().toUpperCase(),
      nameAr: newStuName.trim(),
      nameEn: newStuCode.trim().toUpperCase(),
      role: "student",
      year: newStuYear,
      semester: 1,
      cefr: "A1",
      xp: 0,
      streak: 0,
      dailyGoalMinutes: 10,
      accent: "en-US",
      placementCompleted: false,
      badges: ["انطلاقة جامعية"],
      lastActiveDate: new Date().toISOString().slice(0, 10),
    });
    setNewStuCode("");
    setNewStuName("");
  };

  const applyYearStoryPreset = (yr: 1 | 2 | 3 | 4) => {
    setGenYear(yr);
    if (yr === 1) {
      setGenCefrRange("A1-A2");
      setGenSeconds(75);
      setGenTargetGrammar("Past Simple + Asking Directions");
      setGenTargetWords("market, street, corner, straight, turn, station, narrow, reach");
      setGenSituation("Sami gets lost in the market and asks for directions");
    } else if (yr === 2) {
      setGenCefrRange("A2-B1");
      setGenSeconds(105);
      setGenTargetGrammar("Modals of Advice + Past Continuous");
      setGenTargetWords("clinic, symptom, fever, schedule, receipt, examine, advice, recover");
      setGenSituation("Sami visits a clinic and explains symptoms clearly");
    } else if (yr === 3) {
      setGenCefrRange("B1-B2");
      setGenSeconds(140);
      setGenTargetGrammar("Second & Third Conditionals");
      setGenTargetWords("interview, candidate, resume, deadline, collaborate, feedback, strategy, confident");
      setGenSituation("Sami discusses his project experience in a job interview");
    } else {
      setGenCefrRange("B2-C1");
      setGenSeconds(170);
      setGenTargetGrammar("Hedging, Concession & Critical Analysis");
      setGenTargetWords("thesis, argument, evidence, counterargument, nuance, methodology, justify, coherent");
      setGenSituation("Sami defends his graduation research methodology");
    }
  };

  const applyCourseUnitPreset = (unitId: string) => {
    setGenCourseUnitId(unitId);
    const unit = curriculumUnits.find((u) => u.id === unitId);
    if (!unit) return;
    setGenYear(unit.year);
    setGenCefrRange(
      unit.year === 1
        ? "A1-A2"
        : unit.year === 2
        ? "A2-B1"
        : unit.year === 3
        ? "B1-B2"
        : "B2-C1"
    );
    setGenSeconds(unit.year === 1 ? 75 : unit.year === 2 ? 105 : unit.year === 3 ? 140 : 165);
    const words = unit.vocabulary.slice(0, 8).map((v) => v.word);
    if (words.length > 0) setGenTargetWords(words.join(", "));
    setGenTargetGrammar(unit.grammarRule.titleAr);
    setGenSituation(`Living situation practicing "${unit.titleEn}"`);
  };

  const parsedTargetWords = useMemo(() => {
    return genTargetWords
      .split(/[,،\n]+/)
      .map((w) => w.trim())
      .filter(Boolean)
      .slice(0, 8);
  }, [genTargetWords]);

  const selectedSourceCourse = useMemo(
    () => curriculumUnits.find((u) => u.id === genCourseUnitId),
    [curriculumUnits, genCourseUnitId]
  );

  const handleGenerateStory = async () => {
    if (genStoryType === "course_sim" && !selectedSourceCourse) {
      setStoryGenNotice("لا تُولّد قصة المحاكاة إلا بعد رفع/اختيار وحدة مقرر أولاً.");
      return;
    }
    if (parsedTargetWords.length < 4 || !genTargetGrammar.trim()) {
      setStoryGenNotice("حدد القاعدة المستهدفة والكلمات الجديدة (حتى 8 كلمات) قبل التوليد.");
      return;
    }

    setGeneratingStory(true);
    setStoryPublishedDone(false);
    setStoryGenNotice(null);

    const cacheKey = `story_${genStoryType}_y${genYear}_${hashString(
      `${genCefrRange}_${parsedTargetWords.join(",")}_${genTargetGrammar}_${genSituation}_${genCourseUnitId}`
    )}`;

    if (state.geminiCache[cacheKey]) {
      const cached = state.geminiCache[cacheKey] as LessonPackage;
      onConsumeGeminiQuota(cacheKey, cached, true);
      setDraftStory(cached);
      setStoryGenNotice("تم استرجاع القصة المولدة من الذاكرة المخبأة (Cache) دون استهلاك الرصيد.");
      setGeneratingStory(false);
      return;
    }

    if (isOnline && geminiRemaining > 0) {
      try {
        const resp = await fetch("/api/gemini/generate-story", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            storyType: genStoryType,
            year: genYear,
            cefrRange: genCefrRange,
            targetWords: parsedTargetWords,
            targetGrammar: genTargetGrammar,
            listeningSeconds: genSeconds,
            situationHint: genSituation,
            courseTitle: selectedSourceCourse?.titleEn,
            coursePassage: selectedSourceCourse?.listeningPassage,
          }),
        });

        if (resp.ok) {
          const data = await resp.json();
          const g = data.story;
          const vocabRangeMap: Record<1 | 2 | 3 | 4, string> = {
            1: "300–600 كلمة أساسية",
            2: "700–1200 كلمة",
            3: "1600–2500 كلمة",
            4: "قريب من الأصلي (نقد وتحليل)",
          };
          const cefrPrimaryMap: Record<1 | 2 | 3 | 4, CefrLevel> = {
            1: "A2",
            2: "B1",
            3: "B2",
            4: "C1",
          };
          const sectionArMap = {
            sami: "حياة سامي (مواقف يومية)",
            thriller: "مشوقة قصيرة",
            course_sim: "قصص محاكاة المقرر",
          };

          const packaged: LessonPackage = {
            id: `story-ai-${Date.now().toString(36)}`,
            kind: "story",
            subjectId: selectedSourceCourse?.subjectId || `story-${genStoryType}`,
            storySection: genStoryType,
            storySectionAr: sectionArMap[genStoryType],
            storyCefrRange: genCefrRange,
            vocabRangeLabel: vocabRangeMap[genYear],
            targetGrammarLabel: genTargetGrammar,
            sourceCourseLessonId: selectedSourceCourse?.id,
            sourceCourseLessonTitleAr: selectedSourceCourse?.titleAr,
            unitNumber: 5,
            year: genYear,
            semester: selectedSourceCourse?.semester || 1,
            titleEn: g.titleEn || genSituation,
            titleAr: g.titleAr || "قصة تفاعلية مولدة",
            cefr: cefrPrimaryMap[genYear],
            estimatedMinutes: Math.max(5, Math.round(genSeconds / 15)),
            listeningTargetSeconds: genSeconds,
            dialogueTargetMinutes: genYear <= 2 ? 3 : 5,
            authorCode: user.code,
            authorNameAr: user.nameAr,
            publishedAt: new Date().toISOString().slice(0, 10),
            version: 1,
            bundleSizeKb: 39,
            unlockedByDefault: true,
            listeningPassage: g.listeningPassage || "",
            listeningSentences: g.listeningSentences || [],
            vocabulary: (g.vocabulary || []).slice(0, 8).map((v: Record<string, string>, i: number) => ({
              id: `sgv-${i + 1}`,
              word: v.word,
              ipa: v.ipa || `/${v.word}/`,
              partOfSpeech: v.partOfSpeech || "noun",
              arabicMeaning: v.arabicMeaning,
              example: v.example,
            })),
            grammarRule: g.grammarRule || {
              titleAr: genTargetGrammar,
              formulaEn: genTargetGrammar,
              explanationAr: "قاعدة مستهدفة داخل أحداث القصة.",
              examples: [],
            },
            readyPhrases: g.readyPhrases || [],
            dialogue: (g.dialogue || []).map((d: Record<string, string>, i: number) => ({
              id: `sgd-${i + 1}`,
              role: i % 2 === 0 ? "A" : "B",
              speakerName: d.role || (i % 2 === 0 ? "Partner" : "Sami"),
              en: d.en,
              ar: d.ar,
            })),
            summaryPromptEn: g.summaryPromptEn || "Summarize the story in 2 clear sentences.",
            summaryPromptAr: g.summaryPromptAr || "لخص القصة في جملتين واضحتين.",
            questions: (g.questions || []).map((q: Record<string, unknown>, i: number) => ({
              id: `sgq-${i + 1}`,
              type: (q.type as LessonPackage["questions"][0]["type"]) || "mcq",
              difficulty: (q.difficulty as LessonPackage["questions"][0]["difficulty"]) || "medium",
              errorCategory:
                (q.errorCategory as LessonPackage["questions"][0]["errorCategory"]) || "listening",
              skillTagAr:
                q.skillTagAr === "مفردات" || q.skillTagAr === "قاعدة" || q.skillTagAr === "فهم"
                  ? q.skillTagAr
                  : undefined,
              promptEn: String(q.promptEn || ""),
              promptAr: String(q.promptAr || ""),
              options: (q.options as string[]) || [],
              correctAnswer: String(q.correctAnswer || ""),
              hintAr: String(q.hintAr || ""),
              explanationAr: String(q.explanationAr || ""),
              evidenceSentenceEn: q.evidenceSentenceEn ? String(q.evidenceSentenceEn) : undefined,
              similarQuestion: q.similarQuestion as LessonPackage["questions"][0]["similarQuestion"],
            })),
            validationReport: g.validationReport,
            reviewedByStaff: true,
          };
          onConsumeGeminiQuota(cacheKey, packaged, false);
          setDraftStory(packaged);
          setStoryGenNotice("تم توليد القصة عبر Gemini مرة واحدة! راجعها ثم انشرها لجميع طلاب هذه السنة.");
          setGeneratingStory(false);
          return;
        }
      } catch {
        // Fallback below
      }
    }

    const fallback = buildLocalFallbackStory({
      storyType: genStoryType,
      year: genYear,
      cefrRange: genCefrRange,
      targetWords: parsedTargetWords,
      targetGrammar: genTargetGrammar,
      listeningSeconds: genSeconds,
      situationHint: genSituation,
      sourceCourseLesson: genStoryType === "course_sim" ? selectedSourceCourse : undefined,
      authorCode: user.code,
      authorNameAr: user.nameAr,
    });
    setDraftStory(fallback);
    setStoryGenNotice(
      !isOnline
        ? "تم إنشاء القصة محلياً أوفلاين بالثماني كلمات والقاعدة المحددة."
        : "تم توليد مسودة القصة محلياً جاهزة للمعاينة والنشر للجميع."
    );
    setGeneratingStory(false);
  };

  return (
    <div className="space-y-6">
      {/* ================= TAB 1: ANALYTICS & COHORT MONITORING ================= */}
      {tab === "analytics" && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-bold text-[#0F294A] flex items-center gap-2">
                  <BarChart3 className="w-5 h-5 text-emerald-700" />
                  {isAdmin ? "لوحة متابعة القسم الشاملة" : "لوحة متابعة طلاب مادتي"}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  متوسطات الإكمال، الدرجات، النطق، الحوار، التلخيص، والإتقان ≥ 80%
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={filterYear}
                  onChange={(e) => setFilterYear(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-slate-50"
                >
                  {isAdmin && <option value="all">كل السنوات (1-4)</option>}
                  <option value="1">سنة أولى</option>
                  <option value="2">سنة ثانية</option>
                  <option value="3">سنة ثالثة</option>
                  <option value="4">سنة رابعة</option>
                </select>

                <select
                  value={filterSemester}
                  onChange={(e) => setFilterSemester(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-slate-50"
                >
                  <option value="all">كل الفصول</option>
                  <option value="1">فصل أول</option>
                  <option value="2">فصل ثاني</option>
                </select>

                <select
                  value={filterMonth}
                  onChange={(e) => setFilterMonth(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-slate-50"
                >
                  <option value="all">كل الأشهر</option>
                  {MONTH_OPTIONS.map((m) => (
                    <option key={m.key} value={m.key}>
                      {m.labelAr}
                    </option>
                  ))}
                </select>

                <select
                  value={filterSubject}
                  onChange={(e) => setFilterSubject(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-slate-50"
                >
                  <option value="all">كل المواد</option>
                  {visibleSubjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.nameEn}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* 5 KPIs */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              {[
                { label: "متوسط الإكمال", val: `${cohortAverages.completion}%` },
                { label: "الدرجة الكلية", val: `${cohortAverages.score}%` },
                { label: "النطق Shadowing", val: `${cohortAverages.pron}%` },
                { label: "الحوار Roleplay", val: `${cohortAverages.dialogue}%` },
                { label: "التلخيص الكتابي", val: `${cohortAverages.summary}%` },
              ].map((kpi) => (
                <div
                  key={kpi.label}
                  className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70"
                >
                  <div className="text-[11px] text-slate-500">{kpi.label}</div>
                  <div className="font-mono-num text-xl font-extrabold text-[#0F294A] mt-1">
                    {kpi.val}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Top 3 Collective Errors */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
            <h3 className="text-base font-bold text-[#0F294A]">
              أكثر 3 أخطاء جماعية في الدفعة (لتوجيه المحاضرة القادمة)
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {top3CollectiveErrors.map((err, i) => (
                <div
                  key={err.title}
                  className="p-4 rounded-xl border border-slate-200 bg-slate-50/60 space-y-1.5"
                >
                  <div className="text-xs text-slate-500 flex justify-between">
                    <span className="font-bold text-[#0F294A]">الخطأ #{i + 1}</span>
                    <span className="font-mono-num font-bold text-amber-700">
                      {err.total} تكرارات
                    </span>
                  </div>
                  <div className="text-sm font-bold text-slate-900">{err.title}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Cohort Student Table */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3 overflow-x-auto">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-bold text-[#0F294A]">سجل تقدم الطلاب التفصيلي</h3>
              <button
                type="button"
                onClick={() =>
                  exportJsonDownload("englishlab-cohort-report.json", visibleCohort)
                }
                className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                تصدير تقرير الدفعة
              </button>
            </div>
            <table className="w-full text-right text-xs border-collapse min-w-[640px]">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2.5 px-2">الكود</th>
                  <th className="py-2.5 px-2">الطالب</th>
                  <th className="py-2.5 px-2">السنة</th>
                  <th className="py-2.5 px-2">CEFR</th>
                  <th className="py-2.5 px-2">الإكمال</th>
                  <th className="py-2.5 px-2">الدرجة</th>
                  <th className="py-2.5 px-2">النطق</th>
                  <th className="py-2.5 px-2">الحوار</th>
                  <th className="py-2.5 px-2">التلخيص</th>
                  <th className="py-2.5 px-2">إتقان ≥80%</th>
                </tr>
              </thead>
              <tbody>
                {visibleCohort.map((st) => (
                  <tr key={st.code} className="border-b border-slate-100 hover:bg-slate-50">
                    <td className="py-2.5 px-2 font-mono-num text-slate-500">{st.code}</td>
                    <td className="py-2.5 px-2 font-bold text-slate-900">{st.nameAr}</td>
                    <td className="py-2.5 px-2">{YEAR_LABELS[st.year]}</td>
                    <td className="py-2.5 px-2 font-en font-bold text-[#0F294A]">{st.cefr}</td>
                    <td className="py-2.5 px-2 font-mono-num">{st.completionPct}%</td>
                    <td className="py-2.5 px-2 font-mono-num font-bold text-emerald-700">
                      {st.avgScore}%
                    </td>
                    <td className="py-2.5 px-2 font-mono-num">{st.avgPronunciation}%</td>
                    <td className="py-2.5 px-2 font-mono-num">{st.avgDialogue}%</td>
                    <td className="py-2.5 px-2 font-mono-num">{st.avgSummary}%</td>
                    <td className="py-2.5 px-2 font-mono-num">{st.masteryCount} وحدات</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ================= TAB 2: COURSE CONVERTER ================= */}
      {tab === "converter" && (
        <CourseConverterPanel
          user={user}
          subjects={state.subjects}
          isOnline={isOnline}
          geminiRemaining={geminiRemaining}
          geminiCache={state.geminiCache}
          onConsumeGeminiQuota={onConsumeGeminiQuota}
          onSaveRawToArchive={onSaveRawToArchive}
          onPublishLesson={onPublishLesson}
          onPreviewLesson={onPreviewLesson}
        />
      )}

      {/* ================= TAB 3: ADMIN / DOCTOR MANAGEMENT ================= */}
      {tab === "manage" && (
        <div className="space-y-6">
          {/* Flexible Subjects Manager */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
            <h2 className="text-lg font-bold text-[#0F294A] flex items-center gap-2">
              <BookPlus className="w-5 h-5 text-emerald-700" />
              إدارة المواد المرنة (بدون عدد ثابت — إضافة / تعديل / حذف)
            </h2>

            {isAdmin && (
              <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5 p-4 rounded-xl bg-slate-50 border border-slate-200">
                <input
                  type="text"
                  value={newSubEn}
                  onChange={(e) => setNewSubEn(e.target.value)}
                  placeholder="اسم المادة بالإنجليزية (مثل Morphology)"
                  className="font-en px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs"
                />
                <input
                  type="text"
                  value={newSubAr}
                  onChange={(e) => setNewSubAr(e.target.value)}
                  placeholder="الاسم بالعربية (مثل علم الصرف)"
                  className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs"
                />
                <select
                  value={newSubYear}
                  onChange={(e) => setNewSubYear(Number(e.target.value) as 1 | 2 | 3 | 4)}
                  className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs"
                >
                  <option value={1}>سنة أولى</option>
                  <option value={2}>سنة ثانية</option>
                  <option value={3}>سنة ثالثة</option>
                  <option value={4}>سنة رابعة</option>
                </select>
                <select
                  value={newSubSem}
                  onChange={(e) => setNewSubSem(Number(e.target.value) as 1 | 2)}
                  className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs"
                >
                  <option value={1}>فصل أول</option>
                  <option value={2}>فصل ثاني</option>
                </select>
                <button
                  type="button"
                  onClick={handleCreateSubject}
                  className="px-4 py-2 rounded-lg bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800 flex items-center justify-center gap-1"
                >
                  <Plus className="w-4 h-4" /> إضافة مادة
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {visibleSubjects.map((s) => (
                <div
                  key={s.id}
                  className="p-3.5 rounded-xl border border-slate-200 bg-white flex items-start justify-between gap-2"
                >
                  <div>
                    <div className="font-en text-sm font-bold text-[#0F294A]">{s.nameEn}</div>
                    <div className="text-xs text-slate-700">{s.nameAr}</div>
                    <div className="text-[11px] text-slate-500 mt-1">
                      {YEAR_LABELS[s.year]} · {SEMESTER_LABELS[s.semester]} · {s.doctorNameAr}
                    </div>
                  </div>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => onDeleteSubject(s.id)}
                      className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50"
                      title="حذف المادة"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </section>

          {/* AI Story & Course-Simulation Generator (Generated Once & Saved for All) */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-[#0F294A] flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-emerald-700" />
                  مولّد القصص الذكي (يولّد مرة واحدة ويُحفظ للجميع)
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  3 أنواع: حياة سامي (مواقف يومية)، مشوقة، أو محاكاة من المقرر بعد رفع وحدة المقرر — مع تحديد السنة، CEFR، 8 كلمات جديدة فقط، القاعدة، ومدة الاستماع.
                </p>
              </div>
              <span className="text-xs font-semibold text-[#0F294A] tabular-nums">
                الرصيد اليومي المتبقي: {geminiRemaining}/5
              </span>
            </div>

            {/* Type Selector */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {(
                [
                  {
                    id: "sami",
                    label: "1. حياة سامي",
                    sub: "جامعة · سوق · مطار · مقابلة عمل · مكالمة · طبيب",
                  },
                  {
                    id: "thriller",
                    label: "2. مشوقة",
                    sub: "غموض · سرقة · مغامرة · نهاية مفاجئة",
                  },
                  {
                    id: "course_sim",
                    label: "3. محاكاة من المقرر",
                    sub: "لا تولد إلا بعد رفع وحدة مقرر (تستخرج كلماتها وقاعدتها)",
                  },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setGenStoryType(t.id);
                    if (t.id === "course_sim" && curriculumUnits[0]) {
                      applyCourseUnitPreset(genCourseUnitId || curriculumUnits[0].id);
                    }
                  }}
                  className={`p-3.5 rounded-xl border text-right transition-colors ${
                    genStoryType === t.id
                      ? "border-[#0F294A] bg-blue-50/50"
                      : "border-slate-200 bg-slate-50/50 hover:border-slate-300"
                  }`}
                >
                  <div className="text-xs font-bold text-[#0F294A]">{t.label}</div>
                  <div className="text-[11px] text-slate-600 mt-0.5">{t.sub}</div>
                </button>
              ))}
            </div>

            {/* Source Course Selector when course_sim */}
            {genStoryType === "course_sim" && (
              <div className="p-3.5 rounded-xl border border-emerald-200 bg-emerald-50/40 space-y-2">
                <label className="block text-xs font-bold text-emerald-900">
                  اختر وحدة المقرر المرفوعة لاستخراج كلماتها وقاعدتها وموضوعها:
                </label>
                {curriculumUnits.length === 0 ? (
                  <p className="text-xs text-rose-700 font-semibold">
                    لا توجد وحدات مقرر مرفوعة حالياً — ارفع وحوّل وحدة في تبويب «تحويل المقرر» أولاً.
                  </p>
                ) : (
                  <select
                    value={genCourseUnitId}
                    onChange={(e) => applyCourseUnitPreset(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-emerald-300 bg-white text-xs font-semibold"
                  >
                    {curriculumUnits.map((u) => (
                      <option key={u.id} value={u.id}>
                        {YEAR_LABELS[u.year]} · {u.titleAr} ({u.cefr})
                      </option>
                    ))}
                  </select>
                )}
              </div>
            )}

            {/* Required Pre-Generation Parameters */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  السنة الجامعية
                </label>
                <select
                  value={genYear}
                  onChange={(e) => applyYearStoryPreset(Number(e.target.value) as 1 | 2 | 3 | 4)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold"
                >
                  <option value={1}>سنة أولى (60–90ث)</option>
                  <option value={2}>سنة ثانية (90–120ث)</option>
                  <option value={3}>سنة ثالثة (120–160ث)</option>
                  <option value={4}>سنة رابعة (أصلي + نقد)</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  المستوى CEFR
                </label>
                <select
                  value={genCefrRange}
                  onChange={(e) => setGenCefrRange(e.target.value)}
                  className="font-en w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold"
                >
                  <option value="A1-A2">A1-A2 (300–600 كلمة)</option>
                  <option value="A2-B1">A2-B1 (700–1200 كلمة)</option>
                  <option value="B1-B2">B1-B2 (1600–2500 كلمة)</option>
                  <option value="B2-C1">B2-C1 (قريب من الأصلي)</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  مدة الاستماع (بالثواني)
                </label>
                <input
                  type="number"
                  min={60}
                  max={240}
                  step={5}
                  value={genSeconds}
                  onChange={(e) => setGenSeconds(Number(e.target.value) || 75)}
                  className="font-mono-num w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  القاعدة المستهدفة
                </label>
                <input
                  type="text"
                  value={genTargetGrammar}
                  onChange={(e) => setGenTargetGrammar(e.target.value)}
                  placeholder="مثال: Past Simple أو Conditionals"
                  className="font-en w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-semibold text-slate-600">
                    8 كلمات جديدة فقط (مفصولة بفاصلة):
                  </label>
                  <span className="font-mono-num text-[11px] font-bold text-emerald-700">
                    {parsedTargetWords.length}/8 كلمات
                  </span>
                </div>
                <input
                  type="text"
                  value={genTargetWords}
                  onChange={(e) => setGenTargetWords(e.target.value)}
                  placeholder="word1, word2, word3, word4, word5, word6, word7, word8"
                  className="font-en w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  الموقف اليومي / الفكرة المحورية للقصة:
                </label>
                <input
                  type="text"
                  value={genSituation}
                  onChange={(e) => setGenSituation(e.target.value)}
                  placeholder="مثال: سامي يضيع في السوق ويسأل عن الطريق..."
                  className="font-en w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              {storyGenNotice ? (
                <span className="text-xs font-semibold text-emerald-800">{storyGenNotice}</span>
              ) : (
                <span className="text-xs text-slate-500">
                  تُعرض السنة والمستوى والمدة والقاعدة والكلمات الـ8 للطالب قبل بدء القصة، وتتحول إلى حوار حي.
                </span>
              )}

              <button
                type="button"
                disabled={
                  generatingStory ||
                  (genStoryType === "course_sim" && !selectedSourceCourse)
                }
                onClick={handleGenerateStory}
                className="min-h-[44px] px-5 py-2 rounded-xl bg-[#0F294A] text-white text-xs font-semibold hover:bg-blue-950 disabled:opacity-40 flex items-center gap-2"
              >
                <Sparkles className="w-4 h-4" />
                {generatingStory ? "جاري توليد القصة والحوار..." : "توليد القصة مرة واحدة للجميع"}
              </button>
            </div>

            {/* Preview & Global Publish of Generated Story */}
            {draftStory && (
              <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/40 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs text-slate-600">
                      {YEAR_LABELS[draftStory.year]} ·{" "}
                      <span className="font-en font-semibold text-emerald-700">
                        {draftStory.storyCefrRange}
                      </span>{" "}
                      · {draftStory.listeningTargetSeconds} ثانية ·{" "}
                      {draftStory.vocabulary.length} كلمات جديدة
                    </div>
                    <h4 className="text-sm font-bold text-[#0F294A] mt-0.5">
                      {draftStory.titleAr}{" "}
                      <span className="font-en text-slate-500 font-normal">
                        ({draftStory.titleEn})
                      </span>
                    </h4>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onPreviewLesson(draftStory)}
                      className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-[#0F294A] hover:bg-slate-50 flex items-center gap-1.5"
                    >
                      <Eye className="w-4 h-4" /> معاينة كما يراها الطالب
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onPublishStory(draftStory);
                        setStoryPublishedDone(true);
                      }}
                      className="px-4 py-2 rounded-xl bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800 flex items-center gap-1.5"
                    >
                      {storyPublishedDone ? (
                        <>
                          <CheckCircle2 className="w-4 h-4" /> تم النشر والأرشفة للجميع
                        </>
                      ) : (
                        <>
                          <Send className="w-4 h-4" /> نشر القصة للجميع
                        </>
                      )}
                    </button>
                  </div>
                </div>

                <p className="font-en text-xs text-slate-700 leading-relaxed bg-white p-3 rounded-lg border border-slate-200">
                  {draftStory.listeningPassage}
                </p>

                <div className="text-xs text-slate-700">
                  <strong className="text-[#0F294A]">الكلمات الـ8: </strong>
                  <span className="font-en">
                    {draftStory.vocabulary.map((v) => v.word).join(" · ")}
                  </span>
                </div>

                {/* Automatic Post-Generation Quality Validation Summary */}
                {draftStory.validationReport && (
                  <div className="p-3 rounded-lg bg-white border border-emerald-200 space-y-1.5 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2 font-bold text-emerald-900">
                      <span>
                        التحقق التلقائي بعد التوليد ({draftStory.questions.length} أسئلة محفوظة أوفلاين)
                      </span>
                      <span className="font-mono-num text-[11px] text-[#0F294A]">
                        {draftStory.validationReport.easyCount} سهل ·{" "}
                        {draftStory.validationReport.mediumCount} متوسط ·{" "}
                        {draftStory.validationReport.hardCount} صعب
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-600 flex flex-wrap gap-x-3 gap-y-1">
                      {draftStory.validationReport.checksAr.map((chk) => (
                        <span key={chk}>✓ {chk}</span>
                      ))}
                    </div>
                  </div>
                )}

                {/* Doctor/Staff Pre-Publish Question Preview & Edit */}
                <div className="space-y-1.5">
                  <div className="text-xs font-bold text-[#0F294A]">
                    معاينة أسئلة القصة قبل النشر ({draftStory.questions.length} أسئلة — كل سؤال مربوط بدليل من النص):
                  </div>
                  <div className="max-h-60 overflow-y-auto space-y-2 pr-1">
                    {draftStory.questions.map((q, qIdx) => (
                      <div
                        key={q.id}
                        className="p-2.5 rounded-lg bg-white border border-slate-200 flex items-start justify-between gap-2 text-xs"
                      >
                        <div className="space-y-1 flex-1 min-w-0">
                          <div className="text-[11px] text-slate-500">
                            س{qIdx + 1} ·{" "}
                            {q.difficulty === "easy"
                              ? "سهل"
                              : q.difficulty === "medium"
                              ? "متوسط"
                              : "صعب"}{" "}
                            · {q.skillTagAr || "فهم"}
                          </div>
                          <div className="font-en font-semibold text-slate-900">
                            {q.promptEn}
                          </div>
                          <div className="text-[11px] text-emerald-800">
                            الإجابة: <span className="font-en font-bold">{q.correctAnswer}</span>
                            {q.evidenceSentenceEn && (
                              <span className="text-slate-500">
                                {" "}
                                — الدليل: "{q.evidenceSentenceEn}"
                              </span>
                            )}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setDraftStory({
                              ...draftStory,
                              questions: draftStory.questions.filter((_, i) => i !== qIdx),
                            })
                          }
                          className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 shrink-0"
                          title="حذف السؤال الضعيف"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* Admin Only: Student Codes + Gemini Free Tier Monitor */}
          {isAdmin && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
                <h3 className="text-base font-bold text-[#0F294A] flex items-center gap-2">
                  <Users className="w-5 h-5 text-emerald-700" />
                  إدارة أكواد الطلاب والدكاترة
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                  <input
                    type="text"
                    value={newStuCode}
                    onChange={(e) => setNewStuCode(e.target.value)}
                    placeholder="كود مثل STU-105"
                    className="font-mono-num px-3 py-2 rounded-lg border border-slate-200 text-xs"
                  />
                  <input
                    type="text"
                    value={newStuName}
                    onChange={(e) => setNewStuName(e.target.value)}
                    placeholder="اسم الطالب الثلاثي"
                    className="px-3 py-2 rounded-lg border border-slate-200 text-xs sm:col-span-2"
                  />
                  <button
                    type="button"
                    onClick={handleCreateStudentCode}
                    className="px-3 py-2 rounded-lg bg-emerald-700 text-white text-xs font-semibold"
                  >
                    إصدار كود
                  </button>
                </div>
                <div className="space-y-1.5 max-h-48 overflow-y-auto">
                  {state.accounts.map((acc) => (
                    <div
                      key={acc.code}
                      className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between text-xs"
                    >
                      <div>
                        <span className="font-mono-num font-bold text-[#0F294A]">{acc.code}</span>{" "}
                        · {acc.nameAr}
                      </div>
                      <span className="text-slate-500">
                        {acc.role === "admin" ? "أدمن" : acc.role === "doctor" ? "دكتور" : YEAR_LABELS[acc.year]}
                      </span>
                    </div>
                  ))}
                </div>
              </section>

              <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
                <h3 className="text-base font-bold text-[#0F294A] flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-emerald-700" />
                  مراقبة استهلاك Gemini Free Tier
                </h3>

                <div className="grid grid-cols-3 gap-2.5 text-center">
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                    <div className="text-[11px] text-slate-500">المستهلك اليوم</div>
                    <div className="font-mono-num text-lg font-bold text-[#0F294A]">
                      {state.geminiQuota.usedToday}/{state.geminiQuota.dailyLimit}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                    <div className="text-[11px] text-slate-500">المتبقي اليوم</div>
                    <div className="font-mono-num text-lg font-bold text-emerald-700">
                      {geminiRemaining}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                    <div className="text-[11px] text-slate-500">توفير Cache</div>
                    <div className="font-mono-num text-lg font-bold text-[#0F294A]">
                      {state.geminiQuota.cacheHits}
                    </div>
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1.5">
                  <div className="flex items-center justify-between font-bold text-slate-800">
                    <span className="flex items-center gap-1.5">
                      <KeyRound className="w-4 h-4 text-emerald-700" /> حالة اتصال مفتاح الخادم
                    </span>
                    <span className="text-emerald-700 flex items-center gap-1">
                      <ShieldCheck className="w-4 h-4" />
                      {serverHealth?.geminiConfigured ? "مربوط بأمان عبر الخادم" : "وضع التوفير المحلي"}
                    </span>
                  </div>
                  <p className="text-slate-600">
                    يُدار مفتاح API تلقائياً من بيئة الخادم المحمية (Settings &gt; Secrets) دون تعريضه في المتصفح.
                  </p>
                </div>

                <div className="flex items-center justify-between gap-3 pt-1">
                  <span className="text-xs text-slate-500">
                    {state.geminiQuota.upgradePlannedNotice}
                  </span>
                  <button
                    type="button"
                    disabled
                    className="px-4 py-2 rounded-xl border border-slate-200 bg-slate-100 text-slate-400 text-xs font-semibold cursor-not-allowed shrink-0"
                  >
                    ترقية مستقبلية (غير مفعلة)
                  </button>
                </div>
              </section>
            </div>
          )}
        </div>
      )}

      {/* ================= TAB 4: MONTHLY ARCHIVE TREE ================= */}
      {tab === "archive" && (
        <ArchiveTreeView
          user={user}
          entries={state.archiveEntries}
          manualFolders={state.manualFolders}
          lockedSemesters={state.lockedSemesters}
          onCreateManualFolder={isAdmin ? onCreateManualFolder : undefined}
          onRenameEntry={isAdmin ? onRenameArchiveEntry : undefined}
          onMoveEntry={isAdmin ? onMoveArchiveEntry : undefined}
          onDeleteEntry={isAdmin ? onDeleteArchiveEntry : undefined}
          onRestoreVersion={isAdmin ? onRestoreArchiveVersion : undefined}
          onToggleLockSemester={isAdmin ? onToggleLockSemester : undefined}
          onImportBackup={isAdmin ? onImportBackup : undefined}
          onExportFullBackup={
            isAdmin
              ? () =>
                  exportJsonDownload(
                    `englishlab-full-backup-${new Date().toISOString().slice(0, 10)}.json`,
                    state
                  )
              : undefined
          }
        />
      )}

      {/* ================= TAB 5: ADMIN FIREBASE & PWA SETTINGS ================= */}
      {tab === "firebase" && isAdmin && (
        <AdminFirebaseSettings
          state={state}
          isOnline={isOnline}
          serverHealth={serverHealth}
          firebaseStatus={firebaseStatus}
          onRefreshFirebaseStatus={onRefreshFirebaseStatus}
          onFlushSyncQueue={onFlushSyncQueue}
          onNotify={onNotify}
        />
      )}
    </div>
  );
};
