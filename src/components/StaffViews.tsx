import React, { useMemo, useState } from "react";
import {
  Archive,
  BarChart3,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Edit3,
  Eye,
  FileSpreadsheet,
  KeyRound,
  LogOut,
  Plus,
  RotateCcw,
  ShieldCheck,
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
  LessonPackage,
  ManualArchiveFolder,
  Subject,
  UserAccount,
} from "../types/englishlab";
import { ArchiveTreeView } from "./ArchiveTreeView";
import { CourseConverterPanel } from "./CourseConverterPanel";
import { exportJsonDownload } from "../services/storageService";
import { FirebaseRuntimeStatus } from "../services/firebaseService";

export type StaffTab = "my_subject" | "converter" | "analytics" | "manage" | "archive" | "account";

const CEFR_ARABIC_NAMES: Record<CefrLevel, string> = {
  A1: "مبتدئ",
  A2: "مبتدئ متقدم",
  B1: "متوسط",
  B2: "فوق المتوسط",
  C1: "متقدم",
};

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
  onUpdateSubject?: (subject: Subject) => void;
  onAddStudentCode: (acc: UserAccount) => void;
  onToggleCodeActive?: (code: string) => void;
  onBulkAddStudents?: (students: UserAccount[]) => void;
  onPublishStory: (story: LessonPackage) => void;
  onCreateManualFolder: (folder: ManualArchiveFolder) => void;
  onRenameArchiveEntry: (entryId: string, newName: string) => void;
  onMoveArchiveEntry: (entryId: string, monthKey: string, monthLabel: string) => void;
  onDeleteArchiveEntry: (entryId: string) => void;
  onRestoreArchiveVersion: (entry: ArchiveEntry) => void;
  onToggleLockSemester: (semesterKey: string) => void;
  onImportBackup: (jsonText: string) => void;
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
  onAddSubject,
  onDeleteSubject,
  onUpdateSubject,
  onAddStudentCode,
  onToggleCodeActive,
  onBulkAddStudents,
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

  // My Subject view state
  const [expandedMySubId, setExpandedMySubId] = useState<string | null>(null);

  // Filters
  const [filterYear, setFilterYear] = useState<string>(isAdmin || isHead ? "all" : "all");
  const [filterSemester, setFilterSemester] = useState<string>("all");

  // Head of Dept: Subjects & Doctors State
  const [expandedManageSubId, setExpandedManageSubId] = useState<string | null>(null);
  const [editingSubjectId, setEditingSubjectId] = useState<string | null>(null);
  const [editSubAr, setEditSubAr] = useState("");
  const [editSubEn, setEditSubEn] = useState("");
  const [editSubYear, setEditSubYear] = useState<1 | 2 | 3 | 4>(1);
  const [editSubSem, setEditSubSem] = useState<1 | 2>(1);

  const [newSubEn, setNewSubEn] = useState("");
  const [newSubAr, setNewSubAr] = useState("");
  const [newSubYear, setNewSubYear] = useState<1 | 2 | 3 | 4>(1);
  const [newSubSem, setNewSubSem] = useState<1 | 2>(1);
  const [newSubDocCode, setNewSubDocCode] = useState("DOC-001");

  // Head of Dept: Issue Doctor Code
  const [newDocCode, setNewDocCode] = useState("");
  const [newDocName, setNewDocName] = useState("");
  const [newDocYear, setNewDocYear] = useState<1 | 2 | 3 | 4>(1);

  // Head of Dept: Issue Student Code
  const [newStuCode, setNewStuCode] = useState("");
  const [newStuName, setNewStuName] = useState("");
  const [newStuYear, setNewStuYear] = useState<1 | 2 | 3 | 4>(1);
  const [newStuSem, setNewStuSem] = useState<1 | 2>(1);

  // Head of Dept: Bulk Roster
  const [rosterText, setRosterText] = useState("");
  const [rosterYear, setRosterYear] = useState<1 | 2 | 3 | 4>(1);
  const [rosterSem, setRosterSem] = useState<1 | 2>(1);
  const [rosterStatus, setRosterStatus] = useState<string | null>(null);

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

  // Subjects visible per role
  const visibleSubjects = useMemo(() => {
    if (isAdmin || isHead) return state.subjects;
    return state.subjects.filter(
      (s) =>
        s.doctorCode === user.code ||
        s.doctorNameAr === user.nameAr ||
        (user.assignedSubjectIds && user.assignedSubjectIds.includes(s.id))
    );
  }, [state.subjects, user, isAdmin, isHead]);

  // Years & Semesters taught by regular doctor
  const doctorScopePairs = useMemo(() => {
    const pairs = new Set<string>();
    for (const s of visibleSubjects) {
      pairs.add(`${s.year}-${s.semester}`);
    }
    return pairs;
  }, [visibleSubjects]);

  // Cohort stats filtered strictly by role scope
  const visibleCohort = useMemo(() => {
    return state.cohortStudents.filter((st) => {
      if (isDoctor && doctorScopePairs.size > 0) {
        if (!doctorScopePairs.has(`${st.year}-${st.semester}`)) return false;
      }
      if (filterYear !== "all" && String(st.year) !== filterYear) return false;
      if (filterSemester !== "all" && String(st.semester) !== filterSemester) return false;
      return true;
    });
  }, [state.cohortStudents, isDoctor, doctorScopePairs, filterYear, filterSemester]);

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

  // Top 3 Collective Errors
  const top3CollectiveErrors = useMemo(() => {
    const visibleSubIds = new Set(visibleSubjects.map((s) => s.id));
    const errorMap = new Map<string, { title: string; count: number }>();
    for (const e of state.errorBank) {
      if (isDoctor) {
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
  }, [state.errorBank, state.lessons, visibleSubjects, isDoctor]);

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
    <div className="space-y-5">
      {/* ================= TAB: MY SUBJECT (مادتي — للدكتور ورئيس القسم) ================= */}
      {tab === "my_subject" && !isAdmin && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-bold text-[#0F294A] flex items-center gap-2">
                <BookOpen className="w-5 h-5 text-emerald-700" />
                مادتي
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {isHead
                  ? "المقررات والوحدات المنشورة في القسم"
                  : "المواد المسندة إليك والوحدات والملفات الخاصة بها"}
              </p>
            </div>
            {onChangeTab && (
              <button
                type="button"
                onClick={() => onChangeTab("converter")}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-emerald-700 text-white text-xs font-bold hover:bg-emerald-800 flex items-center gap-1.5"
              >
                <Upload className="w-4 h-4" />
                رفع مادتي
              </button>
            )}
          </div>

          <div className="space-y-3">
            {visibleSubjects.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-xs text-slate-500">
                لم تُسند إليك مواد بعد. تواصل مع رئيس القسم لتعيين مادتك.
              </div>
            ) : (
              visibleSubjects.map((sub) => {
                const subLessons = state.lessons.filter(
                  (l) => l.kind === "curriculum" && l.subjectId === sub.id
                );
                const subArchive = state.archiveEntries.filter(
                  (a) => a.subjectId === sub.id
                );
                const isOpen = expandedMySubId === sub.id;

                return (
                  <div
                    key={sub.id}
                    className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3"
                  >
                    <button
                      type="button"
                      onClick={() => setExpandedMySubId(isOpen ? null : sub.id)}
                      className="w-full flex items-center justify-between text-right gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-slate-900 truncate">
                          {sub.nameAr} ({sub.nameEn})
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
                      <div className="pt-3 border-t border-slate-100 space-y-3">
                        {subLessons.length > 0 ? (
                          <div className="space-y-2">
                            <div className="text-xs font-bold text-[#0F294A]">الوحدات المنشورة:</div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                              {subLessons.map((les) => (
                                <div
                                  key={les.id}
                                  className="p-3 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-between gap-2 text-xs"
                                >
                                  <div className="min-w-0">
                                    <div className="font-bold text-slate-900 truncate">{les.titleAr}</div>
                                    <div className="text-[11px] text-slate-500 font-en truncate">
                                      {les.titleEn}
                                    </div>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => onPreviewLesson(les)}
                                    className="px-3 py-1.5 rounded-lg bg-[#0F294A] text-white font-semibold shrink-0 flex items-center gap-1"
                                  >
                                    <Eye className="w-3.5 h-3.5" />
                                    معاينة
                                  </button>
                                </div>
                              ))}
                            </div>
                          </div>
                        ) : (
                          <div className="text-xs text-slate-500">
                            لا توجد وحدات منشورة لهذه المادة بعد.
                          </div>
                        )}

                        {subArchive.length > 0 && (
                          <div className="space-y-1.5 pt-2 border-t border-slate-100">
                            <div className="text-xs font-bold text-slate-700">
                              ملفات الأرشيف الشهري ({subArchive.length}):
                            </div>
                            <div className="space-y-1">
                              {subArchive.slice(0, 4).map((ar) => (
                                <div
                                  key={ar.id}
                                  className="text-xs text-slate-600 flex items-center justify-between bg-slate-50 px-3 py-2 rounded-lg"
                                >
                                  <span className="truncate font-semibold">{ar.unitOrReportName}</span>
                                  <span className="text-[11px] text-slate-400 shrink-0">
                                    {ar.monthLabelAr}
                                  </span>
                                </div>
                              ))}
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
        <CourseConverterPanel
          user={user}
          subjects={visibleSubjects}
          isOnline={isOnline}
          geminiRemaining={geminiRemaining}
          geminiCache={state.geminiCache}
          onConsumeGeminiQuota={onConsumeGeminiQuota}
          onSaveRawToArchive={onSaveRawToArchive}
          onPublishLesson={onPublishLesson}
          onPreviewLesson={onPreviewLesson}
        />
      )}

      {/* ================= TAB: ANALYTICS (متابعة طلابي / الاطلاع للأدمن) ================= */}
      {tab === "analytics" && (
        <div className="space-y-5">
          {/* Top Summary Card */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-bold text-[#0F294A] flex items-center gap-2">
                  <BarChart3 className="w-5 h-5 text-emerald-700" />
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

              {/* Filters (Admin/Head see all years; Doctor sees only his subject years) */}
              <div className="flex flex-wrap items-center gap-2">
                {(isAdmin || isHead) && (
                  <select
                    value={filterYear}
                    onChange={(e) => setFilterYear(e.target.value)}
                    className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-slate-50 font-semibold"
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
                  className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-slate-50 font-semibold"
                >
                  <option value="all">كل الفصول</option>
                  <option value="1">فصل أول</option>
                  <option value="2">فصل ثاني</option>
                </select>
              </div>
            </div>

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
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              {[
                { label: "متوسط الإكمال", val: `${cohortAverages.completion}%` },
                { label: "الدرجة الكلية", val: `${cohortAverages.score}%` },
                { label: "النطق الصوتي", val: `${cohortAverages.pron}%` },
                { label: "الحوار التفاعلي", val: `${cohortAverages.dialogue}%` },
                { label: "التلخيص الكتابي", val: `${cohortAverages.summary}%` },
              ].map((kpi) => (
                <div key={kpi.label} className="p-4 rounded-2xl border border-slate-200 bg-white">
                  <div className="text-[11px] text-slate-500 font-semibold">{kpi.label}</div>
                  <div className="font-mono-num text-2xl font-extrabold text-[#0F294A] mt-1.5">
                    {kpi.val}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Sub-section 2: Cohort Errors */}
          {analyticsSubTab === "errors" && (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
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
                      className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-1.5"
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

          {/* Sub-section 3: Students (Cards on Mobile, Clean Table on Desktop) */}
          {analyticsSubTab === "students" && (
            <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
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

              {/* Mobile View: Card layout strictly inside 390px viewport (NO horizontal scroll) */}
              <div className="block sm:hidden space-y-3">
                {visibleCohort.map((st) => (
                  <div
                    key={st.code}
                    className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2.5 text-right"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-slate-900 truncate">{st.nameAr}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {YEAR_LABELS[st.year]} · {SEMESTER_LABELS[st.semester]}
                        </div>
                      </div>
                      <span className="px-2 py-0.5 rounded-md bg-[#0F294A] text-white text-[10px] font-bold shrink-0">
                        {CEFR_ARABIC_NAMES[st.cefr]}
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-xs text-slate-600">
                      <span className="font-semibold">مستوى الإتقان: {st.masteryCount} وحدات</span>
                      <span className="font-bold text-emerald-800 font-mono-num">
                        الإكمال: {st.completionPct}%
                      </span>
                    </div>

                    <div className="grid grid-cols-4 gap-1.5 pt-2 border-t border-slate-200 text-center text-[10px]">
                      <div className="p-1.5 rounded-lg bg-white border border-slate-200">
                        <div className="text-slate-400">الدرجة</div>
                        <div className="font-bold text-slate-800 font-mono-num">{st.avgScore}%</div>
                      </div>
                      <div className="p-1.5 rounded-lg bg-white border border-slate-200">
                        <div className="text-slate-400">النطق</div>
                        <div className="font-bold text-slate-800 font-mono-num">{st.avgPronunciation}%</div>
                      </div>
                      <div className="p-1.5 rounded-lg bg-white border border-slate-200">
                        <div className="text-slate-400">الحوار</div>
                        <div className="font-bold text-slate-800 font-mono-num">{st.avgDialogue}%</div>
                      </div>
                      <div className="p-1.5 rounded-lg bg-white border border-slate-200">
                        <div className="text-slate-400">التلخيص</div>
                        <div className="font-bold text-slate-800 font-mono-num">{st.avgSummary}%</div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop View: Table */}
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
                      <th className="py-2.5 px-2">التلخيص</th>
                      <th className="py-2.5 px-2">إتقان ≥80%</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleCohort.map((st) => (
                      <tr key={st.code} className="border-b border-slate-100 hover:bg-slate-50">
                        <td className="py-2.5 px-2 font-bold text-slate-900">{st.nameAr}</td>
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
                        <td className="py-2.5 px-2 font-mono-num">{st.avgSummary}%</td>
                        <td className="py-2.5 px-2 font-mono-num">{st.masteryCount} وحدات</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ================= TAB: DEPARTMENT AFFAIRS (شؤون القسم — لرئيس القسم وحده) ================= */}
      {tab === "manage" && isHead && (
        <div className="space-y-5">
          {/* Top Navigation for Head of Department */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
            <div>
              <h2 className="text-xl font-bold text-[#0F294A] flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-emerald-700" />
                شؤون القسم
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                إدارة المواد والدكاترة وأكواد الطلاب والدكاترة ورفع كشوف الدفعات.
              </p>
            </div>

            {/* 3 Exact Segmented Sub-tabs: المواد والدكاترة / أكواد الطلاب / كشف الطلاب */}
            <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100">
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
              <div className="space-y-2.5">
                <div className="text-xs font-bold text-slate-700 px-1">
                  المواد الدراسية ({state.subjects.length}) — اضغط على أي مادة للتعديل أو تعيين الدكتور:
                </div>
                {state.subjects.map((sub) => {
                  const isExpanded = expandedManageSubId === sub.id;
                  const isEditing = editingSubjectId === sub.id;
                  return (
                    <div
                      key={sub.id}
                      className="rounded-2xl border border-slate-200 bg-white p-4 transition-all"
                    >
                      <button
                        type="button"
                        onClick={() => setExpandedManageSubId(isExpanded ? null : sub.id)}
                        className="w-full flex items-center justify-between text-right gap-3"
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-slate-900 truncate">
                            {sub.nameAr} ({sub.nameEn})
                          </div>
                          <div className="text-xs text-slate-500 mt-0.5">
                            {YEAR_LABELS[sub.year]} · {SEMESTER_LABELS[sub.semester]} · {sub.doctorNameAr}
                          </div>
                        </div>
                        {isExpanded ? (
                          <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
                        ) : (
                          <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                        )}
                      </button>

                      {isExpanded && (
                        <div className="mt-4 pt-3 border-t border-slate-100 space-y-3 text-xs">
                          {/* Doctor Re-assignment */}
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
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
                                className="px-3 py-1.5 rounded-lg border border-slate-300 bg-slate-50 font-bold"
                              >
                                {doctorAccounts.map((d) => (
                                  <option key={d.code} value={d.code}>
                                    {d.nameAr}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div className="flex items-center gap-2">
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
                                {isEditing ? "إلغاء" : "تعديل"}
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

                <div className="space-y-2.5">
                  {doctorAccounts.map((doc) => {
                    const assignedSubs = state.subjects.filter(
                      (s) => s.doctorCode === doc.code || s.doctorNameAr === doc.nameAr
                    );
                    const isActive = doc.isActive !== false;
                    return (
                      <div
                        key={doc.code}
                        className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3 text-right"
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-slate-900">{doc.nameAr}</div>
                          <div className="text-xs text-emerald-800 font-semibold mt-0.5">
                            المواد: {assignedSubs.map((s) => s.nameAr).join("، ") || "بانتظار التعيين"}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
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
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* Section 2: Student Codes Manager */}
          {manageSubTab === "codes" && (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-5">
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
                    return (
                      <div
                        key={st.code}
                        className="p-3 rounded-xl border border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2 text-xs"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono-num font-bold text-[#0F294A]">{st.code}</span>
                          <span className="text-slate-800 font-bold">{st.nameAr}</span>
                          <span className="text-slate-400">·</span>
                          <span className="text-slate-500">
                            {YEAR_LABELS[st.year]} - {SEMESTER_LABELS[st.semester]}
                          </span>
                        </div>

                        <div className="flex items-center gap-2">
                          <span
                            className={`font-semibold ${
                              isActive ? "text-emerald-700" : "text-rose-700"
                            }`}
                          >
                            {isActive ? "مفعّل" : "موقوف"}
                          </span>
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
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* Section 3: Bulk Student Roster Upload */}
          {manageSubTab === "roster" && (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
              <div>
                <h3 className="text-base font-bold text-[#0F294A] flex items-center gap-2">
                  <FileSpreadsheet className="w-5 h-5 text-emerald-700" />
                  رفع كشف الطلاب وإصدار الأكواد دفعة واحدة
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  ارفع ملف الكشف أو الصق أسماء طلاب الدفعة (سطر لكل طالب) لإنشاء وتفعيل أكوادهم فوراً.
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
                onChange={(e) => setRosterText(e.target.value)}
                placeholder={"أحمد محمد علي\nفاطمة خالد الصنعاني\nيوسف عبد الرحمن"}
                className="w-full p-4 rounded-xl border border-slate-300 text-xs bg-slate-50 focus:outline-none focus:border-[#0F294A]"
              />

              {rosterStatus && (
                <div className="p-3.5 rounded-xl border border-emerald-200 bg-emerald-50 text-xs text-emerald-900 font-bold">
                  {rosterStatus}
                </div>
              )}

              <button
                type="button"
                disabled={!rosterText.trim()}
                onClick={handleBulkUploadRoster}
                className="min-h-[46px] px-6 py-2.5 rounded-xl bg-emerald-700 text-white text-xs font-bold hover:bg-emerald-800 disabled:opacity-40 flex items-center gap-2"
              >
                <Upload className="w-4 h-4" />
                استيراد الكشف وتوليد الأكواد تلقائياً
              </button>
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
                  بيانات حسابك الشخصي في منصة EnglishLab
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
                  المواد المسندة:{" "}
                  <strong>
                    {visibleSubjects.map((s) => s.nameAr).join("، ") || "لا توجد مواد مسندة"}
                  </strong>
                </div>
              )}
            </div>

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
