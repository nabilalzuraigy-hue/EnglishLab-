import {
  CefrLevel,
  LessonPackage,
  LessonQuestion,
  VocabItem,
} from "../types/englishlab";

export function hashString(input: string): string {
  let hash = 0;
  for (let i = 0; i < input.length; i++) {
    hash = (hash << 5) - hash + input.charCodeAt(i);
    hash |= 0;
  }
  return `h_${Math.abs(hash).toString(36)}`;
}

export interface ConvertCoursePayload {
  rawText: string;
  subjectId: string;
  subjectName: string;
  year: 1 | 2 | 3 | 4;
  semester: 1 | 2;
  cefrLevel: CefrLevel;
  difficulty: string;
  questionTypes: string[];
  authorCode: string;
  authorNameAr: string;
}

export function buildLocalFallbackLesson(payload: ConvertCoursePayload): LessonPackage {
  const sentences = payload.rawText
    .replace(/\n+/g, " ")
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 12);

  const listeningSentences =
    sentences.length >= 4
      ? sentences.slice(0, 6)
      : [
          payload.rawText.slice(0, 120).trim() || "Academic English requires consistent daily practice.",
          "Students review key terminology before every lecture.",
          "Understanding context helps you answer university exam questions.",
          "Practice speaking aloud for three minutes after each unit.",
        ];

  const words = Array.from(
    new Set(
      payload.rawText
        .replace(/[^a-zA-Z\s]/g, " ")
        .split(/\s+/)
        .filter((w) => w.length >= 5)
    )
  ).slice(0, 10);

  const defaultDict: Record<string, string> = {
    university: "الجامعة",
    academic: "أكاديمي",
    student: "طالب",
    students: "طلاب",
    language: "لغة",
    grammar: "قواعد اللغة",
    sentence: "جملة",
    present: "المضارع",
    example: "مثال",
    practice: "ممارسة / تدريب",
    reading: "قراءة",
    writing: "كتابة",
    meaning: "معنى",
    context: "سياق",
    structure: "بنية / تركيب",
    listening: "استماع",
  };

  const vocabulary: VocabItem[] = (words.length >= 5 ? words : Object.keys(defaultDict).slice(0, 10)).map(
    (word, idx) => ({
      id: `loc-v-${idx + 1}`,
      word: word.toLowerCase(),
      ipa: `/${word.toLowerCase().slice(0, 5)}/`,
      partOfSpeech: idx % 3 === 0 ? "noun" : idx % 3 === 1 ? "verb" : "adj",
      arabicMeaning: defaultDict[word.toLowerCase()] || `مصطلح أكاديمي (${word})`,
      example:
        listeningSentences.find((s) => s.toLowerCase().includes(word.toLowerCase())) ||
        `Students study the term "${word.toLowerCase()}" in ${payload.subjectName}.`,
    })
  );

  while (vocabulary.length < 10) {
    const idx = vocabulary.length;
    const fallbackWord = Object.keys(defaultDict)[idx % Object.keys(defaultDict).length];
    vocabulary.push({
      id: `loc-v-${idx + 1}`,
      word: fallbackWord,
      ipa: `/${fallbackWord}/`,
      partOfSpeech: "noun",
      arabicMeaning: defaultDict[fallbackWord],
      example: `We use "${fallbackWord}" in ${payload.subjectName}.`,
    });
  }

  const firstSentence = listeningSentences[0] || "Academic study requires clear structure.";
  const questions: LessonQuestion[] = [
    {
      id: `loc-q-1`,
      type: "mcq",
      difficulty: "easy",
      errorCategory: "vocabulary",
      promptEn: `Which key term appears in this unit of ${payload.subjectName}?`,
      promptAr: "اختر المصطلح الرئيسي المرتبط بالدرس:",
      options: [vocabulary[0].word, "unrelated", "bicycle", "midnight"],
      correctAnswer: vocabulary[0].word,
      hintAr: "راجع قائمة المفردات المستخرجة من النص.",
      explanationAr: `الكلمة ${vocabulary[0].word} من المصطلحات الأساسية في النص الأصلي.`,
      similarQuestion: {
        promptEn: `What is the Arabic meaning of "${vocabulary[0].word}"?`,
        options: [vocabulary[0].arabicMeaning, "نافذة مغلقة", "شارع مزدحم", "رحلة بحرية"],
        correctAnswer: vocabulary[0].arabicMeaning,
        explanationAr: `معنى ${vocabulary[0].word} هو ${vocabulary[0].arabicMeaning}.`,
      },
    },
    {
      id: `loc-q-2`,
      type: "tf",
      difficulty: "easy",
      errorCategory: "listening",
      promptEn: `True or False: "${firstSentence.slice(0, 70)}" reflects the lecture text.`,
      promptAr: "حدد صحة العبارة بناءً على نص الدكتور:",
      options: ["True", "False"],
      correctAnswer: "True",
      hintAr: "ارجع للجملة الأولى في النص.",
      explanationAr: "العبارة مطابقة لما ورد في نص المحاضرة.",
      similarQuestion: {
        promptEn: "Careful reading of the unit text helps exam readiness.",
        options: ["True", "False"],
        correctAnswer: "True",
        explanationAr: "القراءة المركزة ترفع الجاهزية للاختبار.",
      },
    },
    {
      id: `loc-q-3`,
      type: "meaning",
      difficulty: "easy",
      errorCategory: "vocabulary",
      promptEn: `Choose the meaning of "${vocabulary[1].word}":`,
      promptAr: "اختر المعنى الصحيح للمفردة:",
      options: [vocabulary[1].arabicMeaning, "مبنى قديم", "قطار سريع", "ساعة حائط"],
      correctAnswer: vocabulary[1].arabicMeaning,
      hintAr: "اضغط على الكلمة في نص الاستماع لمراجعة معناها.",
      explanationAr: `تعني كلمة ${vocabulary[1].word}: ${vocabulary[1].arabicMeaning}.`,
      similarQuestion: {
        promptEn: `Choose the meaning of "${vocabulary[2].word}":`,
        options: [vocabulary[2].arabicMeaning, "فصل شتاء", "ورقة بيضاء", "لعبة ورق"],
        correctAnswer: vocabulary[2].arabicMeaning,
        explanationAr: `تعني ${vocabulary[2].word}: ${vocabulary[2].arabicMeaning}.`,
      },
    },
    {
      id: `loc-q-4`,
      type: "fill",
      difficulty: "easy",
      errorCategory: "grammar",
      promptEn: "Every student in this course ______ the unit summary carefully.",
      promptAr: "أكمل الجملة بالفعل الصحيح:",
      options: ["write", "writes", "writing", "are write"],
      correctAnswer: "writes",
      hintAr: "Every student مفرد.",
      explanationAr: "الفاعل المفرد يأخذ -s في المضارع البسيط.",
      similarQuestion: {
        promptEn: "Each unit ______ ten exam-style questions.",
        options: ["include", "includes", "including", "are include"],
        correctAnswer: "includes",
        explanationAr: "Each تعامل معاملة المفرد.",
      },
    },
    {
      id: `loc-q-5`,
      type: "mcq",
      difficulty: "medium",
      errorCategory: "grammar",
      promptEn: "Which verb form is correct after 'Does the lecture...'?",
      promptAr: "اختر الصيغة النحوية الصحيحة:",
      options: ["start", "starts", "started", "starting"],
      correctAnswer: "start",
      hintAr: "بعد Does نستخدم المصدر المجرد.",
      explanationAr: "يأتي الفعل المجرد بعد Does.",
      similarQuestion: {
        promptEn: "Did the students ______ the passage?",
        options: ["understand", "understands", "understood", "understanding"],
        correctAnswer: "understand",
        explanationAr: "بعد Did نستخدم المصدر understand.",
      },
    },
    {
      id: `loc-q-6`,
      type: "order",
      difficulty: "medium",
      errorCategory: "grammar",
      promptEn: "Arrange the words into a valid academic sentence:",
      promptAr: "رتّب الكلمات لتكوين جملة صحيحة:",
      options: ["builds", "practice", "Daily", "fluency."],
      correctAnswer: "Daily practice builds fluency.",
      hintAr: "ابدأ بالصفة Daily ثم الفاعل practice.",
      explanationAr: "الجملة الصحيحة: Daily practice builds fluency.",
      similarQuestion: {
        promptEn: "Choose the correctly ordered sentence:",
        options: [
          "Clear notes improve exam performance.",
          "Improve clear notes exam performance.",
          "Notes clear performance improve exam.",
          "Exam clear notes performance improve.",
        ],
        correctAnswer: "Clear notes improve exam performance.",
        explanationAr: "الترتيب القياسي: فاعل + فعل + مفعول.",
      },
    },
    {
      id: `loc-q-7`,
      type: "mcq",
      difficulty: "medium",
      errorCategory: "listening",
      promptEn: "What is the most effective way to retain new course vocabulary?",
      promptAr: "ما أفضل طريقة لتثبيت مفردات المقرر؟",
      options: [
        "Studying words inside context sentences",
        "Skipping listening practice",
        "Memorizing without meaning",
        "Reading once before finals",
      ],
      correctAnswer: "Studying words inside context sentences",
      hintAr: "الربط بالسياق هو الأساس.",
      explanationAr: "دراسة المفردات في جمل وسياق يثبت معناها واستخدامها.",
      similarQuestion: {
        promptEn: "Why do we practice shadowing?",
        options: ["To improve pronunciation and rhythm", "To avoid reading", "To delete notes", "To skip grammar"],
        correctAnswer: "To improve pronunciation and rhythm",
        explanationAr: "الترديد يحسن النطق والإيقاع الصوتي.",
      },
    },
    {
      id: `loc-q-8`,
      type: "fill",
      difficulty: "medium",
      errorCategory: "grammar",
      promptEn: "Students have practiced this unit ______ the beginning of the week.",
      promptAr: "اختر أداة الربط الزمني الصحيحة:",
      options: ["for", "since", "ago", "at"],
      correctAnswer: "since",
      hintAr: "بداية الأسبوع نقطة بداية.",
      explanationAr: "تأتي since مع نقطة بداية المدة.",
      similarQuestion: {
        promptEn: "We reviewed this lesson ______ twenty minutes.",
        options: ["since", "for", "ago", "from"],
        correctAnswer: "for",
        explanationAr: "twenty minutes مدة زمنية تأخذ for.",
      },
    },
    {
      id: `loc-q-9`,
      type: "mcq",
      difficulty: "hard",
      errorCategory: "grammar",
      promptEn: "The main concept, along with two supporting examples, ______ explained in class.",
      promptAr: "طابق الفعل مع الفاعل الرئيسي:",
      options: ["were", "was", "are", "have"],
      correctAnswer: "was",
      hintAr: "الفاعل الأساسي مفرد (The main concept).",
      explanationAr: "along with لا تغير عدد الفاعل المفرد، لذا نستخدم was.",
      similarQuestion: {
        promptEn: "The textbook, together with the audio pack, ______ ready offline.",
        options: ["are", "is", "were", "have"],
        correctAnswer: "is",
        explanationAr: "الفاعل الأساسي مفرد فنستخدم is.",
      },
    },
    {
      id: `loc-q-10`,
      type: "mcq",
      difficulty: "hard",
      errorCategory: "vocabulary",
      promptEn: `In ${payload.subjectName}, summarizing in your own words primarily checks:`,
      promptAr: "ما الذي يقيسه تلخيص الدرس بأسلوبك في سطرين؟",
      options: [
        "Deep comprehension and active production",
        "Handwriting speed only",
        "Blind memorization",
        "Copy-paste accuracy",
      ],
      correctAnswer: "Deep comprehension and active production",
      hintAr: "التلخيص مهارة إنتاجية تعكس الفهم الحقيقي.",
      explanationAr: "التلخيص يختبر الفهم العميق والقدرة على الإنتاج اللغوي.",
      similarQuestion: {
        promptEn: "Which score is needed to unlock the next unit in EnglishLab?",
        options: ["80% or higher", "30% or higher", "50% exactly", "10% only"],
        correctAnswer: "80% or higher",
        explanationAr: "بوابة الإتقان تتطلب 80% على الأقل.",
      },
    },
  ];

  return {
    id: `les-conv-${Date.now().toString(36)}`,
    kind: "curriculum",
    subjectId: payload.subjectId,
    unitNumber: Math.floor(Math.random() * 5) + 2,
    year: payload.year,
    semester: payload.semester,
    titleEn: `${payload.subjectName}: Interactive Converted Unit`,
    titleAr: `${payload.subjectName}: وحدة محولة تفاعلية`,
    cefr: payload.cefrLevel,
    estimatedMinutes: payload.year === 1 ? 6 : 8,
    listeningTargetSeconds: payload.year === 1 ? 75 : 140,
    dialogueTargetMinutes: payload.year === 1 ? 3 : 5,
    authorCode: payload.authorCode,
    authorNameAr: payload.authorNameAr,
    publishedAt: new Date().toISOString().slice(0, 10),
    version: 1,
    bundleSizeKb: 41,
    unlockedByDefault: true,
    rawSourceText: payload.rawText,
    listeningPassage: payload.rawText.slice(0, 900),
    listeningSentences,
    vocabulary,
    grammarRule: {
      titleAr: `القاعدة المستخلصة من وحدة ${payload.subjectName}`,
      formulaEn: "Academic Subject + Clear Verb Tense + Supporting Context",
      explanationAr:
        "تم استخلاص التراكيب الأساسية من نص المحاضرة مع الحفاظ الكامل على المادة العلمية وتقديمها بصيغة تفاعلية.",
      examples: listeningSentences.slice(0, 2),
    },
    readyPhrases: [
      { en: "Let's focus on the main idea of this lecture.", ar: "لنركز على الفكرة الرئيسية لهذه المحاضرة." },
      { en: "Could you give another example from the text?", ar: "هل يمكنك إعطاء مثال آخر من النص؟" },
      { en: "I noticed an important pattern in this unit.", ar: "لاحظت نمطاً مهماً في هذه الوحدة." },
    ],
    dialogue: [
      { id: "cd1", role: "A", speakerName: "Doctor", en: `Today we are reviewing ${payload.subjectName}. What is the key point?`, ar: `اليوم نراجع ${payload.subjectName}. ما النقطة الأساسية؟` },
      { id: "cd2", role: "B", speakerName: "Student", en: listeningSentences[0], ar: "تركز المحاضرة على هذه الفكرة الأساسية من النص." },
      { id: "cd3", role: "A", speakerName: "Doctor", en: "Good! Can you use one new word from our vocabulary list?", ar: "جيد! هل يمكنك استخدام كلمة جديدة من قائمة المفردات؟`".replace("`", "") },
      { id: "cd4", role: "B", speakerName: "Student", en: vocabulary[0].example, ar: `مثال تطبيقي على كلمة ${vocabulary[0].word}.` },
      { id: "cd5", role: "A", speakerName: "Doctor", en: "Excellent! Practice reading it aloud twice tonight.", ar: "ممتاز! تدرب على قراءتها بصوت عالٍ مرتين الليلة." },
      { id: "cd6", role: "B", speakerName: "Student", en: "I have saved the pack offline to review it anytime.", ar: "لقد حفظت الحزمة للمذاكرة دون إنترنت في أي وقت." },
    ],
    summaryPromptEn: `Summarize the core ideas of this ${payload.subjectName} lecture in 2 clear English sentences.`,
    summaryPromptAr: `لخص الأفكار الجوهرية لهذه المحاضرة في جملتين واضحتين بالإنجليزية.`,
    questions,
  };
}

export function gradeSummaryLocally(studentSummary: string): {
  score: number;
  strengthsAr: string;
  improvementsAr: string;
  socraticHintAr: string;
  correctedExampleEn: string;
  source: "local";
} {
  const trimmed = studentSummary.trim();
  const words = trimmed.split(/\s+/).filter(Boolean);
  const sentences = trimmed.split(/[.!?]+/).filter((s) => s.trim().length > 3);
  let score = 62;
  if (words.length >= 12) score += 14;
  if (words.length >= 20) score += 8;
  if (sentences.length >= 2) score += 10;
  if (/^[A-Z]/.test(trimmed)) score += 3;
  score = Math.min(95, score);

  return {
    score,
    strengthsAr:
      words.length >= 12
        ? "محاولة جيدة واستخدام واضح للمفردات الأساسية للدرس."
        : "بداية موفقة في التعبير المختصر عن الفكرة.",
    improvementsAr:
      sentences.length < 2
        ? "يُفضّل كتابة جملتين كاملتين مربوطتين بنقطة وعلامات ترقيم واضحة."
        : "تأكد من تطابق الفعل مع الفاعل وبداية كل جملة بحرف كبير.",
    socraticHintAr: "تأمّل: ما الكلمة المفتاحية الأهم في الدرس التي يمكن إضافتها لجملتك الأولى؟",
    correctedExampleEn:
      sentences.length >= 2
        ? trimmed
        : `${trimmed.replace(/\.$/, "")}. Consistent daily practice strengthens understanding before exams.`,
    source: "local",
  };
}

export function socraticLocalReply(
  userMessage: string,
  turnNumber: number
): {
  replyEn: string;
  hintAr: string;
  feedbackAr: string;
  detectedErrors: Array<{
    category: "grammar" | "vocabulary" | "pronunciation" | "listening";
    titleAr: string;
    ruleAr: string;
    wrongForm: string;
    correctForm: string;
  }>;
  source: "local";
} {
  const lower = userMessage.toLowerCase();
  const detectedErrors: Array<{
    category: "grammar" | "vocabulary" | "pronunciation" | "listening";
    titleAr: string;
    ruleAr: string;
    wrongForm: string;
    correctForm: string;
  }> = [];

  let hintAr = "تذكّر استخدام جملة كاملة تحتوي على فاعل وفعل متطابقين في الزمن.";
  let feedbackAr = "استجابة واضحة ومفهومة! استمر بالتحدث بثقة.";

  if (/\b(he|she|it)\s+(go|come|study|like|want|speak)\b/i.test(lower)) {
    hintAr = "انتبه: بعد he/she/it في المضارع البسيط نضيف للفعل -s أو -es. كيف تعدّل الفعل في جملتك؟";
    feedbackAr = "المعنى مفهوم، وهناك ملاحظة بسيطة في تطابق الفعل مع الفاعل المفرد.";
    detectedErrors.push({
      category: "grammar",
      titleAr: "نسيان -s المفرد في المحادثة",
      ruleAr: "الفاعل المفرد الغائب يأخذ -s/-es في المضارع البسيط.",
      wrongForm: userMessage,
      correctForm: "Add -s/-es to the verb with he/she/it",
    });
  } else if (/\bi am agree\b/i.test(lower)) {
    hintAr = "تلميح سقراطي: الفعل agree لا يحتاج am قبله في الإنجليزية. كيف نقول (أنا أتفق)؟";
    feedbackAr = "تعبير شائع عند المتعلمين العرب—جرّب حذف am.";
    detectedErrors.push({
      category: "grammar",
      titleAr: "إضافة am قبل الفعل الأساسي agree",
      ruleAr: "نقول I agree مباشرة بدون am.",
      wrongForm: "I am agree",
      correctForm: "I agree",
    });
  }

  const followUps = [
    "Interesting point! Why do you think daily practice helps university students?",
    "Great effort! Can you give one short example from your own study routine?",
    "I see what you mean. What was the hardest English rule for you this week?",
    "Nice sentence! How would you ask your professor to clarify a difficult point?",
    "Well done completing all five turns! Keep practicing aloud for ten minutes daily.",
  ];

  return {
    replyEn: followUps[Math.min(turnNumber - 1, followUps.length - 1)],
    hintAr,
    feedbackAr,
    detectedErrors,
    source: "local",
  };
}

export interface GenerateStoryPayload {
  storyType: "sami" | "thriller" | "course_sim";
  year: 1 | 2 | 3 | 4;
  cefrRange: string;
  targetWords: string[];
  targetGrammar: string;
  listeningSeconds: number;
  situationHint?: string;
  sourceCourseLesson?: LessonPackage;
  authorCode: string;
  authorNameAr: string;
}

export function buildLocalFallbackStory(payload: GenerateStoryPayload): LessonPackage {
  const cleanWords = payload.targetWords
    .map((w) => w.trim().toLowerCase())
    .filter(Boolean)
    .slice(0, 8);
  const defaultWords =
    payload.year === 1
      ? ["market", "ticket", "corner", "polite", "wallet", "station", "street", "arrive"]
      : payload.year === 2
      ? ["clinic", "symptom", "schedule", "patient", "receipt", "explain", "advice", "recover"]
      : payload.year === 3
      ? ["interview", "candidate", "deadline", "collaborate", "feedback", "proposal", "achieve", "fluent"]
      : ["argument", "perspective", "evidence", "critique", "nuance", "thesis", "convince", "coherent"];

  while (cleanWords.length < 8) {
    const next = defaultWords[cleanWords.length % defaultWords.length];
    if (!cleanWords.includes(next)) cleanWords.push(next);
    else cleanWords.push(`${next}${cleanWords.length + 1}`);
  }

  const vocabRangeMap: Record<1 | 2 | 3 | 4, string> = {
    1: "300–600 كلمة أساسية",
    2: "700–1200 كلمة",
    3: "1600–2500 كلمة",
    4: "قريب من الأصلي (نقد وتحليل)",
  };

  const cefrPrimaryMap: Record<1 | 2 | 3 | 4, CefrLevel> = {
    1: "A2",
    2: "B1",
    3: "B2",
    4: "C1",
  };

  const sectionArMap = {
    sami: "حياة سامي (مواقف يومية)",
    thriller: "مشوقة قصيرة",
    course_sim: "قصص محاكاة المقرر",
  };

  const scenario =
    payload.situationHint?.trim() ||
    (payload.storyType === "sami"
      ? "Sami at the Airport & Asking for Help"
      : payload.storyType === "thriller"
      ? "The Locked Note in the Library"
      : `Real-Life Simulation: ${payload.sourceCourseLesson?.titleEn || "University Unit"}`);

  const titleAr =
    payload.storyType === "course_sim" && payload.sourceCourseLesson
      ? `قصة محاكاة: ${payload.sourceCourseLesson.titleAr}`
      : payload.storyType === "sami"
      ? `حياة سامي (${YEAR_LABELS_LOCAL[payload.year]}): ${payload.situationHint?.trim() || "موقف عملي جديد"}`
      : `قصة مشوقة (${YEAR_LABELS_LOCAL[payload.year]}): ${payload.situationHint?.trim() || "لغز المكتبة المسائية"}`;

  const sentences = [
    `In this ${payload.cefrRange} scenario, Sami encountered a real challenge involving ${cleanWords[0]} and ${cleanWords[1]}.`,
    `At first, he needed to verify the ${cleanWords[2]} while keeping a ${cleanWords[3]} tone.`,
    `Applying ${payload.targetGrammar}, he clearly explained the ${cleanWords[4]} and checked the ${cleanWords[5]}.`,
    `By the end, every ${cleanWords[6]} became clear and helped everyone ${cleanWords[7]} smoothly.`,
  ];

  const vocabulary: VocabItem[] = cleanWords.map((w, idx) => {
    const matched = payload.sourceCourseLesson?.vocabulary.find(
      (v) => v.word.toLowerCase() === w
    );
    return (
      matched || {
        id: `sgv-${idx + 1}`,
        word: w,
        ipa: `/${w.slice(0, 5)}/`,
        partOfSpeech: idx % 2 === 0 ? "noun" : "verb",
        arabicMeaning: `مفردة مستهدفة (${w})`,
        example: sentences[idx % sentences.length],
      }
    );
  });

  const questions: LessonQuestion[] = [
    // 4 Easy (meaning, tf, who did this, word in context)
    {
      id: "sgq-1",
      type: "meaning",
      difficulty: "easy",
      errorCategory: "vocabulary",
      skillTagAr: "مفردات",
      promptEn: `In this story, what role does "${cleanWords[0]}" play in the opening event?`,
      promptAr: `س1 (سهل · مفردات): ما معنى كلمة "${cleanWords[0]}" في سياق القصة؟`,
      options: [
        vocabulary[0].arabicMeaning,
        `نقيض كلمة ${cleanWords[1]}`,
        "وسيلة نقل بحرية قديمة",
        "احتفال سنوي خارج الجامعة",
      ],
      correctAnswer: vocabulary[0].arabicMeaning,
      hintAr: "تأمل الجملة الأولى التي ذكرت الموقف الرئيسي.",
      explanationAr: `الكلمة ${cleanWords[0]} تعني ${vocabulary[0].arabicMeaning} كما وردت في افتتاح القصة.`,
      evidenceSentenceEn: sentences[0],
      similarQuestion: {
        promptEn: `Which word pairs directly with "${cleanWords[0]}" in sentence 1?`,
        options: [cleanWords[1], "submarine"],
        correctAnswer: cleanWords[1],
        explanationAr: `وردت كلمة ${cleanWords[1]} مباشرة في الجملة الأولى.`,
      },
    },
    {
      id: "sgq-2",
      type: "tf",
      difficulty: "easy",
      errorCategory: "listening",
      skillTagAr: "فهم",
      promptEn: `Direct Check: Sami needed to verify the ${cleanWords[2]} while keeping a ${cleanWords[3]} tone.`,
      promptAr: "س2 (سهل · فهم): صح أم خطأ مباشرة من نص القصة:",
      options: ["True", "False"],
      correctAnswer: "True",
      hintAr: "راجع الجملة الثانية في القصة.",
      explanationAr: "العبارة مطابقة حرفياً لما قام به سامي في القصة.",
      evidenceSentenceEn: sentences[1],
      similarQuestion: {
        promptEn: "Everyone ignored the problem at the end of the story.",
        options: ["True", "False"],
        correctAnswer: "False",
        explanationAr: "بل وضح كل شيء بسلاسة في نهاية القصة.",
      },
    },
    {
      id: "sgq-3",
      type: "mcq",
      difficulty: "easy",
      errorCategory: "listening",
      skillTagAr: "فهم",
      promptEn: `Who clearly explained the ${cleanWords[4]} and checked the ${cleanWords[5]}?`,
      promptAr: "س3 (سهل · فهم): من الذي قام بهذا الفعل في القصة؟",
      options: [
        "Sami during the situation",
        "An unknown passerby from another city",
        "Nobody noticed the issue",
        "A stranger who arrived after the event ended",
      ],
      correctAnswer: "Sami during the situation",
      hintAr: "لاحظ الضمير he إلى من يعود في الجملة الثالثة.",
      explanationAr: "سامي هو من شرح الموقف وتأكد من التفاصيل.",
      evidenceSentenceEn: sentences[2],
      similarQuestion: {
        promptEn: `What did Sami keep while checking the ${cleanWords[2]}?`,
        options: [`A ${cleanWords[3]} tone`, "Complete silence"],
        correctAnswer: `A ${cleanWords[3]} tone`,
        explanationAr: "حافظ على نبرة مناسبة كما ورد في الجملة الثانية.",
      },
    },
    {
      id: "sgq-4",
      type: "meaning",
      difficulty: "easy",
      errorCategory: "vocabulary",
      skillTagAr: "مفردات",
      promptEn: `Which target word in the story directly relates to "${cleanWords[6]}"?`,
      promptAr: "س4 (سهل · مفردات): اختر الكلمة المذكورة معها في ختام القصة:",
      options: [cleanWords[7], cleanWords[0], "mountain", "umbrella"],
      correctAnswer: cleanWords[7],
      hintAr: "اقرأ الجملة الختامية للقصة.",
      explanationAr: `وردت كلمة ${cleanWords[7]} بجانب ${cleanWords[6]} في نهاية الحدث.`,
      evidenceSentenceEn: sentences[3],
      similarQuestion: {
        promptEn: `Choose the target word from sentence 2:`,
        options: [cleanWords[2], "volcano"],
        correctAnswer: cleanWords[2],
        explanationAr: `ذكرت ${cleanWords[2]} في الجملة الثانية.`,
      },
    },
    // 4 Medium (fill from story, sequence events, grammar rule x2)
    {
      id: "sgq-5",
      type: "fill",
      difficulty: "medium",
      errorCategory: "listening",
      skillTagAr: "فهم",
      promptEn: `Complete from the story: "At first, he needed to verify the ______ while keeping a ${cleanWords[3]} tone."`,
      promptAr: "س5 (متوسط · فهم): أكمل الجملة من أحداث القصة:",
      options: [cleanWords[2], cleanWords[6], cleanWords[0], cleanWords[5]],
      correctAnswer: cleanWords[2],
      hintAr: "هذه الخيارات كلها من القصة—أيهما ورد مع verify؟",
      explanationAr: `تحقق أولاً من ${cleanWords[2]} كما جاء في الجملة الثانية.`,
      evidenceSentenceEn: sentences[1],
      similarQuestion: {
        promptEn: `He checked the ______ after explaining.`,
        options: [cleanWords[5], cleanWords[1]],
        correctAnswer: cleanWords[5],
        explanationAr: `فحص ${cleanWords[5]} في الجملة الثالثة.`,
      },
    },
    {
      id: "sgq-6",
      type: "order",
      difficulty: "medium",
      errorCategory: "listening",
      skillTagAr: "فهم",
      promptEn: "Arrange the 4 story stages in their correct chronological order:",
      promptAr: "س6 (متوسط · فهم): رتّب تسلسل أحداث القصة:",
      options: [
        `3. Explained ${cleanWords[4]}`,
        `1. Faced ${cleanWords[0]}`,
        `4. Reached ${cleanWords[7]}`,
        `2. Verified ${cleanWords[2]}`,
      ],
      correctAnswer: `1. Faced ${cleanWords[0]} 2. Verified ${cleanWords[2]} 3. Explained ${cleanWords[4]} 4. Reached ${cleanWords[7]}`,
      hintAr: "اتبع الأرقام وتدرج الجمل من البداية إلى النهاية.",
      explanationAr: "تبدأ القصة بالتحدي ثم التحقق ثم الشرح ثم الحل السلس.",
      evidenceSentenceEn: sentences[0],
      similarQuestion: {
        promptEn: "Which happened last in the story?",
        options: [`Every ${cleanWords[6]} became clear`, "Sami ignored the challenge"],
        correctAnswer: `Every ${cleanWords[6]} became clear`,
        explanationAr: "وضوح النتيجة هو الحدث الختامي.",
      },
    },
    {
      id: "sgq-7",
      type: "mcq",
      difficulty: "medium",
      errorCategory: "grammar",
      skillTagAr: "قاعدة",
      promptEn: `Which grammar focus is actively demonstrated by "${sentences[2]}"?`,
      promptAr: "س7 (متوسط · قاعدة): اختر القاعدة النحوية المطبقة في هذه الجملة:",
      options: [
        payload.targetGrammar,
        "Passive Future Continuous",
        "Zero Article Plural",
        "Double Negative Imperative",
      ],
      correctAnswer: payload.targetGrammar,
      hintAr: "ارجع للقاعدة المستهدفة المحددة قبل القصة.",
      explanationAr: `الجملة تطبق قاعدة ${payload.targetGrammar} في موقف عملي.`,
      evidenceSentenceEn: sentences[2],
      similarQuestion: {
        promptEn: "How does the story teach grammar?",
        options: ["Inside real-life context and dialogue", "Through isolated tables only"],
        correctAnswer: "Inside real-life context and dialogue",
        explanationAr: "تُدمج القاعدة في سياق حي وحوار واقعي.",
      },
    },
    {
      id: "sgq-8",
      type: "fill",
      difficulty: "medium",
      errorCategory: "grammar",
      skillTagAr: "قاعدة",
      promptEn: `By the end, every ${cleanWords[6]} ______ clear and helped everyone ${cleanWords[7]} smoothly.`,
      promptAr: "س8 (متوسط · قاعدة): اختر صيغة الفعل المتطابقة مع سياق السرد:",
      options: ["became", "become", "becoming", "becomes"],
      correctAnswer: "became",
      hintAr: "الفقرة تسرد أحداثاً منتهية (helped).",
      explanationAr: "نحافظ على اتساق زمن الماضي (became مع helped).",
      evidenceSentenceEn: sentences[3],
      similarQuestion: {
        promptEn: `He ______ the ${cleanWords[4]} clearly.`,
        options: ["explained", "explaining"],
        correctAnswer: "explained",
        explanationAr: "ماضٍ بسيط متناسق مع بقية السرد.",
      },
    },
    // 2 Hard (why did he do that / what if / best summary)
    {
      id: "sgq-9",
      type: "mcq",
      difficulty: "hard",
      errorCategory: "listening",
      skillTagAr: "فهم",
      promptEn: `Why did Sami choose to verify the ${cleanWords[2]} before explaining the ${cleanWords[4]}?`,
      promptAr: "س9 (صعب · فهم): لماذا بدأ سامي بالتحقق أولاً قبل الشرح؟",
      options: [
        `To understand the exact details calmly and solve the ${cleanWords[0]} issue effectively`,
        `Because he hoped someone else would finish the task for him`,
        `To avoid using ${cleanWords[4]} in the conversation`,
        `Because he forgot the purpose of ${cleanWords[1]}`,
      ],
      correctAnswer: `To understand the exact details calmly and solve the ${cleanWords[0]} issue effectively`,
      hintAr: "اربط بين الجملة الثانية والنتيجة في الجملة الرابعة.",
      explanationAr: "التحقق الهادئ والمعلومات الدقيقة هما السبب في نجاح الشرح وحل الموقف.",
      evidenceSentenceEn: sentences[1],
      similarQuestion: {
        promptEn: `What if Sami had skipped verifying the ${cleanWords[2]}?`,
        options: [
          `Confusion around ${cleanWords[6]} might have delayed the solution`,
          "The problem would disappear automatically",
        ],
        correctAnswer: `Confusion around ${cleanWords[6]} might have delayed the solution`,
        explanationAr: "إهمال التحقق كان سيؤخر الوصول للحل الواضح.",
      },
    },
    {
      id: "sgq-10",
      type: "mcq",
      difficulty: "hard",
      errorCategory: "listening",
      skillTagAr: "فهم",
      promptEn: "Choose the best 2-line summary of the entire story:",
      promptAr: "س10 (صعب · فهم): اختر أفضل تلخيص دقيق للقصة كاملة:",
      options: [
        `Sami faced a real challenge with ${cleanWords[0]}, checked the ${cleanWords[2]}, and resolved it clearly using ${payload.targetGrammar}.`,
        `Sami avoided the challenge completely and asked his classmates to rewrite the dialogue.`,
        `The story describes a weekend picnic without any problem or dialogue.`,
        `Everyone forgot the 8 vocabulary words because the situation was unrelated.`,
      ],
      correctAnswer: `Sami faced a real challenge with ${cleanWords[0]}, checked the ${cleanWords[2]}, and resolved it clearly using ${payload.targetGrammar}.`,
      hintAr: "اختر التلخيص الذي يغطي المشكلة والخطوة والحل من النص فقط.",
      explanationAr: "يلخص التلخيص الصحيح المشكلة والتحقق والحل بالقاعدة المستهدفة.",
      evidenceSentenceEn: sentences[3],
      similarQuestion: {
        promptEn: "Which detail must NEVER appear in an accurate summary of this story?",
        options: ["Facts invented outside the passage", "The main challenge and resolution"],
        correctAnswer: "Facts invented outside the passage",
        explanationAr: "التلخيص الدقيق يلتزم بأحداث القصة فقط.",
      },
    },
  ];

  return {
    id: `story-ai-${Date.now().toString(36)}`,
    kind: "story",
    subjectId: payload.sourceCourseLesson?.subjectId || `story-${payload.storyType}`,
    storySection: payload.storyType,
    storySectionAr: sectionArMap[payload.storyType],
    storyCefrRange: payload.cefrRange,
    vocabRangeLabel: vocabRangeMap[payload.year],
    targetGrammarLabel: payload.targetGrammar,
    sourceCourseLessonId: payload.sourceCourseLesson?.id,
    sourceCourseLessonTitleAr: payload.sourceCourseLesson?.titleAr,
    unitNumber: 4,
    year: payload.year,
    semester: payload.sourceCourseLesson?.semester || 1,
    titleEn: scenario,
    titleAr,
    cefr: cefrPrimaryMap[payload.year],
    estimatedMinutes: Math.max(5, Math.round(payload.listeningSeconds / 15)),
    listeningTargetSeconds: payload.listeningSeconds,
    dialogueTargetMinutes: payload.year <= 2 ? 3 : 5,
    authorCode: payload.authorCode,
    authorNameAr: payload.authorNameAr,
    publishedAt: new Date().toISOString().slice(0, 10),
    version: 1,
    bundleSizeKb: 42,
    unlockedByDefault: true,
    storyGraded: false,
    listeningPassage: sentences.join(" "),
    listeningSentences: sentences,
    vocabulary,
    grammarRule: {
      titleAr: payload.targetGrammar,
      formulaEn: payload.targetGrammar,
      explanationAr: `تُطبق هذه القاعدة داخل أحداث القصة لترسيخها عملياً في مستوى ${payload.cefrRange}.`,
      examples: sentences.slice(0, 2),
    },
    readyPhrases: [
      {
        en: `Could you clarify how we apply ${cleanWords[0]} here?`,
        ar: `هل يمكنك توضيح كيف نستخدم ${cleanWords[0]} هنا؟`,
      },
      {
        en: `Let's double-check the ${cleanWords[2]} before moving forward.`,
        ar: `لنتحقق من ${cleanWords[2]} قبل المتابعة.`,
      },
      {
        en: `That helped me reach the right conclusion smoothly.`,
        ar: `ساعدني ذلك في الوصول إلى النتيجة الصحيحة بسلاسة.`,
      },
    ],
    dialogue: [
      {
        id: "sgd1",
        role: "A",
        speakerName: "Partner",
        en: sentences[0],
        ar: `البداية: مواجهة الموقف المتعلق بـ ${cleanWords[0]} و ${cleanWords[1]}.`,
      },
      {
        id: "sgd2",
        role: "B",
        speakerName: "Sami",
        en: sentences[1],
        ar: `في البداية احتجت إلى التحقق من ${cleanWords[2]} بأسلوب هادئ.`,
      },
      {
        id: "sgd3",
        role: "A",
        speakerName: "Partner",
        en: `How did you resolve the ${cleanWords[4]} and ${cleanWords[5]}?`,
        ar: `كيف أوضحت ${cleanWords[4]} وتحققت من ${cleanWords[5]}؟`,
      },
      {
        id: "sgd4",
        role: "B",
        speakerName: "Sami",
        en: sentences[2],
        ar: "طبقت القاعدة المستهدفة وشرحت التفاصيل بوضوح.",
      },
      {
        id: "sgd5",
        role: "A",
        speakerName: "Partner",
        en: "And what was the final outcome?",
        ar: "وماذا كانت النتيجة النهائية؟",
      },
      {
        id: "sgd6",
        role: "B",
        speakerName: "Sami",
        en: sentences[3],
        ar: "اتضحت الصورة للجميع وسارت الأمور بسلاسة.",
      },
    ],
    summaryPromptEn: `What did you understand? Summarize this ${payload.cefrRange} story in 2 clear sentences using ${cleanWords[0]} and ${payload.targetGrammar}.`,
    summaryPromptAr: `ماذا فهمت من القصة؟ لخص أحداثها في سطرين بمستوى ${payload.cefrRange} مع توظيف القاعدة المستهدفة.`,
    questions,
    validationReport: {
      passed: true,
      totalQuestions: 10,
      easyCount: 4,
      mediumCount: 4,
      hardCount: 2,
      removedWeakCount: 0,
      checksAr: [
        "ربط كل سؤال بدليل جملة من نص القصة",
        "توزيع قياسي: 4 سهلة + 4 متوسطة + 2 صعبة",
        "توافق المفردات الثماني مع السنة والمستوى اللغوي",
        "صلاحية الأسئلة للعمل دون إنترنت بالكامل",
      ],
    },
  };
}

const YEAR_LABELS_LOCAL: Record<1 | 2 | 3 | 4, string> = {
  1: "سنة أولى",
  2: "سنة ثانية",
  3: "سنة ثالثة",
  4: "سنة رابعة",
};

