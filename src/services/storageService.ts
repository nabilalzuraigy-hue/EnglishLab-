import {
  createInitialState,
  getCurrentMonthMeta,
  INITIAL_COHORT,
  INITIAL_LESSONS,
  INITIAL_SUBJECTS,
} from "../data/seedData";
import {
  ArchiveEntry,
  CohortStudentSummary,
  EnglishLabState,
  ErrorBankItem,
  LessonCompletionRecord,
  LessonPackage,
  Subject,
  UserAccount,
} from "../types/englishlab";

const STORAGE_KEY = "englishlab_state_v1";

const SEED_SUBJECT_IDS = new Set(INITIAL_SUBJECTS.map((s) => s.id));
const SEED_LESSON_IDS = new Set(INITIAL_LESSONS.map((l) => l.id));
const SEED_COHORT_CODES = new Set(INITIAL_COHORT.map((c) => c.code));
const SEED_ARCHIVE_IDS = new Set(["arch-1", "arch-2", "arch-3", "arch-4", "arch-5", "arch-6"]);
const LEGACY_HEAD_SEED_SUBJECTS = new Set([
  "sub-y1-grammar",
  "sub-y1-pron",
  "sub-y1-listen",
  "sub-y2-lit",
]);

export function isDemoSubject(sub: Pick<Subject, "id" | "isDemo">): boolean {
  if (sub.isDemo === false) return false;
  return sub.isDemo === true || SEED_SUBJECT_IDS.has(sub.id);
}

export function isDemoLesson(les: Pick<LessonPackage, "id" | "isDemo">): boolean {
  if (les.isDemo === false) return false;
  return les.isDemo === true || SEED_LESSON_IDS.has(les.id);
}

export function isDemoStudent(st: Pick<CohortStudentSummary, "code" | "isDemo">): boolean {
  if (st.isDemo === false) return false;
  return st.isDemo === true || SEED_COHORT_CODES.has(st.code);
}

export function isDemoArchiveEntry(ar: Pick<ArchiveEntry, "id" | "isDemo">): boolean {
  if (ar.isDemo === false) return false;
  return ar.isDemo === true || SEED_ARCHIVE_IDS.has(ar.id);
}

export function getLessonStatusLabelAr(les: LessonPackage): "مسودة" | "منشورة" {
  if (les.approvalStatus === "draft") return "مسودة";
  return "منشورة";
}

export function loadState(): EnglishLabState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const initial = createInitialState();
      saveState(initial);
      return initial;
    }
    const parsed = JSON.parse(raw) as EnglishLabState;
    const todayStr = new Date().toISOString().slice(0, 10);
    if (!parsed.geminiQuota || parsed.geminiQuota.dateKey !== todayStr) {
      parsed.geminiQuota = {
        dateKey: todayStr,
        usedToday: 0,
        dailyLimit: 5,
        cacheHits: parsed.geminiQuota?.cacheHits ?? 0,
        upgradePlannedNotice:
          parsed.geminiQuota?.upgradePlannedNotice ||
          "الحصة اليومية المخصصة مجاناً تعمل بصورة طبيعية.",
      };
    }
    if (!parsed.fontScale) {
      parsed.fontScale = "normal";
    }
    if (!parsed.academicYearLabel) {
      parsed.academicYearLabel = getCurrentMonthMeta().academicYear;
    }
    if (Array.isArray(parsed.accounts)) {
      parsed.accounts = parsed.accounts.map((acc) => {
        if (acc.code === "HEAD-001") {
          let updated = acc;
          if (
            !updated.nameAr ||
            updated.nameAr.includes("أروى العبسي")
          ) {
            updated = {
              ...updated,
              nameAr: "د. جميل علاية",
              nameEn: "Dr. Jameel Alayah",
            };
          }
          if (Array.isArray(updated.assignedSubjectIds)) {
            const allLegacy =
              updated.assignedSubjectIds.length > 0 &&
              updated.assignedSubjectIds.every((id) => LEGACY_HEAD_SEED_SUBJECTS.has(id));
            if (allLegacy) {
              updated = { ...updated, assignedSubjectIds: [], assignedYears: [] };
            }
          }
          return updated;
        }
        return acc;
      });
    }
    if (Array.isArray(parsed.errorBank)) {
      parsed.errorBank = parsed.errorBank.map((e) => ({
        ...e,
        srsIntervalDays: e.srsIntervalDays || 1,
        srsStepIndex: e.srsStepIndex ?? (e.fixedCount ? Math.min(4, e.fixedCount) : 0),
        mastered: (e.fixedCount || 0) >= 5 || e.mastered === true,
      }));
    }
    const hasYearGradedStories =
      Array.isArray(parsed.lessons) &&
      parsed.lessons.some((l) => l.id === "story-y1-world-1" && l.titleEn.includes("Happy Prince")) &&
      parsed.lessons.some((l) => l.id === "story-y3-world-1" && l.titleEn.includes("Dorian Gray"));
    if (!hasYearGradedStories) {
      const fresh = createInitialState();
      const nonSeedStories = (parsed.lessons || []).filter(
        (l) => l.kind === "curriculum" || l.id.startsWith("story-custom-") || l.id.startsWith("story-ai-")
      );
      const freshStories = fresh.lessons.filter((l) => l.kind === "story");
      parsed.lessons = [...nonSeedStories, ...freshStories];
      parsed.unlockedStoryIds = Array.from(
        new Set([...(parsed.unlockedStoryIds || []), ...fresh.unlockedStoryIds])
      );
      saveState(parsed);
    }
    if (Array.isArray(parsed.lessons)) {
      parsed.lessons = parsed.lessons.map((l) => {
        const rawStatus = l.approvalStatus as string | undefined;
        return rawStatus === "pending_approval"
          ? { ...l, approvalStatus: "published", reviewedByStaff: true }
          : l;
      });
    }
    if (Array.isArray(parsed.cohortStudents)) {
      const seedDateMap = new Map(INITIAL_COHORT.map((c) => [c.code, c.lastActiveDate]));
      parsed.cohortStudents = parsed.cohortStudents.map((st) => ({
        ...st,
        lastActiveDate: st.lastActiveDate || seedDateMap.get(st.code) || todayStr,
      }));
    }
    if (!Array.isArray(parsed.doctorAssignedLibraryStories)) {
      parsed.doctorAssignedLibraryStories = [];
    }
    return parsed;
  } catch {
    const initial = createInitialState();
    saveState(initial);
    return initial;
  }
}

export function saveState(state: EnglishLabState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota overflow gracefully
  }
}

export function addDaysISO(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

export function isLessonVisibleToStudent(
  lesson: LessonPackage,
  nowMs: number = Date.now()
): boolean {
  if (lesson.hiddenByStaff) return false;
  if (lesson.approvalStatus === "draft") return false;
  if (lesson.scheduledPublishAt) {
    const scheduledTs = new Date(lesson.scheduledPublishAt).getTime();
    if (!Number.isNaN(scheduledTs) && scheduledTs > nowMs) {
      return false;
    }
  }
  return true;
}

export function normalizeArabicName(name: string): string {
  return name
    .trim()
    .replace(/[\u064B-\u065F\u0670]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/\s+/g, " ")
    .toLowerCase();
}

export function areArabicNamesSimilar(a: string, b: string): boolean {
  const na = normalizeArabicName(a);
  const nb = normalizeArabicName(b);
  if (!na || !nb) return false;
  if (na === nb) return true;
  const partsA = na.split(" ").filter(Boolean);
  const partsB = nb.split(" ").filter(Boolean);
  if (partsA.length >= 2 && partsB.length >= 2) {
    if (partsA[0] === partsB[0] && partsA[partsA.length - 1] === partsB[partsB.length - 1]) {
      return true;
    }
    const common = partsA.filter((p) => partsB.includes(p));
    if (common.length >= 2 && common.length >= Math.min(partsA.length, partsB.length) - 1) {
      return true;
    }
  }
  return false;
}

export function buildAutoArchiveForCompletion(
  user: UserAccount,
  lesson: LessonPackage,
  subjectNameAr: string,
  completion: LessonCompletionRecord
): ArchiveEntry {
  const monthMeta = getCurrentMonthMeta();
  return {
    id: `arch-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    academicYear: completion.academicYear || monthMeta.academicYear,
    year: lesson.year,
    semester: lesson.semester,
    monthKey: monthMeta.key,
    monthLabelAr: monthMeta.labelAr,
    subjectId: lesson.subjectId,
    subjectNameAr: lesson.kind === "story" ? `القصص: ${lesson.storySectionAr || "قصص"}` : subjectNameAr,
    unitOrReportName: `تقرير ${user.nameAr} — ${lesson.titleAr}`,
    itemType: "student_report",
    version: 1,
    authorCode: user.code,
    authorNameAr: user.nameAr,
    studentCode: user.code,
    studentNameAr: user.nameAr,
    createdAt: new Date().toISOString(),
    synced: false,
    payloadSummaryAr: `${completion.countsForGrade === false ? "تدريب غير محتسب بالدرجات — " : ""}النتيجة الإجمالية ${completion.overallScore}% (نطق ${completion.pronunciationScore}% · حوار ${completion.dialogueScore}% · تلخيص ${completion.summaryScore}%) — ${
      completion.mastered ? "تم تحقيق الإتقان ≥ 80%" : "بحاجة لمراجعة الجزء الضعيف"
    }.`,
    metrics: {
      overallScore: completion.overallScore,
      pronunciationScore: completion.pronunciationScore,
      dialogueScore: completion.dialogueScore,
      summaryScore: completion.summaryScore,
      lastTranscript: completion.lastTranscript || undefined,
    },
  };
}

export function upsertErrorBankItems(
  existing: ErrorBankItem[],
  incoming: Omit<ErrorBankItem, "id" | "occurrences" | "fixedCount" | "mastered" | "lastSeenAt" | "nextReviewAt">[]
): ErrorBankItem[] {
  const today = new Date().toISOString().slice(0, 10);
  const next = [...existing];
  for (const item of incoming) {
    const idx = next.findIndex(
      (e) =>
        e.studentCode === item.studentCode &&
        e.titleAr === item.titleAr &&
        e.lessonId === item.lessonId
    );
    if (idx >= 0) {
      next[idx] = {
        ...next[idx],
        occurrences: next[idx].occurrences + 1,
        mastered: false,
        fixedCount: 0,
        srsIntervalDays: 1,
        srsStepIndex: 0,
        lastSeenAt: today,
        nextReviewAt: today,
      };
    } else {
      next.unshift({
        ...item,
        id: `err-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        occurrences: 1,
        fixedCount: 0,
        mastered: false,
        srsIntervalDays: 1,
        srsStepIndex: 0,
        lastSeenAt: today,
        nextReviewAt: today,
      });
    }
  }
  return next;
}

export function exportJsonDownload(filename: string, data: unknown): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
