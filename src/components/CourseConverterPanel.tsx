import React, { useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Eye,
  FileText,
  Paperclip,
  RotateCcw,
  Send,
  Sparkles,
  Upload,
} from "lucide-react";
import {
  CefrLevel,
  LessonPackage,
  Subject,
  UserAccount,
} from "../types/englishlab";
import {
  buildLocalFallbackLesson,
  hashString,
} from "../services/geminiClient";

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
  const isHead = user.code === "HEAD-001" || user.isHeadOfDept === true || user.badges.includes("رئيس القسم");

  // Doctors see their assigned subjects only; Head of Dept can see all subjects
  const availableSubjects = useMemo(() => {
    if (isHead) return subjects;
    return subjects.filter(
      (s) => !user.assignedSubjectIds || user.assignedSubjectIds.includes(s.id)
    );
  }, [subjects, user, isHead]);

  const [step, setStep] = useState<1 | 2 | 3>(1);

  const [subjectId, setSubjectId] = useState(availableSubjects[0]?.id || subjects[0]?.id || "");
  const selectedSubject =
    availableSubjects.find((s) => s.id === subjectId) || availableSubjects[0] || subjects[0];

  const [year, setYear] = useState<1 | 2 | 3 | 4>(selectedSubject?.year || 1);
  const [semester, setSemester] = useState<1 | 2>(selectedSubject?.semester || 1);
  const [cefr, setCefr] = useState<CefrLevel>(selectedSubject?.cefrTarget || "A2");
  const [unitTitleAr, setUnitTitleAr] = useState("");
  const [difficulty, setDifficulty] = useState("متدرجة (4 سهل + 4 متوسط + 2 صعب)");

  // File Upload & Raw Text State
  const [selectedFileMeta, setSelectedFileMeta] = useState<{
    name: string;
    sizeKb: number;
    type: string;
  } | null>(null);
  const [rawText, setRawText] = useState("");
  const [fileReadNotice, setFileReadNotice] = useState<string | null>(null);

  const [converting, setConverting] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [draftLesson, setDraftLesson] = useState<LessonPackage | null>(null);
  const [publishedDone, setPublishedDone] = useState(false);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setSelectedFileMeta({
      name: file.name,
      sizeKb: Math.max(1, Math.round(file.size / 1024)),
      type: file.type || "file",
    });
    setFileReadNotice(null);

    const ext = file.name.split(".").pop()?.toLowerCase();
    if (ext === "txt" || ext === "md") {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === "string") {
          setRawText(reader.result);
        }
      };
      reader.readAsText(file);
    } else {
      // For PDF, Word docx, images: attempt readable text extraction, otherwise clear Arabic fallback
      const reader = new FileReader();
      reader.onload = () => {
        const text = typeof reader.result === "string" ? reader.result : "";
        const printable = text.replace(/[^\x20-\x7E\u0600-\u06FF\n\r\t]/g, " ").replace(/\s{3,}/g, " ").trim();
        if (printable.length > 60 && !printable.startsWith("%PDF") && !printable.includes("PK")) {
          setRawText(printable);
        } else {
          setFileReadNotice(
            "تعذّر استخراج النص تلقائياً من هذا الملف لأن تنسيقه مصوّر أو منسّق. تم حفظ الملف بنجاح، ويمكنك نسخ النص المهم ولصقه في المربع أدناه للمتابعة."
          );
        }
      };
      reader.onerror = () => {
        setFileReadNotice(
          "تعذّر قراءة هذا الملف على المتصفح. يرجى لصق نص المحاضرة في المربع أدناه للمتابعة."
        );
      };
      reader.readAsText(file);
    }
    e.target.value = "";
  };

  const handleConvert = async () => {
    if (!selectedSubject || rawText.trim().length < 15) {
      setStatusNotice("يرجى إدخال نص المحاضرة أو رفع ملف المادة (15 حرفاً على الأقل).");
      return;
    }

    setConverting(true);
    setPublishedDone(false);
    setStatusNotice(null);

    // Save raw lecture text automatically to current month's archive first
    const unitLabel = unitTitleAr.trim() || `${selectedSubject.nameEn} - نص المادة الأصلي`;
    onSaveRawToArchive(rawText, selectedSubject, unitLabel);

    const cacheKey = `conv_${selectedSubject.id}_${cefr}_${hashString(rawText.trim())}`;
    if (geminiCache[cacheKey]) {
      const cachedLesson = geminiCache[cacheKey] as LessonPackage;
      onConsumeGeminiQuota(cacheKey, cachedLesson, true);
      setDraftLesson(cachedLesson);
      setStatusNotice("تم تجهيز الدرس بنجاح من النسخة المحفوظة مسبقاً.");
      setConverting(false);
      setStep(3);
      return;
    }

    if (isOnline && geminiRemaining > 0) {
      try {
        const resp = await fetch("/api/gemini/convert-course", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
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

        if (resp.ok) {
          const data = await resp.json();
          const g = data.lesson;
          const packaged: LessonPackage = {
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
          };
          onConsumeGeminiQuota(cacheKey, packaged, false);
          setDraftLesson(packaged);
          setStatusNotice("تم تجهيز الدرس التفاعلي بنجاح! راجع المحتوى ثم اعتمده للنشر.");
          setConverting(false);
          setStep(3);
          return;
        }
      } catch {
        // Fallback handled below
      }
    }

    const fallback = buildLocalFallbackLesson({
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
              المحتوى العلمي لا يتغير 100% — يتحول في 3 خطوات بسيطة إلى وحدة تفاعلية خفيفة تذاكر أوفلاين.
            </p>
          </div>
          <span className="text-xs font-semibold text-[#0F294A] bg-slate-100 px-3.5 py-1.5 rounded-xl tabular-nums">
            مرات إنشاء اليوم المتبقية: <strong>{geminiRemaining}/5</strong>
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
        <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5">
          <div className="border-b border-slate-100 pb-3">
            <h3 className="text-base font-bold text-[#0F294A]">الخطوة 1: تحديد المادة والوحدة</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              اختر المادة المسندة إليك وحدد السنة والمستوى المستهدف.
            </p>
          </div>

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

          <div className="flex justify-end pt-4 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setStep(2)}
              className="min-h-[48px] px-6 py-2.5 rounded-xl bg-[#0F294A] text-white text-xs font-bold hover:bg-blue-950 flex items-center gap-2"
            >
              <span>التالي: رفع ملف المادة</span>
              <ArrowLeft className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* ================= STEP 2: FILE UPLOAD & TEXT ================= */}
      {step === 2 && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5">
          <div className="border-b border-slate-100 pb-3">
            <h3 className="text-base font-bold text-[#0F294A]">الخطوة 2: رفع ملف المادة أو لصق النص</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              ارفع ملف المادة الخاص بك (PDF، Word، نصوص، أو صور صفحات) أو الصق نص المحاضرة مباشرة.
            </p>
          </div>

          {/* Big Clear Upload Button */}
          <div className="border-2 border-dashed border-slate-300 rounded-2xl p-6 text-center bg-slate-50/70 hover:bg-slate-100/70 transition-colors">
            <input
              type="file"
              id="course-file-input"
              accept=".pdf,.doc,.docx,.txt,.md,image/*"
              onChange={handleFileChange}
              className="hidden"
            />
            <label
              htmlFor="course-file-input"
              className="cursor-pointer flex flex-col items-center justify-center gap-3"
            >
              <div className="w-14 h-14 rounded-2xl bg-[#0F294A] text-white flex items-center justify-center shadow-md">
                <Upload className="w-7 h-7" />
              </div>
              <div>
                <div className="text-base font-extrabold text-[#0F294A]">
                  رفع ملف المادة
                </div>
                <div className="text-xs text-slate-500 mt-1">
                  يقبل PDF و Word و txt و md وصور صفحات المحاضرة
                </div>
              </div>
            </label>
          </div>

          {/* Chosen File Card */}
          {selectedFileMeta && (
            <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/70 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2.5">
                <Paperclip className="w-5 h-5 text-emerald-700 shrink-0" />
                <div>
                  <div className="font-bold text-slate-900">{selectedFileMeta.name}</div>
                  <div className="text-slate-500 tabular-nums">الحجم: {selectedFileMeta.sizeKb} كيلوبايت</div>
                </div>
              </div>
              <label
                htmlFor="course-file-input"
                className="cursor-pointer px-3.5 py-1.5 rounded-lg border border-slate-300 bg-white font-semibold text-slate-700 hover:bg-slate-50"
              >
                تغيير الملف
              </label>
            </div>
          )}

          {fileReadNotice && (
            <div className="p-3.5 rounded-xl border border-amber-200 bg-amber-50 text-xs text-amber-900 leading-relaxed font-semibold">
              {fileReadNotice}
            </div>
          )}

          {/* Textarea for Raw Text */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-slate-700">
                أو لصق النص يدوياً للمراجعة قبل التحويل:
              </label>
              <button
                type="button"
                onClick={() => setRawText(SAMPLE_LECTURE)}
                className="text-xs font-semibold text-emerald-700 hover:underline"
              >
                استخدام نص تجريبي جاهز
              </button>
            </div>
            <textarea
              rows={8}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder="الصق نص المحاضرة هنا بالإنجليزية مع أي شروحات أو أمثلة..."
              className="w-full p-4 rounded-2xl border border-slate-300 font-en text-sm text-slate-800 bg-slate-50/50 focus:outline-none focus:border-[#0F294A]"
            />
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
              disabled={converting || rawText.trim().length < 15}
              onClick={handleConvert}
              className="min-h-[48px] px-7 py-2.5 rounded-xl bg-emerald-700 text-white text-xs font-bold hover:bg-emerald-800 disabled:opacity-40 flex items-center gap-2 shadow-sm"
            >
              <Sparkles className="w-4 h-4" />
              <span>{converting ? "جارٍ التجهيز والتحويل..." : "التالي: تجهيز وتحويل الدرس"}</span>
              <ArrowLeft className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* ================= STEP 3: REVIEW & PUBLISH ================= */}
      {step === 3 && draftLesson && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-base font-bold text-[#0F294A]">الخطوة 3: مراجعة واعتماد الوحدة</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                تم استخراج النص والمفردات والقواعد والأسئلة. راجع واعتمد الدرس لفتحه لطلاب دفعتك.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onPreviewLesson(draftLesson)}
                className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-[#0F294A] hover:bg-slate-50 flex items-center gap-1.5"
              >
                <Eye className="w-4 h-4" />
                معاينة الدرس التفاعلي
              </button>
              <button
                type="button"
                disabled={publishedDone}
                onClick={() => {
                  onPublishLesson(draftLesson);
                  setPublishedDone(true);
                }}
                className="min-h-[42px] px-5 py-2 rounded-xl bg-emerald-700 text-white text-xs font-bold hover:bg-emerald-800 disabled:opacity-50 flex items-center gap-1.5 shadow-sm"
              >
                <Send className="w-4 h-4" />
                {publishedDone ? "تم الاعتماد والنشر بنجاح!" : "اعتماد ونشر الوحدة للطلاب"}
              </button>
            </div>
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
              {draftLesson.vocabulary.length} مفردات مستخرجة · {draftLesson.questions.length} أسئلة تدريبية · حفظ الأصل في الأرشيف
            </div>
          </div>

          {/* Listening & Reading Passage */}
          <div className="space-y-2">
            <div className="text-xs font-bold text-slate-700">مقطع الاستماع والقراءة:</div>
            <div className="p-4 rounded-xl border border-slate-200 bg-white font-en text-xs leading-relaxed text-slate-800 max-h-48 overflow-y-auto">
              {draftLesson.listeningPassage}
            </div>
          </div>

          {/* Extracted Vocabulary Items */}
          <div className="space-y-2">
            <div className="text-xs font-bold text-slate-700">المفردات الثماني المستخرجة:</div>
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
                setSelectedFileMeta(null);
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
