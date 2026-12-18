import {
  CefrLevel,
  DictionaryEntry,
  DictionaryMasteryStatus,
  EnglishLabState,
  GrammarMapRule,
  GrammarMasteryStatus,
  GrammarPracticeQuestion,
  LessonPackage,
  SrsIntervalDays,
  WordSourceRef,
} from "../types/englishlab";

export interface UnifiedDictionaryWord {
  key: string;
  id: string;
  word: string;
  ipa: string;
  partOfSpeech: string;
  arabicMeaning: string;
  primaryExample: string;
  collocationEn: string;
  collocationAr: string;
  readyPhraseEn?: string;
  readyPhraseAr?: string;
  entryKind?: "word" | "phrase";
  year: 1 | 2 | 3 | 4;
  cefr: CefrLevel;
  sources: WordSourceRef[];
  savedByStudent: boolean;
  masteryStatus: DictionaryMasteryStatus;
  hasError: boolean;
  errorCount: number;
  srsIntervalDays: SrsIntervalDays;
  srsStepIndex?: number;
  nextReviewDate: string;
  reviewCount: number;
  lastPronunciationScore?: number;
}

export interface ContextualGrammarView {
  titleAr: string;
  formulaEn: string;
  noticeSentenceEn: string;
  whatChangedAr: string;
  explanationAr: string;
  examples: string[];
  arabicContrastAlertAr?: string;
  practiceQuestions: GrammarPracticeQuestion[];
  speakSentenceEn: string;
}

export const GRAMMAR_MAP_RULES: GrammarMapRule[] = [
  {
    id: "gmap-y1-past-simple",
    year: 1,
    cefr: "A1",
    cefrRange: "A1-A2",
    titleAr: "الماضي البسيط مع الأفعال الشاذة والظروف الزمنية",
    titleEn: "Past Simple (went / lost / asked + yesterday)",
    noticeSentenceEn: "Sami went to the market yesterday.",
    whatChangedAr:
      "تغيّر الفعل من go إلى went لأنه حدث منتهٍ ارتبط بـ yesterday، ومع المفرد أو الجمع لا نضيف -s في الماضي.",
    explanationAr:
      "نستخدم الماضي البسيط لحدث بدأ وانتهى في وقت محدد مثل yesterday أو last week. الأفعال الشاذة يتغيّر شكلها بالكامل (go → went)، وعند النفي أو السؤال نعيدها للمصدر مع did.",
    examples: [
      "Yesterday afternoon, Sami went to the old market to buy a notebook.",
      "He lost his way in the narrow streets and asked a shopkeeper.",
    ],
    arabicContrastAlertAr:
      "تنبيه عربي/إنجليزي: في العربية نقول «هو ذهبَ أمس»، وفي الإنجليزية الخطأ الشائع هو قول went مع did (مثل Did he went? ❌) — الصواب: Did he go? ✅ لأن did تحمل علامة الماضي.",
    practiceQuestions: [
      {
        id: "gmp-y1ps-1",
        promptEn: "Sami ______ to the old market yesterday afternoon.",
        options: ["go", "goes", "went", "going"],
        correctAnswer: "went",
        explanationAr: "وجود yesterday يدل على ماضٍ منتهٍ، وماضي go هو went.",
      },
      {
        id: "gmp-y1ps-2",
        promptEn: "Did Sami ______ his way near the narrow streets?",
        options: ["lost", "lose", "loses", "losing"],
        correctAnswer: "lose",
        explanationAr: "بعد Did نعيد الفعل إلى أصله المجرد lose.",
      },
      {
        id: "gmp-y1ps-3",
        promptEn: "The friendly shopkeeper ______ Sami clear directions.",
        options: ["give", "gives", "gave", "giving"],
        correctAnswer: "gave",
        explanationAr: "في سرد الأحداث الماضية نستخدم التصريف الثاني gave.",
      },
    ],
    speakSentenceEn: "Sami went to the market yesterday and asked politely for directions.",
    linkedLessonId: "story-y1-sami-1",
    linkedLessonTitleAr: "سامي يضيع في السوق ويسأل عن الطريق",
    errorKeywords: ["ماضي", "past", "went", "lost", "did", "yesterday"],
  },
  {
    id: "gmap-y1-present-sva",
    year: 1,
    cefr: "A2",
    cefrRange: "A1-A2",
    titleAr: "المضارع البسيط وتطابق الفعل مع الفاعل المفرد (-s / Does)",
    titleEn: "Present Simple & Subject-Verb Agreement",
    noticeSentenceEn: "A diligent student prepares her notebook every morning.",
    whatChangedAr:
      "أضفنا حرف -s للفعل prepare ليصبح prepares لأن الفاعل (A diligent student) مفرد غائب والجملة تعبّر عن روتين متكرر (every morning).",
    explanationAr:
      "نستخدم المضارع البسيط للحقائق والعادات الدراسية المتكررة. يأخذ الفاعل المفرد (he/she/it) لاحقة -s/-es، بينما يعود الفعل للمصدر المجرد بعد does أو doesn't.",
    examples: [
      "First-year students arrive early before the eight o'clock lecture begins.",
      "She writes short examples instead of copying every word.",
    ],
    arabicContrastAlertAr:
      "تنبيه عربي/إنجليزي: كثير من الطلاب العرب ينسون -s مع المفرد أو يضعون am قبل الفعل مثل I am agree ❌ أو She is writes ❌ — الصواب: I agree ✅ و She writes ✅.",
    practiceQuestions: [
      {
        id: "gmp-y1sva-1",
        promptEn: "Every diligent student ______ her syllabus carefully.",
        options: ["check", "checks", "checking", "are check"],
        correctAnswer: "checks",
        explanationAr: "الفاعل مفرد (Every diligent student) فيأخذ الفعل -s.",
      },
      {
        id: "gmp-y1sva-2",
        promptEn: "Does the morning lecture ______ at eight o'clock?",
        options: ["starts", "start", "started", "starting"],
        correctAnswer: "start",
        explanationAr: "بعد Does نستخدم الفعل المجرد start بدون s.",
      },
      {
        id: "gmp-y1sva-3",
        promptEn: "Choose the natural English sentence:",
        options: [
          "I am agree with your example.",
          "I agree with your example.",
          "She review her notes daily.",
          "He don't study early.",
        ],
        correctAnswer: "I agree with your example.",
        explanationAr: "الفعل agree لا يأخذ am قبله في الإنجليزية.",
      },
    ],
    speakSentenceEn: "A diligent student reviews her notes every morning before class.",
    linkedLessonId: "les-y1-gram-u1",
    linkedLessonTitleAr: "الوحدة 1: المضارع البسيط وتطابق الفعل والفاعل",
    errorKeywords: ["المضارع", "مفرد", "agreement", "does", "agree", "-s", "wakes", "reviews"],
  },
  {
    id: "gmap-y1-past-continuous",
    year: 1,
    cefr: "A2",
    cefrRange: "A1-A2",
    titleAr: "الماضي المستمر مع While وتقاطع الأحداث",
    titleEn: "While + Past Continuous vs. Past Simple",
    noticeSentenceEn: "While everyone was searching the hallway, Nadia noticed small footprints.",
    whatChangedAr:
      "جاء الفعل بعد While بصيغة was searching ليصف حدثاً مستمراً في الخلفية، بينما جاء الحدث المفاجئ (noticed) بالماضي البسيط.",
    explanationAr:
      "نستخدم (was/were + V-ing) لحدث كان جارياً وقتاً محدداً في الماضي، ونستخدم الماضي البسيط للحدث القصير الذي قاطعه أو حدث أثناءه.",
    examples: [
      "While everyone was searching the hallway, Nadia noticed small footprints leading to the reading room.",
      "Behind a tall bookshelf, she found the campus cat sleeping on the envelope.",
    ],
    arabicContrastAlertAr:
      "تنبيه عربي/إنجليزي: في العربية نقول «بينما كانوا يبحثون»، ولا نكتفي بـ While everyone searching ❌ بدون الفعل المساعد was/were.",
    practiceQuestions: [
      {
        id: "gmp-y1pc-1",
        promptEn: "While the students ______ the passage, the bell rang.",
        options: ["read", "were reading", "reading", "was reading"],
        correctAnswer: "were reading",
        explanationAr: "students جمع فتأخذ were + V-ing مع While.",
      },
      {
        id: "gmp-y1pc-2",
        promptEn: "While Nadia was looking down, she ______ small footprints.",
        options: ["noticed", "was noticing", "notices", "notice"],
        correctAnswer: "noticed",
        explanationAr: "الملاحظة حدث مفاجئ سريع يأتي بالماضي البسيط noticed.",
      },
      {
        id: "gmp-y1pc-3",
        promptEn: "The campus cat ______ quietly behind the bookshelf.",
        options: ["was sleeping", "sleeping", "were sleeping", "sleep"],
        correctAnswer: "was sleeping",
        explanationAr: "الفاعل مفرد (cat) فيأخذ was sleeping.",
      },
    ],
    speakSentenceEn: "While everyone was searching the hall, Nadia found the missing envelope.",
    linkedLessonId: "story-y1-thrill-1",
    linkedLessonTitleAr: "مظروف الاختبار المفقود",
    errorKeywords: ["while", "مستمر", "continuous", "was", "were"],
  },
  {
    id: "gmap-y2-past-perfect",
    year: 2,
    cefr: "B1",
    cefrRange: "A2-B1",
    titleAr: "الماضي التام لترتيب الحدث الأسبق زمنياً (had + V3)",
    titleEn: "Past Perfect vs. Past Simple",
    noticeSentenceEn: "Holmes realized the assistant had dug a tunnel beneath the shop.",
    whatChangedAr:
      "استخدمنا had dug قبل realized لتوضيح أن حفر النفق وقع وانتهى في وقت أسبق من لحظة اكتشاف هولمز له.",
    explanationAr:
      "عند وجود حدثين في الماضي، يأخذ الحدث الأقدم صيغة الماضي التام (had + التصريف الثالث)، بينما يأخذ الحدث اللاحق صيغة الماضي البسيط.",
    examples: [
      "He told Sherlock Holmes that a strange club had paid him four pounds a week.",
      "Immediately, Holmes realized the assistant had dug a tunnel toward the city bank.",
    ],
    arabicContrastAlertAr:
      "تنبيه عربي/إنجليزي: في العربية قد نستخدم الماضي البسيط للحدثين (حفر ثم اكتشف)، أما في الإنجليزية الأكاديمية والقصصية فنستخدم had + V3 لإبراز الأسبقية بدقة.",
    practiceQuestions: [
      {
        id: "gmp-y2pp-1",
        promptEn: "Holmes realized the assistant ______ a tunnel under the floor.",
        options: ["dug", "has dug", "had dug", "was dig"],
        correctAnswer: "had dug",
        explanationAr: "الحفر سبق لحظة الاكتشاف (realized) فنستخدم الماضي التام had dug.",
      },
      {
        id: "gmp-y2pp-2",
        promptEn: "Before Wilson arrived, the strange office ______ completely.",
        options: ["had closed", "has closed", "closes", "closing"],
        correctAnswer: "had closed",
        explanationAr: "إغلاق المكتب تم قبل وصول ويلسون (arrived).",
      },
      {
        id: "gmp-y2pp-3",
        promptEn: "Which event happened FIRST: 'She remembered she had left her notebook at home'?",
        options: [
          "Leaving her notebook at home",
          "Remembering in class",
          "Both happened at the exact same second",
          "Writing the exam",
        ],
        correctAnswer: "Leaving her notebook at home",
        explanationAr: "صيغة had left دائماً تشير للحدث الأسبق زمنياً.",
      },
    ],
    speakSentenceEn: "Holmes realized the thief had dug a tunnel before the office closed.",
    linkedLessonId: "story-y2-world-1",
    linkedLessonTitleAr: "شرلوك هولمز: لغز العصبة الحمراء",
    errorKeywords: ["had", "perfect", "تام", "أسبق"],
  },
  {
    id: "gmap-y2-modals",
    year: 2,
    cefr: "B1",
    cefrRange: "A2-B1",
    titleAr: "أفعال النصيحة والإلزام (should / must / have to)",
    titleEn: "Modals of Advice & Necessity",
    noticeSentenceEn: "You must rest for two days, and you should drink warm fluids.",
    whatChangedAr:
      "جاءت الأفعال rest و drink مجردة تماماً بدون to وبدون -s بعد must و should لإعطاء تعليمات طبية واضحة.",
    explanationAr:
      "نستخدم should لتقديم النصيحة، و must للإلزام القوي، و don't have to لعدم الضرورة. جميع الأفعال الناقصة يتبعها الفعل المجرد (Base Verb) مباشرة.",
    examples: [
      "You must rest for two days and follow the prescription.",
      "You should drink warm fluids and you don't have to miss your exam.",
    ],
    arabicContrastAlertAr:
      "تنبيه عربي/إنجليزي: نترجم «يجب أن ترتاح» أحياناً حرفياً بـ You must to rest ❌ أو You should to drink ❌ — الصواب حذف to تماماً بعد should و must.",
    practiceQuestions: [
      {
        id: "gmp-y2mod-1",
        promptEn: "You ______ drink warm tea to soothe your sore throat.",
        options: ["should", "should to", "musts", "ought"],
        correctAnswer: "should",
        explanationAr: "should يتبعه الفعل المجرد drink مباشرة بدون to.",
      },
      {
        id: "gmp-y2mod-2",
        promptEn: "If you already feel better, you ______ miss Thursday's exam.",
        options: ["mustn't to", "don't have to", "shouldn't to", "has not to"],
        correctAnswer: "don't have to",
        explanationAr: "don't have to تعبر عن انتفاء الضرورة بلباقة.",
      },
      {
        id: "gmp-y2mod-3",
        promptEn: "Every candidate ______ arrive fifteen minutes before the interview.",
        options: ["must", "must to", "musting", "are must"],
        correctAnswer: "must",
        explanationAr: "must لا تتغير صيغتها ولا تأخذ to.",
      },
    ],
    speakSentenceEn: "You should drink warm fluids and you must rest for two days.",
    linkedLessonId: "story-y2-sami-1",
    linkedLessonTitleAr: "سامي عند الطبيب (وصف الأعراض والعلاج)",
    errorKeywords: ["should", "must", "have to", "النصيحة", "الإلزام", "modal"],
  },
  {
    id: "gmap-y2-relative",
    year: 2,
    cefr: "B1",
    cefrRange: "A2-B1",
    titleAr: "ضمائر الوصل للربط الدقيق (who / which)",
    titleEn: "Relative Clauses (who / which)",
    noticeSentenceEn: "Inside an old dictionary which had been missing, he found a letter.",
    whatChangedAr:
      "استخدمنا which لوصف dictionary لأنه غير عاقل، بينما نستخدم who عند وصف شخص عاقل مثل professor.",
    explanationAr:
      "تدمج ضمائر الوصل جملتين بسلاسة دون تكرار الاسم: who للأشخاص و which للأشياء والأفكار، مما يرفع جودة كتابتك الجامعية.",
    examples: [
      "Inside an old dictionary which had been missing for thirty years, the librarian found a note.",
      "The letter thanked an unknown professor who had once lent bus fare to a student.",
    ],
    arabicContrastAlertAr:
      "تنبيه عربي/إنجليزي: في العربية نستخدم «الذي» للعاقل وغير العاقل ونضيف ضميراً عائداً مثل «الكتاب الذي قرأتُه»، أما في الإنجليزية فلا تضع it في النهاية: the book which I read it ❌ → the book which I read ✅.",
    practiceQuestions: [
      {
        id: "gmp-y2rel-1",
        promptEn: "The dictionary ______ held the secret note was thirty years old.",
        options: ["who", "which", "whom", "whose"],
        correctAnswer: "which",
        explanationAr: "dictionary شيء غير عاقل فنستخدم which.",
      },
      {
        id: "gmp-y2rel-2",
        promptEn: "The professor ______ lent him the fare never forgot his kindness.",
        options: ["who", "which", "what", "where"],
        correctAnswer: "who",
        explanationAr: "professor عاقل فنستخدم who.",
      },
      {
        id: "gmp-y2rel-3",
        promptEn: "Choose the grammatically clean sentence:",
        options: [
          "Here is the book which I borrowed it yesterday.",
          "Here is the book which I borrowed yesterday.",
          "Here is the student which answered first.",
          "Here is the bag who fell down.",
        ],
        correctAnswer: "Here is the book which I borrowed yesterday.",
        explanationAr: "لا نكرر الضمير المفعول (it) في جملة الوصل.",
      },
    ],
    speakSentenceEn: "The dictionary which returned after thirty years thanked the professor who helped.",
    linkedLessonId: "story-y2-thrill-1",
    linkedLessonTitleAr: "رسالة منتصف الليل في المكتبة",
    errorKeywords: ["who", "which", "الوصل", "relative"],
  },
  {
    id: "gmap-y3-conditionals",
    year: 3,
    cefr: "B2",
    cefrRange: "B1-B2",
    titleAr: "الجمل الشرطية الأولى والثانية في المواقف المهنية",
    titleEn: "1st & 2nd Conditionals (Real vs. Hypothetical)",
    noticeSentenceEn: "If you joined our team next month, how would you improve our glossary?",
    whatChangedAr:
      "استخدم المحاور الماضي البسيط (joined) مع would لأن السؤال عن سيناريو افتراضي في المستقبل، بخلاف الشرطية الأولى الواقعية.",
    explanationAr:
      "تصف الشرطية الأولى موقفاً واقعياً محتملاً (If + Present, will/Present)، بينما تفترض الشرطية الثانية موقفاً تخيلياً أو تأدبياً في مقابلة عمل (If + Past Simple, would + V1).",
    examples: [
      "If I receive an urgent project, I break it into daily milestones.",
      "If you joined our team next month, how would you improve our bilingual glossary?",
    ],
    arabicContrastAlertAr:
      "تنبيه عربي/إنجليزي: الخطأ المتكرر هو وضع will أو would داخل جملة If نفسها: If I would join ❌ — الصواب: If I joined..., I would... ✅.",
    practiceQuestions: [
      {
        id: "gmp-y3cond-1",
        promptEn: "If Sami joined the team, he ______ standardize the glossary.",
        options: ["will", "would", "can", "did"],
        correctAnswer: "would",
        explanationAr: "في الشرطية الثانية (joined) يكون جواب الشرط would + المصدر.",
      },
      {
        id: "gmp-y3cond-2",
        promptEn: "If I ______ an urgent translation task, I divide it into milestones.",
        options: ["receive", "received", "will receive", "would receive"],
        correctAnswer: "receive",
        explanationAr: "هنا قاعدة عمل حقيقية دائمة (الشرطية الصفرية/الأولى) بمضارع بسيط.",
      },
      {
        id: "gmp-y3cond-3",
        promptEn: "If she ______ more time, she would double-check every footnote.",
        options: ["has", "had", "will have", "having"],
        correctAnswer: "had",
        explanationAr: "بما أن جواب الشرط would double-check، فجملة If تأخذ ماضي بسيط had.",
      },
    ],
    speakSentenceEn: "If I joined your translation team, I would organize a shared bilingual glossary.",
    linkedLessonId: "story-y3-sami-1",
    linkedLessonTitleAr: "سامي في مقابلة عمل يناقش خبرته",
    errorKeywords: ["condition", "شرط", "if", "would", "joined"],
  },
  {
    id: "gmap-y3-contrast-although",
    year: 3,
    cefr: "B2",
    cefrRange: "B1-B2",
    titleAr: "أدوات التناقض المعنوي (Although / Whereas)",
    titleEn: "Contrast Clauses (Although without 'but')",
    noticeSentenceEn: "Although Dorian remained outwardly flawless, every selfish choice scarred his portrait.",
    whatChangedAr:
      "بدأت الجملة بـ Although للربط بين مظهرين متناقضين، واستغنت الفاصلة عن وضع but في الشطر الثاني.",
    explanationAr:
      "تستخدم Although قبل جملة كاملة (فاعل + فعل) لتوضيح مفارقة واضحة في المعنى، وتُغني عن كلمة but في الجزء الثاني من الجملة.",
    examples: [
      "Although Dorian remained outwardly flawless for years, every selfish choice scarred the hidden portrait.",
      "Although the world sees no change in me, that canvas records every mistake I hide.",
    ],
    arabicContrastAlertAr:
      "تنبيه عربي/إنجليزي: في العربية نقول «على الرغم من أنّه شاب، لكنّه حزين»؛ ولذلك يكتب الطالب العربي Although he was young, but... ❌ — بالإنجليزية ممنوع جمع Although و but معاً!",
    practiceQuestions: [
      {
        id: "gmp-y3alt-1",
        promptEn: "Although the portrait stayed locked upstairs, ______.",
        options: [
          "it reflected every moral mistake",
          "but it reflected every moral mistake",
          "so but it changed quickly",
          "however it was never painted",
        ],
        correctAnswer: "it reflected every moral mistake",
        explanationAr: "لا نضع but بعد جملة مبدوءة بـ Although.",
      },
      {
        id: "gmp-y3alt-2",
        promptEn: "______ Victor achieved his dream, he fled his laboratory in fear.",
        options: ["Although", "Because of", "Despite of", "But"],
        correctAnswer: "Although",
        explanationAr: "جاء بعدها جملة كاملة متناقضة في المعنى (فاعل + فعل).",
      },
      {
        id: "gmp-y3alt-3",
        promptEn: "Choose the sentence that avoids the Arabic 'but' transfer error:",
        options: [
          "Although the course was difficult, we mastered every unit.",
          "Although the course was difficult, but we mastered every unit.",
          "Although difficult the course, yet we passed.",
          "Despite the course was difficult, we passed.",
        ],
        correctAnswer: "Although the course was difficult, we mastered every unit.",
        explanationAr: "جملة سليمة تماماً خالية من تكرار أداة التناقض.",
      },
    ],
    speakSentenceEn: "Although Dorian remained outwardly flawless, every selfish choice scarred his portrait.",
    linkedLessonId: "story-y3-world-1",
    linkedLessonTitleAr: "صورة دوريان غراي: اللوحة المخفية",
    errorKeywords: ["although", "whereas", "تناقض", "but"],
  },
  {
    id: "gmap-y4-hedging-inversion",
    year: 4,
    cefr: "C1",
    cefrRange: "B2-C1",
    titleAr: "التحوط الأكاديمي والقلب البلاغي (Hedging & Negative Inversion)",
    titleEn: "C1 Academic Hedging & Negative Inversion",
    noticeSentenceEn: "Seldom had the senior literature department faced such an archival enigma.",
    whatChangedAr:
      "عند تصدير الظرف السلبي Seldom في بداية الجملة، تقدّم الفعل المساعد had على الفاعل (had the department faced) لإعطاء ثقل بلاغي.",
    explanationAr:
      "في المستوى المتقدم C1، نستخدم عبارات التحوط العلمي (appear to indicate) لتجنب المبالغة البحثية، ونستخدم القلب بعد ظروف مثل Seldom و Not only لإبراز الأهمية الأسلوبية.",
    examples: [
      "Seldom had the senior literature department faced such an enigma.",
      "The findings appear to indicate a strong correlation without overstating conclusions.",
    ],
    arabicContrastAlertAr:
      "تنبيه عربي/إنجليزي: ترجمة «نادراً ما واجه القسم» حرفياً تعطي Seldom the department had faced ❌، والصواب قلب المساعد قبل الفاعل مثل صيغة السؤال: Seldom had the department faced ✅.",
    practiceQuestions: [
      {
        id: "gmp-y4inv-1",
        promptEn: "Seldom ______ such a surprising linguistic clue in the archive.",
        options: [
          "the students had found",
          "had the students found",
          "found the students",
          "have found students",
        ],
        correctAnswer: "had the students found",
        explanationAr: "بعد Seldom نقلب الفعل المساعد had قبل الفاعل.",
      },
      {
        id: "gmp-y4inv-2",
        promptEn: "Which thesis statement uses proper C1 academic hedging?",
        options: [
          "This data definitely proves everyone is wrong.",
          "The corpus findings appear to suggest a clear pedagogical pattern.",
          "Never doubt this conclusion under any condition.",
          "All students always make this mistake.",
        ],
        correctAnswer: "The corpus findings appear to suggest a clear pedagogical pattern.",
        explanationAr: "استخدام appear to suggest يوازن بين قوة الدليل والدقة العلمية.",
      },
      {
        id: "gmp-y4inv-3",
        promptEn: "Not only ______ the anachronism, but Layla also documented its origin.",
        options: ["she noticed", "did she notice", "noticed she", "was notice"],
        correctAnswer: "did she notice",
        explanationAr: "بعد Not only في أول الجملة نقلب المساعد did قبل الفاعل.",
      },
    ],
    speakSentenceEn: "Seldom had the department seen such persuasive evidence in a graduation defense.",
    linkedLessonId: "story-y4-thrill-1",
    linkedLessonTitleAr: "خزانة الأرشيف المغلقة",
    errorKeywords: ["seldom", "not only", "inversion", "hedging", "تحوط", "القلب"],
  },
];

const COLLOCATION_MAP: Record<string, { en: string; ar: string }> = {
  diligent: { en: "a diligent student", ar: "طالب مجتهد ومثابر" },
  syllabus: { en: "follow the course syllabus", ar: "يتبع توصيف المقرر" },
  comprehension: { en: "reading comprehension", ar: "الفهم القرائي" },
  semester: { en: "academic semester", ar: "فصل دراسي جامعي" },
  courtyard: { en: "university courtyard", ar: "ساحة الكلية" },
  consistent: { en: "consistent daily practice", ar: "ممارسة يومية منتظمة" },
  singular: { en: "singular subject", ar: "فاعل مفرد" },
  routine: { en: "daily study routine", ar: "روتين دراسي يومي" },
  faculty: { en: "Faculty of Arts", ar: "كلية الآداب" },
  participate: { en: "participate in discussion", ar: "يشارك في النقاش" },
  market: { en: "go to the old market", ar: "يذهب إلى السوق القديم" },
  street: { en: "narrow street", ar: "شارع ضيق" },
  corner: { en: "turn at the corner", ar: "ينعطف عند الزاوية" },
  straight: { en: "go straight ahead", ar: "سر مباشرة للأمام" },
  turn: { en: "turn left / right", ar: "ينعطف يساراً / يميناً" },
  station: { en: "main bus station", ar: "محطة الباصات الرئيسية" },
  narrow: { en: "narrow passage", ar: "ممر ضيق" },
  reach: { en: "reach the destination", ar: "يصل إلى الوجهة" },
  gate: { en: "main university gate", ar: "بوابة الجامعة الرئيسية" },
  classmate: { en: "friendly classmate", ar: "زميل دراسة ودود" },
  greet: { en: "greet politely", ar: "يحيّي بأدب" },
  courage: { en: "speak with courage", ar: "يتحدث بشجاعة" },
  morning: { en: "early morning lecture", ar: "محاضرة الصباح الباكر" },
  tea: { en: "warm cup of tea", ar: "كوب شاي دافئ" },
  seat: { en: "take a seat", ar: "يجلس في مقعد" },
  ready: { en: "ready for the exam", ar: "جاهز للاختبار" },
  envelope: { en: "sealed envelope", ar: "مظروف مختوم" },
  vanish: { en: "vanish without a trace", ar: "يختفي دون أثر" },
  clue: { en: "find a clear clue", ar: "يجد دليلاً واضحاً" },
  hallway: { en: "quiet hallway", ar: "ممر هادئ" },
  search: { en: "search carefully", ar: "يبحث بعناية" },
  behind: { en: "hide behind the shelf", ar: "يختبئ خلف الرف" },
  safe: { en: "keep papers safe", ar: "يحفظ الأوراق بأمان" },
  relief: { en: "sigh with relief", ar: "يتنفس الصعداء بارتياح" },
  puzzled: { en: "look puzzled", ar: "يبدو متحيراً" },
  mysterious: { en: "mysterious disappearance", ar: "اختفاء غامض" },
  pavement: { en: "tap the stone pavement", ar: "يطرق الرصيف الحجري" },
  assistant: { en: "shop assistant", ar: "مساعد المتجر" },
  tunnel: { en: "dig a secret tunnel", ar: "يحفر نفقاً سرياً" },
  warning: { en: "without prior warning", ar: "دون إنذار مسبق" },
  observe: { en: "observe subtle details", ar: "يلاحظ التفاصيل الدقيقة" },
  crime: { en: "prevent a crime", ar: "يمنع جريمة" },
  symptom: { en: "describe a symptom", ar: "يصف عَرَضاً مرضياً" },
  fever: { en: "mild fever", ar: "حمى خفيفة" },
  prescription: { en: "medical prescription", ar: "وصفة طبية" },
  clinic: { en: "campus clinic", ar: "عيادة الجامعة" },
  recover: { en: "recover quickly", ar: "يتعافى سريعاً" },
  fluid: { en: "drink warm fluids", ar: "يشرب سوائل دافئة" },
  throat: { en: "sore throat", ar: "التهاب الحلق" },
  appointment: { en: "book an appointment", ar: "يحجز موعداً" },
  internship: { en: "summer internship", ar: "تدريب مهني صيفي" },
  deadline: { en: "meet a tight deadline", ar: "يلتزم بالموعد النهائي" },
  initiative: { en: "take the initiative", ar: "يبادر بالخطوة الأولى" },
  qualification: { en: "academic qualification", ar: "مؤهل أكاديمي" },
  milestone: { en: "daily milestone", ar: "مرحلة إنجاز يومية" },
  candidate: { en: "strong candidate", ar: "مرشح قوي" },
  teamwork: { en: "effective teamwork", ar: "عمل جماعي فعّال" },
  bilingual: { en: "bilingual glossary", ar: "مسرد ثنائي اللغة" },
  portrait: { en: "hidden portrait", ar: "لوحة مخفية" },
  reckless: { en: "reckless wish", ar: "أمنية متهورة" },
  flawless: { en: "outwardly flawless", ar: "متقن المظهر ظاهرياً" },
  conscience: { en: "troubled conscience", ar: "ضمير مثقل" },
  accountability: { en: "moral accountability", ar: "مسؤولية أخلاقية" },
  satirize: { en: "satirize social norms", ar: "يسخر نقدياً من الأعراف" },
  axiom: { en: "philosophical axiom", ar: "مُسلّمة فلسفية" },
  ironic: { en: "ironic tone", ar: "نبرة ساخرة" },
  hedging: { en: "academic hedging", ar: "التحوط الأكاديمي" },
  methodology: { en: "research methodology", ar: "منهجية البحث" },
  enigma: { en: "solve an enigma", ar: "يحل لغزاً محيراً" },
};

export function getWordCollocation(
  word: string,
  partOfSpeech = "noun"
): { en: string; ar: string } {
  const clean = word.toLowerCase().trim();
  if (COLLOCATION_MAP[clean]) return COLLOCATION_MAP[clean];
  if (partOfSpeech === "verb") {
    return { en: `${clean} effectively`, ar: `تطبيق الفعل (${clean}) بوضوح` };
  }
  if (partOfSpeech === "adj") {
    return { en: `${clean} approach`, ar: `أسلوب / وصف (${clean})` };
  }
  return { en: `key ${clean}`, ar: `مصطلح أساسي (${clean})` };
}

export function getContextualGrammarForLesson(lesson: LessonPackage): ContextualGrammarView {
  const baseRule = lesson.grammarRule;

  // Match bespoke map rule if linked directly or similar topic
  const directMatch = GRAMMAR_MAP_RULES.find((r) => r.linkedLessonId === lesson.id);

  const rawNotice =
    baseRule.noticeSentenceEn ||
    directMatch?.noticeSentenceEn ||
    baseRule.examples?.[0] ||
    lesson.listeningSentences?.[0] ||
    lesson.listeningPassage.split(/(?<=[.!?])\s+/)[0] ||
    "Consistent practice builds clear English sentences.";

  const whatChangedAr =
    baseRule.whatChangedAr ||
    directMatch?.whatChangedAr ||
    `تظهر القاعدة داخل الجملة في صيغة (${baseRule.formulaEn})؛ لاحظ تغيّر شكل الفعل أو أداة الربط ليتطابق مع المعنى والزمن في السياق.`;

  // Strict 2-line concise Arabic explanation
  const explanationAr =
    baseRule.explanationAr ||
    directMatch?.explanationAr ||
    "توضح هذه القاعدة التركيب الصحيح للجملة كما ورد في نص الدرس لضمان الدقة في الاختبار والمحادثة.";

  // Exactly 2 examples from the same text where possible
  const candidatePool = Array.from(
    new Set([
      ...(baseRule.examples || []),
      ...(lesson.listeningSentences || []),
      ...(directMatch?.examples || []),
    ])
  ).filter((s) => s && s.trim().length > 6);
  const examples = candidatePool.slice(0, 2);

  // Arabic vs English interference alert
  const arabicContrastAlertAr =
    baseRule.arabicContrastAlertAr ||
    directMatch?.arabicContrastAlertAr ||
    detectContrastAlertFromRule(baseRule.titleAr, baseRule.formulaEn);

  // 3 Quick Grammar MCQs from lesson/directMatch/generated rule
  let practiceQuestions: GrammarPracticeQuestion[] = [];
  if (baseRule.practiceQuestions && baseRule.practiceQuestions.length >= 3) {
    practiceQuestions = baseRule.practiceQuestions.slice(0, 3);
  } else if (directMatch && directMatch.practiceQuestions.length >= 3) {
    practiceQuestions = directMatch.practiceQuestions.slice(0, 3);
  } else {
    const grammarQsFromLesson = lesson.questions
      .filter((q) => q.errorCategory === "grammar" && q.type !== "order" && q.options.length >= 2)
      .slice(0, 3)
      .map((q) => ({
        id: `cg-${q.id}`,
        promptEn: q.promptEn,
        options: q.options,
        correctAnswer: q.correctAnswer,
        explanationAr: q.explanationAr,
      }));
    practiceQuestions = [...grammarQsFromLesson];
    const fallbackPool: GrammarPracticeQuestion[] = [
      {
        id: `cg-${lesson.id}-f1`,
        promptEn: `Which structure accurately applies "${baseRule.titleAr}" from this unit?`,
        options: [
          examples[0] || rawNotice,
          "Students always skipping grammar pattern",
          "He are write notes yesterday",
          "Although difficult, but easy",
        ],
        correctAnswer: examples[0] || rawNotice,
        explanationAr: `الجملة الصحيحة تطبق قاعدة: ${baseRule.formulaEn}.`,
      },
      {
        id: `cg-${lesson.id}-f2`,
        promptEn: `Notice the sentence: "${rawNotice}". Why does it use this pattern?`,
        options: [
          `To match ${baseRule.formulaEn}`,
          "Because English ignores verb tense",
          "Because nouns replace all verbs",
          "Only for poetic rhyme",
        ],
        correctAnswer: `To match ${baseRule.formulaEn}`,
        explanationAr: explanationAr,
      },
      {
        id: `cg-${lesson.id}-f3`,
        promptEn: `Choose the true statement about "${baseRule.titleAr}":`,
        options: [
          "The rule works directly inside the context sentences of the text.",
          "The rule only applies when translating word-for-word from Arabic.",
          "We never check subject-tense agreement.",
          "Examples are unrelated to the text.",
        ],
        correctAnswer: "The rule works directly inside the context sentences of the text.",
        explanationAr: "نتعلم القاعدة أولاً من داخل جمل النص الحي ثم نتدرب عليها.",
      },
    ];
    for (const fq of fallbackPool) {
      if (practiceQuestions.length >= 3) break;
      practiceQuestions.push(fq);
    }
  }

  const speakSentenceEn =
    baseRule.speakSentenceEn ||
    directMatch?.speakSentenceEn ||
    examples[0] ||
    rawNotice;

  return {
    titleAr: baseRule.titleAr,
    formulaEn: baseRule.formulaEn,
    noticeSentenceEn: rawNotice,
    whatChangedAr,
    explanationAr,
    examples,
    arabicContrastAlertAr,
    practiceQuestions: practiceQuestions.slice(0, 3),
    speakSentenceEn,
  };
}

function detectContrastAlertFromRule(titleAr: string, formulaEn: string): string {
  const combined = `${titleAr} ${formulaEn}`.toLowerCase();
  if (combined.includes("present") || combined.includes("-s") || combined.includes("does")) {
    return "تنبيه عربي/إنجليزي: لا نضع am/is قبل الفعل الأساسي (مثل I am agree ❌)، ونضيف -s فقط مع المفرد في المضارع.";
  }
  if (combined.includes("past") || combined.includes("did") || combined.includes("went")) {
    return "تنبيه عربي/إنجليزي: عند وجود did في السؤال أو النفي نعيد الفعل للأصل المجرد (Did he go? ✅ وليس Did he went? ❌).";
  }
  if (combined.includes("although") || combined.includes("whereas")) {
    return "تنبيه عربي/إنجليزي: بخلاف العربية («رغم... لكن...»)، لا يجتمع although مع but في نفس الجملة الإنجليزية.";
  }
  if (combined.includes("should") || combined.includes("must")) {
    return "تنبيه عربي/إنجليزي: لا تضع كلمة to بعد should أو must (قل You should study ✅ وليس You should to study ❌).";
  }
  if (combined.includes("if") || combined.includes("conditional") || combined.includes("would")) {
    return "تنبيه عربي/إنجليزي: لا نضع would داخل جملة الشرط (If) بل في جملة جواب الشرط فقط.";
  }
  if (combined.includes("passive") || combined.includes("was/were")) {
    return "تنبيه عربي/إنجليزي: المبني للمجهول يحتاج دائماً فعل الكون (was/were/is/are) متبوعاً بالتصريف الثالث V3.";
  }
  return "تنبيه عربي/إنجليزي: تجنب الترجمة الحرفية كلمةً بكلمة من العربية، وطابق زمن الفعل مع ظرف الزمان الإنجليزي.";
}

export function buildComprehensiveDictionary(
  state: EnglishLabState,
  studentCode: string
): UnifiedDictionaryWord[] {
  const map = new Map<string, UnifiedDictionaryWord>();
  const subjectNameMap = new Map<string, string>();
  for (const s of state.subjects) {
    subjectNameMap.set(s.id, s.nameEn);
  }

  const savedMap = new Map<string, DictionaryEntry>();
  for (const d of state.dictionary) {
    savedMap.set(d.word.toLowerCase().trim(), d);
  }

  const studentErrors = state.errorBank.filter((e) => e.studentCode === studentCode);
  const masteredLessonIds = new Set(
    state.completions
      .filter((c) => c.studentCode === studentCode && c.mastered)
      .map((c) => c.lessonId)
  );

  // 1. Collect from every lesson, story, and dialogue vocabulary
  for (const lesson of state.lessons) {
    const subjectLabel =
      lesson.kind === "story"
        ? lesson.storySectionAr || "القصص"
        : subjectNameMap.get(lesson.subjectId) || "مقرر جامعي";

    for (const v of lesson.vocabulary) {
      const key = v.word.toLowerCase().trim();
      if (!key) continue;
      const coll =
        v.collocationEn && v.collocationAr
          ? { en: v.collocationEn, ar: v.collocationAr }
          : getWordCollocation(v.word, v.partOfSpeech);

      const sourceRef: WordSourceRef = {
        lessonId: lesson.id,
        lessonTitleAr: lesson.titleAr,
        subjectNameAr: subjectLabel,
        year: lesson.year,
        cefr: lesson.cefr,
        kind: lesson.kind,
        example: v.example,
      };

      const existing = map.get(key);
      if (existing) {
        if (!existing.sources.some((sr) => sr.lessonId === lesson.id)) {
          existing.sources.push(sourceRef);
        }
        if (lesson.year < existing.year) {
          existing.year = lesson.year;
          existing.cefr = lesson.cefr;
        }
      } else {
        const saved = savedMap.get(key);
        const relatedErrors = studentErrors.filter(
          (e) =>
            e.wrongInput.toLowerCase().includes(key) ||
            e.correctAnswer.toLowerCase().includes(key) ||
            e.titleAr.toLowerCase().includes(key) ||
            e.lessonId === lesson.id
        );
        const wordSpecificErrors = studentErrors.filter(
          (e) =>
            e.wrongInput.toLowerCase().includes(key) ||
            e.correctAnswer.toLowerCase().includes(key) ||
            e.titleAr.toLowerCase().includes(key)
        );
        const hasSpecificErr = wordSpecificErrors.length > 0;
        const lessonDone = masteredLessonIds.has(lesson.id);

        const defaultStatus: DictionaryMasteryStatus = saved?.masteryStatus
          ? saved.masteryStatus
          : saved && saved.reviewCount >= 2
          ? "mastered"
          : saved || lessonDone
          ? "learning"
          : "new";

        const matchedPhrase = lesson.readyPhrases.find((rp) =>
          rp.en.toLowerCase().includes(key)
        );
        const readyPhraseEn =
          saved?.readyPhraseEn ||
          matchedPhrase?.en ||
          `We practice using "${coll.en}" clearly in class.`;
        const readyPhraseAr =
          saved?.readyPhraseAr ||
          matchedPhrase?.ar ||
          `نستخدم التعبير (${coll.ar}) بوضوح في الدرس.`;

        map.set(key, {
          key,
          id: saved?.id || `dict-auto-${key}`,
          word: v.word,
          ipa: saved?.ipa || v.ipa,
          partOfSpeech: v.partOfSpeech || "word",
          arabicMeaning: saved?.arabicMeaning || v.arabicMeaning,
          primaryExample: v.example || saved?.example || "",
          collocationEn: saved?.collocationEn || coll.en,
          collocationAr: saved?.collocationAr || coll.ar,
          readyPhraseEn,
          readyPhraseAr,
          entryKind: saved?.entryKind || "word",
          year: lesson.year,
          cefr: lesson.cefr,
          sources: [sourceRef],
          savedByStudent: saved ? saved.savedByStudent !== false : false,
          masteryStatus: defaultStatus,
          hasError: hasSpecificErr || (relatedErrors.length > 0 && wordSpecificErrors.length > 0),
          errorCount: wordSpecificErrors.length,
          srsIntervalDays: saved?.srsIntervalDays || 1,
          srsStepIndex: saved?.srsStepIndex ?? 0,
          nextReviewDate: saved?.nextReviewDate || new Date().toISOString().slice(0, 10),
          reviewCount: saved?.reviewCount || 0,
          lastPronunciationScore: saved?.lastPronunciationScore,
        });
      }
    }
  }

  // 2. Include any manually saved dictionary words or ready phrases that weren't in lesson vocab
  for (const [key, saved] of savedMap.entries()) {
    if (!map.has(key)) {
      const coll =
        saved.collocationEn && saved.collocationAr
          ? { en: saved.collocationEn, ar: saved.collocationAr }
          : getWordCollocation(saved.word, saved.partOfSpeech);
      map.set(key, {
        key,
        id: saved.id,
        word: saved.word,
        ipa: saved.ipa,
        partOfSpeech: saved.partOfSpeech || (saved.entryKind === "phrase" ? "phrase" : "word"),
        arabicMeaning: saved.arabicMeaning,
        primaryExample: saved.example,
        collocationEn: coll.en,
        collocationAr: coll.ar,
        readyPhraseEn: saved.readyPhraseEn || saved.word,
        readyPhraseAr: saved.readyPhraseAr || saved.arabicMeaning,
        entryKind: saved.entryKind || "word",
        year: saved.year || 1,
        cefr: saved.cefr || "A2",
        sources: saved.sources || [
          {
            lessonId: "saved",
            lessonTitleAr: saved.sourceLessonTitle || "كلماتي المحفوظة",
            subjectNameAr: saved.entryKind === "phrase" ? "عبارة جاهزة محفوظة" : "كلماتي المحفوظة",
            year: saved.year || 1,
            cefr: saved.cefr || "A2",
            kind: "curriculum",
            example: saved.example,
          },
        ],
        savedByStudent: true,
        masteryStatus:
          saved.masteryStatus || (saved.reviewCount >= 2 ? "mastered" : "learning"),
        hasError: studentErrors.some(
          (e) =>
            e.wrongInput.toLowerCase().includes(key) ||
            e.correctAnswer.toLowerCase().includes(key)
        ),
        errorCount: 0,
        srsIntervalDays: saved.srsIntervalDays,
        srsStepIndex: saved.srsStepIndex ?? 0,
        nextReviewDate: saved.nextReviewDate,
        reviewCount: saved.reviewCount,
        lastPronunciationScore: saved.lastPronunciationScore,
      });
    }
  }

  return Array.from(map.values()).sort((a, b) => a.year - b.year || a.word.localeCompare(b.word));
}

export interface GrammarMapEntryWithStats extends GrammarMapRule {
  status: GrammarMasteryStatus;
  errorCount: number;
  unresolvedErrorCount: number;
  isHighError: boolean;
}

export function getGrammarMapWithStats(
  state: EnglishLabState,
  studentCode: string
): GrammarMapEntryWithStats[] {
  const myErrors = state.errorBank.filter((e) => e.studentCode === studentCode);
  const myCompletions = state.completions.filter((c) => c.studentCode === studentCode);
  const progressMap = state.grammarProgress || {};

  return GRAMMAR_MAP_RULES.map((rule) => {
    const matchedErrors = myErrors.filter((err) => {
      if (err.lessonId === rule.linkedLessonId && err.category === "grammar") return true;
      const haystack = `${err.titleAr} ${err.explanationAr} ${err.wrongInput} ${err.correctAnswer}`.toLowerCase();
      return rule.errorKeywords.some((kw) => haystack.includes(kw.toLowerCase()));
    });

    const totalOccurrences = matchedErrors.reduce((sum, e) => sum + e.occurrences, 0);
    const unresolvedErrorCount = matchedErrors.filter((e) => !e.mastered).length;
    const isHighError = unresolvedErrorCount > 0 && totalOccurrences >= 2;

    const explicitStatus = progressMap[rule.id];
    const lessonMastered = myCompletions.some(
      (c) => c.lessonId === rule.linkedLessonId && c.mastered
    );
    const lessonTried = myCompletions.some((c) => c.lessonId === rule.linkedLessonId);

    const status: GrammarMasteryStatus = explicitStatus
      ? explicitStatus
      : lessonMastered && unresolvedErrorCount === 0
      ? "mastered"
      : lessonTried || matchedErrors.length > 0
      ? "learning"
      : "not_started";

    return {
      ...rule,
      status,
      errorCount: totalOccurrences,
      unresolvedErrorCount,
      isHighError,
    };
  });
}
