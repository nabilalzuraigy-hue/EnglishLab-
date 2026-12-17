import React, { useMemo, useState } from "react";
import {
  CheckCircle2,
  Eye,
  FileText,
  Pencil,
  Send,
  Sparkles,
  Trash2,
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
  const availableSubjects = useMemo(() => {
    if (user.role === "admin") return subjects;
    return subjects.filter(
      (s) => !user.assignedSubjectIds || user.assignedSubjectIds.includes(s.id)
    );
  }, [subjects, user]);

  const [subjectId, setSubjectId] = useState(availableSubjects[0]?.id || subjects[0]?.id || "");
  const selectedSubject =
    availableSubjects.find((s) => s.id === subjectId) || availableSubjects[0] || subjects[0];

  const [year, setYear] = useState<1 | 2 | 3 | 4>(selectedSubject?.year || 1);
  const [semester, setSemester] = useState<1 | 2>(selectedSubject?.semester || 1);
  const [cefr, setCefr] = useState<CefrLevel>(selectedSubject?.cefrTarget || "A2");
  const [difficulty, setDifficulty] = useState("متدرجة (4 سهل + 4 متوسط + 2 صعب)");
  const [rawText, setRawText] = useState("");
  const [converting, setConverting] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [draftLesson, setDraftLesson] = useState<LessonPackage | null>(null);
  const [publishedDone, setPublishedDone] = useState(false);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setRawText(reader.result);
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  const handleConvert = async () => {
    if (!selectedSubject || rawText.trim().length < 20) {
      setStatusNotice("يرجى لصق نص المحاضرة أو رفع ملف نصي (20 حرفاً على الأقل).");
      return;
    }

    setConverting(true);
    setPublishedDone(false);
    setStatusNotice(null);

    // Save raw lecture text automatically to current month's archive first
    onSaveRawToArchive(rawText, selectedSubject, `${selectedSubject.nameEn} - نص محاضرة أصلي`);

    const cacheKey = `conv_${selectedSubject.id}_${cefr}_${hashString(rawText.trim())}`;
    if (geminiCache[cacheKey]) {
      const cachedLesson = geminiCache[cacheKey] as LessonPackage;
      onConsumeGeminiQuota(cacheKey, cachedLesson, true);
      setDraftLesson(cachedLesson);
      setStatusNotice("تم استرجاع التحويل من الذاكرة المخبأة (Cache) دون استهلاك الرصيد اليومي.");
      setConverting(false);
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
            titleEn: g.titleEn || `${selectedSubject.nameEn}: Converted Unit`,
            titleAr: g.titleAr || `${selectedSubject.nameAr}: وحدة محوّلة`,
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
          setStatusNotice("تم التحويل الذكي عبر Gemini مرة واحدة بنجاح! يمكنك التعديل والاعتماد الآن.");
          setConverting(false);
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
    setDraftLesson(fallback);
    setStatusNotice(
      !isOnline
        ? "تم التحويل عبر المحرك المحلي أوفلاين (حُفظ الأصل في الأرشيف)."
        : geminiRemaining <= 0
        ? "انتهى الرصيد المجاني (5/5) لليوم — تم التحويل عبر المحرك المحلي ويعود الرصيد غداً."
        : "تعذّر الوصول للخادم السحابي حالياً — تم التحويل عبر المحرك المحلي لضمان استمرارية عملك."
    );
    setConverting(false);
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-[#0F294A] flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-emerald-700" />
              محوّل المقرر الجامعي الذكي (للدكتور والأدمن فقط)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              المحتوى العلمي يبقى كما هو 100% — يتحول مرة واحدة إلى حزمة تفاعلية خفيفة تذاكر أوفلاين مراراً.
            </p>
          </div>
          <span className="text-xs font-semibold text-[#0F294A] bg-slate-100 px-3 py-1.5 rounded-lg tabular-nums">
            رصيد Gemini اليوم: {geminiRemaining}/5
          </span>
        </div>

        {/* Form Controls */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">المادة</label>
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
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-slate-50"
            >
              {availableSubjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.nameEn} — {s.nameAr}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">السنة والفصل</label>
            <div className="grid grid-cols-2 gap-1.5">
              <select
                value={year}
                onChange={(e) => setYear(Number(e.target.value) as 1 | 2 | 3 | 4)}
                className="px-2.5 py-2 rounded-xl border border-slate-200 text-xs bg-slate-50"
              >
                <option value={1}>سنة أولى</option>
                <option value={2}>سنة ثانية</option>
                <option value={3}>سنة ثالثة</option>
                <option value={4}>سنة رابعة</option>
              </select>
              <select
                value={semester}
                onChange={(e) => setSemester(Number(e.target.value) as 1 | 2)}
                className="px-2.5 py-2 rounded-xl border border-slate-200 text-xs bg-slate-50"
              >
                <option value={1}>فصل أول</option>
                <option value={2}>فصل ثاني</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">مستوى CEFR</label>
            <select
              value={cefr}
              onChange={(e) => setCefr(e.target.value as CefrLevel)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-slate-50"
            >
              <option value="A1">A1 مبتدئ</option>
              <option value="A2">A2 أساسي</option>
              <option value="B1">B1 متوسط</option>
              <option value="B2">B2 فوق المتوسط</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">توزيع الأسئلة</label>
            <input
              type="text"
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-slate-50"
            />
          </div>
        </div>

        {/* Input Text or File */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="text-xs font-bold text-slate-800">
              نص المحاضرة أو المذكرة الجامعية (يُحفظ الأصل تلقائياً في الأرشيف الشهري):
            </label>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setRawText(SAMPLE_LECTURE)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs font-semibold text-[#0F294A] hover:bg-slate-100"
              >
                إدراج نص محاضرة تجريبي
              </button>
              <label className="px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer flex items-center gap-1.5">
                <Upload className="w-3.5 h-3.5" /> رفع ملف نصي (.txt/.md)
                <input type="file" accept=".txt,.md" onChange={handleFileUpload} className="hidden" />
              </label>
            </div>
          </div>

          <textarea
            rows={5}
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            placeholder="الصق هنا فقرة من كتاب الجامعة أو ملخص الدكتور..."
            className="font-en w-full p-3.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-[#0F294A]"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          {statusNotice ? (
            <span className="text-xs text-emerald-800 font-semibold">{statusNotice}</span>
          ) : (
            <span className="text-xs text-slate-500">
              الذكاء يقترح والدكتور يراجع ويعتمد قبل النشر للطلاب.
            </span>
          )}

          <button
            type="button"
            disabled={converting || rawText.trim().length < 20}
            onClick={handleConvert}
            className="min-h-[44px] px-6 py-2.5 rounded-xl bg-[#0F294A] text-white text-sm font-semibold hover:bg-blue-950 disabled:opacity-40 flex items-center gap-2"
          >
            <Sparkles className="w-4 h-4" />
            {converting ? "جاري استخراج الدرس..." : "تحويل إلى وحدة تفاعلية"}
          </button>
        </div>
      </div>

      {/* BEFORE VS AFTER + PREVIEW & PUBLISH */}
      {draftLesson && (
        <div className="space-y-5">
          {/* Before vs After Comparison */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-2">
              <div className="text-xs font-bold text-slate-500 flex items-center gap-1.5">
                <FileText className="w-4 h-4" /> قبل التحويل: نص جامد تقليدي
              </div>
              <p className="font-en text-xs text-slate-600 leading-relaxed line-clamp-5">
                {draftLesson.rawSourceText}
              </p>
            </div>

            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 space-y-2">
              <div className="text-xs font-bold text-emerald-800 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" /> بعد التحويل: حزمة تفاعلية خفيفة ({draftLesson.bundleSizeKb} KB)
              </div>
              <div className="text-xs text-slate-700 space-y-1">
                <div>· {draftLesson.listeningSentences.length} جمل استماع وترديد (US/UK)</div>
                <div>· {draftLesson.vocabulary.length} مفردات بمعانيها العربية وأمثلة من النص</div>
                <div>· قاعدة نحوية + {draftLesson.dialogue.length} تبادلات حوار + سؤال تلخيص</div>
                <div>· {draftLesson.questions.length} أسئلة اختبار متدرجة الصعوبة</div>
              </div>
            </div>
          </div>

          {/* Interactive Editor before Publishing */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-bold text-[#0F294A] flex items-center gap-2">
                <Pencil className="w-4 h-4 text-emerald-700" />
                معاينة وتعديل المحتوى قبل الاعتماد
              </h3>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => onPreviewLesson(draftLesson)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-[#0F294A] hover:bg-slate-50 flex items-center gap-1.5"
                >
                  <Eye className="w-4 h-4" /> معاينة كما يراها الطالب
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onPublishLesson(draftLesson);
                    setPublishedDone(true);
                  }}
                  className="px-5 py-2 rounded-xl bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800 flex items-center gap-1.5"
                >
                  <Send className="w-4 h-4" />
                  {publishedDone ? "تم النشر والأرشفة!" : "اعتماد ونشر الحزمة الخفيفة"}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  عنوان الوحدة بالعربية
                </label>
                <input
                  type="text"
                  value={draftLesson.titleAr}
                  onChange={(e) =>
                    setDraftLesson({ ...draftLesson, titleAr: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  شرح القاعدة (سطرين)
                </label>
                <input
                  type="text"
                  value={draftLesson.grammarRule.explanationAr}
                  onChange={(e) =>
                    setDraftLesson({
                      ...draftLesson,
                      grammarRule: {
                        ...draftLesson.grammarRule,
                        explanationAr: e.target.value,
                      },
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                />
              </div>
            </div>

            {/* Editable Questions Preview */}
            <div className="space-y-2">
              <div className="text-xs font-bold text-slate-800">
                الأسئلة المستخرجة ({draftLesson.questions.length}):
              </div>
              <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                {draftLesson.questions.map((q, idx) => (
                  <div
                    key={q.id}
                    className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 flex items-start justify-between gap-3"
                  >
                    <div className="space-y-1 flex-1">
                      <div className="text-[11px] text-slate-500">
                        س{idx + 1} · {q.type.toUpperCase()} ·{" "}
                        {q.difficulty === "easy"
                          ? "سهل"
                          : q.difficulty === "medium"
                          ? "متوسط"
                          : "صعب"}
                      </div>
                      <input
                        type="text"
                        value={q.promptEn}
                        onChange={(e) => {
                          const nextQs = [...draftLesson.questions];
                          nextQs[idx] = { ...q, promptEn: e.target.value };
                          setDraftLesson({ ...draftLesson, questions: nextQs });
                        }}
                        className="font-en w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold"
                      />
                      <div className="text-[11px] text-emerald-800">
                        الإجابة الصحيحة: <span className="font-en font-bold">{q.correctAnswer}</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setDraftLesson({
                          ...draftLesson,
                          questions: draftLesson.questions.filter((_, i) => i !== idx),
                        })
                      }
                      className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50"
                      title="حذف السؤال"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
