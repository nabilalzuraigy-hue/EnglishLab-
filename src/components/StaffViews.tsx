import React, { useMemo, useState } from "react";
import {
  Archive,
  BarChart3,
  BookPlus,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileSpreadsheet,
  GraduationCap,
  KeyRound,
  Plus,
  Search,
  ShieldAlert,
  ShieldCheck,
  ToggleLeft,
  ToggleRight,
  Trash2,
  Upload,
  UserCheck,
  Users,
} from "lucide-react";
import { MONTH_OPTIONS, SEMESTER_LABELS, YEAR_LABELS } from "../data/seedData";
import {
  ArchiveEntry,
  CefrLevel,
  CohortStudentStats,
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
  onUpdateSubject,
  onAddStudentCode,
  onToggleCodeActive,
  onBulkAddStudents,
  onPublishStory,
  onCreateManualFolder,
  onRenameArchiveEntry,
  onMoveArchiveEntry,
  onDeleteArchiveEntry,
  onRestoreArchiveVersion,
  onToggleLockSemester,
  onImportBackup,
}) => {
  const isHead = user.code === "HEAD-001" || user.isHeadOfDept === true || user.badges.includes("رئيس القسم");
  const isAdmin = user.role === "admin";
  const isDoctor = user.role === "doctor" && !isHead;

  // Sub-tab selectors to prevent long vertical scrolling
  const [analyticsSubTab, setAnalyticsSubTab] = useState<"overview" | "errors" | "students">("overview");
  const [manageSubTab, setManageSubTab] = useState<"subjects" | "doctors" | "codes" | "roster">("subjects");

  // Filters
  const [filterYear, setFilterYear] = useState<string>(isAdmin || isHead ? "all" : String(user.year));
  const [filterSemester, setFilterSemester] = useState<string>("all");
  const [filterMonth, setFilterMonth] = useState<string>("all");
  const [filterSubject, setFilterSubject] = useState<string>("all");

  // Manage Subjects State
  const [expandedSubjectId, setExpandedSubjectId] = useState<string | null>(null);
  const [newSubEn, setNewSubEn] = useState("");
  const [newSubAr, setNewSubAr] = useState("");
  const [newSubYear, setNewSubYear] = useState<1 | 2 | 3 | 4>(1);
  const [newSubSem, setNewSubSem] = useState<1 | 2>(1);
  const [newSubDoc, setNewSubDoc] = useState("د. طارق الهمداني");

  // Manage Codes State
  const [newStuCode, setNewStuCode] = useState("");
  const [newStuName, setNewStuName] = useState("");
  const [newStuYear, setNewStuYear] = useState<1 | 2 | 3 | 4>(1);

  // Manage Roster Bulk Upload State
  const [rosterText, setRosterText] = useState("");
  const [rosterYear, setRosterYear] = useState<1 | 2 | 3 | 4>(1);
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

  // Subjects filtered by doctor assignments
  const visibleSubjects = useMemo(() => {
    if (isAdmin || isHead) return state.subjects;
    return state.subjects.filter(
      (s) => !user.assignedSubjectIds || user.assignedSubjectIds.includes(s.id)
    );
  }, [state.subjects, user, isAdmin, isHead]);

  // Cohort stats filtered
  const visibleCohort = useMemo(() => {
    return state.cohortStudents.filter((st) => {
      if (filterYear !== "all" && String(st.year) !== filterYear) return false;
      if (filterSemester !== "all" && String(st.semester) !== filterSemester) return false;
      return true;
    });
  }, [state.cohortStudents, filterYear, filterSemester]);

  // Cohort Averages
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
    const errorMap = new Map<string, { title: string; count: number }>();
    for (const e of state.errorBank) {
      const cur = errorMap.get(e.titleAr) || { title: e.titleAr, count: 0 };
      cur.count += e.occurrences;
      errorMap.set(e.titleAr, cur);
    }
    return Array.from(errorMap.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 3);
  }, [state.errorBank]);

  // Handlers for Head of Dept
  const handleCreateSubject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSubEn.trim() || !newSubAr.trim()) return;
    const sub: Subject = {
      id: `sub-${Date.now().toString(36)}`,
      nameEn: newSubEn.trim(),
      nameAr: newSubAr.trim(),
      year: newSubYear,
      semester: newSubSem,
      doctorCode: "DOC-001",
      doctorNameAr: newSubDoc,
      cefrTarget: newSubYear === 1 ? "A2" : newSubYear === 2 ? "B1" : newSubYear === 3 ? "B2" : "C1",
      descriptionAr: "مقرر تم إضافته بواسطة رئيس القسم.",
    };
    onAddSubject(sub);
    setNewSubEn("");
    setNewSubAr("");
    onNotify(`تمت إضافة مادة "${sub.nameEn}" بنجاح.`);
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
      semester: 1,
      cefr: "A1",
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
    onNotify("تم إصدار وتفعيل كود الطالب الجديد.");
  };

  const handleBulkUploadRoster = () => {
    if (!rosterText.trim()) return;
    const lines = rosterText.split("\n").map((l) => l.trim()).filter(Boolean);
    const newStudents: UserAccount[] = [];

    lines.forEach((line, idx) => {
      // Split by tab or comma or semicolon
      const parts = line.split(/[,;\t]+/).map((p) => p.trim()).filter(Boolean);
      const studentName = parts[0] || `طالب ${idx + 1}`;
      const code = parts[1] || `STU-${(state.accounts.length + idx + 1).toString().padStart(3, "0")}`;
      newStudents.push({
        code: code.toUpperCase(),
        nameAr: studentName,
        nameEn: code.toUpperCase(),
        role: "student",
        year: rosterYear,
        semester: 1,
        cefr: "A1",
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

    setRosterStatus(`تم بنجاح استيراد ${newStudents.length} طالباً وإصدار أكوادهم لدخول المنصة.`);
    setRosterText("");
  };

  return (
    <div className="space-y-6">
      {/* ================= TAB 1: ANALYTICS (المتابعة والدرجات) ================= */}
      {tab === "analytics" && (
        <div className="space-y-5">
          {/* Top Summary Card (Constant at the top) */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-bold text-[#0F294A] flex items-center gap-2">
                  <BarChart3 className="w-5 h-5 text-emerald-700" />
                  {isAdmin ? "المتابعة الشاملة (قراءة)" : "متابعة الطلاب ومعدلات الإكمال"}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  بيانات مباشرة لتقدم الطلاب في مقرراتهم ونطقهم وحواراتهم وتلخيصهم.
                </p>
              </div>

              {/* Filters */}
              <div className="flex flex-wrap items-center gap-2">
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

            {/* Sub-tab Navigation Buttons (نظرة عامة / أخطاء الدفعة / الطلاب) */}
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
                  className={`py-2 px-3 rounded-xl text-xs font-bold transition-colors text-center ${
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
                أكثر الأخطاء تكراراً في الدفعة (لتوجيه المحاضرة القادمة)
              </h3>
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
            </div>
          )}

          {/* Sub-section 3: Students Responsive Card View on Mobile + Clean Table on Desktop */}
          {analyticsSubTab === "students" && (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base font-bold text-[#0F294A]">سجل تقدم الطلاب</h3>
                {!isAdmin && (
                  <button
                    type="button"
                    onClick={() => exportJsonDownload("englishlab-cohort-report.json", visibleCohort)}
                    className="px-3.5 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    تصدير التقرير
                  </button>
                )}
              </div>

              {/* Mobile View: Card layout (Strictly inside viewport, NO horizontal scroll) */}
              <div className="block sm:hidden space-y-3">
                {visibleCohort.map((st) => (
                  <div
                    key={st.code}
                    className="p-4 rounded-xl border border-slate-200 bg-slate-50/60 space-y-2.5 text-right"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-sm font-bold text-slate-900">{st.nameAr}</div>
                        <div className="text-xs text-slate-500 font-mono-num">{st.code}</div>
                      </div>
                      <div className="px-2 py-0.5 rounded-md bg-[#0F294A] text-white text-[11px] font-en font-bold">
                        {st.cefr}
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-xs text-slate-600">
                      <span>{YEAR_LABELS[st.year]}</span>
                      <span className="font-bold text-emerald-800 font-mono-num">
                        الإكمال: {st.completionPct}%
                      </span>
                    </div>

                    <div className="grid grid-cols-4 gap-1.5 pt-2 border-t border-slate-200 text-center text-[10px]">
                      <div className="p-1 rounded bg-white border border-slate-200">
                        <div className="text-slate-400">الدرجة</div>
                        <div className="font-bold text-slate-800">{st.avgScore}%</div>
                      </div>
                      <div className="p-1 rounded bg-white border border-slate-200">
                        <div className="text-slate-400">النطق</div>
                        <div className="font-bold text-slate-800">{st.avgPronunciation}%</div>
                      </div>
                      <div className="p-1 rounded bg-white border border-slate-200">
                        <div className="text-slate-400">الحوار</div>
                        <div className="font-bold text-slate-800">{st.avgDialogue}%</div>
                      </div>
                      <div className="p-1 rounded bg-white border border-slate-200">
                        <div className="text-slate-400">التلخيص</div>
                        <div className="font-bold text-slate-800">{st.avgSummary}%</div>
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
                      <th className="py-2.5 px-2">الكود</th>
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
        </div>
      )}

      {/* ================= TAB 2: COURSE CONVERTER (For Head and Doctor) ================= */}
      {tab === "converter" && !isAdmin && (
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

      {/* ================= TAB 3: HEAD OF DEPARTMENT MANAGEMENT ONLY ================= */}
      {tab === "manage" && isHead && (
        <div className="space-y-5">
          {/* Top Navigation for Head of Department */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
            <div>
              <h2 className="text-xl font-bold text-[#0F294A] flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-emerald-700" />
                إدارة القسم (صلاحية رئيس القسم)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                إدارة المواد والدكاترة وأكواد الطلاب وكشوف الدفعات.
              </p>
            </div>

            {/* 4 Segmented Sub-tabs */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-slate-100">
              {[
                { id: "subjects" as const, label: `المواد (${state.subjects.length})` },
                { id: "doctors" as const, label: `الدكاترة (${doctorAccounts.length})` },
                { id: "codes" as const, label: `أكواد الطلاب (${studentAccounts.length})` },
                { id: "roster" as const, label: "كشف الطلاب" },
              ].map((sub) => (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => setManageSubTab(sub.id)}
                  className={`py-2 px-3 rounded-xl text-xs font-bold transition-colors text-center ${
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

          {/* Section 1: Subjects Manager (Compact collapsible cards) */}
          {manageSubTab === "subjects" && (
            <div className="space-y-4">
              {/* Add Subject Card */}
              <form
                onSubmit={handleCreateSubject}
                className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3 text-right"
              >
                <div className="text-sm font-bold text-[#0F294A]">إضافة مادة جديدة للقسم</div>
                <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5">
                  <input
                    type="text"
                    value={newSubEn}
                    onChange={(e) => setNewSubEn(e.target.value)}
                    placeholder="اسم المادة بالإنجليزي (Morphology)"
                    className="p-2.5 rounded-xl border border-slate-300 text-xs font-en"
                  />
                  <input
                    type="text"
                    value={newSubAr}
                    onChange={(e) => setNewSubAr(e.target.value)}
                    placeholder="اسم المادة بالعربي"
                    className="p-2.5 rounded-xl border border-slate-300 text-xs"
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
                  <button
                    type="submit"
                    className="p-2.5 rounded-xl bg-emerald-700 text-white text-xs font-bold hover:bg-emerald-800"
                  >
                    إضافة المادة
                  </button>
                </div>
              </form>

              {/* Compact Cards List */}
              <div className="space-y-2.5">
                {state.subjects.map((sub) => {
                  const isExpanded = expandedSubjectId === sub.id;
                  return (
                    <div
                      key={sub.id}
                      className="rounded-2xl border border-slate-200 bg-white p-4 transition-all"
                    >
                      <button
                        type="button"
                        onClick={() => setExpandedSubjectId(isExpanded ? null : sub.id)}
                        className="w-full flex items-center justify-between text-right gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <BookPlus className="w-5 h-5 text-emerald-700 shrink-0" />
                          <div className="min-w-0">
                            <div className="text-sm font-bold text-slate-900 truncate">
                              {sub.nameAr} ({sub.nameEn})
                            </div>
                            <div className="text-xs text-slate-500 mt-0.5">
                              {YEAR_LABELS[sub.year]} · {SEMESTER_LABELS[sub.semester]} · أستاذ المادة: {sub.doctorNameAr}
                            </div>
                          </div>
                        </div>
                        {isExpanded ? (
                          <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
                        ) : (
                          <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                        )}
                      </button>

                      {/* Expanded Details & Doctor Re-assignment */}
                      {isExpanded && (
                        <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-slate-700">تعيين أستاذ المادة:</span>
                            <select
                              value={sub.doctorNameAr}
                              onChange={(e) => {
                                if (onUpdateSubject) {
                                  onUpdateSubject({ ...sub, doctorNameAr: e.target.value });
                                }
                                onNotify(`تم تعيين ${e.target.value} لمادة ${sub.nameEn}`);
                              }}
                              className="px-3 py-1.5 rounded-lg border border-slate-300 bg-slate-50 font-bold"
                            >
                              {doctorAccounts.map((d) => (
                                <option key={d.code} value={d.nameAr}>
                                  {d.nameAr}
                                </option>
                              ))}
                            </select>
                          </div>

                          <button
                            type="button"
                            onClick={() => onDeleteSubject(sub.id)}
                            className="px-3 py-1.5 rounded-lg border border-rose-200 text-rose-700 font-semibold hover:bg-rose-50 flex items-center gap-1"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            حذف المادة
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Section 2: Doctors List */}
          {manageSubTab === "doctors" && (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
              <h3 className="text-base font-bold text-[#0F294A]">هيئة التدريس بالقسم والتعيينات</h3>
              <div className="space-y-3">
                {doctorAccounts.map((doc) => {
                  const assignedSubs = state.subjects.filter((s) => s.doctorNameAr === doc.nameAr);
                  return (
                    <div
                      key={doc.code}
                      className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3 text-right"
                    >
                      <div>
                        <div className="text-sm font-bold text-slate-900">{doc.nameAr}</div>
                        <div className="text-xs text-slate-500 font-en">{doc.nameEn}</div>
                        <div className="text-xs text-emerald-800 font-semibold mt-1">
                          المواد المسندة: {assignedSubs.map((s) => s.nameEn).join("، ") || "لم تُسند مواد بعد"}
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="text-xs px-2.5 py-1 rounded-lg bg-white border border-slate-200 font-mono-num text-slate-600">
                          {doc.code}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Section 3: Student Codes Manager */}
          {manageSubTab === "codes" && (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-5">
              <form onSubmit={handleIssueStudentCode} className="space-y-3 border-b border-slate-100 pb-4">
                <div className="text-sm font-bold text-[#0F294A]">إصدار كود طالب جديد</div>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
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
                  <button
                    type="submit"
                    className="p-2.5 rounded-xl bg-emerald-700 text-white text-xs font-bold hover:bg-emerald-800"
                  >
                    إصدار وتفعيل
                  </button>
                </div>
              </form>

              <div className="space-y-2">
                <div className="text-xs font-bold text-slate-700">قائمة الأكواد وحالة التفعيل:</div>
                <div className="space-y-2">
                  {studentAccounts.map((st) => (
                    <div
                      key={st.code}
                      className="p-3 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-between text-xs"
                    >
                      <div className="flex items-center gap-2.5">
                        <span className="font-mono-num font-bold text-[#0F294A]">{st.code}</span>
                        <span className="text-slate-800 font-bold">{st.nameAr}</span>
                        <span className="text-slate-400">·</span>
                        <span className="text-slate-500">{YEAR_LABELS[st.year]}</span>
                      </div>

                      <div className="flex items-center gap-2">
                        <span
                          className={`font-semibold ${
                            st.isActive !== false ? "text-emerald-700" : "text-rose-700"
                          }`}
                        >
                          {st.isActive !== false ? "مفعّل" : "موقوف"}
                        </span>
                        {onToggleCodeActive && (
                          <button
                            type="button"
                            onClick={() => onToggleCodeActive(st.code)}
                            className="p-1 text-slate-500 hover:text-slate-700"
                          >
                            {st.isActive !== false ? (
                              <ToggleRight className="w-5 h-5 text-emerald-700" />
                            ) : (
                              <ToggleLeft className="w-5 h-5 text-slate-400" />
                            )}
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Section 4: Bulk Student Roster Upload */}
          {manageSubTab === "roster" && (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
              <div>
                <h3 className="text-base font-bold text-[#0F294A] flex items-center gap-2">
                  <FileSpreadsheet className="w-5 h-5 text-emerald-700" />
                  رفع كشف الطلاب وإصدار الأكواد دفعة واحدة
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  الصق أسماء طلاب الدفعة (سطر لكل طالب) لإنشاء وتفعيل حساباتهم فوراً.
                </p>
              </div>

              <div className="flex items-center gap-3">
                <label className="text-xs font-semibold text-slate-700">السنة الدراسية للكشف:</label>
                <select
                  value={rosterYear}
                  onChange={(e) => setRosterYear(Number(e.target.value) as 1 | 2 | 3 | 4)}
                  className="px-3 py-1.5 rounded-xl border border-slate-300 text-xs bg-slate-50"
                >
                  <option value={1}>سنة أولى</option>
                  <option value={2}>سنة ثانية</option>
                  <option value={3}>سنة ثالثة</option>
                  <option value={4}>سنة رابعة</option>
                </select>
              </div>

              <textarea
                rows={6}
                value={rosterText}
                onChange={(e) => setRosterText(e.target.value)}
                placeholder={"أحمد محمد علي\nفاطمة خالد الصنعاني\nيوسف عبد الرحمن\n..."}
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

      {/* ================= TAB 4: MONTHLY ARCHIVE ================= */}
      {tab === "archive" && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-xl font-bold text-[#0F294A] flex items-center gap-2">
                <Archive className="w-5 h-5 text-emerald-700" />
                الأرشيف الشهري المنهجي
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                شجرة مجلدات شهرية تنشأ تلقائياً لحفظ ملفات المواد، والوحدات المعتمدة، وتقارير الإنجاز.
              </p>
            </div>

            {isAdmin && (
              <span className="px-3 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-xs font-bold">
                عرض سري للقراءة فقط
              </span>
            )}
          </div>

          <ArchiveTreeView
            entries={state.archiveEntries}
            manualFolders={state.manualFolders || []}
            user={user}
            lockedSemesters={state.lockedSemesters || []}
            onCreateManualFolder={isAdmin ? () => {} : onCreateManualFolder}
            onRenameEntry={isAdmin ? () => {} : onRenameArchiveEntry}
            onMoveEntry={isAdmin ? () => {} : onMoveArchiveEntry}
            onDeleteEntry={isAdmin ? () => {} : onDeleteArchiveEntry}
            onRestoreVersion={isAdmin ? () => {} : onRestoreArchiveVersion}
            onToggleLockSemester={isAdmin ? () => {} : onToggleLockSemester}
            onImportBackup={isAdmin ? () => {} : onImportBackup}
          />
        </div>
      )}

      {/* ================= TAB 5: SYSTEM SETTINGS (Admin Only) ================= */}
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
