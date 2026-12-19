import {
  CohortStudentSummary,
  DictationItem,
  EnglishLabState,
  GraduatedWritingPack,
  LessonActivityConfig,
  LessonPackage,
  MediationTask,
  SkillKey,
  SkillTrend,
  SrsIntervalDays,
  StudentSkillProfile,
  StudentSkillSnapshot,
  WeeklyGoalOption,
} from "../types/englishlab";

export const SRS_SCHEDULE_DAYS: SrsIntervalDays[] = [1, 3, 7, 14, 30];

export function formatSrsIntervalAr(days: SrsIntervalDays): string {
  switch (days) {
    case 1:
      return "بعد يوم واحد";
    case 3:
      return "بعد 3 أيام";
    case 7:
      return "بعد أسبوع";
    case 14:
      return "بعد أسبوعين";
    case 30:
      return "بعد شهر";
  }
}

export function advanceSrsSchedule(
  currentDays: SrsIntervalDays | undefined,
  currentStepIndex: number | undefined,
  isCorrect: boolean
): { nextDays: SrsIntervalDays; nextStepIndex: number; graduated: boolean } {
  if (!isCorrect) {
    return { nextDays: 1, nextStepIndex: 0, graduated: false };
  }
  const idx =
    typeof currentStepIndex === "number"
      ? currentStepIndex
      : Math.max(0, SRS_SCHEDULE_DAYS.indexOf(currentDays || 1));
  const nextStepIndex = Math.min(SRS_SCHEDULE_DAYS.length - 1, idx + 1);
  const graduated = idx >= SRS_SCHEDULE_DAYS.length - 1;
  return {
    nextDays: SRS_SCHEDULE_DAYS[nextStepIndex],
    nextStepIndex,
    graduated,
  };
}

export function defaultActivityConfig(lesson?: LessonPackage): LessonActivityConfig {
  return {
    enableGraduatedWriting: lesson?.activityConfig?.enableGraduatedWriting ?? true,
    enableDictation: lesson?.activityConfig?.enableDictation ?? true,
    enableInteractiveDialogue: lesson?.activityConfig?.enableInteractiveDialogue ?? true,
    enableMediation: lesson?.activityConfig?.enableMediation ?? true,
    writingStageCount: lesson?.activityConfig?.writingStageCount ?? 6,
    dialogueTurnLimit: lesson?.activityConfig?.dialogueTurnLimit ?? 4,
  };
}

function splitSentencesSafe(text: string): string[] {
  return text
    .replace(/\n+/g, " ")
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 10);
}

export function buildWritingPackForLesson(lesson: LessonPackage): GraduatedWritingPack {
  if (lesson.writingPack) return lesson.writingPack;

  const sentences =
    lesson.listeningSentences.length >= 3
      ? lesson.listeningSentences
      : splitSentencesSafe(lesson.listeningPassage);
  const s1 = sentences[0] || "Students practice listening and reading daily.";
  const s2 = sentences[1] || "Consistent study builds strong academic confidence.";
  const s3 = sentences[2] || "Clear examples make difficult rules much easier.";

  const targetVocab = lesson.vocabulary[0] || {
    word: "practice",
    arabicMeaning: "الممارسة",
    example: s1,
  };
  const targetVocab2 = lesson.vocabulary[1] || targetVocab;
  const targetVocab3 = lesson.vocabulary[2] || targetVocab;

  // Stage 1: Fill missing word in sentence from text
  const s1Words = s1.split(/\s+/);
  const vocabMatchInS1 =
    s1Words.find(
      (tok) =>
        tok.replace(/[^a-zA-Z]/g, "").toLowerCase() ===
        targetVocab.word.toLowerCase()
    ) ||
    s1Words.find((tok) => tok.replace(/[^a-zA-Z]/g, "").length >= 5) ||
    s1Words[Math.min(2, s1Words.length - 1)] ||
    "practice";

  const cleanTargetWord = vocabMatchInS1.replace(/[^a-zA-Z'-]/g, "");
  const sentenceWithBlankEn = s1.replace(
    new RegExp(`\\b${cleanTargetWord.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i"),
    "______"
  );

  // Stage 2: Order words into sentence
  const rawOrderTokens = s2
    .replace(/[.!?]+$/, "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 7);
  const orderCorrect = `${rawOrderTokens.join(" ")}.`;
  const shuffledOrderWords = [...rawOrderTokens].sort((a, b) =>
    a.toLowerCase().localeCompare(b.toLowerCase())
  );

  // Stage 3: Order 3 sentences into coherent paragraph
  const orderedThree = [s1, s2, s3];
  const shuffledThree = [orderedThree[1], orderedThree[2], orderedThree[0]];

  // Stage 4: Write one sentence using given word
  const starterWord = targetVocab2.word;

  // Stage 5: Short paragraph using keywords and starters
  const keywords = lesson.vocabulary.slice(0, 3).map((v) => v.word);
  const starters = [
    lesson.kind === "story" ? "In this story, ..." : "In this unit, ...",
    "Most importantly, ...",
  ];

  // Stage 6: Free short writing (or alternate ending for stories)
  const isStory = lesson.kind === "story";
  const freePromptAr = isStory
    ? "كتابة حرة قصيرة: اكتب نهاية مختلفة مقترحة لهذه القصة في 3 إلى 4 جمل إنجليزية."
    : "كتابة حرة قصيرة: عبّر بأسلوبك في 3 إلى 4 جمل عن موضوع هذا الدرس وكيف تطبقه عملياً.";
  const freePromptEn = isStory
    ? `Write a different ending for "${lesson.titleEn}" in 3 short sentences.`
    : `Write 3 short sentences sharing your own idea about "${lesson.titleEn}".`;
  const freeModel = isStory
    ? `Instead of stopping early, the main character spoke calmly and checked every detail. Because of that choice, everyone worked together and solved the challenge before evening.`
    : `This unit teaches how ${keywords.join(", ")} work in clear English. When I practice these ideas daily in short sentences, my writing becomes accurate and confident.`;

  return {
    missingWord: {
      sentenceWithBlankEn:
        sentenceWithBlankEn.includes("______")
          ? sentenceWithBlankEn
          : `Students use ______ during class practice.`,
      fullSentenceEn: sentenceWithBlankEn.includes("______")
        ? s1
        : `Students use ${cleanTargetWord} during class practice.`,
      targetWord: cleanTargetWord,
      hintAr: `استمع أو راجع النص لتتذكر الكلمة (${targetVocab.arabicMeaning}).`,
    },
    wordOrder: {
      words:
        shuffledOrderWords.join(" ") === orderCorrect.replace(/\.$/, "") &&
        shuffledOrderWords.length > 1
          ? [shuffledOrderWords[shuffledOrderWords.length - 1], ...shuffledOrderWords.slice(0, -1)]
          : shuffledOrderWords,
      correctSentenceEn: orderCorrect,
      hintAr: "ابدأ بالفاعل ثم الفعل ثم التكملة.",
    },
    sentenceOrder: {
      sentences: shuffledThree,
      correctParagraphEn: orderedThree.join(" "),
      hintAr: "رتب الفكرة من البداية إلى التوضيح ثم النتيجة.",
    },
    guidedSentence: {
      targetWord: starterWord,
      starterEn: `Students ${starterWord} ...`,
      modelSentenceEn: targetVocab2.example || s2,
      hintAr: `وظّف كلمة (${starterWord} — ${targetVocab2.arabicMeaning}) في جملة كاملة مفيدة.`,
    },
    guidedParagraph: {
      keywords,
      starters,
      modelParagraphEn: `${starters[0].replace("...", "")}${s1} ${starters[1].replace("...", "")}${targetVocab3.example || s2}`,
      hintAr: "استخدم بدايتي الجمل والكلمات المفتاحية لكتابة فقرة من جملتين إلى ثلاث جمل.",
    },
    freeWriting: {
      promptAr: freePromptAr,
      promptEn: freePromptEn,
      modelEn: freeModel,
      keywords,
      isStoryEnding: isStory,
    },
  };
}

export function buildDictationItemsForLesson(lesson: LessonPackage): DictationItem[] {
  if (lesson.dictationItems && lesson.dictationItems.length > 0) {
    return lesson.dictationItems;
  }
  const v1 = lesson.vocabulary[0]?.word || "practice";
  const v2 = lesson.vocabulary[1]?.word || "syllabus";
  const s1 =
    lesson.listeningSentences[0] ||
    splitSentencesSafe(lesson.listeningPassage)[0] ||
    "Consistent daily review builds strong confidence.";
  const shortS1 =
    s1.split(/\s+/).length > 11 ? `${s1.split(/\s+/).slice(0, 9).join(" ").replace(/[.,;!?]+$/, "")}.` : s1;

  return [
    {
      id: `${lesson.id}-dic-1`,
      promptAr: "الكلمة الأولى: استمع جيداً واكتب الكلمة كما سمعتها:",
      expectedEn: v1,
      kind: "word",
    },
    {
      id: `${lesson.id}-dic-2`,
      promptAr: "الكلمة الثانية: استمع واكتب الكلمة بدقة:",
      expectedEn: v2,
      kind: "word",
    },
    {
      id: `${lesson.id}-dic-3`,
      promptAr: "جملة قصيرة من النص: استمع ثم اكتب الجملة كاملة:",
      expectedEn: shortS1,
      kind: "sentence",
    },
  ];
}

export function buildMediationTaskForLesson(lesson: LessonPackage): MediationTask {
  const keywords = lesson.vocabulary.slice(0, 3).map((v) => v.word);
  const vocabPairs = lesson.vocabulary
    .slice(0, 3)
    .map((v) => `${v.arabicMeaning} (${v.word})`);
  const defaultPoints =
    lesson.kind === "story"
      ? [
          `موضوع القصة: ${lesson.titleAr} حول موقف أو تحدٍ يمر به البطل.`,
          `أبرز المفاهيم والمفردات المستخدمة: ${vocabPairs.join(" · ") || "المفردات الأساسية"}.`,
          `النتيجة: معالجة الموقف بخطوات منظمة والتعبير عن الفكرة النهائية بأسلوبك.`,
        ]
      : [
          `محور الوحدة: ${lesson.titleAr} (${lesson.grammarRule.titleAr || "المفهوم الأساسي"}).`,
          `مفاهيم ومفردات مفتاحية للتوظيف: ${vocabPairs.join(" · ") || "المفردات الأساسية"}.`,
          `التطبيق العملي: إعادة صياغة الفكرة بأسلوبك دون نسخ الجمل كما هي.`,
        ];

  if (lesson.mediationTask) {
    return {
      ...lesson.mediationTask,
      keyPoints:
        lesson.mediationTask.keyPoints && lesson.mediationTask.keyPoints.length > 0
          ? lesson.mediationTask.keyPoints
          : defaultPoints,
    };
  }
  const sentences =
    lesson.listeningSentences.length > 0
      ? lesson.listeningSentences
      : splitSentencesSafe(lesson.listeningPassage);

  if (lesson.kind === "story") {
    return {
      taskType: "story_retell",
      promptAr:
        "عبّر بطريقتك: أخبر شخصاً لم يقرأ القصة بما حدث فيها بجملتين واضحتين من أسلوبك دون نسخ حرفي:",
      promptEn: `In your own words, tell a classmate what happened in "${lesson.titleEn}".`,
      keyPoints: defaultPoints,
      modelAnswer: `بدأت القصة بموقف محيّر يتعلق بـ (${keywords[0] || "الحدث"})، ثم تحقق البطل من التفاصيل بهدوء حتى حل المشكلة بنجاح.`,
      keywords,
    };
  }

  const mod = lesson.unitNumber % 3;
  if (mod === 1) {
    return {
      taskType: "explain_classmate",
      promptAr: "عبّر بطريقتك: اشرح الفكرة الرئيسية للدرس لزميلك بكلمات بسيطة من عندك:",
      promptEn: `Explain the main point of "${lesson.titleEn}" to a classmate in your own words.`,
      keyPoints: defaultPoints,
      modelAnswer:
        lesson.grammarRule.explanationAr ||
        `This unit shows how to use ${keywords[0] || "key patterns"} clearly in university sentences.`,
      keywords,
    };
  }
  if (mod === 2) {
    return {
      taskType: "transfer_ar_en",
      promptAr: "عبّر بطريقتك: انقل فكرة هذا الدرس لزميلك بوضوح وبصياغتك الخاصة:",
      promptEn: `Express the core idea in your own clear words:`,
      keyPoints: defaultPoints,
      modelAnswer:
        "المراجعة اليومية المنتظمة وتوظيف المفردات في جمل عملية تبني ثقة قوية قبل الاختبارات.",
      keywords,
    };
  }

  return {
    taskType: "summary_2_sentences",
    promptAr: "عبّر بطريقتك: لخّص النقاط الثلاث التالية في جملتين واضحتين من صياغتك:",
    promptEn: "Summarize the key points in two clear sentences in your own words.",
    keyPoints: defaultPoints,
    modelAnswer: sentences.slice(0, 2).join(" "),
    keywords,
  };
}

export function hydrateLessonPackage(lesson: LessonPackage): LessonPackage {
  return {
    ...lesson,
    activityConfig: defaultActivityConfig(lesson),
    writingPack: buildWritingPackForLesson(lesson),
    dictationItems: buildDictationItemsForLesson(lesson),
    mediationTask: buildMediationTaskForLesson(lesson),
  };
}

// =========================================================================
// WRITING SELF-CORRECTION EVALUATOR (COLOR-CODED BY ERROR TYPE)
// =========================================================================

export type WritingErrorType = "إملاء" | "قاعدة" | "ترتيب كلمات" | "كلمة غير مناسبة";

export interface WritingIssue {
  category: WritingErrorType;
  badgeColorClass: string;
  textColorClass: string;
  detailAr: string;
  token?: string;
}

export interface WritingEvaluationResult {
  passed: boolean;
  score: number;
  issues: WritingIssue[];
  highlightedTokens: Array<{ word: string; category?: WritingErrorType }>;
  correctedModelEn: string;
  encouragementAr: string;
}

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[m][n];
}

export function evaluateWritingWithCategories(
  rawInput: string,
  config: {
    expectedEn?: string;
    keywords?: string[];
    minWords?: number;
    allowArabic?: boolean;
  }
): WritingEvaluationResult {
  const input = rawInput.trim();
  const issues: WritingIssue[] = [];
  const tokenMap = new Map<number, WritingErrorType>();
  const words = input.split(/\s+/).filter(Boolean);
  const cleanWords = words.map((w) => w.toLowerCase().replace(/[^a-z0-9'-]/g, ""));
  const expected = (config.expectedEn || "").trim();
  const expectedCleanWords = expected
    .split(/\s+/)
    .map((w) => w.toLowerCase().replace(/[^a-z0-9'-]/g, ""))
    .filter(Boolean);

  if (!input || words.length < (config.minWords || 1)) {
    issues.push({
      category: "كلمة غير مناسبة",
      badgeColorClass: "bg-amber-100 border-amber-300 text-amber-900",
      textColorClass: "text-amber-800",
      detailAr: `الكتابة قصيرة جداً؛ اكتب ${config.minWords || 1} كلمات واضحة على الأقل.`,
    });
  }

  // 1. Check spelling errors against expected words and keywords
  const referencePool = Array.from(
    new Set([
      ...expectedCleanWords,
      ...(config.keywords || []).map((k) => k.toLowerCase().replace(/[^a-z0-9'-]/g, "")),
    ])
  ).filter((w) => w.length >= 3);

  cleanWords.forEach((cw, idx) => {
    if (!cw || cw.length < 3 || referencePool.includes(cw)) return;
    const closeMatch = referencePool.find((ref) => {
      const dist = levenshtein(cw, ref);
      return dist > 0 && dist <= (ref.length >= 6 ? 2 : 1);
    });
    if (closeMatch) {
      tokenMap.set(idx, "إملاء");
      issues.push({
        category: "إملاء",
        badgeColorClass: "bg-rose-100 border-rose-300 text-rose-900",
        textColorClass: "text-rose-700",
        detailAr: `خطأ إملائي في «${words[idx]}» — راجع الحروف القريبة من (${closeMatch}).`,
        token: words[idx],
      });
    }
  });

  // 2. Check common grammar rules (Arabic-English interference + basic English syntax)
  const lower = input.toLowerCase();
  const grammarHits: Array<{ rx: RegExp; msg: string; tok?: string }> = [
    {
      rx: /\b(he|she|it)\s+(go|come|write|read|study|speak|like|need|start|arrive|prepare|explain)\b/i,
      msg: "قاعدة المضارع: الفعل مع الفاعل المفرد (he/she/it) يحتاج إلى -s أو -es.",
    },
    {
      rx: /\b(does|did)\s+[a-z]+\s+[a-z]+(s|ed)\b/i,
      msg: "بعد does أو did يعود الفعل إلى أصله المجرد دون إضافات.",
    },
    {
      rx: /\bshould\s+to\b|\bmust\s+to\b/i,
      msg: "لا نضع كلمة to بعد should أو must مباشرة.",
    },
    {
      rx: /\bi\s+am\s+agree\b/i,
      msg: "الفعل agree لا يأخذ am قبله؛ الصواب I agree.",
    },
    {
      rx: /\balthough\b.*\bbut\b/i,
      msg: "في الإنجليزية لا نجمع although مع but في الجملة نفسها.",
    },
  ];
  for (const gh of grammarHits) {
    if (gh.rx.test(lower)) {
      issues.push({
        category: "قاعدة",
        badgeColorClass: "bg-indigo-100 border-indigo-300 text-indigo-900",
        textColorClass: "text-indigo-800",
        detailAr: gh.msg,
      });
    }
  }
  if (!config.allowArabic && /[a-zA-Z]/.test(input)) {
    if (/^[a-z]/.test(input) || (words.length >= 4 && !/[.!?]$/.test(input))) {
      issues.push({
        category: "قاعدة",
        badgeColorClass: "bg-indigo-100 border-indigo-300 text-indigo-900",
        textColorClass: "text-indigo-800",
        detailAr: "ابدأ الجملة الإنجليزية بحرف كبير وأنهِها بنقطة أو علامة ترقيم.",
      });
    }
  }

  // 3. Check word order when exact target sentence exists
  if (expectedCleanWords.length >= 3 && cleanWords.length >= 3) {
    const expSorted = [...expectedCleanWords].sort().join("|");
    const inpSorted = [...cleanWords].sort().join("|");
    if (expSorted === inpSorted && cleanWords.join(" ") !== expectedCleanWords.join(" ")) {
      issues.push({
        category: "ترتيب كلمات",
        badgeColorClass: "bg-orange-100 border-orange-300 text-orange-900",
        textColorClass: "text-orange-800",
        detailAr: "الكلمات صحيحة لكن ترتيبها يحتاج تعديلاً (الفاعل ← الفعل ← التكملة).",
      });
      cleanWords.forEach((cw, idx) => {
        if (cw !== expectedCleanWords[idx] && !tokenMap.has(idx)) {
          tokenMap.set(idx, "ترتيب كلمات");
        }
      });
    } else if (expectedCleanWords.length === 1) {
      // Single target word check (Dictation / missing word)
      const target = expectedCleanWords[0];
      if (!cleanWords.includes(target) && issues.every((i) => i.category !== "إملاء")) {
        issues.push({
          category: "كلمة غير مناسبة",
          badgeColorClass: "bg-amber-100 border-amber-300 text-amber-900",
          textColorClass: "text-amber-800",
          detailAr: `الكلمة المطلوبة تختلف عمّا كتبتَ — راجع سياق الجملة أو الصوت.`,
        });
      }
    }
  }

  // 4. Check target keywords coverage when free/guided
  if (config.keywords && config.keywords.length > 0 && !expected) {
    const matched = config.keywords.filter((k) => lower.includes(k.toLowerCase()));
    if (matched.length === 0) {
      issues.push({
        category: "كلمة غير مناسبة",
        badgeColorClass: "bg-amber-100 border-amber-300 text-amber-900",
        textColorClass: "text-amber-800",
        detailAr: `حاول توظيف كلمة على الأقل من كلمات الدرس (${config.keywords.slice(0, 2).join(" / ")}).`,
      });
    }
  }

  // Exact or near match bonus
  const exactExpectedMatch =
    expectedCleanWords.length > 0 &&
    cleanWords.join(" ") === expectedCleanWords.join(" ");

  let score = 96;
  if (expectedCleanWords.length > 0) {
    const overlap = expectedCleanWords.filter((w) => cleanWords.includes(w)).length;
    const baseRatio = overlap / expectedCleanWords.length;
    score = Math.round(baseRatio * 100);
    if (!exactExpectedMatch) {
      score = Math.min(88, Math.max(30, score - issues.length * 8));
    } else {
      score = issues.length === 0 ? 100 : Math.max(90, 100 - issues.length * 5);
    }
  } else {
    score = Math.max(40, Math.min(98, 92 - issues.length * 14 + Math.min(6, words.length >= 12 ? 6 : 0)));
  }

  const passed =
    expectedCleanWords.length === 1
      ? exactExpectedMatch && issues.filter((i) => i.category === "إملاء" || i.category === "كلمة غير مناسبة").length === 0
      : issues.length === 0 && score >= 80;

  return {
    passed,
    score,
    issues,
    highlightedTokens: words.map((w, idx) => ({
      word: w,
      category: tokenMap.get(idx),
    })),
    correctedModelEn: expected || input,
    encouragementAr: passed
      ? "ممتاز! كتابتك سليمة ومنظمة."
      : "حاول تعديل الخطأ بنفسك أولاً اعتماداً على الألوان والتلميح قبل إظهار الصواب.",
  };
}

// =========================================================================
// PHONEME & WORD STRESS DIAGNOSIS + MINIMAL PAIRS
// =========================================================================

export interface PhonemeDiagnosis {
  targetText: string;
  stressedDisplay: string;
  stressTipAr: string;
  focusSoundLabel: string;
  soundErrorTipAr: string;
  minimalPair: {
    wordA: string;
    wordB: string;
    diffAr: string;
  };
}

const STRESS_HINTS: Record<string, string> = {
  diligent: "DI·li·gent (النبر على المقطع الأول)",
  syllabus: "SYL·la·bus (النبر على المقطع الأول)",
  comprehension: "com·pre·HEN·sion (النبر قبل النهاية: HEN)",
  semester: "se·MES·ter (النبر على المقطع الثاني)",
  consistent: "con·SIS·tent (النبر على المقطع الثاني)",
  participate: "par·TI·ci·pate (النبر على المقطع الثاني)",
  aspiration: "as·pi·RA·tion (النبر على RA)",
  clarify: "CLA·ri·fy (النبر على المقطع الأول)",
  confident: "CON·fi·dent (النبر على المقطع الأول)",
  experience: "ex·PE·ri·ence (النبر على المقطع الثاني)",
  prescription: "pre·SCRIP·tion (النبر على SCRIP)",
  methodology: "me·tho·DO·lo·gy (النبر على DO)",
  portrait: "POR·trait (النبر على المقطع الأول)",
  accountability: "ac·coun·ta·BI·li·ty (النبر على BI)",
};

export function diagnosePhonemeAndStress(target: string, spoken?: string): PhonemeDiagnosis {
  const clean = target.trim().toLowerCase();
  const firstWord = clean.replace(/[^a-z\s]/g, "").split(/\s+/)[0] || clean;
  const spokenLower = (spoken || "").toLowerCase();

  let focusSoundLabel = "نبر الكلمة ووضوح الحروف الساكنة";
  let soundErrorTipAr =
    "انطق المقطع المنبور بصوت أوضح قليلاً من بقية المقاطع ولا تسرع في نهاية الكلمة.";
  let minimalPair = {
    wordA: "park",
    wordB: "bark",
    diffAr: "تختلفان في الصوت الأول: /p/ بهواء واضح مقابل /b/ باهتزاز الشفتين",
  };

  if (clean.includes("p")) {
    focusSoundLabel = "صوت /p/ المهموس (مع نفخ هوائي)";
    soundErrorTipAr = spokenLower.includes("b")
      ? "لاحظنا ميلاً لنطق /p/ مثل /b/! أخرج دفعة هواء قوية عند فتح الشفتين."
      : "احرص على إخراج هواء خفيف واضح مع حرف p حتى لا يبدو مثل b العربية.";
    minimalPair = {
      wordA: "pen",
      wordB: "ben",
      diffAr: "pen تبدأ بهواء واضح (/p/) بينما ben بدون هواء قوي (/b/)",
    };
  } else if (clean.includes("v")) {
    focusSoundLabel = "صوت /v/ المجهور (الأسنان العليا على الشفة السفلى)";
    soundErrorTipAr = spokenLower.includes("f")
      ? "سمعنا الصوت أقرب إلى /f/! حرّك الحبال الصوتية في الحلق وأنت تلمس شفتك السفلى."
      : "ثبّت الأسنان العليا على الشفة السفلى مع اهتزاز الصوت كي لا يتحول إلى f.";
    minimalPair = {
      wordA: "van",
      wordB: "fan",
      diffAr: "van فيها اهتزاز بالحنجرة (/v/) بينما fan مهموسة بالهواء فقط (/f/)",
    };
  } else if (clean.includes("th")) {
    focusSoundLabel = "صوت th (إخراج طرف اللسان بين الأسنان)";
    soundErrorTipAr =
      "أخرج طرف اللسان قليلاً بين الأسنان العليا والسفلى ولا تستبدله بـ s أو t أو z.";
    minimalPair = {
      wordA: "think",
      wordB: "sink",
      diffAr: "think بطرف اللسان (/θ/) مقابل sink بالصوت الصافِر (/s/)",
    };
  } else if (clean.includes("ch") || clean.includes("sh")) {
    focusSoundLabel = "الفرق بين ch (/tʃ/) و sh (/ʃ/)";
    soundErrorTipAr =
      "في ch نوقف الهواء لحظة ثم نطلقه (تش)، أما في sh فنمرره متواصلاً (ش).";
    minimalPair = {
      wordA: "cheap",
      wordB: "sheep",
      diffAr: "cheap تبدأ بحبس لحظي قبل الإطلاق (/tʃ/) و sheep مستمرة (/ʃ/)",
    };
  } else if (clean.includes("i") && clean.includes("e")) {
    focusSoundLabel = "طول العلة: قصير /ɪ/ مقابل طويل /iː/";
    soundErrorTipAr =
      "ميّز بين الكسرة الإنجليزية القصيرة والطويلة حتى لا يتغير معنى الكلمة.";
    minimalPair = {
      wordA: "live",
      wordB: "leave",
      diffAr: "live قصيرة وسريعة مقابل leave ممدودة الصوت",
    };
  }

  const stressedDisplay =
    STRESS_HINTS[firstWord] ||
    (firstWord.length > 6
      ? `${firstWord.slice(0, 2).toUpperCase()}·${firstWord.slice(2, Math.min(5, firstWord.length))}·${firstWord.slice(Math.min(5, firstWord.length))}`
      : `${firstWord.toUpperCase()} (مقطع واحد منبور)`);

  return {
    targetText: target,
    stressedDisplay,
    stressTipAr: STRESS_HINTS[firstWord]
      ? `نبر الكلمة الصحيح: ${STRESS_HINTS[firstWord]}`
      : "ركّز الضغط الصوتي على المقطع المميّز بالأحرف الكبيرة.",
    focusSoundLabel,
    soundErrorTipAr,
    minimalPair,
  };
}

// =========================================================================
// 7-SKILL CARD + ADAPTIVE PROFILE + DAILY PLAN
// =========================================================================

export const SEVEN_SKILL_META: Array<{
  key: SkillKey;
  labelAr: string;
}> = [
  { key: "writing", labelAr: "الكتابة" },
  { key: "reading", labelAr: "القراءة" },
  { key: "listening", labelAr: "الاستماع" },
  { key: "speaking", labelAr: "المحادثة" },
  { key: "pronunciation", labelAr: "النطق" },
  { key: "vocabulary", labelAr: "المفردات" },
  { key: "dictation", labelAr: "الإملاء" },
];

export function scoreToLevelLabelAr(score: number): string {
  if (score >= 85) return "متقن";
  if (score >= 70) return "جيد جداً";
  if (score >= 55) return "متقدم تدريجياً";
  return "يحتاج تدريب أكثر";
}

export function computeStudentSkillProfile(
  state: EnglishLabState,
  studentCode: string
): StudentSkillProfile {
  const existing = state.studentProfiles?.[studentCode];
  if (existing && existing.skills) return existing;

  const completions = state.completions.filter((c) => c.studentCode === studentCode);
  const cohort = state.cohortStudents.find((s) => s.code === studentCode);
  const avg = (vals: number[], fallback: number) =>
    vals.length > 0 ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : fallback;

  const writing = avg(
    completions.map((c) => c.writingScore ?? c.summaryScore),
    cohort?.avgSummary || 68
  );
  const reading = avg(
    completions.map((c) => c.readingScore ?? c.quizScore),
    cohort?.avgScore || 72
  );
  const listening = avg(
    completions.map((c) => c.quizScore),
    cohort?.avgScore || 70
  );
  const speaking = avg(
    completions.map((c) => c.dialogueScore),
    cohort?.avgDialogue || 70
  );
  const pronunciation = avg(
    completions.map((c) => c.pronunciationScore),
    cohort?.avgPronunciation || 69
  );
  const vocabSaved = state.dictionary.filter((d) => d.savedByStudent !== false).length;
  const vocabulary = Math.min(95, Math.max(55, 62 + vocabSaved * 5));
  const dictation = avg(
    completions.map((c) => c.dictationScore ?? Math.max(55, c.summaryScore - 4)),
    66
  );

  const now = new Date().toISOString().slice(0, 10);
  const mk = (score: number): StudentSkillSnapshot => ({
    score,
    previousScore: Math.max(40, score - 3),
    trend: "up",
    updatedAt: now,
  });

  return {
    skills: {
      writing: mk(writing),
      reading: mk(reading),
      listening: mk(listening),
      speaking: mk(speaking),
      pronunciation: mk(pronunciation),
      vocabulary: mk(vocabulary),
      dictation: mk(dictation),
    },
    trainingTier: "standard",
  };
}

export function updateProfileWithSignals(
  prev: StudentSkillProfile,
  updates: Partial<Record<SkillKey, number>>
): StudentSkillProfile {
  const now = new Date().toISOString().slice(0, 10);
  const nextSkills = { ...prev.skills };
  for (const [k, rawScore] of Object.entries(updates) as Array<[SkillKey, number]>) {
    if (typeof rawScore !== "number" || Number.isNaN(rawScore)) continue;
    const oldSnap = nextSkills[k] || { score: 65, previousScore: 65, trend: "flat" as SkillTrend, updatedAt: now };
    const blended = Math.round(oldSnap.score * 0.45 + rawScore * 0.55);
    const diff = blended - oldSnap.score;
    const trend: SkillTrend = diff >= 2 ? "up" : diff <= -2 ? "down" : "flat";
    nextSkills[k] = {
      score: Math.min(100, Math.max(25, blended)),
      previousScore: oldSnap.score,
      trend,
      updatedAt: now,
    };
  }
  return {
    ...prev,
    skills: nextSkills,
  };
}

export function buildAdaptiveDailyRecommendation(profile: StudentSkillProfile): {
  weakestSkills: SkillKey[];
  focusTitleAr: string;
  focusReasonAr: string;
  preferredStepHint: "writing" | "speaking" | "balanced";
} {
  const entries = SEVEN_SKILL_META.map((m) => ({
    key: m.key,
    labelAr: m.labelAr,
    score: profile.skills[m.key]?.score ?? 70,
  })).sort((a, b) => a.score - b.score);

  const weakest = entries[0];
  const second = entries[1];

  if (weakest.key === "writing" || weakest.key === "dictation") {
    return {
      weakestSkills: [weakest.key, second.key],
      focusTitleAr: `تركيز اليوم: تقوية ${weakest.labelAr} والإملاء`,
      focusReasonAr: `رصدنا أن ${weakest.labelAr} (${weakest.score}%) تحتاج دفعة إضافية — ستبدأ بمهام كتابة وإملاء قصيرة بعد مراجعة المستحق.`,
      preferredStepHint: "writing",
    };
  }

  if (weakest.key === "speaking" || weakest.key === "pronunciation") {
    return {
      weakestSkills: [weakest.key, second.key],
      focusTitleAr: `تركيز اليوم: تمارين ${weakest.labelAr} والحوار السريع`,
      focusReasonAr: `نبرّز لك اليوم الحوار التفاعلي ونطق الأزواج الصوتية لرفع مهارة ${weakest.labelAr} (${weakest.score}%).`,
      preferredStepHint: "speaking",
    };
  }

  return {
    weakestSkills: [weakest.key, second.key],
    focusTitleAr: `تركيز اليوم: خطة متوازنة تبدأ بمراجعة المستحق ثم ${weakest.labelAr}`,
    focusReasonAr: `مستواك متوازن جيداً؛ نقترح تعزيز ${weakest.labelAr} (${weakest.score}%) مع الحفاظ على سرعة الفهم.`,
    preferredStepHint: "balanced",
  };
}

export function computeProfileFromCohortSummary(st: CohortStudentSummary): StudentSkillProfile {
  const now = new Date().toISOString().slice(0, 10);
  const mk = (s: number, delta: number): StudentSkillSnapshot => ({
    score: Math.min(100, Math.max(30, s)),
    previousScore: Math.min(100, Math.max(30, s - delta)),
    trend: delta > 0 ? "up" : delta < 0 ? "down" : "flat",
    updatedAt: now,
  });
  return {
    skills: {
      writing: mk(st.avgSummary, 3),
      reading: mk(st.avgScore, 2),
      listening: mk(Math.round((st.avgScore + st.avgDialogue) / 2), 1),
      speaking: mk(st.avgDialogue, 4),
      pronunciation: mk(st.avgPronunciation, st.avgPronunciation >= 80 ? 3 : -2),
      vocabulary: mk(Math.round(st.avgScore * 0.95), 2),
      dictation: mk(Math.max(50, st.avgSummary - 3), 0),
    },
  };
}

export const WEEKLY_GOAL_OPTIONS: Array<{
  id: WeeklyGoalOption;
  labelAr: string;
  descAr: string;
  targetCount: number;
}> = [
  {
    id: "review_errors",
    labelAr: "تصفية 3 أخطاء متكررة",
    descAr: "إتمام مراجعة الأخطاء المستحقة دون استعجال",
    targetCount: 3,
  },
  {
    id: "master_words",
    labelAr: "حفظ وإتقان 6 كلمات وعبارات",
    descAr: "حفظ كلمات وعبارات جاهزة والتدرّب عليها",
    targetCount: 6,
  },
  {
    id: "dialogue_fluency",
    labelAr: "إتمام 3 حوارات بإعادة أسرع",
    descAr: "تقليل زمن الحوار وتحسين دقة النطق",
    targetCount: 3,
  },
  {
    id: "writing_practice",
    labelAr: "إنجاز 4 مهام كتابة وإملاء",
    descAr: "الكتابة المتدرجة وتصحيح الأخطاء ذاتياً",
    targetCount: 4,
  },
];
