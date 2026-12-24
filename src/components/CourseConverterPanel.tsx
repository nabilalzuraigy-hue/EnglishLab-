import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  CalendarClock,
  Check,
  CheckCircle2,
  Eye,
  Image as ImageIcon,
  Paperclip,
  Send,
  Sparkles,
  Upload,
} from "lucide-react";
import {
  CefrLevel,
  LessonActivityConfig,
  LessonPackage,
  LessonQuestion,
  Subject,
  UserAccount,
} from "../types/englishlab";
import {
  buildLocalFallbackLesson,
  hashString,
} from "../services/geminiClient";
import {
  defaultActivityConfig,
  hydrateLessonPackage,
} from "../services/learningEngineService";
import {
  ExtractedFileResultItem,
  extractTextFromUploadedFiles,
} from "../services/documentExtractService";

interface DetectedPageQuestion {
  promptEn: string;
  options?: string[];
  correctAnswer?: string;
  hasAnswer?: boolean;
}

interface CourseConverterPanelProps {
  user: UserAccount;
  subjects: Subject[];
  isOnline: boolean;
  geminiRemaining: number;
  geminiCache: Record<string, unknown>;
  onConsumeGeminiQuota: (cacheKey?: string, cacheValue?: unknown, fromCache?: boolean) => void;
  onSaveRawToArchive: (rawText: string, subject: Subject, unitTitle: string) => void;
  onPublishLesson: (lesson: LessonPackage) => void;
  onPreviewLesson: (lesson: LessonPackage) => void;
}

const SAMPLE_LECTURE = `Lecture 3: Modals of Obligation and Academic Advice.
In academic writing and university seminars, modal verbs such as must, have to, and should express necessity and advice. Use 'must' for strong internal obligation or official university rules, as in 'Every student must submit the midterm report on time.' Use 'should' to give polite academic advice, such as 'You should review your pronunciation notes daily.' Remember that modal verbs are always followed by the base infinitive form without 'to' (except 'have to'). Never add -s or -ed to modal verbs.`;

const UNREADABLE_AR_MSG = "هذه الصفحة ما انقرأت، جرّب صورة أوضح أو الصق نصها.";

export const CourseConverterPanel: React.FC<CourseConverterPanelProps> = ({
  user,
  subjects,
  isOnline,
  geminiRemaining,
  geminiCache,
  onConsumeGeminiQuota,
  onSaveRawToArchive,
  onPublishLesson,
  onPreviewLesson,
}) => {
  const isHead =
    user.code === "HEAD-001" ||
    user.isHeadOfDept === true ||
    user.badges.includes("رئيس القسم");

  // Doctors and Head see only subjects they personally teach in رفع مادتي
  const availableSubjects = useMemo(() => {
    return subjects.filter(
      (s) =>
        s.doctorCode === user.code ||
        s.doctorNameAr === user.nameAr ||
        (user.assignedSubjectIds && user.assignedSubjectIds.includes(s.id))
    );
  }, [subjects, user]);

  const [step, setStep] = useState<1 | 2 | 3>(1);

  const [subjectId, setSubjectId] = useState(availableSubjects[0]?.id || "");

  useEffect(() => {
    if (
      availableSubjects.length > 0 &&
      !availableSubjects.some((s) => s.id === subjectId)
    ) {
      const first = availableSubjects[0];
      setSubjectId(first.id);
      setYear(first.year);
      setSemester(first.semester);
      setCefr(first.cefrTarget);
    }
  }, [availableSubjects, subjectId]);

  const selectedSubject =
    availableSubjects.find((s) => s.id === subjectId) || availableSubjects[0];

  const [year, setYear] = useState<1 | 2 | 3 | 4>(selectedSubject?.year || 1);
  const [semester, setSemester] = useState<1 | 2>(selectedSubject?.semester || 1);
  const [cefr, setCefr] = useState<CefrLevel>(selectedSubject?.cefrTarget || "A2");
  const [unitTitleAr, setUnitTitleAr] = useState("");
  const [difficulty, setDifficulty] = useState("متدرجة (4 سهل + 4 متوسط + 2 صعب)");

  // File Upload & Raw Text & OCR Review State
  const [selectedFilesList, setSelectedFilesList] = useState<ExtractedFileResultItem[]>([]);
  const [rawText, setRawText] = useState("");
  const [fileReadNotice, setFileReadNotice] = useState<string | null>(null);
  const [extractingPage, setExtractingPage] = useState(false);
  const [extractProgressText, setExtractProgressText] = useState<string | null>(null);
  const [appendNextUpload, setAppendNextUpload] = useState(false);
  const [uncertainWords, setUncertainWords] = useState<string[]>([]);
  const [editingUncertainWord, setEditingUncertainWord] = useState<string | null>(null);
  const [uncertainReplacement, setUncertainReplacement] = useState("");
  const [detectedQuestions, setDetectedQuestions] = useState<DetectedPageQuestion[]>([]);

  // Step 3 Publish Scheduling & Quiz Attempts
  const [publishMode, setPublishMode] = useState<"now" | "schedule">("now");
  const [scheduledDateTime, setScheduledDateTime] = useState(() => {
    const d = new Date(Date.now() + 24 * 60 * 60 * 1000);
    d.setMinutes(0, 0, 0);
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
      d.getHours()
    )}:00`;
  });
  const [maxQuizAttempts, setMaxQuizAttempts] = useState<number>(2);
  const [activityConfig, setActivityConfig] = useState<LessonActivityConfig>(
    defaultActivityConfig()
  );
  const [showGeneratedPreview, setShowGeneratedPreview] = useState(false);

  const [converting, setConverting] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [draftLesson, setDraftLesson] = useState<LessonPackage | null>(null);
  const [publishedDone, setPublishedDone] = useState(false);

  const resetFileState = () => {
    setFileReadNotice(null);
    setSelectedFilesList([]);
    setUncertainWords([]);
    setEditingUncertainWord(null);
    setUncertainReplacement("");
    setDetectedQuestions([]);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = Array.from(e.target.files || []);
    e.target.value = "";
    if (fileList.length === 0) return;

    const shouldAppend = appendNextUpload && rawText.trim().length > 0;
    setAppendNextUpload(false);

    if (!shouldAppend) {
      resetFileState();
    } else {
      setFileReadNotice(null);
    }

    setExtractingPage(true);
    setExtractProgressText(
      fileList.length > 1
        ? `جارٍ معالجة ${fileList.length} صفحات/ملفات وتحويلها إلى نص...`
        : `جارٍ قراءة "${fileList[0].name}" وتحويله إلى نص...`
    );

    try {
      const result = await extractTextFromUploadedFiles(
        fileList,
        isOnline,
        (idx, total, fileName) => {
          setExtractProgressText(
            total > 1
              ? `جارٍ استخراج النص (${idx} من ${total}): ${fileName}`
              : `جارٍ استخراج النص من: ${fileName}`
          );
        }
      );

      setSelectedFilesList((prev) =>
        shouldAppend ? [...prev, ...result.items] : result.items
      );

      if (result.combinedText) {
        setRawText((prev) =>
          shouldAppend && prev.trim()
            ? `${prev.trim()}\n\n${result.combinedText}`
            : result.combinedText
        );
      }

      if (result.uncertainWords.length > 0) {
        setUncertainWords((prev) =>
          shouldAppend
            ? Array.from(new Set([...prev, ...result.uncertainWords]))
            : result.uncertainWords
        );
      }

      if (result.detectedQuestions.length > 0) {
        setDetectedQuestions((prev) =>
          shouldAppend
            ? [...prev, ...result.detectedQuestions]
            : result.detectedQuestions
        );
      }

      if (result.noticeAr) {
        setFileReadNotice(result.noticeAr);
      } else if (result.combinedText) {
        const okCount = result.items.filter((it) => it.ok).length;
        setStatusNotice(
          okCount > 1
            ? `تم استخراج النص من ${okCount} صفحات/ملفات ودمجها بنجاح. راجع النص أو أضف صفحات أخرى ثم اضغط التالي.`
            : "تم استخراج النص من الملف بنجاح. راجعه أو عدّله ثم اضغط التالي."
        );
      }
    } catch {
      setFileReadNotice(UNREADABLE_AR_MSG);
    } finally {
      setExtractingPage(false);
      setExtractProgressText(null);
    }
  };

  const applyUncertainCorrection = (oldWord: string, newWord: string) => {
    const cleanNew = newWord.trim();
    if (cleanNew && cleanNew !== oldWord) {
      const escaped = oldWord.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const regex = new RegExp(`\\b${escaped}\\b`, "gi");
      setRawText((prev) => prev.replace(regex, cleanNew));
    }
    setUncertainWords((prev) => prev.filter((w) => w.toLowerCase() !== oldWord.toLowerCase()));
    setEditingUncertainWord(null);
    setUncertainReplacement("");
  };

  const confirmUncertainWord = (word: string) => {
    setUncertainWords((prev) => prev.filter((w) => w.toLowerCase() !== word.toLowerCase()));
    if (editingUncertainWord?.toLowerCase() === word.toLowerCase()) {
      setEditingUncertainWord(null);
      setUncertainReplacement("");
    }
  };

  const mergeDetectedQuestionsIntoLesson = (lesson: LessonPackage): LessonPackage => {
    if (detectedQuestions.length === 0) return lesson;
    const mapped: LessonQuestion[] = detectedQuestions
      .filter((dq) => dq.promptEn && dq.promptEn.trim().length > 3)
      .map((dq, idx) => {
        const opts =
          Array.isArray(dq.options) && dq.options.length >= 2
            ? dq.options
            : dq.correctAnswer
            ? [dq.correctAnswer, "Not mentioned", "None of the above"]
            : ["True", "False"];
        const correct =
          dq.correctAnswer && dq.correctAnswer.trim() ? dq.correctAnswer.trim() : opts[0];
        if (!opts.includes(correct)) {
          opts[0] = correct;
        }
        return {
          id: `page-q-${idx + 1}`,
          type: opts.length === 2 && opts.includes("True") ? "tf" : "mcq",
          difficulty: "medium",
          errorCategory: "grammar",
          promptEn: dq.promptEn.trim(),
          promptAr: "سؤال مستخرج من صفحة المادة:",
          options: opts,
          correctAnswer: correct,
          hintAr: "راجع نص الصفحة المستخرج لتأكيد الإجابة.",
          explanationAr: dq.hasAnswer
            ? `الإجابة المعتمدة من الصفحة هي: ${correct}`
            : `الإجابة الصحيحة: ${correct}`,
          similarQuestion: {
            promptEn: dq.promptEn.trim(),
            options: opts,
            correctAnswer: correct,
            explanationAr: dq.hasAnswer
              ? `الإجابة المعتمدة من الصفحة هي: ${correct}`
              : `الإجابة الصحيحة: ${correct}`,
          },
        };
      });

    if (mapped.length === 0) return hydrateLessonPackage(lesson);
    const combined = [...mapped, ...lesson.questions].slice(0, Math.max(10, mapped.length));
    return hydrateLessonPackage({
      ...lesson,
      questions: combined,
    });
  };

  const handleConvert = async () => {
    if (!selectedSubject || rawText.trim().length < 15) {
      setStatusNotice("يرجى إدخال نص المحاضرة أو رفع ملف المادة (15 حرفاً على الأقل).");
      return;
    }

    setConverting(true);
    setPublishedDone(false);
    setStatusNotice(null);

    const unitLabel = unitTitleAr.trim() || `${selectedSubject.nameEn} - نص المادة الأصلي`;
    onSaveRawToArchive(rawText, selectedSubject, unitLabel);

    const cacheKey = `conv_${selectedSubject.id}_${cefr}_${hashString(rawText.trim())}`;
    if (geminiCache[cacheKey] && detectedQuestions.length === 0) {
      const cachedLesson = hydrateLessonPackage({
        ...(geminiCache[cacheKey] as LessonPackage),
        maxQuizAttempts,
        activityConfig,
      });
      onConsumeGeminiQuota(cacheKey, cachedLesson, true);
      setDraftLesson(cachedLesson);
      setStatusNotice("تم تجهيز الدرس بنجاح من النسخة المحفوظة مسبقاً.");
      setConverting(false);
      setStep(3);
      return;
    }

    if (isOnline && geminiRemaining > 0) {
      try {
        const controller = new AbortController();
        const timer = window.setTimeout(() => controller.abort(), 48000);
        let resp: Response;
        try {
          resp = await fetch("/api/gemini/convert-course", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            signal: controller.signal,
            body: JSON.stringify({
              rawText,
              subjectName: selectedSubject.nameEn,
              year,
              semester,
              cefrLevel: cefr,
              difficulty,
              questionTypes: ["mcq", "tf", "fill", "order", "meaning"],
            }),
          });
        } finally {
          window.clearTimeout(timer);
        }

        if (resp.ok) {
          const data = await resp.json().catch(() => null);
          const g = data?.lesson;
          if (g && typeof g === "object" && typeof g.listeningPassage === "string" && g.listeningPassage.trim().length > 0) {
            const packaged: LessonPackage = mergeDetectedQuestionsIntoLesson({
              id: `les-gem-${Date.now().toString(36)}`,
            kind: "curriculum",
            subjectId: selectedSubject.id,
            unitNumber: 2,
            year,
            semester,
            titleEn: g.titleEn || `${selectedSubject.nameEn}: Unit 2`,
            titleAr: unitTitleAr.trim() || g.titleAr || `${selectedSubject.nameAr}: وحدة دراسية`,
            cefr,
            estimatedMinutes: year === 1 ? 6 : 8,
            listeningTargetSeconds: year === 1 ? 75 : 140,
            dialogueTargetMinutes: year === 1 ? 3 : 5,
            authorCode: user.code,
            authorNameAr: user.nameAr,
            publishedAt: new Date().toISOString().slice(0, 10),
            version: 1,
            bundleSizeKb: 43,
            unlockedByDefault: true,
            maxQuizAttempts,
            rawSourceText: rawText,
            listeningPassage: g.listeningPassage,
            listeningSentences: g.listeningSentences || [],
            vocabulary: (g.vocabulary || []).map((v: Record<string, string>, i: number) => ({
              id: `gv-${i + 1}`,
              word: v.word,
              ipa: v.ipa || `/${v.word}/`,
              partOfSpeech: v.partOfSpeech || "noun",
              arabicMeaning: v.arabicMeaning,
              example: v.example,
            })),
            grammarRule: g.grammarRule,
            readyPhrases: g.readyPhrases || [],
            dialogue: (g.dialogue || []).map((d: Record<string, string>, i: number) => ({
              id: `gd-${i + 1}`,
              role: i % 2 === 0 ? "A" : "B",
              speakerName: d.role || (i % 2 === 0 ? "Doctor" : "Student"),
              en: d.en,
              ar: d.ar,
            })),
            summaryPromptEn: g.summaryPromptEn,
            summaryPromptAr: g.summaryPromptAr,
            questions: (g.questions || []).map((q: Record<string, unknown>, i: number) => ({
              id: `gq-${i + 1}`,
              type: (q.type as LessonPackage["questions"][0]["type"]) || "mcq",
              difficulty: (q.difficulty as LessonPackage["questions"][0]["difficulty"]) || "medium",
              errorCategory:
                (q.errorCategory as LessonPackage["questions"][0]["errorCategory"]) || "grammar",
              promptEn: String(q.promptEn || ""),
              promptAr: String(q.promptAr || ""),
              options: (q.options as string[]) || [],
              correctAnswer: String(q.correctAnswer || ""),
              hintAr: String(q.hintAr || ""),
              explanationAr: String(q.explanationAr || ""),
              similarQuestion: q.similarQuestion as LessonPackage["questions"][0]["similarQuestion"],
            })),
            });
            onConsumeGeminiQuota(cacheKey, packaged, false);
            setDraftLesson(packaged);
            setStatusNotice("تم تجهيز الدرس التفاعلي بنجاح! راجع المحتوى ثم اعتمده للنشر.");
            setConverting(false);
            setStep(3);
            return;
          }
        }
      } catch {
        // Fallback handled below
      }
    }

    const fallback = mergeDetectedQuestionsIntoLesson({
      ...buildLocalFallbackLesson({
        rawText,
        subjectId: selectedSubject.id,
        subjectName: selectedSubject.nameEn,
        year,
        semester,
        cefrLevel: cefr,
        difficulty,
        questionTypes: ["mcq", "tf", "fill", "order", "meaning"],
        authorCode: user.code,
        authorNameAr: user.nameAr,
      }),
      maxQuizAttempts,
    });
    if (unitTitleAr.trim()) {
      fallback.titleAr = unitTitleAr.trim();
    }
    setDraftLesson(fallback);
    setStatusNotice(
      !isOnline
        ? "تم تجهيز الدرس محلياً على جهازك (حُفظ الأصل في الأرشيف)."
        : geminiRemaining <= 0
        ? "تم استيفاء مرات الإنشاء اليومية (5/5) — تم تجهيز الدرس محلياً بنجاح."
        : "تم تجهيز الدرس بنجاح ومراجعته جاهزة."
    );
    setConverting(false);
    setStep(3);
  };

  // Highlight uncertain words interactively inside extracted text preview
  const uncertainSet = useMemo(
    () => new Set(uncertainWords.map((w) => w.toLowerCase())),
    [uncertainWords]
  );

  const renderInteractiveHighlightedText = () => {
    if (uncertainWords.length === 0) return null;
    const parts = rawText.split(/([A-Za-z0-9'-]+)/);
    return (
      <div className="p-4 rounded-xl border border-amber-200 bg-amber-50/40 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-bold text-amber-950">
            كلمات تحتاج تأكيدك السريع ({uncertainWords.length}): اضغط أي كلمة مظللة لتعديلها أو تأكيدها
          </span>
          <button
            type="button"
            onClick={() => {
              setUncertainWords([]);
              setEditingUncertainWord(null);
            }}
            className="text-xs font-bold text-emerald-800 hover:underline"
          >
            اعتماد جميع الكلمات كما هي
          </button>
        </div>

        <div className="p-3 rounded-xl bg-white border border-slate-200 font-en text-xs leading-relaxed text-slate-800 max-h-44 overflow-y-auto whitespace-pre-wrap" dir="ltr">
          {parts.map((part, i) => {
            const isUncertain =
              /^[A-Za-z0-9'-]+$/.test(part) && uncertainSet.has(part.toLowerCase());
            if (!isUncertain) return <span key={i}>{part}</span>;
            return (
              <button
                key={i}
                type="button"
                onClick={() => {
                  setEditingUncertainWord(part);
                  setUncertainReplacement(part);
                }}
                className="inline px-1 mx-0.5 rounded bg-amber-100 border-b-2 border-amber-400 text-amber-950 font-bold hover:bg-amber-200"
              >
                {part}
              </button>
            );
          })}
        </div>

        {editingUncertainWord && (
          <div className="p-3 rounded-xl bg-white border border-amber-300 flex flex-wrap items-center gap-2 text-xs">
            <span className="font-bold text-slate-700">تعديل الكلمة:</span>
            <input
              type="text"
              value={uncertainReplacement}
              onChange={(e) => setUncertainReplacement(e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-slate-300 font-en text-xs font-bold text-[#0F294A]"
              dir="ltr"
            />
            <button
              type="button"
              onClick={() => applyUncertainCorrection(editingUncertainWord, uncertainReplacement)}
              className="px-3 py-1.5 rounded-lg bg-[#0F294A] text-white font-bold"
            >
              تطبيق التصحيح
            </button>
            <button
              type="button"
              onClick={() => confirmUncertainWord(editingUncertainWord)}
              className="px-3 py-1.5 rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-800 font-bold flex items-center gap-1"
            >
              <Check className="w-3.5 h-3.5" />
              صحيحة كما هي
            </button>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header & Title */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-[#0F294A] flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-emerald-700" />
              رفع مادتي (لمادتك فقط)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              المحتوى العلمي لا يتغير 100% — يتحول في 3 خطوات بسيطة إلى وحدة تفاعلية خفيفة تذاكر دون إنترنت.
            </p>
          </div>
          <span className="text-xs font-semibold text-[#0F294A] bg-slate-100 px-3.5 py-1.5 rounded-xl tabular-nums">
            وحدات وقصص يمكنك إنشاؤها اليوم: <strong>{geminiRemaining} من 5</strong>
          </span>
        </div>

        {/* 3-Step Stepper Navigation (strictly locked until previous completed) */}
        <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100">
          {[
            { num: 1, title: "1. المادة" },
            { num: 2, title: "2. رفع الملف" },
            { num: 3, title: "3. مراجعة ونشر" },
          ].map((s) => {
            const isActive = step === s.num;
            const isCompleted = step > s.num;
            const canClick =
              s.num === 1 ||
              (s.num === 2 && step >= 2) ||
              (s.num === 3 && Boolean(draftLesson));

            return (
              <button
                key={s.num}
                type="button"
                disabled={!canClick}
                onClick={() => {
                  if (canClick) setStep(s.num as 1 | 2 | 3);
                }}
                className={`py-2 px-3 rounded-xl text-xs font-bold transition-all text-center flex items-center justify-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed ${
                  isActive
                    ? "bg-[#0F294A] text-white shadow-sm"
                    : isCompleted
                    ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                    : "bg-slate-50 text-slate-400 border border-slate-200"
                }`}
              >
                {isCompleted && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />}
                <span>{s.title}</span>
              </button>
            );
          })}
        </div>
      </div>

      {statusNotice && (
        <div className="p-3.5 rounded-xl border border-slate-200 bg-white text-xs text-slate-700 font-semibold shadow-xs">
          {statusNotice}
        </div>
      )}

      {/* ================= STEP 1: SUBJECT & UNIT METADATA ================= */}
      {step === 1 && (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 space-y-5 min-w-0">
          <div className="border-b border-slate-100 pb-3">
            <h3 className="text-base font-bold text-[#0F294A]">الخطوة 1: تحديد المادة والوحدة</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              اختر المادة المسندة إليك وحدد السنة والمستوى المستهدف.
            </p>
          </div>

          {availableSubjects.length === 0 ? (
            <div className="p-4 rounded-xl border border-amber-200 bg-amber-50 text-xs font-semibold text-amber-950">
              {isHead
                ? "لا توجد مواد مسندة لتدريسها حالياً. لتفعيل رفع وحدة في مادتك، أسند مادة لنفسك من شؤون القسم ← المواد والدكاترة."
                : "لم تُسند إليك مواد بعد. تواصل مع رئيس القسم لتعيين مادتك."}
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">المادة</label>
                  <select
                    value={selectedSubject?.id || ""}
                    onChange={(e) => {
                      const s = availableSubjects.find((x) => x.id === e.target.value);
                      setSubjectId(e.target.value);
                      if (s) {
                        setYear(s.year);
                        setSemester(s.semester);
                        setCefr(s.cefrTarget);
                      }
                    }}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs bg-slate-50 font-bold text-slate-900 focus:outline-none focus:border-[#0F294A]"
                  >
                    {availableSubjects.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.nameEn} ({s.nameAr})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">السنة الدراسية</label>
                  <select
                    value={year}
                    onChange={(e) => setYear(Number(e.target.value) as 1 | 2 | 3 | 4)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs bg-slate-50"
                  >
                    <option value={1}>سنة أولى</option>
                    <option value={2}>سنة ثانية</option>
                    <option value={3}>سنة ثالثة</option>
                    <option value={4}>سنة رابعة</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">الفصل الدراسي</label>
                  <select
                    value={semester}
                    onChange={(e) => setSemester(Number(e.target.value) as 1 | 2)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs bg-slate-50"
                  >
                    <option value={1}>الفصل الأول</option>
                    <option value={2}>الفصل الثاني</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">المستوى المستهدف</label>
                  <select
                    value={cefr}
                    onChange={(e) => setCefr(e.target.value as CefrLevel)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs bg-slate-50 font-bold"
                  >
                    <option value="A1">مبتدئ</option>
                    <option value="A2">مبتدئ متقدم</option>
                    <option value="B1">متوسط</option>
                    <option value="B2">فوق المتوسط</option>
                    <option value="C1">متقدم</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    عنوان الوحدة بالعربية (اختياري)
                  </label>
                  <input
                    type="text"
                    value={unitTitleAr}
                    onChange={(e) => setUnitTitleAr(e.target.value)}
                    placeholder="مثال: الوحدة 3: أفعال الإلزام والنصيحة الأكاديمية"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs bg-slate-50"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    توزيع صعوبة الأسئلة
                  </label>
                  <select
                    value={difficulty}
                    onChange={(e) => setDifficulty(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs bg-slate-50"
                  >
                    <option value="متدرجة (4 سهل + 4 متوسط + 2 صعب)">متدرجة (4 سهل + 4 متوسط + 2 صعب)</option>
                    <option value="مبسطة (6 سهل + 4 متوسط)">مبسطة (6 سهل + 4 متوسط)</option>
                    <option value="متقدمة (3 متوسط + 7 صعب)">متقدمة (3 متوسط + 7 صعب)</option>
                  </select>
                </div>
              </div>
            </>
          )}

          <div className="flex justify-end pt-4 border-t border-slate-100">
            <button
              type="button"
              disabled={!selectedSubject}
              onClick={() => setStep(2)}
              className="min-h-[48px] px-6 py-2.5 rounded-xl bg-[#0F294A] text-white text-xs font-bold hover:bg-blue-950 disabled:opacity-40 flex items-center gap-2"
            >
              <span>التالي: رفع ملف المادة</span>
              <ArrowLeft className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* ================= STEP 2: FILE UPLOAD & PHOTO REVIEW ================= */}
      {step === 2 && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5">
          <div className="border-b border-slate-100 pb-3">
            <h3 className="text-base font-bold text-[#0F294A]">الخطوة 2: رفع ملف المادة أو لصق النص</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              ارفع ملف المادة أو صور صفحات الكتاب بإضاءتها الطبيعية — يعدّل النظام الميلان والإضاءة تلقائياً ويستخرج النص والأسئلة.
            </p>
          </div>

          {/* Big Clear Upload Button */}
          <div className="border-2 border-dashed border-slate-300 rounded-2xl p-5 sm:p-6 text-center bg-slate-50/70 hover:bg-slate-100/70 transition-colors">
            <input
              type="file"
              id="course-file-input"
              accept=".pdf,.doc,.docx,.txt,.md,image/*"
              multiple
              onChange={handleFileChange}
              className="hidden"
            />
            <label
              htmlFor="course-file-input"
              onClick={() => setAppendNextUpload(false)}
              className="cursor-pointer flex flex-col items-center justify-center gap-3"
            >
              <div className="w-14 h-14 rounded-2xl bg-[#0F294A] text-white flex items-center justify-center shadow-md">
                <Upload className="w-7 h-7" />
              </div>
              <div className="min-w-0 max-w-full">
                <div className="text-base font-extrabold text-[#0F294A]">
                  رفع ملفات أو صور المادة (صفحة أو عدة صفحات)
                </div>
                <div className="text-xs text-slate-500 mt-1 leading-relaxed">
                  يقبل صور الصفحات (تتحول تلقائياً إلى نص)، وPDF المصوّر أو النصي، وWord (.docx)، وtxt — ويمكن تحديد عدة صفحات معاً أو لصق نصوص طويلة أدناه.
                </div>
              </div>
            </label>
          </div>

          {extractingPage && (
            <div className="p-4 rounded-xl border border-blue-200 bg-blue-50 text-xs font-bold text-[#0F294A] break-words">
              {extractProgressText ||
                "جارٍ معالجة الصفحة وتحويل الصورة/الملف إلى نص واستخراج الأسئلة..."}
            </div>
          )}

          {/* Chosen Files List Card */}
          {selectedFilesList.length > 0 && (
            <div className="p-3.5 sm:p-4 rounded-xl border border-emerald-200 bg-emerald-50/70 space-y-3 text-xs min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
                <div className="font-extrabold text-emerald-950 flex items-center gap-1.5 min-w-0">
                  <Paperclip className="w-4 h-4 text-emerald-700 shrink-0" />
                  <span>الملفات المرفوعة ({selectedFilesList.length})</span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <label
                    htmlFor="course-file-input"
                    onClick={() => setAppendNextUpload(true)}
                    className="cursor-pointer px-3 py-1.5 rounded-lg border border-emerald-300 bg-white font-bold text-emerald-800 hover:bg-emerald-100"
                  >
                    + إضافة صفحات أخرى
                  </label>
                  <label
                    htmlFor="course-file-input"
                    onClick={() => setAppendNextUpload(false)}
                    className="cursor-pointer px-3 py-1.5 rounded-lg border border-slate-300 bg-white font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    استبدال الكل
                  </label>
                </div>
              </div>

              <div className="space-y-2">
                {selectedFilesList.map((item, idx) => (
                  <div
                    key={`${item.name}-${idx}`}
                    className="p-2.5 rounded-xl bg-white border border-slate-200 flex items-start gap-2.5 min-w-0"
                  >
                    {item.enhancedPreviewUrl ? (
                      <img
                        src={item.enhancedPreviewUrl}
                        alt={item.name}
                        className="w-14 h-16 object-cover rounded-lg border border-slate-300 bg-white shrink-0"
                      />
                    ) : (
                      <div className="w-9 h-9 rounded-lg bg-slate-100 flex items-center justify-center shrink-0">
                        <ImageIcon className="w-4 h-4 text-[#0F294A]" />
                      </div>
                    )}
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="font-bold text-slate-900 text-xs leading-snug break-words [overflow-wrap:anywhere]">
                        {item.name}
                      </div>
                      <div className="text-[11px] text-slate-500 tabular-nums flex flex-wrap items-center gap-2">
                        <span>الحجم: {item.sizeKb} كيلوبايت</span>
                        <span
                          className={`font-bold ${
                            item.ok ? "text-emerald-700" : "text-amber-700"
                          }`}
                        >
                          {item.ok ? "✓ تحوّل إلى نص" : "تعذّر الاستخراج"}
                        </span>
                      </div>
                      {item.adjustmentsAr.length > 0 && (
                        <div className="text-[11px] text-slate-600 leading-snug">
                          {item.adjustmentsAr.join(" · ")}
                        </div>
                      )}
                      {item.errorAr && (
                        <div className="text-[11px] text-amber-800 font-semibold leading-snug">
                          {item.errorAr}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {fileReadNotice && (
            <div className="p-3.5 rounded-xl border border-amber-200 bg-amber-50 text-xs text-amber-900 leading-relaxed font-semibold">
              {fileReadNotice}
            </div>
          )}

          {/* Uncertain words highlight & quick confirm/edit */}
          {renderInteractiveHighlightedText()}

          {detectedQuestions.length > 0 && (
            <div className="p-3.5 rounded-xl border border-emerald-200 bg-emerald-50/60 text-xs space-y-1">
              <div className="font-bold text-emerald-900">
                تم اكتشاف {detectedQuestions.length} أسئلة في الصفحة المرفوعة
              </div>
              <div className="text-slate-600">
                ستُدمج هذه الأسئلة تلقائياً داخل اختبار الدرس مع إجاباتها المستخرجة.
              </div>
            </div>
          )}

          {/* Textarea for Raw Text Review / Long Paste */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-bold text-slate-700">
                النص المستخرج للمراجعة والتعديل (أو الصق نصوصاً طويلة يدوياً):
              </label>
              <div className="flex items-center gap-3">
                {rawText.trim().length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setRawText("");
                      resetFileState();
                    }}
                    className="text-xs font-semibold text-rose-700 hover:underline"
                  >
                    مسح النص
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setRawText(SAMPLE_LECTURE)}
                  className="text-xs font-semibold text-emerald-700 hover:underline"
                >
                  استخدام نص تجريبي جاهز
                </button>
              </div>
            </div>
            <textarea
              rows={9}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder="الصق نص المحاضرة هنا (يدعم النصوص الطويلة ومتعددة الصفحات) أو ارفع صوراً/ملفات بالأعلى..."
              className="w-full p-3.5 sm:p-4 rounded-2xl border border-slate-300 font-en text-sm text-slate-800 bg-slate-50/50 focus:outline-none focus:border-[#0F294A] resize-y"
              dir="ltr"
            />
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 tabular-nums">
              <span>
                عدد الكلمات:{" "}
                <strong className="text-slate-700">
                  {rawText.trim() ? rawText.trim().split(/\s+/).length : 0}
                </strong>{" "}
                · الحروف:{" "}
                <strong className="text-slate-700">{rawText.length}</strong>
              </span>
              <span>يستوعب حتى ٢٤٬٠٠٠ حرف من عدة صفحات متصلة</span>
            </div>

            <div className="p-3.5 rounded-xl border border-sky-200 bg-sky-50/70 text-xs text-sky-950 leading-relaxed">
              <strong>ملاحظة حول الاستماع للملفات الطويلة (٥–١٠ صفحات):</strong>{" "}
              يولّد النظام لكل وحدة نص استماع مركّزاً (١٢٠ إلى ٢٠٠ كلمة — قرابة دقيقة إلى دقيقتين) يلخّص أفكار الصفحات حتى لا يطول الاستماع على الطالب، مع حفظ النص الكامل في الوحدة والأرشيف. وإذا أردت تغطية صوتية أوسع دون اختصار، قسّم الملف الطويل إلى وحدات أصغر (٣–٥ صفحات لكل وحدة).
            </div>
          </div>

          {/* Actions */}
          <div className="flex items-center justify-between pt-4 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setStep(1)}
              className="min-h-[44px] px-5 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-1.5"
            >
              <ArrowRight className="w-4 h-4" />
              <span>السابق</span>
            </button>

            <button
              type="button"
              disabled={converting || extractingPage || rawText.trim().length < 15}
              onClick={handleConvert}
              className="min-h-[48px] px-7 py-2.5 rounded-xl bg-emerald-700 text-white text-xs font-bold hover:bg-emerald-800 disabled:opacity-40 flex items-center gap-2 shadow-sm"
            >
              <Sparkles className="w-4 h-4" />
              <span>{converting ? "جارٍ التجهيز والتحويل..." : "التالي: مراجعة ونشر"}</span>
              <ArrowLeft className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* ================= STEP 3: REVIEW & PUBLISH / SCHEDULE ================= */}
      {step === 3 && draftLesson && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-base font-bold text-[#0F294A]">الخطوة 3: مراجعة ونشر الوحدة</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                تم استخراج النص والمفردات والقواعد والأسئلة. عاين الوحدة ثم احفظها كمسودة أو انشرها مباشرة للطلاب.
              </p>
            </div>

            <div className="flex flex-col items-end gap-1.5 w-full sm:w-auto">
              <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto justify-end">
                <button
                  type="button"
                  onClick={() =>
                    onPreviewLesson({
                      ...draftLesson,
                      activityConfig,
                    })
                  }
                  className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-[#0F294A] hover:bg-slate-50 flex items-center gap-1.5"
                >
                  <Eye className="w-4 h-4" />
                  معاينة
                </button>
                <button
                  type="button"
                  disabled={publishedDone}
                  onClick={() => {
                    const draftSave = hydrateLessonPackage({
                      ...draftLesson,
                      approvalStatus: "draft",
                      maxQuizAttempts,
                      activityConfig,
                      scheduledPublishAt:
                        publishMode === "schedule" && scheduledDateTime
                          ? new Date(scheduledDateTime).toISOString()
                          : undefined,
                    });
                    onPublishLesson(draftSave);
                    setPublishedDone(true);
                  }}
                  className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-300 bg-slate-100 text-slate-800 text-xs font-bold hover:bg-slate-200 disabled:opacity-50"
                >
                  حفظ مسودة
                </button>
                <button
                  type="button"
                  disabled={publishedDone}
                  onClick={() => {
                    const finalPublishLesson = hydrateLessonPackage({
                      ...draftLesson,
                      approvalStatus: "published",
                      maxQuizAttempts,
                      activityConfig,
                      scheduledPublishAt:
                        publishMode === "schedule" && scheduledDateTime
                          ? new Date(scheduledDateTime).toISOString()
                          : undefined,
                    });
                    onPublishLesson(finalPublishLesson);
                    setPublishedDone(true);
                  }}
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-emerald-700 text-white text-xs font-bold hover:bg-emerald-800 disabled:opacity-50 flex items-center gap-1.5 shadow-sm"
                >
                  <Send className="w-4 h-4" />
                  {publishedDone
                    ? publishMode === "schedule"
                      ? "تمت الجدولة!"
                      : "تم النشر!"
                    : "نشر للطلاب"}
                </button>
              </div>
              <span className="text-[11px] text-slate-500">
                كل وحدة أو قصة تنقص من رصيد اليوم ويتجدد غداً
              </span>
            </div>
          </div>

          {/* Generated Listening Duration Note */}
          <div className="p-3.5 rounded-xl border border-sky-200 bg-sky-50/70 text-xs text-sky-950 leading-relaxed">
            <strong>ملاحظة الاستماع المولّد:</strong>{" "}
            طول نص الاستماع لهذه الوحدة{" "}
            <strong className="tabular-nums">
              {draftLesson.listeningPassage.trim().split(/\s+/).filter(Boolean).length}
            </strong>{" "}
            كلمة (مدة استماع مستهدفة قرابة{" "}
            <strong className="tabular-nums">
              {Math.max(1, Math.round(draftLesson.listeningTargetSeconds / 60))}
            </strong>{" "}
            {Math.round(draftLesson.listeningTargetSeconds / 60) > 2 ? "دقائق" : "دقيقة"})؛ لأن النظام يركّز الاستماع في خلاصة تعليمية مناسبة للطالب بدلاً من قراءة ٥–١٠ صفحات متواصلة، بينما يُحفظ النص الأصلي كاملاً في الوحدة والأرشيف.
          </div>

          {/* Publish Timing & Attempts Controls */}
          <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="space-y-2">
              <div className="font-bold text-[#0F294A] flex items-center gap-1.5">
                <CalendarClock className="w-4 h-4 text-emerald-700" />
                توقيت النشر للطلاب:
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setPublishMode("now")}
                  className={`px-3 py-1.5 rounded-lg border font-bold ${
                    publishMode === "now"
                      ? "bg-[#0F294A] border-[#0F294A] text-white"
                      : "bg-white border-slate-300 text-slate-700"
                  }`}
                >
                  النشر الآن
                </button>
                <button
                  type="button"
                  onClick={() => setPublishMode("schedule")}
                  className={`px-3 py-1.5 rounded-lg border font-bold ${
                    publishMode === "schedule"
                      ? "bg-[#0F294A] border-[#0F294A] text-white"
                      : "bg-white border-slate-300 text-slate-700"
                  }`}
                >
                  جدولة النشر بتاريخ ووقت المحاضرة
                </button>
              </div>
              {publishMode === "schedule" && (
                <input
                  type="datetime-local"
                  value={scheduledDateTime}
                  onChange={(e) => setScheduledDateTime(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white font-mono-num text-xs"
                />
              )}
            </div>

            <div className="space-y-2">
              <div className="font-bold text-[#0F294A]">عدد محاولات الاختبار المعتمدة للدرجة:</div>
              <select
                value={maxQuizAttempts}
                onChange={(e) => setMaxQuizAttempts(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white font-bold text-slate-800"
              >
                <option value={1}>محاولة واحدة معتمدة</option>
                <option value={2}>محاولتان معتمدتان (وبعدها تدريب دون تغيير الدرجة)</option>
                <option value={3}>3 محاولات معتمدة</option>
                <option value={0}>تدريب مفتوح</option>
              </select>
            </div>
          </div>

          {/* Doctor Controls for Generated Student Activities Before Publish */}
          <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/40 space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-bold text-[#0F294A]">
                ضبط ومراجعة الأنشطة التوليدية (تعمل دون إنترنت):
              </div>
              <button
                type="button"
                onClick={() => setShowGeneratedPreview((v) => !v)}
                className="px-3 py-1 rounded-lg border border-emerald-300 bg-white text-emerald-900 font-bold"
              >
                {showGeneratedPreview ? "إخفاء المراجعة" : "مراجعة الأنشطة المولّدة"}
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {[
                { key: "enableGraduatedWriting" as const, label: "بناء الكتابة المتدرج" },
                { key: "enableDictation" as const, label: "إملاء مسموع" },
                { key: "enableInteractiveDialogue" as const, label: "الحوار التفاعلي" },
                { key: "enableMediation" as const, label: "عبّر بطريقتك ونقل المعنى" },
              ].map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() =>
                    setActivityConfig((prev) => ({ ...prev, [item.key]: !prev[item.key] }))
                  }
                  className={`p-2.5 rounded-xl border font-bold text-right flex items-center justify-between gap-2 ${
                    activityConfig[item.key]
                      ? "bg-white border-emerald-400 text-emerald-900"
                      : "bg-slate-100 border-slate-200 text-slate-500"
                  }`}
                >
                  <span>{item.label}</span>
                  <span>{activityConfig[item.key] ? "مفعّل ✓" : "مطفأ"}</span>
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <label className="block space-y-1">
                <span className="font-bold text-slate-700">عدد مراحل الكتابة:</span>
                <select
                  value={activityConfig.writingStageCount}
                  onChange={(e) =>
                    setActivityConfig((prev) => ({
                      ...prev,
                      writingStageCount: Number(e.target.value) as 2 | 4 | 6,
                    }))
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white font-bold"
                >
                  <option value={2}>مرحلان (مركّزة)</option>
                  <option value={4}>4 مراحل (متوازنة)</option>
                  <option value={6}>6 مراحل (تدرج كامل)</option>
                </select>
              </label>
              <label className="block space-y-1">
                <span className="font-bold text-slate-700">عدد تبادلات الحوار:</span>
                <select
                  value={activityConfig.dialogueTurnLimit}
                  onChange={(e) =>
                    setActivityConfig((prev) => ({
                      ...prev,
                      dialogueTurnLimit: Number(e.target.value) as 3 | 4 | 6,
                    }))
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white font-bold"
                >
                  <option value={3}>3 تبادلات سريعة</option>
                  <option value={4}>4 تبادلات قياسية</option>
                  <option value={6}>6 تبادلات موسّعة</option>
                </select>
              </label>
            </div>

            {showGeneratedPreview && (() => {
              const hydrated = hydrateLessonPackage({ ...draftLesson, activityConfig });
              return (
                <div className="p-3 rounded-xl bg-white border border-slate-200 space-y-2 text-[11px]">
                  <div>
                    <strong className="text-[#0F294A]">عينة الكتابة (المرحلة 1): </strong>
                    <span className="font-en text-slate-800">
                      {hydrated.writingPack?.missingWord.sentenceWithBlankEn}
                    </span>
                  </div>
                  <div>
                    <strong className="text-[#0F294A]">عينة الإملاء المسموع: </strong>
                    <span className="font-en text-slate-800">
                      {hydrated.dictationItems?.map((d) => d.expectedEn).join(" · ")}
                    </span>
                  </div>
                  <div>
                    <strong className="text-[#0F294A]">مهمة عبّر بطريقتك: </strong>
                    <span className="text-slate-700">{hydrated.mediationTask?.promptAr}</span>
                  </div>
                </div>
              );
            })()}
          </div>

          {/* Unit Summary Card */}
          <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-900">{draftLesson.titleAr}</span>
              <span className="text-xs font-bold text-emerald-800">
                {draftLesson.cefr === "A1"
                  ? "مبتدئ"
                  : draftLesson.cefr === "A2"
                  ? "مبتدئ متقدم"
                  : draftLesson.cefr === "B1"
                  ? "متوسط"
                  : draftLesson.cefr === "B2"
                  ? "فوق المتوسط"
                  : "متقدم"}
              </span>
            </div>
            <div className="font-en text-xs text-slate-600">{draftLesson.titleEn}</div>
            <div className="text-[11px] text-slate-500">
              {draftLesson.vocabulary.length} مفردات مستخرجة · {draftLesson.questions.length} أسئلة · حفظ الأصل في الأرشيف
            </div>
          </div>

          {/* Listening & Reading Passage */}
          <div className="space-y-2">
            <div className="text-xs font-bold text-slate-700">مقطع الاستماع والقراءة:</div>
            <div className="p-4 rounded-xl border border-slate-200 bg-white font-en text-xs leading-relaxed text-slate-800 max-h-48 overflow-y-auto" dir="ltr">
              {draftLesson.listeningPassage}
            </div>
          </div>

          {/* Extracted Vocabulary Items */}
          <div className="space-y-2">
            <div className="text-xs font-bold text-slate-700">المفردات المستخرجة:</div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {draftLesson.vocabulary.slice(0, 8).map((v) => (
                <div key={v.id} className="p-2.5 rounded-lg border border-slate-200 bg-slate-50 text-xs">
                  <div className="font-en font-bold text-[#0F294A]">{v.word}</div>
                  <div className="text-slate-600 mt-0.5">{v.arabicMeaning}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Grammar Rule */}
          <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/50 space-y-1.5 text-xs">
            <div className="font-bold text-emerald-950">
              القاعدة المستخرجة: {draftLesson.grammarRule.titleAr}
            </div>
            <div className="text-slate-700">{draftLesson.grammarRule.explanationAr}</div>
          </div>

          {/* Navigation */}
          <div className="flex justify-between pt-4 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setStep(2)}
              className="min-h-[44px] px-5 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-1.5"
            >
              <ArrowRight className="w-4 h-4" />
              <span>السابق للتعديل</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setDraftLesson(null);
                setRawText("");
                resetFileState();
                setPublishedDone(false);
                setStep(1);
              }}
              className="min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100"
            >
              تحويل وحدة جديدة
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
