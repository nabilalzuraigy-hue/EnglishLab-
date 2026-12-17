import { createInitialState, getCurrentMonthMeta } from "../data/seedData";
import {
  ArchiveEntry,
  EnglishLabState,
  ErrorBankItem,
  LessonCompletionRecord,
  LessonPackage,
  UserAccount,
} from "../types/englishlab";

const STORAGE_KEY = "englishlab_state_v1";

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
          "خطة الترقية السحابية غير مفعلة حالياً — يعمل النظام بالحصّة المجانية اليومية.",
      };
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

export function buildAutoArchiveForCompletion(
  user: UserAccount,
  lesson: LessonPackage,
  subjectNameAr: string,
  completion: LessonCompletionRecord
): ArchiveEntry {
  const monthMeta = getCurrentMonthMeta();
  return {
    id: `arch-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    academicYear: monthMeta.academicYear,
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
    payloadSummaryAr: `النتيجة الإجمالية ${completion.overallScore}% (نطق ${completion.pronunciationScore}% · حوار ${completion.dialogueScore}% · تلخيص ${completion.summaryScore}%) — ${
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
        fixedCount: Math.max(0, next[idx].fixedCount - 1),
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
