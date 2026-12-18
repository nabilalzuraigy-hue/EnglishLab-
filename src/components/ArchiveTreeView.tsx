import React, { useMemo, useState } from "react";
import {
  Archive,
  ChevronDown,
  ChevronLeft,
  Download,
  FileCode2,
  FileText,
  Folder,
  FolderOpen,
  FolderPlus,
  History,
  Lock,
  Pencil,
  RotateCcw,
  Search,
  Trash2,
  Upload,
} from "lucide-react";
import {
  MONTH_OPTIONS,
  SEMESTER_LABELS,
  YEAR_LABELS,
  getCurrentMonthMeta,
} from "../data/seedData";
import {
  ArchiveEntry,
  ManualArchiveFolder,
  UserAccount,
} from "../types/englishlab";
import { exportJsonDownload } from "../services/storageService";
import { buildFirestoreArchivePath } from "../services/firebaseService";

interface ArchiveTreeViewProps {
  user: UserAccount;
  entries: ArchiveEntry[];
  manualFolders: ManualArchiveFolder[];
  lockedSemesters: string[];
  readOnly?: boolean;
  onCreateManualFolder?: (folder: ManualArchiveFolder) => void;
  onRenameEntry?: (entryId: string, newName: string) => void;
  onMoveEntry?: (entryId: string, targetMonthKey: string, targetMonthLabel: string) => void;
  onDeleteEntry?: (entryId: string) => void;
  onRestoreVersion?: (entry: ArchiveEntry) => void;
  onToggleLockSemester?: (semesterKey: string) => void;
  onImportBackup?: (jsonText: string) => void;
  onExportFullBackup?: () => void;
}

const ITEM_TYPE_LABELS: Record<ArchiveEntry["itemType"], string> = {
  raw_source: "ملف الدكتور الأصلي",
  lesson_version: "درس تفاعلي محوّل",
  story_pack: "قصة تفاعلية",
  student_report: "تقرير إنجاز طالب",
  collective_errors: "بنك أخطاء جماعي",
};

export const ArchiveTreeView: React.FC<ArchiveTreeViewProps> = ({
  user,
  entries,
  manualFolders,
  lockedSemesters,
  readOnly = false,
  onCreateManualFolder,
  onRenameEntry,
  onMoveEntry,
  onDeleteEntry,
  onRestoreVersion,
  onToggleLockSemester,
  onImportBackup,
  onExportFullBackup,
}) => {
  const [searchQuery, setSearchQuery] = useState("");
  const [filterYear, setFilterYear] = useState<string>("all");
  const [filterSemester, setFilterSemester] = useState<string>("all");
  const [filterMonth, setFilterMonth] = useState<string>("all");
  const [expandedKeys, setExpandedKeys] = useState<Record<string, boolean>>({
    "2026-2027": true,
    "2026-2027|1": true,
    "2026-2027|1|1": true,
  });
  const [selectedEntry, setSelectedEntry] = useState<ArchiveEntry | null>(null);
  const [newFolderName, setNewFolderName] = useState("");
  const [newFolderSubject, setNewFolderSubject] = useState("Grammar");
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState("");
  const [movingId, setMovingId] = useState<string | null>(null);

  const isAdmin = user.role === "admin";
  const isDoctor = user.role === "doctor";

  // Scope visibility strictly by role
  const scopedEntries = useMemo(() => {
    return entries.filter((e) => {
      if (isAdmin) return true;
      if (isDoctor) {
        const yearOk = user.assignedYears ? user.assignedYears.includes(e.year) : e.year === user.year;
        const subOk = user.assignedSubjectIds
          ? user.assignedSubjectIds.includes(e.subjectId)
          : true;
        return yearOk && subOk;
      }
      // Student sees ONLY personal archive entries
      return e.studentCode === user.code || e.authorCode === user.code;
    });
  }, [entries, isAdmin, isDoctor, user]);

  const filteredEntries = useMemo(() => {
    return scopedEntries.filter((e) => {
      if (filterYear !== "all" && String(e.year) !== filterYear) return false;
      if (filterSemester !== "all" && String(e.semester) !== filterSemester) return false;
      if (filterMonth !== "all" && e.monthKey !== filterMonth) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const hay = `${e.academicYear} ${e.subjectNameAr} ${e.unitOrReportName} ${
          e.studentNameAr || ""
        } ${e.monthLabelAr} ${e.payloadSummaryAr}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [scopedEntries, filterYear, filterSemester, filterMonth, searchQuery]);

  // Build hierarchical tree: AcademicYear -> Year -> Semester -> Month -> Subject -> Entries
  const tree = useMemo(() => {
    const root: Record<
      string,
      Record<
        number,
        Record<
          number,
          Record<
            string,
            {
              monthLabelAr: string;
              subjects: Record<string, ArchiveEntry[]>;
            }
          >
        >
      >
    > = {};

    for (const entry of filteredEntries) {
      if (!root[entry.academicYear]) root[entry.academicYear] = {};
      if (!root[entry.academicYear][entry.year]) root[entry.academicYear][entry.year] = {};
      if (!root[entry.academicYear][entry.year][entry.semester]) {
        root[entry.academicYear][entry.year][entry.semester] = {};
      }
      if (!root[entry.academicYear][entry.year][entry.semester][entry.monthKey]) {
        root[entry.academicYear][entry.year][entry.semester][entry.monthKey] = {
          monthLabelAr: entry.monthLabelAr,
          subjects: {},
        };
      }
      const subjGroup =
        root[entry.academicYear][entry.year][entry.semester][entry.monthKey].subjects;
      if (!subjGroup[entry.subjectNameAr]) subjGroup[entry.subjectNameAr] = [];
      subjGroup[entry.subjectNameAr].push(entry);
    }

    // Merge manual folders for admin
    if (isAdmin) {
      for (const mf of manualFolders) {
        if (filterYear !== "all" && String(mf.year) !== filterYear) continue;
        if (filterSemester !== "all" && String(mf.semester) !== filterSemester) continue;
        if (filterMonth !== "all" && mf.monthKey !== filterMonth) continue;
        if (!root[mf.academicYear]) root[mf.academicYear] = {};
        if (!root[mf.academicYear][mf.year]) root[mf.academicYear][mf.year] = {};
        if (!root[mf.academicYear][mf.year][mf.semester]) {
          root[mf.academicYear][mf.year][mf.semester] = {};
        }
        if (!root[mf.academicYear][mf.year][mf.semester][mf.monthKey]) {
          root[mf.academicYear][mf.year][mf.semester][mf.monthKey] = {
            monthLabelAr: mf.monthLabelAr,
            subjects: {},
          };
        }
        const label = `${mf.subjectNameAr} / ${mf.folderName}`;
        if (!root[mf.academicYear][mf.year][mf.semester][mf.monthKey].subjects[label]) {
          root[mf.academicYear][mf.year][mf.semester][mf.monthKey].subjects[label] = [];
        }
      }
    }

    return root;
  }, [filteredEntries, manualFolders, isAdmin, filterYear, filterSemester, filterMonth]);

  const toggleKey = (key: string) => {
    setExpandedKeys((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const currentMonth = getCurrentMonthMeta();

  const handleAddFolder = () => {
    if (!newFolderName.trim() || !onCreateManualFolder) return;
    onCreateManualFolder({
      id: `mf-${Date.now().toString(36)}`,
      academicYear: currentMonth.academicYear,
      year: (filterYear === "all" ? 1 : Number(filterYear)) as 1 | 2 | 3 | 4,
      semester: (filterSemester === "all" ? 1 : Number(filterSemester)) as 1 | 2,
      monthKey: filterMonth === "all" ? currentMonth.key : filterMonth,
      monthLabelAr:
        MONTH_OPTIONS.find((m) => m.key === (filterMonth === "all" ? currentMonth.key : filterMonth))
          ?.labelAr || currentMonth.labelAr,
      subjectNameAr: newFolderSubject,
      folderName: newFolderName.trim(),
      createdAt: new Date().toISOString(),
      createdBy: user.code,
    });
    setNewFolderName("");
  };

  const handleBackupUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !onImportBackup) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        onImportBackup(reader.result);
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  return (
    <div className="space-y-5">
      {/* Top Info & Filter Bar */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-lg font-bold text-[#0F294A] flex items-center gap-2">
              <Archive className="w-5 h-5 text-emerald-700" />
              {isAdmin
                ? "شجرة الأرشيف الأكاديمي الشامل"
                : isDoctor
                ? "أرشيف موادي وسنواتي الدراسية"
                : "أرشيفي الشخصي الشهري"}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              يُحفظ دون إنترنت أولاً في الجوال ثم يتزامن تلقائياً · المسار: العام الدراسي / السنة / الفصل / الشهر / المادة / الوحدة
            </p>
          </div>

          {!readOnly && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  exportJsonDownload(
                    `englishlab-archive-${user.code}-${new Date().toISOString().slice(0, 10)}.json`,
                    filteredEntries
                  )
                }
                className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-800 hover:bg-slate-100 flex items-center gap-1.5"
              >
                <Download className="w-4 h-4 text-[#0F294A]" /> تصدير التقرير
              </button>

              {isAdmin && onExportFullBackup && (
                <button
                  type="button"
                  onClick={onExportFullBackup}
                  className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#0F294A] text-white text-xs font-semibold hover:bg-blue-950 flex items-center gap-1.5"
                >
                  <Download className="w-4 h-4" /> نسخ احتياطي كامل
                </button>
              )}

              {isAdmin && onImportBackup && (
                <label className="min-h-[40px] px-3.5 py-2 rounded-xl border border-emerald-600 text-emerald-800 bg-emerald-50 text-xs font-semibold hover:bg-emerald-100 cursor-pointer flex items-center gap-1.5">
                  <Upload className="w-4 h-4" /> استعادة نسخة
                  <input type="file" accept=".json" onChange={handleBackupUpload} className="hidden" />
                </label>
              )}
            </div>
          )}
        </div>

        {/* Search & Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          <div className="lg:col-span-2 relative">
            <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="بحث بالمادة، الوحدة، الطالب، أو الشهر..."
              className="w-full pr-9 pl-3 py-2 rounded-xl border border-slate-200 text-xs bg-slate-50 focus:bg-white focus:outline-none focus:border-[#0F294A]"
            />
          </div>

          <select
            value={filterYear}
            onChange={(e) => setFilterYear(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-slate-50"
          >
            <option value="all">كل السنوات (1-4)</option>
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
        </div>

        {/* Admin Manual Folder Creation */}
        {!readOnly && isAdmin && onCreateManualFolder && (
          <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-slate-700 flex items-center gap-1">
              <FolderPlus className="w-4 h-4 text-[#0F294A]" /> إنشاء مجلد يدوي:
            </span>
            <input
              type="text"
              value={newFolderSubject}
              onChange={(e) => setNewFolderSubject(e.target.value)}
              placeholder="المادة"
              className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs w-32"
            />
            <input
              type="text"
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              placeholder="اسم المجلد الجديد (مثال: اختبارات منتصف الفصل)"
              className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs flex-1 min-w-[200px]"
            />
            <button
              type="button"
              onClick={handleAddFolder}
              className="px-4 py-1.5 rounded-lg bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800"
            >
              إضافة للمجلد الشهري
            </button>
          </div>
        )}
      </div>

      {/* Tree & Inspector Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Folder Tree */}
        <div className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-4 space-y-2">
          {Object.keys(tree).length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500">
              لا توجد عناصر مؤرشفة مطابقة للتصفية الحالية.
            </div>
          ) : (
            Object.entries(tree).map(([academicYear, yearsObj]) => {
              const ayOpen = Boolean(expandedKeys[academicYear]);
              return (
                <div key={academicYear} className="space-y-1">
                  <button
                    type="button"
                    onClick={() => toggleKey(academicYear)}
                    className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl hover:bg-slate-50 text-right font-bold text-sm text-[#0F294A]"
                  >
                    {ayOpen ? (
                      <ChevronDown className="w-4 h-4 text-slate-400" />
                    ) : (
                      <ChevronLeft className="w-4 h-4 text-slate-400" />
                    )}
                    {ayOpen ? (
                      <FolderOpen className="w-4 h-4 text-amber-500" />
                    ) : (
                      <Folder className="w-4 h-4 text-amber-500" />
                    )}
                    <span>العام الدراسي {academicYear}</span>
                  </button>

                  {ayOpen && (
                    <div className="pr-5 space-y-1 border-r border-slate-200 mr-3">
                      {Object.entries(yearsObj).map(([yearStr, semObj]) => {
                        const yearNum = Number(yearStr) as 1 | 2 | 3 | 4;
                        const yKey = `${academicYear}|${yearNum}`;
                        const yOpen = expandedKeys[yKey] ?? true;
                        return (
                          <div key={yKey} className="space-y-1">
                            <button
                              type="button"
                              onClick={() => toggleKey(yKey)}
                              className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-slate-50 text-right font-semibold text-sm text-slate-800"
                            >
                              {yOpen ? (
                                <ChevronDown className="w-4 h-4 text-slate-400" />
                              ) : (
                                <ChevronLeft className="w-4 h-4 text-slate-400" />
                              )}
                              <Folder className="w-4 h-4 text-[#0F294A]" />
                              <span>{YEAR_LABELS[yearNum]}</span>
                            </button>

                            {yOpen && (
                              <div className="pr-5 space-y-1 border-r border-slate-200 mr-3">
                                {Object.entries(semObj).map(([semStr, monthsObj]) => {
                                  const semNum = Number(semStr) as 1 | 2;
                                  const sKey = `${yKey}|${semNum}`;
                                  const sOpen = expandedKeys[sKey] ?? true;
                                  const semLockId = `${academicYear}-Y${yearNum}-S${semNum}`;
                                  const isSemLocked = lockedSemesters.includes(semLockId);

                                  return (
                                    <div key={sKey} className="space-y-1">
                                      <div className="flex items-center justify-between gap-2">
                                        <button
                                          type="button"
                                          onClick={() => toggleKey(sKey)}
                                          className="flex-1 flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-slate-50 text-right font-semibold text-xs text-slate-700"
                                        >
                                          {sOpen ? (
                                            <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                                          ) : (
                                            <ChevronLeft className="w-3.5 h-3.5 text-slate-400" />
                                          )}
                                          <Folder className="w-4 h-4 text-emerald-700" />
                                          <span>{SEMESTER_LABELS[semNum]}</span>
                                          {isSemLocked && (
                                            <span className="text-[11px] text-amber-700 flex items-center gap-1">
                                              <Lock className="w-3 h-3" /> مقفل للقراءة فقط
                                            </span>
                                          )}
                                        </button>
                                        {!readOnly && isAdmin && onToggleLockSemester && (
                                          <button
                                            type="button"
                                            onClick={() => onToggleLockSemester(semLockId)}
                                            className="px-2 py-1 rounded text-[11px] border border-slate-200 hover:bg-slate-100 text-slate-600"
                                          >
                                            {isSemLocked ? "فتح الفصل" : "قفل نهاية الفصل"}
                                          </button>
                                        )}
                                      </div>

                                      {sOpen && (
                                        <div className="pr-5 space-y-1 border-r border-slate-200 mr-3">
                                          {Object.entries(monthsObj)
                                            .sort(([a], [b]) => a.localeCompare(b))
                                            .map(([mKey, mData]) => {
                                              const fullMKey = `${sKey}|${mKey}`;
                                              const mOpen = expandedKeys[fullMKey] ?? true;
                                              return (
                                                <div key={fullMKey} className="space-y-1">
                                                  <button
                                                    type="button"
                                                    onClick={() => toggleKey(fullMKey)}
                                                    className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-slate-50 text-right text-xs font-bold text-[#0F294A]"
                                                  >
                                                    {mOpen ? (
                                                      <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                                                    ) : (
                                                      <ChevronLeft className="w-3.5 h-3.5 text-slate-400" />
                                                    )}
                                                    <FolderOpen className="w-4 h-4 text-amber-600" />
                                                    <span>{mData.monthLabelAr}</span>
                                                  </button>

                                                  {mOpen && (
                                                    <div className="pr-5 space-y-1.5 border-r border-slate-200 mr-3">
                                                      {Object.entries(mData.subjects).map(
                                                        ([subjName, items]) => (
                                                          <div key={subjName} className="space-y-1">
                                                            <div className="flex items-center gap-1.5 px-2 py-1 text-xs font-semibold text-slate-600">
                                                              <Folder className="w-3.5 h-3.5 text-slate-400" />
                                                              <span>{subjName}</span>
                                                              <span className="text-[11px] text-slate-400 tabular-nums">
                                                                ({items.length})
                                                              </span>
                                                            </div>
                                                            <div className="pr-4 space-y-1">
                                                              {items.map((item) => (
                                                                <button
                                                                  key={item.id}
                                                                  type="button"
                                                                  onClick={() => setSelectedEntry(item)}
                                                                  className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-right text-xs transition-colors ${
                                                                    selectedEntry?.id === item.id
                                                                      ? "bg-blue-50 border-[#0F294A] text-[#0F294A]"
                                                                      : "bg-slate-50/70 border-slate-200/80 text-slate-700 hover:bg-white"
                                                                  }`}
                                                                >
                                                                  <div className="flex items-center gap-2 min-w-0">
                                                                    {item.itemType === "raw_source" ? (
                                                                      <FileText className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                                                                    ) : item.itemType === "lesson_version" ? (
                                                                      <FileCode2 className="w-3.5 h-3.5 text-[#0F294A] shrink-0" />
                                                                    ) : (
                                                                      <History className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                                                                    )}
                                                                    <span className="truncate font-medium">
                                                                      {item.unitOrReportName}
                                                                    </span>
                                                                  </div>
                                                                  <div className="flex items-center gap-2 shrink-0 text-[11px] text-slate-500 tabular-nums">
                                                                    <span>v{item.version}</span>
                                                                    <span>·</span>
                                                                    <span>
                                                                      {item.synced ? "متزامن" : "محلي"}
                                                                    </span>
                                                                  </div>
                                                                </button>
                                                              ))}
                                                            </div>
                                                          </div>
                                                        )
                                                      )}
                                                    </div>
                                                  )}
                                                </div>
                                              );
                                            })}
                                        </div>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* File / Version Inspector */}
        <div className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
          {selectedEntry ? (
            <>
              <div className="space-y-1">
                <div className="text-xs text-slate-500 flex flex-wrap items-center gap-1.5">
                  <span>{selectedEntry.academicYear}</span>
                  <span>/</span>
                  <span>{YEAR_LABELS[selectedEntry.year]}</span>
                  <span>/</span>
                  <span>{SEMESTER_LABELS[selectedEntry.semester]}</span>
                  <span>/</span>
                  <span>{selectedEntry.monthLabelAr}</span>
                  <span>/</span>
                  <span>{selectedEntry.subjectNameAr}</span>
                </div>
                <h4 className="text-base font-bold text-[#0F294A]">
                  {selectedEntry.unitOrReportName}
                </h4>
                <div className="text-xs text-slate-500 flex items-center gap-2">
                  <span>{ITEM_TYPE_LABELS[selectedEntry.itemType]}</span>
                  <span>·</span>
                  <span>النسخة {selectedEntry.version}</span>
                  <span>·</span>
                  <span>بواسطة: {selectedEntry.authorNameAr}</span>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 leading-relaxed">
                {selectedEntry.payloadSummaryAr}
              </div>

              {selectedEntry.metrics && (
                <div className="space-y-2.5">
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="p-3 rounded-xl border border-slate-200 text-center">
                      <div className="text-[11px] text-slate-500">النتيجة الكلية</div>
                      <div className="font-mono-num text-lg font-bold text-[#0F294A]">
                        {selectedEntry.metrics.overallScore}%
                      </div>
                    </div>
                    <div className="p-3 rounded-xl border border-slate-200 text-center">
                      <div className="text-[11px] text-slate-500">النطق والحوار</div>
                      <div className="font-mono-num text-lg font-bold text-emerald-700">
                        {selectedEntry.metrics.pronunciationScore}% / {selectedEntry.metrics.dialogueScore}%
                      </div>
                    </div>
                  </div>
                  {selectedEntry.metrics.lastTranscript && (
                    <div className="p-3 rounded-xl border border-slate-200 bg-slate-50 space-y-1">
                      <div className="flex items-center justify-between text-[11px] font-bold text-[#0F294A]">
                        <span>آخر تسجيل نطقي (النص والنسبة فقط — بدون ملفات صوتية)</span>
                        <span className="font-mono-num text-emerald-700">
                          {selectedEntry.metrics.pronunciationScore ?? 0}%
                        </span>
                      </div>
                      <p className="font-en text-xs text-slate-700">
                        {selectedEntry.metrics.lastTranscript}
                      </p>
                    </div>
                  )}
                </div>
              )}

              {selectedEntry.rawTextSnapshot && (
                <div className="space-y-1">
                  <div className="text-xs font-bold text-slate-700">النص الأصلي قبل التحويل:</div>
                  <p className="font-en text-xs text-slate-600 bg-slate-50 p-3 rounded-xl border border-slate-200 max-h-36 overflow-y-auto">
                    {selectedEntry.rawTextSnapshot}
                  </p>
                </div>
              )}

              {!readOnly && (
                <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() =>
                      exportJsonDownload(`${selectedEntry.id}.json`, selectedEntry)
                    }
                    className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" /> تنزيل التقرير
                  </button>

                  {isAdmin &&
                    selectedEntry.itemType === "lesson_version" &&
                    selectedEntry.lessonSnapshot &&
                    onRestoreVersion && (
                      <button
                        type="button"
                        onClick={() => onRestoreVersion(selectedEntry)}
                        className="px-3 py-2 rounded-xl bg-[#0F294A] text-white text-xs font-semibold hover:bg-blue-950 flex items-center gap-1.5"
                      >
                        <RotateCcw className="w-3.5 h-3.5" /> استرجاع هذه النسخة
                      </button>
                    )}

                  {isAdmin && onRenameEntry && (
                    <button
                      type="button"
                      onClick={() => {
                        setRenamingId(selectedEntry.id);
                        setRenameText(selectedEntry.unitOrReportName);
                      }}
                      className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-1.5"
                    >
                      <Pencil className="w-3.5 h-3.5" /> إعادة تسمية
                    </button>
                  )}

                  {isAdmin && onMoveEntry && (
                    <button
                      type="button"
                      onClick={() => setMovingId(selectedEntry.id)}
                      className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      نقل لشهر آخر
                    </button>
                  )}

                  {isAdmin && onDeleteEntry && (
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteEntry(selectedEntry.id);
                        setSelectedEntry(null);
                      }}
                      className="px-3 py-2 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700 hover:bg-rose-100 flex items-center gap-1.5"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> حذف نهائي
                    </button>
                  )}
                </div>
              )}

              {renamingId === selectedEntry.id && onRenameEntry && (
                <div className="flex gap-2 pt-2">
                  <input
                    type="text"
                    value={renameText}
                    onChange={(e) => setRenameText(e.target.value)}
                    className="flex-1 px-3 py-1.5 rounded-lg border border-slate-300 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      onRenameEntry(selectedEntry.id, renameText);
                      setSelectedEntry({ ...selectedEntry, unitOrReportName: renameText });
                      setRenamingId(null);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-emerald-700 text-white text-xs font-semibold"
                  >
                    حفظ
                  </button>
                </div>
              )}

              {movingId === selectedEntry.id && onMoveEntry && (
                <div className="flex flex-wrap gap-1.5 pt-2">
                  {MONTH_OPTIONS.map((m) => (
                    <button
                      key={m.key}
                      type="button"
                      onClick={() => {
                        onMoveEntry(selectedEntry.id, m.key, m.labelAr);
                        setSelectedEntry({
                          ...selectedEntry,
                          monthKey: m.key,
                          monthLabelAr: m.labelAr,
                        });
                        setMovingId(null);
                      }}
                      className="px-2.5 py-1 rounded-lg border border-slate-200 text-[11px] hover:bg-slate-100"
                    >
                      {m.labelAr}
                    </button>
                  ))}
                </div>
              )}
            </>
          ) : (
            <div className="py-12 text-center space-y-2 text-slate-500">
              <Archive className="w-8 h-8 mx-auto text-slate-300" />
              <div className="text-sm font-semibold">اختر أي ملف أو تقرير من الشجرة</div>
              <p className="text-xs">
                يتم حفظ الملفات الأصلية ونسخ الدروس وتقارير الإنجاز تلقائياً في مجلد شهرها.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
