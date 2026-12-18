import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  Archive,
  ArrowUpRight,
  BarChart3,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  Edit3,
  Eye,
  EyeOff,
  FileSpreadsheet,
  HelpCircle,
  KeyRound,
  LogOut,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  ToggleLeft,
  ToggleRight,
  Trash2,
  Upload,
  UserCheck,
  Wifi,
  WifiOff,
} from "lucide-react";
import { SEMESTER_LABELS, YEAR_LABELS } from "../data/seedData";
import {
  ArchiveEntry,
  CefrLevel,
  EnglishLabState,
  FontScaleMode,
  LessonPackage,
  ManualArchiveFolder,
  Subject,
  UserAccount,
} from "../types/englishlab";
import { ArchiveTreeView } from "./ArchiveTreeView";
import { CourseConverterPanel } from "./CourseConverterPanel";
import {
  areArabicNamesSimilar,
  exportJsonDownload,
  getLessonStatusLabelAr,
  isDemoArchiveEntry,
  isDemoLesson,
  isDemoStudent,
  isDemoSubject,
} from "../services/storageService";
import { exportFullExcelBackup } from "../services/excelExportService";
import { FirebaseRuntimeStatus } from "../services/firebaseService";
import { PWAInstallButton } from "./PWAInstallButton";
import { SpeechSpeedMode } from "../services/speechService";
import {
  computeProfileFromCohortSummary,
  defaultActivityConfig,
  scoreToLevelLabelAr,
  SEVEN_SKILL_META,
} from "../services/learningEngineService";

export type StaffTab = "my_subject" | "converter" | "analytics" | "manage" | "archive" | "account";

const CEFR_ARABIC_NAMES: Record<CefrLevel, string> = {
  A1: "مبتدئ",
  A2: "مبتدئ متقدم",
  B1: "متوسط",
  B2: "فوق المتوسط",
  C1: "متقدم",
};

function getUnitArchiveEntries(
  unit: LessonPackage,
  subjectId: string,
  allArchiveEntries: ArchiveEntry[]
): ArchiveEntry[] {
  return allArchiveEntries.filter((ar) => {
    if (ar.lessonSnapshot?.id === unit.id) return true;
    if (
      ar.subjectId === subjectId &&
      (ar.unitOrReportName.includes(unit.titleAr) ||
        ar.unitOrReportName.includes(unit.titleEn) ||
        (unit.unitNumber === 1 &&
          (ar.itemType === "raw_source" || ar.itemType === "collective_errors")))
    ) {
      return true;
    }
    return false;
  });
}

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
  onToggleLessonHidden?: (lessonId: string) => void;
  onUpdateLesson?: (lesson: LessonPackage) => void;
  onApproveLesson?: (lessonId: string) => void;
  onAddSubject: (subject: Subject) => void;
  onDeleteSubject: (subjectId: string) => void;
  onUpdateSubject?: (subject: Subject) => void;
  onAssignDoctorSubjects?: (doctorCode: string, subjectIds: string[]) => void;
  onAddStudentCode: (acc: UserAccount) => void;
  onToggleCodeActive?: (code: string) => void;
  onReissueCode?: (oldCode: string) => string | null;
  onUpdateStudentAccount?: (
    code: string,
    updates: { nameAr: string; year: 1 | 2 | 3 | 4; semester: 1 | 2 }
  ) => void;
  onBulkAddStudents?: (students: UserAccount[]) => void;
  onRecordBackupDownloaded?: (isoDate: string) => void;
  onPromoteCohort?: (sourceYear: 1 | 2 | 3) => void;
  onUpdateFontScale?: (scale: FontScaleMode) => void;
  onUpdateSpeechSpeed?: (speed: SpeechSpeedMode) => void;
  onPublishStory: (story: LessonPackage) => void;
  onCreateManualFolder: (folder: ManualArchiveFolder) => void;
  onRenameArchiveEntry: (entryId: string, newName: string) => void;
  onMoveArchiveEntry: (entryId: string, monthKey: string, monthLabel: string) => void;
  onDeleteArchiveEntry: (entryId: string) => void;
  onRestoreArchiveVersion: (entry: ArchiveEntry) => void;
  onToggleLockSemester: (semesterKey: string) => void;
  onImportBackup: (jsonText: string) => void;
  onToggleAppFreeze?: () => void;
  onLogout: () => void;
  onChangeTab?: (tab: StaffTab) => void;
}

export const StaffViews: React.FC<StaffViewsProps> = ({
  tab,
  state,
  user,
  isOnline,
  onNotify,
  onConsumeGeminiQuota,
  onSaveRawToArchive,
  onPublishLesson,
  onPreviewLesson,
  onToggleLessonHidden,
  onUpdateLesson,
  onApproveLesson,
  onAddSubject,
  onDeleteSubject,
  onUpdateSubject,
  onAssignDoctorSubjects,
  onAddStudentCode,
  onToggleCodeActive,
  onReissueCode,
  onUpdateStudentAccount,
  onBulkAddStudents,
  onRecordBackupDownloaded,
  onPromoteCohort,
  onUpdateFontScale,
  onUpdateSpeechSpeed,
  onToggleAppFreeze,
  onLogout,
  onChangeTab,
}) => {
  const isHead =
    user.code === "HEAD-001" ||
    user.isHeadOfDept === true ||
    user.badges.includes("رئيس القسم");
  const isAdmin = user.role === "admin";
  const isDoctor = user.role === "doctor" && !isHead;

  // Independent sub-tabs (NO stacked long scroll)
  const [analyticsSubTab, setAnalyticsSubTab] = useState<"overview" | "errors" | "students">("overview");
  const [manageSubTab, setManageSubTab] = useState<"subjects_doctors" | "codes" | "roster">("subjects_doctors");

  // Doctor / Analytics Top Subject Selector
  const [selectedStaffSubjectId, setSelectedStaffSubjectId] = useState<string>("all");
  const [selectedMySubjectId, setSelectedMySubjectId] = useState<string>("all");

  // My Subject & Unit Archive view state
  const [expandedMySubId, setExpandedMySubId] = useState<string | null>(null);
  const [expandedUnitArchiveId, setExpandedUnitArchiveId] = useState<string | null>(null);
  const [editingLessonId, setEditingLessonId] = useState<string | null>(null);
  const [editLessonTitleAr, setEditLessonTitleAr] = useState("");
  const [editLessonPassage, setEditLessonPassage] = useState("");
  const [editLessonAttempts, setEditLessonAttempts] = useState<number>(2);
  const [expandedStudentSkillCode, setExpandedStudentSkillCode] = useState<string | null>(null);

  // Filters
  const [filterYear, setFilterYear] = useState<string>("all");
  const [filterSemester, setFilterSemester] = useState<string>("all");

  // Head of Dept: Subjects & Doctors State
  const [expandedManageSubId, setExpandedManageSubId] = useState<string | null>(null);
  const [editingSubjectId, setEditingSubjectId] = useState<string | null>(null);
  const [editSubAr, setEditSubAr] = useState("");
  const [editSubEn, setEditSubEn] = useState("");
  const [editSubYear, setEditSubYear] = useState<1 | 2 | 3 | 4>(1);
  const [editSubSem, setEditSubSem] = useState<1 | 2>(1);
  const [assigningDoctorCode, setAssigningDoctorCode] = useState<string | null>(null);

  const [newSubEn, setNewSubEn] = useState("");
  const [newSubAr, setNewSubAr] = useState("");
  const [newSubYear, setNewSubYear] = useState<1 | 2 | 3 | 4>(1);
  const [newSubSem, setNewSubSem] = useState<1 | 2>(1);
  const [newSubDocCode, setNewSubDocCode] = useState("DOC-001");

  // Head of Dept: Issue Doctor Code
  const [newDocCode, setNewDocCode] = useState("");
  const [newDocName, setNewDocName] = useState("");
  const [newDocYear, setNewDocYear] = useState<1 | 2 | 3 | 4>(1);

  // Head of Dept: Issue Student Code + In-Place Edit + Reissue Result
  const [newStuCode, setNewStuCode] = useState("");
  const [newStuName, setNewStuName] = useState("");
  const [newStuYear, setNewStuYear] = useState<1 | 2 | 3 | 4>(1);
  const [newStuSem, setNewStuSem] = useState<1 | 2>(1);
  const [editingStudentCode, setEditingStudentCode] = useState<string | null>(null);
  const [editStuName, setEditStuName] = useState("");
  const [editStuYear, setEditStuYear] = useState<1 | 2 | 3 | 4>(1);
  const [editStuSem, setEditStuSem] = useState<1 | 2>(1);
  const [reissuedNotice, setReissuedNotice] = useState<{
    nameAr: string;
    oldCode: string;
    newCode: string;
  } | null>(null);

  // Head of Dept: Bulk Roster + Duplicate Check Preview
  const [rosterText, setRosterText] = useState("");
  const [rosterYear, setRosterYear] = useState<1 | 2 | 3 | 4>(1);
  const [rosterSem, setRosterSem] = useState<1 | 2>(1);
  const [rosterStatus, setRosterStatus] = useState<string | null>(null);
  const [rosterPreviewChecked, setRosterPreviewChecked] = useState(false);

  // Head of Dept: Cohort Promotion Preview
  const [promoteYear, setPromoteYear] = useState<1 | 2 | 3>(1);
  const [showPromotePreview, setShowPromotePreview] = useState(false);

  // Staff Support Help Toggle
  const [showSupportHelp, setShowSupportHelp] = useState(false);

  const geminiRemaining = Math.max(
    0,
    state.geminiQuota.dailyLimit - state.geminiQuota.usedToday
  );

  // Doctors list in department
  const doctorAccounts = useMemo(() => {
    return state.accounts.filter((a) => a.role === "doctor");
  }, [state.accounts]);

  // Student accounts list
  const studentAccounts = useMemo(() => {
    return state.accounts.filter((a) => a.role === "student");
  }, [state.accounts]);

  // Strictly subjects personally taught by this user (Head only sees what Head teaches in مادتي)
  const myTeachingSubjects = useMemo(() => {
    return state.subjects.filter(
      (s) =>
        s.doctorCode === user.code ||
        s.doctorNameAr === user.nameAr ||
        (user.assignedSubjectIds && user.assignedSubjectIds.includes(s.id))
    );
  }, [state.subjects, user]);

  const filteredMySubjects = useMemo(() => {
    if (selectedMySubjectId === "all") return myTeachingSubjects;
    const found = myTeachingSubjects.find((s) => s.id === selectedMySubjectId);
    return found ? [found] : myTeachingSubjects;
  }, [myTeachingSubjects, selectedMySubjectId]);

  // Analytics & Department scope subjects (Head/Admin inspect whole dept; Doctor inspects own)
  const visibleSubjects = useMemo(() => {
    if (isAdmin || isHead) return state.subjects;
    return myTeachingSubjects;
  }, [state.subjects, myTeachingSubjects, isAdmin, isHead]);

  const activeStaffSubject = useMemo(
    () =>
      selectedStaffSubjectId === "all"
        ? null
        : visibleSubjects.find((s) => s.id === selectedStaffSubjectId) || null,
    [selectedStaffSubjectId, visibleSubjects]
  );

  const filteredStaffSubjects = useMemo(
    () => (activeStaffSubject ? [activeStaffSubject] : visibleSubjects),
    [activeStaffSubject, visibleSubjects]
  );

  // Years & Semesters taught by regular doctor (narrowed by selected top subject if chosen)
  const doctorScopePairs = useMemo(() => {
    const pairs = new Set<string>();
    const list = activeStaffSubject ? [activeStaffSubject] : visibleSubjects;
    for (const s of list) {
      pairs.add(`${s.year}-${s.semester}`);
    }
    return pairs;
  }, [visibleSubjects, activeStaffSubject]);

  // Cohort stats filtered strictly by role scope + chosen subject
  const visibleCohort = useMemo(() => {
    return state.cohortStudents.filter((st) => {
      if ((isDoctor || activeStaffSubject) && doctorScopePairs.size > 0) {
        if (!doctorScopePairs.has(`${st.year}-${st.semester}`)) return false;
      }
      if (filterYear !== "all" && String(st.year) !== filterYear) return false;
      if (filterSemester !== "all" && String(st.semester) !== filterSemester) return false;
      return true;
    });
  }, [state.cohortStudents, isDoctor, activeStaffSubject, doctorScopePairs, filterYear, filterSemester]);

  const cohortAverages = useMemo(() => {
    if (visibleCohort.length === 0) {
      return { completion: 0, score: 0, pron: 0, dialogue: 0, summary: 0 };
    }
    const sum = visibleCohort.reduce(
      (acc, s) => ({
        comp: acc.comp + s.completionPct,
        score: acc.score + s.avgScore,
        pron: acc.pron + s.avgPronunciation,
        dia: acc.dia + s.avgDialogue,
        sum: acc.sum + s.avgSummary,
      }),
      { comp: 0, score: 0, pron: 0, dia: 0, sum: 0 }
    );
    const n = visibleCohort.length;
    return {
      completion: Math.round(sum.comp / n),
      score: Math.round(sum.score / n),
      pron: Math.round(sum.pron / n),
      dialogue: Math.round(sum.dia / n),
      summary: Math.round(sum.sum / n),
    };
  }, [visibleCohort]);

  // Official completions per subject/scope (keeps hidden lesson grades tagged clearly, excludes practice-only & archived cohorts)
  const officialCompletionsInScope = useMemo(() => {
    const scopeSubjectIds = new Set(filteredStaffSubjects.map((s) => s.id));
    return state.completions.filter((c) => {
      if (c.countsForGrade === false || c.isPractice || c.archivedCohort) return false;
      if (isDoctor || activeStaffSubject) {
        const les = state.lessons.find((l) => l.id === c.lessonId);
        if (les && !scopeSubjectIds.has(les.subjectId)) return false;
      }
      return true;
    });
  }, [state.completions, state.lessons, filteredStaffSubjects, isDoctor, activeStaffSubject]);

  // Top 3 Collective Errors
  const top3CollectiveErrors = useMemo(() => {
    const visibleSubIds = new Set(filteredStaffSubjects.map((s) => s.id));
    const errorMap = new Map<string, { title: string; count: number }>();
    for (const e of state.errorBank) {
      if (isDoctor || activeStaffSubject) {
        const linkedLesson = state.lessons.find((l) => l.id === e.lessonId);
        if (linkedLesson && !visibleSubIds.has(linkedLesson.subjectId)) continue;
      }
      const cur = errorMap.get(e.titleAr) || { title: e.titleAr, count: 0 };
      cur.count += e.occurrences;
      errorMap.set(e.titleAr, cur);
    }
    return Array.from(errorMap.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 3);
  }, [state.errorBank, state.lessons, filteredStaffSubjects, isDoctor, activeStaffSubject]);

  // Monthly backup reminder calculation (>= 30 days or never backed up)
  const backupStatus = useMemo(() => {
    if (!state.lastBackupAt) {
      return { needsMonthlyReminder: true, daysAgo: null as number | null };
    }
    const diffDays = Math.floor(
      (Date.now() - new Date(state.lastBackupAt).getTime()) / (1000 * 60 * 60 * 24)
    );
    return { needsMonthlyReminder: diffDays >= 30, daysAgo: diffDays };
  }, [state.lastBackupAt]);

  // Duplicate / Similar Name Analysis for Bulk Roster
  const rosterAnalysis = useMemo(() => {
    const lines = rosterText
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
    const parsed = lines.map((line, idx) => {
      const parts = line.split(/[,;\t]+/).map((p) => p.trim()).filter(Boolean);
      const nameAr = parts[0] || `طالب ${idx + 1}`;
      const code = parts[1] ? parts[1].toUpperCase() : "";
      const existingMatch = studentAccounts.find((st) =>
        areArabicNamesSimilar(st.nameAr, nameAr)
      );
      const duplicateInRoster = lines.some(
        (otherLine, otherIdx) =>
          otherIdx < idx &&
          areArabicNamesSimilar(otherLine.split(/[,;\t]+/)[0] || "", nameAr)
      );
      return {
        idx,
        nameAr,
        code,
        existingMatch,
        duplicateInRoster,
      };
    });
    const conflictCount = parsed.filter(
      (r) => Boolean(r.existingMatch) || r.duplicateInRoster
    ).length;
    return { parsed, conflictCount };
  }, [rosterText, studentAccounts]);

  // Handlers for Head of Dept
  const handleCreateSubject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSubEn.trim() || !newSubAr.trim()) return;
    const assignedDoc =
      doctorAccounts.find((d) => d.code === newSubDocCode) || doctorAccounts[0];
    const sub: Subject = {
      id: `sub-${Date.now().toString(36)}`,
      nameEn: newSubEn.trim(),
      nameAr: newSubAr.trim(),
      year: newSubYear,
      semester: newSubSem,
      doctorCode: assignedDoc?.code || "DOC-001",
      doctorNameAr: assignedDoc?.nameAr || "أستاذ المادة",
      cefrTarget:
        newSubYear === 1 ? "A2" : newSubYear === 2 ? "B1" : newSubYear === 3 ? "B2" : "C1",
      descriptionAr: "مقرر معتمد من رئاسة القسم.",
    };
    onAddSubject(sub);
    setNewSubEn("");
    setNewSubAr("");
  };

  const handleSaveSubjectEdit = (sub: Subject) => {
    if (!onUpdateSubject || !editSubAr.trim() || !editSubEn.trim()) return;
    onUpdateSubject({
      ...sub,
      nameAr: editSubAr.trim(),
      nameEn: editSubEn.trim(),
      year: editSubYear,
      semester: editSubSem,
    });
    setEditingSubjectId(null);
  };

  const handleIssueDoctorCode = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDocCode.trim() || !newDocName.trim()) return;
    onAddStudentCode({
      code: newDocCode.trim().toUpperCase(),
      nameAr: newDocName.trim(),
      nameEn: newDocName.trim(),
      role: "doctor",
      year: newDocYear,
      semester: 1,
      cefr: "C1",
      xp: 0,
      streak: 0,
      dailyGoalMinutes: 15,
      accent: "en-US",
      isActive: true,
      placementCompleted: true,
      badges: ["هيئة التدريس"],
      lastActiveDate: new Date().toISOString().slice(0, 10),
    });
    setNewDocCode("");
    setNewDocName("");
  };

  const handleIssueStudentCode = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newStuCode.trim() || !newStuName.trim()) return;
    onAddStudentCode({
      code: newStuCode.trim().toUpperCase(),
      nameAr: newStuName.trim(),
      nameEn: newStuCode.trim().toUpperCase(),
      role: "student",
      year: newStuYear,
      semester: newStuSem,
      cefr: newStuYear === 1 ? "A1" : newStuYear === 2 ? "A2" : newStuYear === 3 ? "B1" : "B2",
      xp: 0,
      streak: 0,
      dailyGoalMinutes: 10,
      accent: "en-US",
      placementCompleted: false,
      isActive: true,
      badges: ["انطلاقة جامعية"],
      lastActiveDate: new Date().toISOString().slice(0, 10),
    });
    setNewStuCode("");
    setNewStuName("");
  };

  const handleRosterFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setRosterText(reader.result);
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  const handleBulkUploadRoster = () => {
    if (!rosterText.trim()) return;
    const lines = rosterText
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
    const newStudents: UserAccount[] = [];

    lines.forEach((line, idx) => {
      const parts = line.split(/[,;\t]+/).map((p) => p.trim()).filter(Boolean);
      const studentName = parts[0] || `طالب ${idx + 1}`;
      const code =
        parts[1] ||
        `STU-${(state.accounts.length + idx + 1).toString().padStart(3, "0")}`;
      newStudents.push({
        code: code.toUpperCase(),
        nameAr: studentName,
        nameEn: code.toUpperCase(),
        role: "student",
        year: rosterYear,
        semester: rosterSem,
        cefr: rosterYear === 1 ? "A1" : rosterYear === 2 ? "A2" : rosterYear === 3 ? "B1" : "B2",
        xp: 0,
        streak: 0,
        dailyGoalMinutes: 10,
        accent: "en-US",
        placementCompleted: false,
        isActive: true,
        badges: ["دفعة جديدة"],
        lastActiveDate: new Date().toISOString().slice(0, 10),
      });
    });

    if (onBulkAddStudents) {
      onBulkAddStudents(newStudents);
    } else {
      newStudents.forEach((st) => onAddStudentCode(st));
    }

    setRosterStatus(`تم استيراد ${newStudents.length} طالباً وإصدار وتفعيل أكوادهم.`);
    setRosterText("");
  };

  return (
    <div className="space-y-5 w-full max-w-full min-w-0">
      {/* ================= TAB: MY SUBJECT (مادتي — للمواد التي يدرّسها المستخدم فقط) ================= */}
      {tab === "my_subject" && !isAdmin && (
        <div className="space-y-4 w-full max-w-full min-w-0">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-xl font-bold text-[#0F294A] flex items-center gap-2">
                  <BookOpen className="w-5 h-5 text-emerald-700 shrink-0" />
                  مادتي
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {isHead
                    ? "المواد التي تدرّسها أنت فقط، ووحداتها وقصصها وتعديلاتها"
                    : "المواد المسندة إليك والوحدات والقصص والملفات الخاصة بها"}
                </p>
              </div>
              {onChangeTab && (
                <button
                  type="button"
                  onClick={() => onChangeTab("converter")}
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-emerald-700 text-white text-xs font-bold hover:bg-emerald-800 flex items-center gap-1.5 shrink-0"
                >
                  <Upload className="w-4 h-4" />
                  رفع مادتي
                </button>
              )}
            </div>

            {/* Top Subject Selector (when Doctor/Head teaches 1+ subjects) */}
            {myTeachingSubjects.length > 0 && (
              <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold text-[#0F294A]">اختيار المادة:</span>
                <select
                  value={selectedMySubjectId}
                  onChange={(e) => setSelectedMySubjectId(e.target.value)}
                  className="w-full sm:w-auto max-w-full px-3.5 py-2 rounded-xl border border-slate-300 bg-slate-50 text-xs font-bold text-slate-900"
                >
                  <option value="all">جميع موادي ({myTeachingSubjects.length})</option>
                  {myTeachingSubjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.nameAr} — {YEAR_LABELS[s.year]} ({SEMESTER_LABELS[s.semester]})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div className="space-y-3 min-w-0">
            {filteredMySubjects.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-xs text-slate-600 space-y-2">
                <div className="font-bold text-[#0F294A]">
                  {isHead
                    ? "لا توجد مواد مسندة لتدريسها حالياً"
                    : "لم تُسند إليك مواد بعد"}
                </div>
                <p className="text-slate-500">
                  {isHead
                    ? "تظهر هنا المواد التي تدرّسها أنت فقط. يمكنك إسناد مادة لنفسك من شؤون القسم ← المواد والدكاترة، بينما تظهر جميع مواد القسم في شؤون القسم للاطلاع والاعتماد."
                    : "تواصل مع رئيس القسم لتعيين مادتك."}
                </p>
              </div>
            ) : (
              filteredMySubjects.map((sub) => {
                const subLessons = state.lessons.filter(
                  (l) => l.kind === "curriculum" && l.subjectId === sub.id
                );
                const subStories = state.lessons.filter(
                  (l) => l.kind === "story" && l.subjectId === sub.id
                );
                const isOpen =
                  expandedMySubId === sub.id || filteredMySubjects.length === 1;
                const demoSub = isDemoSubject(sub);

                return (
                  <div
                    key={sub.id}
                    className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3 min-w-0"
                  >
                    <button
                      type="button"
                      onClick={() => setExpandedMySubId(isOpen ? null : sub.id)}
                      className="w-full flex items-center justify-between text-right gap-3 min-w-0"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-bold text-slate-900 flex flex-wrap items-center gap-1.5">
                          <span className="truncate">{sub.nameAr} ({sub.nameEn})</span>
                          {demoSub && (
                            <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 text-[10px] font-bold shrink-0">
                              بيانات تجريبية
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5">
                          {YEAR_LABELS[sub.year]} · {SEMESTER_LABELS[sub.semester]}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={`text-xs px-2.5 py-1 rounded-lg font-semibold ${
                            subLessons.length > 0
                              ? "bg-emerald-50 text-emerald-800"
                              : "bg-slate-100 text-slate-500"
                          }`}
                        >
                          {subLessons.length > 0 ? `${subLessons.length} وحدات` : "قريباً"}
                        </span>
                        {isOpen ? (
                          <ChevronUp className="w-4 h-4 text-slate-400" />
                        ) : (
                          <ChevronDown className="w-4 h-4 text-slate-400" />
                        )}
                      </div>
                    </button>

                    {isOpen && (
                      <div className="pt-3 border-t border-slate-100 space-y-4 min-w-0">
                        {/* Published Units */}
                        {subLessons.length > 0 ? (
                          <div className="space-y-2">
                            <div className="text-xs font-bold text-[#0F294A]">وحدات المادة:</div>
                            <div className="space-y-2.5">
                              {subLessons.map((les) => {
                                const isEditingThis = editingLessonId === les.id;
                                const isScheduledFuture =
                                  Boolean(les.scheduledPublishAt) &&
                                  new Date(les.scheduledPublishAt!).getTime() > Date.now();
                                const unitArchive = getUnitArchiveEntries(
                                  les,
                                  sub.id,
                                  state.archiveEntries
                                );
                                const archiveKey = `my-${les.id}`;
                                const isArchiveOpen = expandedUnitArchiveId === archiveKey;
                                const demoUnit = isDemoLesson(les);
                                const statusLabel = getLessonStatusLabelAr(les);
                                return (
                                  <div
                                    key={les.id}
                                    className={`p-3.5 rounded-xl border space-y-2.5 text-xs min-w-0 ${
                                      les.hiddenByStaff
                                        ? "border-amber-300 bg-amber-50/40"
                                        : "border-slate-200 bg-slate-50"
                                    }`}
                                  >
                                    <div className="flex flex-wrap items-start justify-between gap-2 min-w-0">
                                      <div className="min-w-0 flex-1 space-y-1">
                                        <div className="font-bold text-slate-900 flex flex-wrap items-center gap-1.5">
                                          <span>{les.titleAr}</span>
                                          {demoUnit && (
                                            <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 text-[10px] font-bold">
                                              بيانات تجريبية
                                            </span>
                                          )}
                                          {les.hiddenByStaff && (
                                            <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 text-[10px] font-bold">
                                              درس مخفي عن الطلاب
                                            </span>
                                          )}
                                          {isScheduledFuture && (
                                            <span className="px-2 py-0.5 rounded bg-blue-100 text-[#0F294A] text-[10px] font-bold flex items-center gap-1">
                                              <CalendarClock className="w-3 h-3" />
                                              مجدول للنشر
                                            </span>
                                          )}
                                        </div>
                                        <div className="text-[11px] text-slate-500 font-en truncate">
                                          {les.titleEn}
                                        </div>
                                        <div className="text-[11px] text-slate-600 font-semibold flex flex-wrap items-center gap-x-1.5 gap-y-0.5 pt-0.5">
                                          <span>رفعها: {les.authorNameAr || "غير محدد"}</span>
                                          <span>·</span>
                                          <span>
                                            بتاريخ:{" "}
                                            <span className="font-mono-num">
                                              {les.publishedAt || "—"}
                                            </span>
                                          </span>
                                          <span>·</span>
                                          <span>
                                            الحالة:{" "}
                                            <span
                                              className={`font-bold ${
                                                statusLabel === "منشورة"
                                                  ? "text-emerald-700"
                                                  : statusLabel === "بانتظار الاعتماد"
                                                  ? "text-amber-700"
                                                  : "text-slate-700"
                                              }`}
                                            >
                                              {statusLabel}
                                            </span>
                                          </span>
                                        </div>
                                      </div>

                                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                                        {onToggleLessonHidden && (
                                          <button
                                            type="button"
                                            onClick={() => onToggleLessonHidden(les.id)}
                                            className={`px-2.5 py-1.5 rounded-lg border font-semibold flex items-center gap-1 ${
                                              les.hiddenByStaff
                                                ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                                                : "border-amber-300 bg-white text-amber-900 hover:bg-amber-50"
                                            }`}
                                          >
                                            {les.hiddenByStaff ? (
                                              <>
                                                <Eye className="w-3.5 h-3.5" />
                                                إظهار للطلاب
                                              </>
                                            ) : (
                                              <>
                                                <EyeOff className="w-3.5 h-3.5" />
                                                إخفاء الدرس
                                              </>
                                            )}
                                          </button>
                                        )}

                                        {onUpdateLesson && (
                                          <button
                                            type="button"
                                            onClick={() => {
                                              if (isEditingThis) {
                                                setEditingLessonId(null);
                                              } else {
                                                setEditingLessonId(les.id);
                                                setEditLessonTitleAr(les.titleAr);
                                                setEditLessonPassage(les.listeningPassage);
                                                setEditLessonAttempts(les.maxQuizAttempts ?? 2);
                                              }
                                            }}
                                            className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 font-semibold flex items-center gap-1"
                                          >
                                            <Edit3 className="w-3.5 h-3.5" />
                                            {isEditingThis ? "إلغاء" : "تعديل"}
                                          </button>
                                        )}

                                        <button
                                          type="button"
                                          onClick={() => onPreviewLesson(les)}
                                          className="px-3 py-1.5 rounded-lg bg-[#0F294A] text-white font-semibold flex items-center gap-1"
                                        >
                                          <Eye className="w-3.5 h-3.5" />
                                          معاينة
                                        </button>
                                      </div>
                                    </div>

                                    {isEditingThis && onUpdateLesson && (() => {
                                      const cfg = defaultActivityConfig(les);
                                      return (
                                        <div className="p-3 rounded-xl bg-white border border-slate-200 space-y-2.5">
                                          <input
                                            type="text"
                                            value={editLessonTitleAr}
                                            onChange={(e) => setEditLessonTitleAr(e.target.value)}
                                            placeholder="عنوان الدرس بالعربية"
                                            className="w-full p-2 rounded-lg border border-slate-300 text-xs font-bold"
                                          />
                                          <textarea
                                            rows={3}
                                            value={editLessonPassage}
                                            onChange={(e) => setEditLessonPassage(e.target.value)}
                                            className="w-full p-2 rounded-lg border border-slate-300 font-en text-xs"
                                            dir="ltr"
                                          />
                                          <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
                                            <div className="text-[11px] font-bold text-[#0F294A]">
                                              ضبط الأنشطة التوليدية للطالب:
                                            </div>
                                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                                              {[
                                                { k: "enableGraduatedWriting" as const, l: "الكتابة المتدرجة" },
                                                { k: "enableDictation" as const, l: "الإملاء المسموع" },
                                                { k: "enableInteractiveDialogue" as const, l: "الحوار التفاعلي" },
                                                { k: "enableMediation" as const, l: "الوساطة" },
                                              ].map((it) => (
                                                <button
                                                  key={it.k}
                                                  type="button"
                                                  onClick={() =>
                                                    onUpdateLesson({
                                                      ...les,
                                                      activityConfig: { ...cfg, [it.k]: !cfg[it.k] },
                                                    })
                                                  }
                                                  className={`px-2 py-1.5 rounded-lg border text-[11px] font-bold ${
                                                    cfg[it.k]
                                                      ? "bg-emerald-50 border-emerald-300 text-emerald-900"
                                                      : "bg-white border-slate-200 text-slate-500"
                                                  }`}
                                                >
                                                  {it.l}: {cfg[it.k] ? "مفعّل" : "مطفأ"}
                                                </button>
                                              ))}
                                            </div>
                                          </div>
                                          <div className="flex flex-wrap items-center justify-between gap-2">
                                            <select
                                              value={editLessonAttempts}
                                              onChange={(e) =>
                                                setEditLessonAttempts(Number(e.target.value))
                                              }
                                              className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs"
                                            >
                                              <option value={1}>محاولة واحدة معتمدة</option>
                                              <option value={2}>محاولتان معتمدتان</option>
                                              <option value={3}>3 محاولات معتمدة</option>
                                              <option value={0}>تدريب مفتوح</option>
                                            </select>
                                            <button
                                              type="button"
                                              onClick={() => {
                                                onUpdateLesson({
                                                  ...les,
                                                  titleAr: editLessonTitleAr.trim() || les.titleAr,
                                                  listeningPassage:
                                                    editLessonPassage.trim() || les.listeningPassage,
                                                  maxQuizAttempts: editLessonAttempts,
                                                });
                                                setEditingLessonId(null);
                                              }}
                                              className="px-4 py-1.5 rounded-lg bg-emerald-700 text-white font-bold"
                                            >
                                              حفظ التعديلات
                                            </button>
                                          </div>
                                        </div>
                                      );
                                    })()}

                                    {/* Per-Unit Monthly Archive inside the Unit Card */}
                                    <div className="pt-2 border-t border-slate-200/70">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setExpandedUnitArchiveId(isArchiveOpen ? null : archiveKey)
                                        }
                                        className="w-full flex items-center justify-between text-[11px] font-bold text-[#0F294A] hover:underline"
                                      >
                                        <span className="flex items-center gap-1.5">
                                          <Archive className="w-3.5 h-3.5 text-emerald-700" />
                                          الأرشيف الشهري للوحدة ({unitArchive.length})
                                        </span>
                                        {isArchiveOpen ? (
                                          <ChevronUp className="w-3.5 h-3.5 text-slate-400" />
                                        ) : (
                                          <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                                        )}
                                      </button>
                                      {isArchiveOpen && (
                                        <div className="mt-2 space-y-1.5">
                                          {unitArchive.length === 0 ? (
                                            <div className="text-[11px] text-slate-500 bg-white px-3 py-2 rounded-lg border border-slate-200">
                                              لا توجد ملفات أرشيف شهرية مرتبطة بهذه الوحدة بعد.
                                            </div>
                                          ) : (
                                            unitArchive.map((ar) => (
                                              <div
                                                key={ar.id}
                                                className="text-[11px] text-slate-700 flex items-center justify-between gap-2 bg-white px-3 py-2 rounded-lg border border-slate-200 min-w-0"
                                              >
                                                <div className="flex items-center gap-1.5 min-w-0">
                                                  <span className="truncate font-semibold">
                                                    {ar.unitOrReportName}
                                                  </span>
                                                  {isDemoArchiveEntry(ar) && (
                                                    <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 text-[9px] font-bold shrink-0">
                                                      بيانات تجريبية
                                                    </span>
                                                  )}
                                                </div>
                                                <span className="text-[10px] text-slate-500 shrink-0">
                                                  {ar.monthLabelAr}
                                                </span>
                                              </div>
                                            ))
                                          )}
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        ) : (
                          <div className="text-xs text-slate-500">
                            لا توجد وحدات منشورة لهذه المادة بعد.
                          </div>
                        )}

                        {/* Subject Stories Management (تعديل + إظهار/إخفاء + تفعيل/تعطيل الدرجة) */}
                        {subStories.length > 0 && (
                          <div className="space-y-2 pt-2 border-t border-slate-100">
                            <div className="text-xs font-bold text-[#0F294A] flex items-center gap-1.5">
                              <Sparkles className="w-4 h-4 text-emerald-700" />
                              قصص المادة ({subStories.length}):
                            </div>
                            <div className="space-y-2">
                              {subStories.map((st) => {
                                const isEditingStory = editingLessonId === st.id;
                                return (
                                  <div
                                    key={st.id}
                                    className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2 text-xs"
                                  >
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                      <div className="min-w-0">
                                        <div className="font-bold text-slate-900 flex flex-wrap items-center gap-2">
                                          <span>{st.titleAr}</span>
                                          {isDemoLesson(st) && (
                                            <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 text-[10px] font-bold">
                                              بيانات تجريبية
                                            </span>
                                          )}
                                          <span
                                            className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                              st.storyGraded
                                                ? "bg-emerald-100 text-emerald-800"
                                                : "bg-slate-200 text-slate-700"
                                            }`}
                                          >
                                            {st.storyGraded ? "تدخل كشف الدرجات" : "تدريب بلا درجة"}
                                          </span>
                                          {st.hiddenByStaff && (
                                            <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 text-[10px] font-bold">
                                              مخفية
                                            </span>
                                          )}
                                        </div>
                                      </div>

                                      <div className="flex flex-wrap items-center gap-1.5">
                                        {onUpdateLesson && (
                                          <button
                                            type="button"
                                            onClick={() =>
                                              onUpdateLesson({
                                                ...st,
                                                storyGraded: !st.storyGraded,
                                              })
                                            }
                                            className={`px-2.5 py-1.5 rounded-lg border font-semibold ${
                                              st.storyGraded
                                                ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                                                : "border-slate-300 bg-white text-slate-700"
                                            }`}
                                          >
                                            {st.storyGraded ? "إلغاء الدرجة" : "تفعيل الدرجة"}
                                          </button>
                                        )}
                                        {onToggleLessonHidden && (
                                          <button
                                            type="button"
                                            onClick={() => onToggleLessonHidden(st.id)}
                                            className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 font-semibold"
                                          >
                                            {st.hiddenByStaff ? "تفعيل" : "إخفاء"}
                                          </button>
                                        )}
                                        {onUpdateLesson && (
                                          <button
                                            type="button"
                                            onClick={() => {
                                              if (isEditingStory) {
                                                setEditingLessonId(null);
                                              } else {
                                                setEditingLessonId(st.id);
                                                setEditLessonTitleAr(st.titleAr);
                                                setEditLessonPassage(st.listeningPassage);
                                                setEditLessonAttempts(st.maxQuizAttempts ?? 2);
                                              }
                                            }}
                                            className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 font-semibold"
                                          >
                                            {isEditingStory ? "إلغاء" : "تعديل"}
                                          </button>
                                        )}
                                      </div>
                                    </div>

                                    {isEditingStory && onUpdateLesson && (() => {
                                      const cfg = defaultActivityConfig(st);
                                      return (
                                        <div className="p-3 rounded-xl bg-white border border-slate-200 space-y-2">
                                          <input
                                            type="text"
                                            value={editLessonTitleAr}
                                            onChange={(e) => setEditLessonTitleAr(e.target.value)}
                                            className="w-full p-2 rounded-lg border border-slate-300 text-xs font-bold"
                                          />
                                          <textarea
                                            rows={3}
                                            value={editLessonPassage}
                                            onChange={(e) => setEditLessonPassage(e.target.value)}
                                            className="w-full p-2 rounded-lg border border-slate-300 font-en text-xs"
                                            dir="ltr"
                                          />
                                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                                            {[
                                              { k: "enableGraduatedWriting" as const, l: "الكتابة" },
                                              { k: "enableDictation" as const, l: "الإملاء" },
                                              { k: "enableInteractiveDialogue" as const, l: "تمثيل القصة" },
                                              { k: "enableMediation" as const, l: "نقل القصة" },
                                            ].map((it) => (
                                              <button
                                                key={it.k}
                                                type="button"
                                                onClick={() =>
                                                  onUpdateLesson({
                                                    ...st,
                                                    activityConfig: { ...cfg, [it.k]: !cfg[it.k] },
                                                  })
                                                }
                                                className={`px-2 py-1.5 rounded-lg border text-[11px] font-bold ${
                                                  cfg[it.k]
                                                    ? "bg-emerald-50 border-emerald-300 text-emerald-900"
                                                    : "bg-white border-slate-200 text-slate-500"
                                                }`}
                                              >
                                                {it.l}: {cfg[it.k] ? "مفعّل" : "مطفأ"}
                                              </button>
                                            ))}
                                          </div>
                                          <button
                                            type="button"
                                            onClick={() => {
                                              onUpdateLesson({
                                                ...st,
                                                titleAr: editLessonTitleAr.trim() || st.titleAr,
                                                listeningPassage:
                                                  editLessonPassage.trim() || st.listeningPassage,
                                              });
                                              setEditingLessonId(null);
                                            }}
                                            className="px-4 py-1.5 rounded-lg bg-emerald-700 text-white font-bold"
                                          >
                                            حفظ القصة
                                          </button>
                                        </div>
                                      );
                                    })()}
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* ================= TAB: UPLOAD COURSE (رفع مادتي) ================= */}
      {tab === "converter" && !isAdmin && (
        <div className="space-y-4 w-full max-w-full min-w-0">
          {onChangeTab && (
            <button
              type="button"
              onClick={() => onChangeTab("my_subject")}
              className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-[#0F294A] hover:bg-slate-50 inline-flex items-center gap-1.5"
            >
              ← العودة إلى مادتي
            </button>
          )}
          <CourseConverterPanel
            user={user}
            subjects={myTeachingSubjects}
            isOnline={isOnline}
            geminiRemaining={geminiRemaining}
            geminiCache={state.geminiCache}
            onConsumeGeminiQuota={onConsumeGeminiQuota}
            onSaveRawToArchive={onSaveRawToArchive}
            onPublishLesson={onPublishLesson}
            onPreviewLesson={onPreviewLesson}
          />
        </div>
      )}

      {/* ================= TAB: ANALYTICS (متابعة طلابي / الاطلاع للأدمن) ================= */}
      {tab === "analytics" && (
        <div className="space-y-5 w-full max-w-full min-w-0">
          {/* Top Summary Card */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-3 min-w-0">
              <div className="min-w-0">
                <h2 className="text-xl font-bold text-[#0F294A] flex items-center gap-2">
                  <BarChart3 className="w-5 h-5 text-emerald-700 shrink-0" />
                  {isAdmin ? "الاطلاع" : "متابعة طلابي"}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {isAdmin
                    ? "عرض سري للقراءة فقط لجميع بيانات القسم والدفعات."
                    : isDoctor
                    ? "متابعة طلاب المواد المسندة إليك ونسب إكمالهم."
                    : "متابعة تقدم طلاب القسم ونسب الإكمال والأخطاء المتكررة."}
                </p>
              </div>

              {/* Filters & Top Subject Selector */}
              <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto min-w-0">
                {visibleSubjects.length > 0 && !isAdmin && (
                  <select
                    value={selectedStaffSubjectId}
                    onChange={(e) => setSelectedStaffSubjectId(e.target.value)}
                    className="max-w-full px-3 py-2 rounded-xl border border-slate-300 text-xs bg-slate-50 font-bold text-[#0F294A]"
                  >
                    <option value="all">
                      {isHead
                        ? `كل مواد القسم (${visibleSubjects.length})`
                        : `كل موادي (${visibleSubjects.length})`}
                    </option>
                    {visibleSubjects.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.nameAr}
                      </option>
                    ))}
                  </select>
                )}

                {(isAdmin || isHead) && (
                  <select
                    value={filterYear}
                    onChange={(e) => setFilterYear(e.target.value)}
                    className="max-w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-slate-50 font-semibold"
                  >
                    <option value="all">كل السنوات</option>
                    <option value="1">سنة أولى</option>
                    <option value="2">سنة ثانية</option>
                    <option value="3">سنة ثالثة</option>
                    <option value="4">سنة رابعة</option>
                  </select>
                )}

                <select
                  value={filterSemester}
                  onChange={(e) => setFilterSemester(e.target.value)}
                  className="max-w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-slate-50 font-semibold"
                >
                  <option value="all">كل الفصول</option>
                  <option value="1">فصل أول</option>
                  <option value="2">فصل ثاني</option>
                </select>
              </div>
            </div>

            {isDoctor && (
              <div className="p-3 rounded-xl border border-blue-200 bg-blue-50/70 text-xs font-bold text-[#0F294A]">
                ملاحظة: الكشف والأكواد عند رئيس القسم.
              </div>
            )}

            {/* 3 Small Segmented Buttons */}
            <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100">
              {[
                { id: "overview" as const, label: "نظرة عامة" },
                { id: "errors" as const, label: "أخطاء الدفعة" },
                { id: "students" as const, label: `الطلاب (${visibleCohort.length})` },
              ].map((sub) => (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => setAnalyticsSubTab(sub.id)}
                  className={`py-2 px-2 sm:px-3 rounded-xl text-xs font-bold transition-colors text-center ${
                    analyticsSubTab === sub.id
                      ? "bg-[#0F294A] text-white shadow-xs"
                      : "bg-slate-50 text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  {sub.label}
                </button>
              ))}
            </div>
          </div>

          {/* Sub-section 1: Overview */}
          {analyticsSubTab === "overview" && (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5 sm:gap-3 min-w-0">
              {[
                { label: "متوسط الإكمال", val: `${cohortAverages.completion}%` },
                { label: "الدرجة الكلية", val: `${cohortAverages.score}%` },
                { label: "النطق الصوتي", val: `${cohortAverages.pron}%` },
                { label: "الحوار التفاعلي", val: `${cohortAverages.dialogue}%` },
                { label: "التلخيص الكتابي", val: `${cohortAverages.summary}%` },
              ].map((kpi) => (
                <div key={kpi.label} className="p-3.5 sm:p-4 rounded-2xl border border-slate-200 bg-white min-w-0">
                  <div className="text-[11px] text-slate-500 font-semibold truncate">{kpi.label}</div>
                  <div className="font-mono-num text-xl sm:text-2xl font-extrabold text-[#0F294A] mt-1.5">
                    {kpi.val}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Sub-section 2: Cohort Errors */}
          {analyticsSubTab === "errors" && (
            <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4 min-w-0">
              <h3 className="text-base font-bold text-[#0F294A]">
                أكثر الأخطاء تكراراً في الدفعة
              </h3>
              {top3CollectiveErrors.length === 0 ? (
                <div className="text-xs text-slate-500">لا توجد أخطاء مسجلة حالياً لهذه الدفعة.</div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {top3CollectiveErrors.map((err, i) => (
                    <div
                      key={err.title}
                      className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-1.5 min-w-0"
                    >
                      <div className="text-xs text-slate-500 flex justify-between font-bold">
                        <span className="text-[#0F294A]">الخطأ #{i + 1}</span>
                        <span className="font-mono-num text-amber-700">{err.count} تكرارات</span>
                      </div>
                      <div className="text-sm font-bold text-slate-900">{err.title}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Sub-section 3: Students (1-Line Compact Cards on Mobile, Clean Table on Desktop) */}
          {analyticsSubTab === "students" && (
            <div className="rounded-2xl border border-slate-200 bg-white p-3.5 sm:p-5 space-y-4 min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-base font-bold text-[#0F294A]">الطلاب</h3>
                {!isAdmin && (
                  <button
                    type="button"
                    onClick={() => exportJsonDownload("englishlab-cohort-report.json", visibleCohort)}
                    className="px-3.5 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    تنزيل التقرير
                  </button>
                )}
              </div>

              {/* Mobile View: 1-line compact summary per student, taps open 7-skill card */}
              <div className="block sm:hidden space-y-2 min-w-0">
                {visibleCohort.map((st) => {
                  const prof =
                    state.studentProfiles?.[st.code] || computeProfileFromCohortSummary(st);
                  const isExpanded = expandedStudentSkillCode === st.code;
                  const demoStu = isDemoStudent(st);
                  return (
                    <div
                      key={st.code}
                      className="rounded-xl border border-slate-200 bg-slate-50/70 text-right min-w-0 overflow-hidden"
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedStudentSkillCode(isExpanded ? null : st.code)
                        }
                        className="w-full p-3 flex items-center justify-between gap-2 text-right min-w-0"
                      >
                        <div className="flex items-center gap-1.5 min-w-0 flex-1">
                          <span className="text-xs font-bold text-slate-900 truncate">
                            {st.nameAr}
                          </span>
                          {demoStu && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 text-[9px] font-bold shrink-0">
                              تجريبي
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0 text-[11px]">
                          <span className="px-2 py-0.5 rounded-md bg-[#0F294A] text-white text-[10px] font-bold">
                            {CEFR_ARABIC_NAMES[st.cefr]}
                          </span>
                          <span className="font-mono-num font-extrabold text-emerald-800">
                            {st.completionPct}%
                          </span>
                          {isExpanded ? (
                            <ChevronUp className="w-4 h-4 text-slate-400" />
                          ) : (
                            <ChevronDown className="w-4 h-4 text-slate-400" />
                          )}
                        </div>
                      </button>

                      {isExpanded && (
                        <div className="px-3 pb-3 pt-2 border-t border-slate-200 space-y-2.5 min-w-0">
                          <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px] text-slate-600">
                            <span>
                              {YEAR_LABELS[st.year]} · {SEMESTER_LABELS[st.semester]}
                            </span>
                            <span className="font-semibold">
                              الإتقان: {st.masteryCount} وحدات · المعدل:{" "}
                              <strong className="font-mono-num text-[#0F294A]">{st.avgScore}%</strong>
                            </span>
                          </div>

                          {/* 7-Skill Card (1 col on very narrow screens to guarantee zero overflow) */}
                          <div className="space-y-1.5 min-w-0">
                            <div className="text-[11px] font-bold text-[#0F294A]">
                              بطاقة المهارات السبع واتجاه التقدم:
                            </div>
                            <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-1.5 text-[11px]">
                              {SEVEN_SKILL_META.map((m) => {
                                const snap = prof.skills[m.key];
                                const trendMark =
                                  snap.trend === "up"
                                    ? "↑ صعوداً"
                                    : snap.trend === "down"
                                    ? "↓ تراجع"
                                    : "→ ثابت";
                                const trendColor =
                                  snap.trend === "up"
                                    ? "text-emerald-700"
                                    : snap.trend === "down"
                                    ? "text-rose-700"
                                    : "text-slate-500";
                                return (
                                  <div
                                    key={m.key}
                                    className="p-2 rounded-lg bg-white border border-slate-200 flex items-center justify-between gap-2 min-w-0"
                                  >
                                    <span className="font-bold text-slate-700 truncate">{m.labelAr}</span>
                                    <span className="font-mono-num font-bold text-[#0F294A] shrink-0">
                                      {snap.score}%{" "}
                                      <span className={`font-sans ${trendColor}`}>{trendMark}</span>
                                    </span>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Desktop View: Table + Expandable 7-Skill Card */}
              <div className="hidden sm:block overflow-x-auto">
                <table className="w-full text-right text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500 font-bold">
                      <th className="py-2.5 px-2">الطالب</th>
                      <th className="py-2.5 px-2">السنة</th>
                      <th className="py-2.5 px-2">المستوى</th>
                      <th className="py-2.5 px-2">الإكمال</th>
                      <th className="py-2.5 px-2">الدرجة</th>
                      <th className="py-2.5 px-2">النطق</th>
                      <th className="py-2.5 px-2">الحوار</th>
                      <th className="py-2.5 px-2">بطاقة المهارات</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleCohort.map((st) => {
                      const prof =
                        state.studentProfiles?.[st.code] || computeProfileFromCohortSummary(st);
                      const isExpanded = expandedStudentSkillCode === st.code;
                      return (
                        <React.Fragment key={st.code}>
                          <tr className="border-b border-slate-100 hover:bg-slate-50">
                            <td className="py-2.5 px-2 font-bold text-slate-900">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span>{st.nameAr}</span>
                                {isDemoStudent(st) && (
                                  <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 text-[10px] font-bold">
                                    بيانات تجريبية
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="py-2.5 px-2">{YEAR_LABELS[st.year]}</td>
                            <td className="py-2.5 px-2 font-bold text-[#0F294A]">
                              {CEFR_ARABIC_NAMES[st.cefr]}
                            </td>
                            <td className="py-2.5 px-2 font-mono-num">{st.completionPct}%</td>
                            <td className="py-2.5 px-2 font-mono-num font-bold text-emerald-700">
                              {st.avgScore}%
                            </td>
                            <td className="py-2.5 px-2 font-mono-num">{st.avgPronunciation}%</td>
                            <td className="py-2.5 px-2 font-mono-num">{st.avgDialogue}%</td>
                            <td className="py-2.5 px-2">
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedStudentSkillCode(isExpanded ? null : st.code)
                                }
                                className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-[11px] font-bold text-[#0F294A] hover:bg-slate-100"
                              >
                                {isExpanded ? "إخفاء المهارات السبع" : "المهارات السبع"}
                              </button>
                            </td>
                          </tr>
                          {isExpanded && (
                            <tr className="bg-slate-50/70">
                              <td colSpan={8} className="p-3">
                                <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-2 text-center">
                                  {SEVEN_SKILL_META.map((m) => {
                                    const snap = prof.skills[m.key];
                                    const trendLabel =
                                      snap.trend === "up"
                                        ? "↑ صعوداً"
                                        : snap.trend === "down"
                                        ? "↓ تراجع"
                                        : "→ ثابت";
                                    const trendColor =
                                      snap.trend === "up"
                                        ? "text-emerald-700"
                                        : snap.trend === "down"
                                        ? "text-rose-700"
                                        : "text-slate-500";
                                    return (
                                      <div
                                        key={m.key}
                                        className="p-2.5 rounded-xl bg-white border border-slate-200 space-y-1"
                                      >
                                        <div className="font-bold text-slate-700">{m.labelAr}</div>
                                        <div className="font-mono-num text-sm font-extrabold text-[#0F294A]">
                                          {snap.score}%
                                        </div>
                                        <div className="text-[10px] text-slate-500">
                                          {scoreToLevelLabelAr(snap.score)}
                                        </div>
                                        <div className={`text-[10px] font-bold ${trendColor}`}>
                                          {trendLabel}
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Official Graded Records Log (keeps hidden lesson grades tagged "درس مخفي") */}
              {officialCompletionsInScope.length > 0 && (
                <div className="pt-4 border-t border-slate-200 space-y-2.5">
                  <div className="text-xs font-bold text-[#0F294A]">
                    سجل الدرجات المعتمدة ({officialCompletionsInScope.length}):
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {officialCompletionsInScope.slice(0, 8).map((rec) => {
                      const stu = state.accounts.find((a) => a.code === rec.studentCode);
                      const les = state.lessons.find((l) => l.id === rec.lessonId);
                      return (
                        <div
                          key={rec.id}
                          className="p-3 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="font-bold text-slate-900 truncate">
                              {stu?.nameAr || rec.studentCode}
                            </div>
                            <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-1.5">
                              <span className="truncate">{rec.lessonTitleAr}</span>
                              {les?.hiddenByStaff && (
                                <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 font-bold text-[10px]">
                                  درس مخفي
                                </span>
                              )}
                            </div>
                          </div>
                          <span className="font-mono-num font-bold text-emerald-700 shrink-0">
                            {rec.overallScore}%
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ================= TAB: DEPARTMENT AFFAIRS (شؤون القسم — لرئيس القسم وحده) ================= */}
      {tab === "manage" && isHead && (
        <div className="space-y-5 w-full max-w-full min-w-0">
          {/* Top Navigation for Head of Department */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4 min-w-0">
            <div>
              <h2 className="text-xl font-bold text-[#0F294A] flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-emerald-700 shrink-0" />
                شؤون القسم
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                إدارة المواد والدكاترة واعتماد الوحدات وإصدار الأكواد ورفع كشوف الدفعات.
              </p>
            </div>

            {/* 3 Exact Segmented Sub-tabs: المواد والدكاترة / أكواد الطلاب / كشف الطلاب */}
            <div className="grid grid-cols-3 gap-1.5 sm:gap-2 pt-2 border-t border-slate-100">
              {[
                { id: "subjects_doctors" as const, label: "المواد والدكاترة" },
                { id: "codes" as const, label: `أكواد الطلاب (${studentAccounts.length})` },
                { id: "roster" as const, label: "كشف الطلاب" },
              ].map((sub) => (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => setManageSubTab(sub.id)}
                  className={`py-2 px-2 sm:px-3 rounded-xl text-xs font-bold transition-colors text-center ${
                    manageSubTab === sub.id
                      ? "bg-[#0F294A] text-white shadow-xs"
                      : "bg-slate-50 text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  {sub.label}
                </button>
              ))}
            </div>
          </div>

          {/* Section 1: Subjects & Doctors */}
          {manageSubTab === "subjects_doctors" && (
            <div className="space-y-5">
              {/* Add Subject Form */}
              <form
                onSubmit={handleCreateSubject}
                className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3 text-right"
              >
                <div className="text-sm font-bold text-[#0F294A] flex items-center gap-1.5">
                  <Plus className="w-4 h-4 text-emerald-700" />
                  إضافة مادة جديدة وتعيين دكتورها
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
                  <input
                    type="text"
                    value={newSubAr}
                    onChange={(e) => setNewSubAr(e.target.value)}
                    placeholder="اسم المادة بالعربي"
                    className="p-2.5 rounded-xl border border-slate-300 text-xs"
                  />
                  <input
                    type="text"
                    value={newSubEn}
                    onChange={(e) => setNewSubEn(e.target.value)}
                    placeholder="الاسم بالإنجليزي (Morphology)"
                    className="p-2.5 rounded-xl border border-slate-300 text-xs font-en"
                  />
                  <select
                    value={newSubYear}
                    onChange={(e) => setNewSubYear(Number(e.target.value) as 1 | 2 | 3 | 4)}
                    className="p-2.5 rounded-xl border border-slate-300 text-xs bg-slate-50"
                  >
                    <option value={1}>سنة أولى</option>
                    <option value={2}>سنة ثانية</option>
                    <option value={3}>سنة ثالثة</option>
                    <option value={4}>سنة رابعة</option>
                  </select>
                  <select
                    value={newSubSem}
                    onChange={(e) => setNewSubSem(Number(e.target.value) as 1 | 2)}
                    className="p-2.5 rounded-xl border border-slate-300 text-xs bg-slate-50"
                  >
                    <option value={1}>فصل أول</option>
                    <option value={2}>فصل ثاني</option>
                  </select>
                  <select
                    value={newSubDocCode}
                    onChange={(e) => setNewSubDocCode(e.target.value)}
                    className="p-2.5 rounded-xl border border-slate-300 text-xs bg-slate-50 font-semibold"
                  >
                    {doctorAccounts.map((d) => (
                      <option key={d.code} value={d.code}>
                        {d.nameAr}
                      </option>
                    ))}
                  </select>
                  <button
                    type="submit"
                    className="p-2.5 rounded-xl bg-emerald-700 text-white text-xs font-bold hover:bg-emerald-800"
                  >
                    إضافة المادة
                  </button>
                </div>
              </form>

              {/* Compact Collapsible Subject Cards */}
              <div className="space-y-2.5 min-w-0">
                <div className="text-xs font-bold text-slate-700 px-1">
                  مواد القسم ({state.subjects.length}) — للاطلاع والاعتماد وتعيين الدكاترة:
                </div>
                {state.subjects.map((sub) => {
                  const isExpanded = expandedManageSubId === sub.id;
                  const isEditing = editingSubjectId === sub.id;
                  const demoSub = isDemoSubject(sub);
                  const subLessons = state.lessons.filter(
                    (l) => l.kind === "curriculum" && l.subjectId === sub.id
                  );
                  const subStories = state.lessons.filter(
                    (l) => l.kind === "story" && l.subjectId === sub.id
                  );
                  return (
                    <div
                      key={sub.id}
                      className="rounded-2xl border border-slate-200 bg-white p-3.5 sm:p-4 transition-all min-w-0"
                    >
                      <button
                        type="button"
                        onClick={() => setExpandedManageSubId(isExpanded ? null : sub.id)}
                        className="w-full flex items-center justify-between text-right gap-2 min-w-0"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-bold text-slate-900 flex flex-wrap items-center gap-1.5">
                            <span className="truncate">{sub.nameAr} ({sub.nameEn})</span>
                            {demoSub && (
                              <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 text-[10px] font-bold shrink-0">
                                بيانات تجريبية
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-slate-500 mt-0.5 truncate">
                            {YEAR_LABELS[sub.year]} · {SEMESTER_LABELS[sub.semester]} · {sub.doctorNameAr || "غير معيّن"}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {subLessons.length > 0 && (
                            <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[11px] font-bold">
                              {subLessons.length} وحدة
                            </span>
                          )}
                          {isExpanded ? (
                            <ChevronUp className="w-4 h-4 text-slate-400" />
                          ) : (
                            <ChevronDown className="w-4 h-4 text-slate-400" />
                          )}
                        </div>
                      </button>

                      {isExpanded && (
                        <div className="mt-4 pt-3 border-t border-slate-100 space-y-3 text-xs min-w-0">
                          {/* Doctor Re-assignment */}
                          <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
                            <div className="flex flex-wrap items-center gap-2 min-w-0">
                              <span className="font-semibold text-slate-700">تعيين أستاذ المادة:</span>
                              <select
                                value={sub.doctorCode}
                                onChange={(e) => {
                                  const doc = doctorAccounts.find((d) => d.code === e.target.value);
                                  if (onUpdateSubject && doc) {
                                    onUpdateSubject({
                                      ...sub,
                                      doctorCode: doc.code,
                                      doctorNameAr: doc.nameAr,
                                    });
                                  }
                                }}
                                className="max-w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-slate-50 font-bold"
                              >
                                <option value="">غير معيّن</option>
                                {doctorAccounts.map((d) => (
                                  <option key={d.code} value={d.code}>
                                    {d.nameAr}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  if (isEditing) {
                                    setEditingSubjectId(null);
                                  } else {
                                    setEditingSubjectId(sub.id);
                                    setEditSubAr(sub.nameAr);
                                    setEditSubEn(sub.nameEn);
                                    setEditSubYear(sub.year);
                                    setEditSubSem(sub.semester);
                                  }
                                }}
                                className="px-3 py-1.5 rounded-lg border border-slate-200 text-slate-700 font-semibold hover:bg-slate-50 flex items-center gap-1"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                                {isEditing ? "إلغاء" : "تعديل بيانات المادة"}
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteSubject(sub.id)}
                                className="px-3 py-1.5 rounded-lg border border-rose-200 text-rose-700 font-semibold hover:bg-rose-50 flex items-center gap-1"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                حذف
                              </button>
                            </div>
                          </div>

                          {isEditing && (
                            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 grid grid-cols-1 sm:grid-cols-5 gap-2">
                              <input
                                type="text"
                                value={editSubAr}
                                onChange={(e) => setEditSubAr(e.target.value)}
                                placeholder="الاسم بالعربي"
                                className="p-2 rounded-lg border border-slate-300 bg-white"
                              />
                              <input
                                type="text"
                                value={editSubEn}
                                onChange={(e) => setEditSubEn(e.target.value)}
                                placeholder="الاسم بالإنجليزي"
                                className="p-2 rounded-lg border border-slate-300 bg-white font-en"
                              />
                              <select
                                value={editSubYear}
                                onChange={(e) => setEditSubYear(Number(e.target.value) as 1 | 2 | 3 | 4)}
                                className="p-2 rounded-lg border border-slate-300 bg-white"
                              >
                                <option value={1}>سنة أولى</option>
                                <option value={2}>سنة ثانية</option>
                                <option value={3}>سنة ثالثة</option>
                                <option value={4}>سنة رابعة</option>
                              </select>
                              <select
                                value={editSubSem}
                                onChange={(e) => setEditSubSem(Number(e.target.value) as 1 | 2)}
                                className="p-2 rounded-lg border border-slate-300 bg-white"
                              >
                                <option value={1}>فصل أول</option>
                                <option value={2}>فصل ثاني</option>
                              </select>
                              <button
                                type="button"
                                onClick={() => handleSaveSubjectEdit(sub)}
                                className="p-2 rounded-lg bg-[#0F294A] text-white font-bold"
                              >
                                حفظ التعديل
                              </button>
                            </div>
                          )}

                          {/* Head Inspection & Approval Only (NO unit edit or hide buttons) */}
                          <div className="pt-2 border-t border-slate-100 space-y-2 min-w-0">
                            <div className="text-xs font-bold text-[#0F294A]">
                              وحدات المادة (للاطلاع والاعتماد فقط — التعديل لصاحب المادة):
                            </div>
                            {subLessons.length === 0 ? (
                              <div className="text-slate-500 text-[11px]">
                                لا توجد وحدات مرفوعة في هذه المادة بعد.
                              </div>
                            ) : (
                              <div className="space-y-2">
                                {subLessons.map((les) => {
                                  const statusLabel = getLessonStatusLabelAr(les);
                                  const unitArchive = getUnitArchiveEntries(
                                    les,
                                    sub.id,
                                    state.archiveEntries
                                  );
                                  const archiveKey = `manage-${les.id}`;
                                  const isArchiveOpen = expandedUnitArchiveId === archiveKey;
                                  return (
                                    <div
                                      key={les.id}
                                      className="p-3 rounded-xl border border-slate-200 bg-slate-50 space-y-2 min-w-0"
                                    >
                                      <div className="flex flex-wrap items-start justify-between gap-2 min-w-0">
                                        <div className="min-w-0 flex-1 space-y-1">
                                          <div className="font-bold text-slate-900 flex flex-wrap items-center gap-1.5">
                                            <span>{les.titleAr}</span>
                                            {isDemoLesson(les) && (
                                              <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 text-[10px] font-bold">
                                                بيانات تجريبية
                                              </span>
                                            )}
                                            {les.hiddenByStaff && (
                                              <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 text-[10px] font-bold">
                                                مخفي بواسطة الدكتور
                                              </span>
                                            )}
                                          </div>
                                          <div className="text-[11px] text-slate-600 font-semibold flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                                            <span>رفعها: {les.authorNameAr || "غير محدد"}</span>
                                            <span>·</span>
                                            <span>
                                              بتاريخ:{" "}
                                              <span className="font-mono-num">
                                                {les.publishedAt || "—"}
                                              </span>
                                            </span>
                                            <span>·</span>
                                            <span>
                                              الحالة:{" "}
                                              <span
                                                className={`font-bold ${
                                                  statusLabel === "منشورة"
                                                    ? "text-emerald-700"
                                                    : statusLabel === "بانتظار الاعتماد"
                                                    ? "text-amber-700"
                                                    : "text-slate-700"
                                                }`}
                                              >
                                                {statusLabel}
                                              </span>
                                            </span>
                                          </div>
                                        </div>

                                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                                          {onApproveLesson && les.approvalStatus !== "published" && (
                                            <button
                                              type="button"
                                              onClick={() => onApproveLesson(les.id)}
                                              className="px-3 py-1.5 rounded-lg bg-emerald-700 text-white font-bold flex items-center gap-1"
                                            >
                                              <CheckCircle2 className="w-3.5 h-3.5" />
                                              اعتماد الوحدة
                                            </button>
                                          )}
                                          <button
                                            type="button"
                                            onClick={() => onPreviewLesson(les)}
                                            className="px-3 py-1.5 rounded-lg bg-[#0F294A] text-white font-semibold flex items-center gap-1"
                                          >
                                            <Eye className="w-3.5 h-3.5" />
                                            معاينة
                                          </button>
                                        </div>
                                      </div>

                                      {/* Per-Unit Monthly Archive inside Unit Card */}
                                      <div className="pt-2 border-t border-slate-200/70">
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setExpandedUnitArchiveId(
                                              isArchiveOpen ? null : archiveKey
                                            )
                                          }
                                          className="w-full flex items-center justify-between text-[11px] font-bold text-[#0F294A] hover:underline"
                                        >
                                          <span className="flex items-center gap-1.5">
                                            <Archive className="w-3.5 h-3.5 text-emerald-700" />
                                            الأرشيف الشهري للوحدة ({unitArchive.length})
                                          </span>
                                          {isArchiveOpen ? (
                                            <ChevronUp className="w-3.5 h-3.5 text-slate-400" />
                                          ) : (
                                            <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                                          )}
                                        </button>
                                        {isArchiveOpen && (
                                          <div className="mt-2 space-y-1.5">
                                            {unitArchive.length === 0 ? (
                                              <div className="text-[11px] text-slate-500 bg-white px-3 py-2 rounded-lg border border-slate-200">
                                                لا توجد ملفات أرشيف شهرية لهذه الوحدة بعد.
                                              </div>
                                            ) : (
                                              unitArchive.map((ar) => (
                                                <div
                                                  key={ar.id}
                                                  className="text-[11px] text-slate-700 flex items-center justify-between gap-2 bg-white px-3 py-2 rounded-lg border border-slate-200 min-w-0"
                                                >
                                                  <div className="flex items-center gap-1.5 min-w-0">
                                                    <span className="truncate font-semibold">
                                                      {ar.unitOrReportName}
                                                    </span>
                                                    {isDemoArchiveEntry(ar) && (
                                                      <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 text-[9px] font-bold shrink-0">
                                                        بيانات تجريبية
                                                      </span>
                                                    )}
                                                  </div>
                                                  <span className="text-[10px] text-slate-500 shrink-0">
                                                    {ar.monthLabelAr}
                                                  </span>
                                                </div>
                                              ))
                                            )}
                                          </div>
                                        )}
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            )}

                            {subStories.length > 0 && (
                              <div className="pt-2 space-y-1.5">
                                <div className="text-[11px] font-bold text-slate-700">
                                  قصص المادة ({subStories.length}):
                                </div>
                                {subStories.map((st) => (
                                  <div
                                    key={st.id}
                                    className="p-2.5 rounded-lg border border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2"
                                  >
                                    <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                                      <span className="font-bold text-slate-800">{st.titleAr}</span>
                                      {isDemoLesson(st) && (
                                        <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 text-[10px] font-bold">
                                          بيانات تجريبية
                                        </span>
                                      )}
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => onPreviewLesson(st)}
                                      className="px-2.5 py-1 rounded-lg bg-[#0F294A] text-white text-[11px] font-semibold flex items-center gap-1"
                                    >
                                      <Eye className="w-3 h-3" />
                                      معاينة
                                    </button>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Doctors & Doctor Codes Manager */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
                <div className="text-sm font-bold text-[#0F294A] flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-emerald-700" />
                  دكاترة القسم وإصدار وتفعيل أكوادهم ({doctorAccounts.length})
                </div>

                <form
                  onSubmit={handleIssueDoctorCode}
                  className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 pb-4 border-b border-slate-100"
                >
                  <input
                    type="text"
                    value={newDocName}
                    onChange={(e) => setNewDocName(e.target.value)}
                    placeholder="اسم الدكتور (مثال: د. خالد الحميري)"
                    className="p-2.5 rounded-xl border border-slate-300 text-xs"
                  />
                  <input
                    type="text"
                    value={newDocCode}
                    onChange={(e) => setNewDocCode(e.target.value)}
                    placeholder="كود الدخول (مثال: DOC-002)"
                    className="p-2.5 rounded-xl border border-slate-300 text-xs font-mono-num uppercase"
                  />
                  <select
                    value={newDocYear}
                    onChange={(e) => setNewDocYear(Number(e.target.value) as 1 | 2 | 3 | 4)}
                    className="p-2.5 rounded-xl border border-slate-300 text-xs bg-slate-50"
                  >
                    <option value={1}>سنة أولى</option>
                    <option value={2}>سنة ثانية</option>
                    <option value={3}>سنة ثالثة</option>
                    <option value={4}>سنة رابعة</option>
                  </select>
                  <button
                    type="submit"
                    className="p-2.5 rounded-xl bg-[#0F294A] text-white text-xs font-bold hover:bg-blue-950"
                  >
                    إصدار كود دكتور
                  </button>
                </form>

                {reissuedNotice && (
                  <div className="p-3.5 rounded-xl border border-emerald-300 bg-emerald-50 text-xs space-y-1">
                    <div className="font-bold text-emerald-900">
                      تم إصدار كود جديد لـ {reissuedNotice.nameAr} وإيقاف الكود السابق فوراً:
                    </div>
                    <div className="font-mono-num font-extrabold text-sm text-[#0F294A]">
                      الكود الجديد: {reissuedNotice.newCode} (القديم الموقوف: {reissuedNotice.oldCode})
                    </div>
                  </div>
                )}

                <div className="space-y-2.5">
                  {doctorAccounts.map((doc) => {
                    const assignedSubs = state.subjects.filter(
                      (s) =>
                        s.doctorCode === doc.code ||
                        s.doctorNameAr === doc.nameAr ||
                        doc.assignedSubjectIds?.includes(s.id)
                    );
                    const isActive = doc.isActive !== false;
                    const isAssignOpen = assigningDoctorCode === doc.code;
                    return (
                      <div
                        key={doc.code}
                        className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-3 text-right"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="min-w-0">
                            <div className="text-sm font-bold text-slate-900">{doc.nameAr}</div>
                            <div className="text-xs text-emerald-800 font-semibold mt-0.5">
                              المواد ({assignedSubs.length}):{" "}
                              {assignedSubs
                                .map((s) => `${s.nameAr} (${YEAR_LABELS[s.year]})`)
                                .join("، ") || "بانتظار التعيين"}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <span className="text-xs px-2.5 py-1 rounded-lg bg-white border border-slate-200 font-mono-num font-bold text-[#0F294A]">
                              {doc.code}
                            </span>
                            <span
                              className={`text-xs font-semibold ${
                                isActive ? "text-emerald-700" : "text-rose-700"
                              }`}
                            >
                              {isActive ? "مفعّل" : "موقوف"}
                            </span>
                            {onAssignDoctorSubjects && (
                              <button
                                type="button"
                                onClick={() =>
                                  setAssigningDoctorCode(isAssignOpen ? null : doc.code)
                                }
                                className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-[11px] font-bold text-[#0F294A] hover:bg-slate-50"
                              >
                                {isAssignOpen ? "إغلاق المواد" : "تعيين المواد"}
                              </button>
                            )}
                            {onReissueCode && isActive && doc.code !== user.code && (
                              <button
                                type="button"
                                onClick={() => {
                                  const nextCode = onReissueCode(doc.code);
                                  if (nextCode) {
                                    setReissuedNotice({
                                      nameAr: doc.nameAr,
                                      oldCode: doc.code,
                                      newCode: nextCode,
                                    });
                                  }
                                }}
                                className="px-2.5 py-1 rounded-lg border border-amber-300 bg-amber-50 text-[11px] font-bold text-amber-950 flex items-center gap-1"
                              >
                                <RefreshCw className="w-3 h-3" />
                                إعادة إصدار كود ضائع
                              </button>
                            )}
                            {onToggleCodeActive && doc.code !== user.code && (
                              <button
                                type="button"
                                onClick={() => onToggleCodeActive(doc.code)}
                                className="p-1 text-slate-500 hover:text-slate-700"
                                title={isActive ? "إيقاف الكود" : "تفعيل الكود"}
                              >
                                {isActive ? (
                                  <ToggleRight className="w-5 h-5 text-emerald-700" />
                                ) : (
                                  <ToggleLeft className="w-5 h-5 text-slate-400" />
                                )}
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Multi-subject / Multi-year / Multi-semester checkbox assignment */}
                        {isAssignOpen && onAssignDoctorSubjects && (
                          <div className="p-3 rounded-xl bg-white border border-slate-200 space-y-2 text-xs">
                            <div className="font-bold text-[#0F294A]">
                              حدد المواد المسندة للدكتور (من عدة سنوات وفصول):
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                              {state.subjects.map((sub) => {
                                const checked =
                                  sub.doctorCode === doc.code ||
                                  doc.assignedSubjectIds?.includes(sub.id);
                                return (
                                  <label
                                    key={sub.id}
                                    className={`p-2 rounded-lg border flex items-center gap-2 cursor-pointer ${
                                      checked
                                        ? "border-emerald-300 bg-emerald-50/60 font-bold"
                                        : "border-slate-200 bg-slate-50"
                                    }`}
                                  >
                                    <input
                                      type="checkbox"
                                      checked={Boolean(checked)}
                                      onChange={() => {
                                        const currentIds = new Set(
                                          state.subjects
                                            .filter(
                                              (x) =>
                                                x.doctorCode === doc.code ||
                                                doc.assignedSubjectIds?.includes(x.id)
                                            )
                                            .map((x) => x.id)
                                        );
                                        if (currentIds.has(sub.id)) {
                                          currentIds.delete(sub.id);
                                        } else {
                                          currentIds.add(sub.id);
                                        }
                                        onAssignDoctorSubjects(doc.code, Array.from(currentIds));
                                      }}
                                    />
                                    <span className="truncate">
                                      {sub.nameAr} — {YEAR_LABELS[sub.year]} ({SEMESTER_LABELS[sub.semester]})
                                    </span>
                                  </label>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* Section 2: Student Codes Manager */}
          {manageSubTab === "codes" && (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-5">
              {reissuedNotice && (
                <div className="p-3.5 rounded-xl border border-emerald-300 bg-emerald-50 text-xs space-y-1">
                  <div className="font-bold text-emerald-900">
                    تم إصدار كود جديد للطالب {reissuedNotice.nameAr} ونقل كامل تقدمه ودرجاته:
                  </div>
                  <div className="font-mono-num font-extrabold text-sm text-[#0F294A]">
                    الكود الجديد: {reissuedNotice.newCode} (تم إيقاف {reissuedNotice.oldCode} فوراً)
                  </div>
                </div>
              )}

              <form
                onSubmit={handleIssueStudentCode}
                className="space-y-3 border-b border-slate-100 pb-4"
              >
                <div className="text-sm font-bold text-[#0F294A]">إصدار كود طالب جديد</div>
                <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5">
                  <input
                    type="text"
                    value={newStuName}
                    onChange={(e) => setNewStuName(e.target.value)}
                    placeholder="اسم الطالب الثلاثي"
                    className="p-2.5 rounded-xl border border-slate-300 text-xs"
                  />
                  <input
                    type="text"
                    value={newStuCode}
                    onChange={(e) => setNewStuCode(e.target.value)}
                    placeholder="كود الطالب (مثل STU-005)"
                    className="p-2.5 rounded-xl border border-slate-300 text-xs font-mono-num uppercase"
                  />
                  <select
                    value={newStuYear}
                    onChange={(e) => setNewStuYear(Number(e.target.value) as 1 | 2 | 3 | 4)}
                    className="p-2.5 rounded-xl border border-slate-300 text-xs bg-slate-50"
                  >
                    <option value={1}>سنة أولى</option>
                    <option value={2}>سنة ثانية</option>
                    <option value={3}>سنة ثالثة</option>
                    <option value={4}>سنة رابعة</option>
                  </select>
                  <select
                    value={newStuSem}
                    onChange={(e) => setNewStuSem(Number(e.target.value) as 1 | 2)}
                    className="p-2.5 rounded-xl border border-slate-300 text-xs bg-slate-50"
                  >
                    <option value={1}>فصل أول</option>
                    <option value={2}>فصل ثاني</option>
                  </select>
                  <button
                    type="submit"
                    className="p-2.5 rounded-xl bg-emerald-700 text-white text-xs font-bold hover:bg-emerald-800"
                  >
                    إصدار وتفعيل
                  </button>
                </div>
              </form>

              <div className="space-y-2">
                <div className="text-xs font-bold text-slate-700">قائمة أكواد الطلاب:</div>
                <div className="space-y-2">
                  {studentAccounts.map((st) => {
                    const isActive = st.isActive !== false;
                    const isEditingStu = editingStudentCode === st.code;
                    return (
                      <div
                        key={st.code}
                        className="p-3 rounded-xl border border-slate-200 bg-slate-50 space-y-2.5 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                            <span className="font-mono-num font-bold text-[#0F294A]">{st.code}</span>
                            <span className="text-slate-800 font-bold">{st.nameAr}</span>
                            {isDemoStudent(st) && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 text-[10px] font-bold">
                                بيانات تجريبية
                              </span>
                            )}
                            <span className="text-slate-400">·</span>
                            <span className="text-slate-500">
                              {YEAR_LABELS[st.year]} - {SEMESTER_LABELS[st.semester]}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`font-semibold ${
                                isActive ? "text-emerald-700" : "text-rose-700"
                              }`}
                            >
                              {isActive ? "مفعّل" : "موقوف"}
                            </span>
                            {onUpdateStudentAccount && (
                              <button
                                type="button"
                                onClick={() => {
                                  if (isEditingStu) {
                                    setEditingStudentCode(null);
                                  } else {
                                    setEditingStudentCode(st.code);
                                    setEditStuName(st.nameAr);
                                    setEditStuYear(st.year);
                                    setEditStuSem(st.semester);
                                  }
                                }}
                                className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-[11px] font-bold text-slate-700 hover:bg-slate-50 flex items-center gap-1"
                              >
                                <Edit3 className="w-3 h-3" />
                                {isEditingStu ? "إلغاء" : "تعديل"}
                              </button>
                            )}
                            {onReissueCode && isActive && (
                              <button
                                type="button"
                                onClick={() => {
                                  const nextCode = onReissueCode(st.code);
                                  if (nextCode) {
                                    setReissuedNotice({
                                      nameAr: st.nameAr,
                                      oldCode: st.code,
                                      newCode: nextCode,
                                    });
                                  }
                                }}
                                className="px-2.5 py-1 rounded-lg border border-amber-300 bg-amber-50 text-[11px] font-bold text-amber-950 flex items-center gap-1"
                              >
                                <RefreshCw className="w-3 h-3" />
                                إعادة إصدار كود ضائع
                              </button>
                            )}
                            {onToggleCodeActive && (
                              <button
                                type="button"
                                onClick={() => onToggleCodeActive(st.code)}
                                className="p-1 text-slate-500 hover:text-slate-700"
                                title={isActive ? "إيقاف الكود" : "تفعيل الكود"}
                              >
                                {isActive ? (
                                  <ToggleRight className="w-5 h-5 text-emerald-700" />
                                ) : (
                                  <ToggleLeft className="w-5 h-5 text-slate-400" />
                                )}
                              </button>
                            )}
                          </div>
                        </div>

                        {isEditingStu && onUpdateStudentAccount && (
                          <div className="p-3 rounded-xl bg-white border border-slate-200 grid grid-cols-1 sm:grid-cols-4 gap-2">
                            <input
                              type="text"
                              value={editStuName}
                              onChange={(e) => setEditStuName(e.target.value)}
                              placeholder="اسم الطالب"
                              className="p-2 rounded-lg border border-slate-300"
                            />
                            <select
                              value={editStuYear}
                              onChange={(e) =>
                                setEditStuYear(Number(e.target.value) as 1 | 2 | 3 | 4)
                              }
                              className="p-2 rounded-lg border border-slate-300 bg-slate-50"
                            >
                              <option value={1}>سنة أولى</option>
                              <option value={2}>سنة ثانية</option>
                              <option value={3}>سنة ثالثة</option>
                              <option value={4}>سنة رابعة</option>
                            </select>
                            <select
                              value={editStuSem}
                              onChange={(e) => setEditStuSem(Number(e.target.value) as 1 | 2)}
                              className="p-2 rounded-lg border border-slate-300 bg-slate-50"
                            >
                              <option value={1}>فصل أول</option>
                              <option value={2}>فصل ثاني</option>
                            </select>
                            <button
                              type="button"
                              onClick={() => {
                                onUpdateStudentAccount(st.code, {
                                  nameAr: editStuName.trim() || st.nameAr,
                                  year: editStuYear,
                                  semester: editStuSem,
                                });
                                setEditingStudentCode(null);
                              }}
                              className="p-2 rounded-lg bg-[#0F294A] text-white font-bold"
                            >
                              حفظ دون تغيير الكود
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* Section 3: Bulk Student Roster Upload + Backup + Cohort Promotion */}
          {manageSubTab === "roster" && (
            <div className="space-y-5">
              {/* Bulk Roster with Duplicate / Similar Name Detection */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
                <div>
                  <h3 className="text-base font-bold text-[#0F294A] flex items-center gap-2">
                    <FileSpreadsheet className="w-5 h-5 text-emerald-700" />
                    رفع كشف الطلاب وإصدار الأكواد دفعة واحدة
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    ارفع ملف الكشف أو الصق أسماء طلاب الدفعة (سطر لكل طالب). يتحقق النظام تلقائياً من الأسماء المكررة أو المتشابهة قبل الحفظ.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <select
                    value={rosterYear}
                    onChange={(e) => setRosterYear(Number(e.target.value) as 1 | 2 | 3 | 4)}
                    className="px-3 py-2 rounded-xl border border-slate-300 text-xs bg-slate-50 font-semibold"
                  >
                    <option value={1}>سنة أولى</option>
                    <option value={2}>سنة ثانية</option>
                    <option value={3}>سنة ثالثة</option>
                    <option value={4}>سنة رابعة</option>
                  </select>
                  <select
                    value={rosterSem}
                    onChange={(e) => setRosterSem(Number(e.target.value) as 1 | 2)}
                    className="px-3 py-2 rounded-xl border border-slate-300 text-xs bg-slate-50 font-semibold"
                  >
                    <option value={1}>فصل أول</option>
                    <option value={2}>فصل ثاني</option>
                  </select>

                  <label className="cursor-pointer px-4 py-2 rounded-xl border border-slate-300 bg-slate-50 text-xs font-bold text-[#0F294A] hover:bg-slate-100 flex items-center gap-1.5">
                    <Upload className="w-3.5 h-3.5" />
                    اختيار ملف كشف
                    <input
                      type="file"
                      accept=".txt,.csv"
                      onChange={handleRosterFileUpload}
                      className="hidden"
                    />
                  </label>
                </div>

                <textarea
                  rows={6}
                  value={rosterText}
                  onChange={(e) => {
                    setRosterText(e.target.value);
                    setRosterPreviewChecked(false);
                  }}
                  placeholder={"أحمد محمد علي\nفاطمة خالد الصنعاني\nيوسف عبد الرحمن"}
                  className="w-full p-4 rounded-xl border border-slate-300 text-xs bg-slate-50 focus:outline-none focus:border-[#0F294A]"
                />

                {/* Duplicate / Similar Name Warning Card */}
                {rosterAnalysis.parsed.length > 0 && rosterAnalysis.conflictCount > 0 && (
                  <div className="p-4 rounded-xl border border-amber-300 bg-amber-50 space-y-2 text-xs">
                    <div className="font-bold text-amber-950 flex items-center gap-1.5">
                      <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
                      تنبيه: يوجد {rosterAnalysis.conflictCount} اسم مكرر أو مشابه لطلاب مسجلين!
                    </div>
                    <ul className="space-y-1 text-amber-900">
                      {rosterAnalysis.parsed
                        .filter((r) => Boolean(r.existingMatch) || r.duplicateInRoster)
                        .map((r) => (
                          <li key={r.idx}>
                            • <strong>{r.nameAr}</strong>:{" "}
                            {r.existingMatch
                              ? `يشابه الطالب المسجل «${r.existingMatch.nameAr}» (${r.existingMatch.code})`
                              : "مكرر داخل نفس الكشف"}
                          </li>
                        ))}
                    </ul>
                  </div>
                )}

                {rosterStatus && (
                  <div className="p-3.5 rounded-xl border border-emerald-200 bg-emerald-50 text-xs text-emerald-900 font-bold">
                    {rosterStatus}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={!rosterText.trim()}
                    onClick={() => setRosterPreviewChecked(true)}
                    className="min-h-[46px] px-5 py-2.5 rounded-xl border border-slate-300 bg-slate-50 text-xs font-bold text-[#0F294A] hover:bg-slate-100 disabled:opacity-40"
                  >
                    معاينة وفحص الأسماء ({rosterAnalysis.parsed.length})
                  </button>
                  <button
                    type="button"
                    disabled={
                      !rosterText.trim() ||
                      (rosterAnalysis.conflictCount > 0 && !rosterPreviewChecked)
                    }
                    onClick={() => {
                      handleBulkUploadRoster();
                      setRosterPreviewChecked(false);
                    }}
                    className="min-h-[46px] px-6 py-2.5 rounded-xl bg-emerald-700 text-white text-xs font-bold hover:bg-emerald-800 disabled:opacity-40 flex items-center gap-2"
                  >
                    <Upload className="w-4 h-4" />
                    {rosterAnalysis.conflictCount > 0 && !rosterPreviewChecked
                      ? "راجع التنبيه أولاً ثم احفظ"
                      : "اعتماد الاستيراد وتوليد الأكواد"}
                  </button>
                </div>
              </div>

              {/* Monthly Excel Backup Card */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-base font-bold text-[#0F294A] flex items-center gap-2">
                      <Download className="w-5 h-5 text-emerald-700" />
                      النسخة الاحتياطية لبيانات القسم
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      ملف متكامل يضم الطلاب والأكواد والمواد والدكاترة والدرجات بتاريخ النسخة.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const { exportedAt } = exportFullExcelBackup(state);
                      onRecordBackupDownloaded?.(exportedAt);
                      onNotify("تم تنزيل النسخة الاحتياطية الشاملة بنجاح.");
                    }}
                    className="min-h-[42px] px-5 py-2 rounded-xl bg-[#0F294A] text-white text-xs font-bold hover:bg-blue-950 flex items-center gap-2"
                  >
                    <FileSpreadsheet className="w-4 h-4" />
                    نسخة احتياطية شاملة
                  </button>
                </div>

                {backupStatus.needsMonthlyReminder ? (
                  <div className="p-3 rounded-xl border border-amber-200 bg-amber-50 text-xs font-bold text-amber-950">
                    تذكير شهري: {backupStatus.daysAgo === null ? "لم يتم أخذ نسخة احتياطية هذا الشهر بعد." : `مر ${backupStatus.daysAgo} يوماً على آخر نسخة احتياطية — يُنصح بحفظ نسخة اليوم.`}
                  </div>
                ) : (
                  <div className="text-xs text-emerald-700 font-semibold">
                    آخر نسخة احتياطية محفوظة بتاريخ{" "}
                    <span className="font-mono-num">{state.lastBackupAt?.slice(0, 10)}</span>.
                  </div>
                )}
              </div>

              {/* Cohort Year Promotion with Preview & Isolated Old-Year Archive */}
              {onPromoteCohort && (
                <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
                  <div>
                    <h3 className="text-base font-bold text-[#0F294A] flex items-center gap-2">
                      <ArrowUpRight className="w-5 h-5 text-emerald-700" />
                      نقل دفعة كاملة لسنة جديدة
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      يرقّي طلاب الدفعة للسنة التالية مع حفظ درجات السنة السابقة في الأرشيف منفصلة دون خلط.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={promoteYear}
                      onChange={(e) => {
                        setPromoteYear(Number(e.target.value) as 1 | 2 | 3);
                        setShowPromotePreview(false);
                      }}
                      className="px-3 py-2 rounded-xl border border-slate-300 bg-slate-50 text-xs font-bold"
                    >
                      <option value={1}>نقل طلاب السنة الأولى ← الثانية</option>
                      <option value={2}>نقل طلاب السنة الثانية ← الثالثة</option>
                      <option value={3}>نقل طلاب السنة الثالثة ← الرابعة</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => setShowPromotePreview((v) => !v)}
                      className="min-h-[40px] px-4 py-2 rounded-xl border border-[#0F294A] text-xs font-bold text-[#0F294A] hover:bg-slate-50"
                    >
                      معاينة قبل التنفيذ
                    </button>
                  </div>

                  {showPromotePreview && (() => {
                    const cohortCount = state.accounts.filter(
                      (a) => a.role === "student" && a.year === promoteYear && a.isActive !== false
                    ).length;
                    const oldRecordsCount = state.completions.filter((c) => {
                      if (c.archivedCohort) return false;
                      const acc = state.accounts.find((a) => a.code === c.studentCode);
                      return acc?.year === promoteYear;
                    }).length;

                    return (
                      <div className="p-4 rounded-xl border border-blue-200 bg-blue-50/70 space-y-3 text-xs">
                        <div className="font-bold text-[#0F294A]">
                          معاينة الترحيل: سيتم نقل <strong>{cohortCount}</strong> طالب من{" "}
                          {YEAR_LABELS[promoteYear]} إلى{" "}
                          {YEAR_LABELS[(promoteYear + 1) as 2 | 3 | 4]}، وأرشفة{" "}
                          <strong>{oldRecordsCount}</strong> سجل درجات قديم بشكل منفصل.
                        </div>
                        <button
                          type="button"
                          disabled={cohortCount === 0}
                          onClick={() => {
                            onPromoteCohort(promoteYear);
                            setShowPromotePreview(false);
                          }}
                          className="px-5 py-2 rounded-xl bg-emerald-700 text-white font-bold disabled:opacity-40"
                        >
                          تأكيد نقل الدفعة الآن
                        </button>
                      </div>
                    );
                  })()}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ================= TAB: ARCHIVE (الأرشيف — قراءة سرية للأدمن) ================= */}
      {tab === "archive" && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-xl font-bold text-[#0F294A] flex items-center gap-2">
                <Archive className="w-5 h-5 text-emerald-700" />
                {isAdmin ? "الأرشيف (قراءة سرية فقط)" : "الأرشيف الشهري"}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                شجرة مجلدات شهرية لحفظ ملفات المواد والوحدات المعتمدة وتقارير الإنجاز.
              </p>
            </div>
            {isAdmin && (
              <span className="px-3 py-1 rounded-lg bg-slate-100 border border-slate-200 text-slate-700 text-xs font-bold">
                قراءة سرية فقط
              </span>
            )}
          </div>

          <ArchiveTreeView
            entries={state.archiveEntries}
            manualFolders={state.manualFolders || []}
            user={user}
            lockedSemesters={state.lockedSemesters || []}
            readOnly={isAdmin}
          />
        </div>
      )}

      {/* ================= TAB: MY ACCOUNT (حسابي) ================= */}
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
                  بيانات حسابك وإعدادات الخط والصوت
                </p>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
              <div className="text-base font-bold text-slate-900">{user.nameAr}</div>
              <div className="text-slate-600 font-semibold">
                الدور:{" "}
                <strong className="text-[#0F294A]">
                  {isHead ? "رئيس القسم" : isAdmin ? "مشرف (قراءة سرية فقط)" : "أستاذ المادة"}
                </strong>
              </div>
              {!isAdmin && (
                <div className="text-slate-600 pt-1">
                  المواد المسندة لتدريسها:{" "}
                  <strong>
                    {myTeachingSubjects.map((s) => s.nameAr).join("، ") || "لا توجد مواد مسندة"}
                  </strong>
                </div>
              )}
            </div>

            {isAdmin && onToggleAppFreeze && (
              <div className="p-4 rounded-xl border border-rose-200 bg-rose-50 space-y-3">
                <div className="text-xs font-bold text-rose-950 flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-rose-600" />
                  صلاحية المشرف العام (تجميد التطبيق كلياً)
                </div>
                <p className="text-[11px] text-rose-800 leading-relaxed">
                  هذه الصلاحية خاصة بأدمن القسم (أ. نبيل الزريقي) لتعطيل استخدام التطبيق كلياً عند الحاجة.
                </p>
                <button
                  type="button"
                  onClick={onToggleAppFreeze}
                  className={`w-full min-h-[44px] px-4 py-2.5 rounded-xl text-xs font-bold text-white transition-colors flex items-center justify-center gap-2 ${
                    state.isAppFrozen ? "bg-emerald-600 hover:bg-emerald-700" : "bg-rose-600 hover:bg-rose-700"
                  }`}
                >
                  {state.isAppFrozen ? "إلغاء تجميد التطبيق كلياً وإعادة تفعيله" : "تجميد التطبيق كلياً على كافة المستخدمين"}
                </button>
              </div>
            )}

            {/* Font Size & Voice Speed Controls */}
            {(onUpdateFontScale || onUpdateSpeechSpeed) && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
                {onUpdateFontScale && (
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
                )}

                {onUpdateSpeechSpeed && (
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
                )}
              </div>
            )}

            <div className="p-4 rounded-xl border border-slate-200 bg-white flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-700">حالة الاتصال بالمزامنة:</span>
              <span
                className={`flex items-center gap-1.5 font-bold ${
                  isOnline ? "text-emerald-700" : "text-amber-700"
                }`}
              >
                {isOnline ? <Wifi className="w-4 h-4" /> : <WifiOff className="w-4 h-4" />}
                {isOnline ? "متصل" : "غير متصل (محفوظ في جهازك)"}
              </span>
            </div>

            {isHead && onChangeTab && (
              <button
                type="button"
                onClick={() => onChangeTab("archive")}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-300 bg-slate-50 text-xs font-bold text-[#0F294A] hover:bg-slate-100 flex items-center justify-center gap-2"
              >
                <Archive className="w-4 h-4" />
                استعراض الأرشيف الشهري للقسم
              </button>
            )}

            {/* Install App Card */}
            <PWAInstallButton variant="card" />

            {/* Help / Support Card */}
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
                <div className="p-4 rounded-xl border border-amber-200 bg-amber-50 text-xs font-bold text-amber-950 text-center">
                  الطالب يراجع دكتور المادة، والدكتور يراجع رئيس القسم.
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={onLogout}
              className="w-full min-h-[48px] rounded-xl bg-rose-600 text-white text-xs font-bold hover:bg-rose-700 transition-colors flex items-center justify-center gap-2"
            >
              <LogOut className="w-4 h-4" />
              تسجيل الخروج / تبديل الكود
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
