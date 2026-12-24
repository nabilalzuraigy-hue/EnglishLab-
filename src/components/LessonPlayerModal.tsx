import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  BookmarkPlus,
  BookOpen,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  EyeOff,
  Headphones,
  HelpCircle,
  LockOpen,
  MessageSquare,
  Mic,
  MicOff,
  Pause,
  PenTool,
  Play,
  RefreshCw,
  RotateCcw,
  Send,
  Sparkles,
  Volume2,
  X,
} from "lucide-react";
import {
  AccentType,
  DictionaryEntry,
  DictionaryMasteryStatus,
  ErrorBankItem,
  LastRecordingSnapshot,
  LessonCompletionRecord,
  LessonPackage,
  LessonQuestion,
  SrsIntervalDays,
  UserAccount,
  VocabItem,
} from "../types/englishlab";
import {
  computeWordAccuracy,
  createSpeechRecognizer,
  isSpeechRecognitionSupported,
  speakEnglish,
  SpeechSpeedMode,
  speechRateFromMode,
  stopSpeaking,
} from "../services/speechService";
import {
  gradeSummaryLocally,
  hashString,
  socraticLocalReply,
} from "../services/geminiClient";
import { addDaysISO } from "../services/storageService";
import {
  getContextualGrammarForLesson,
  getWordCollocation,
  UnifiedDictionaryWord,
} from "../services/contextualLearningService";
import {
  diagnosePhonemeAndStress,
  evaluateWritingWithCategories,
  formatSrsIntervalAr,
  hydrateLessonPackage,
  SRS_SCHEDULE_DAYS,
  WritingEvaluationResult,
} from "../services/learningEngineService";
import { UnifiedWordCard } from "./UnifiedWordCard";
import { ContextualGrammarBlock } from "./ContextualGrammarBlock";
import { SpeakDualButtons } from "./SpeakDualButtons";
import { BidiText } from "./BidiText";

interface LessonPlayerModalProps {
  lesson: LessonPackage;
  subjectNameAr: string;
  user: UserAccount;
  isOnline: boolean;
  geminiRemaining: number;
  geminiCache: Record<string, unknown>;
  dictionary: DictionaryEntry[];
  unifiedDictionary: UnifiedDictionaryWord[];
  remediateQuestionIds?: string[];
  initialSpeedMode?: SpeechSpeedMode;
  trainingTier?: "support" | "standard" | "challenge";
  isDownloaded?: boolean;
  attemptsUsed?: number;
  onToggleDownload?: (lessonId: string) => void;
  onClose: () => void;
  onAddToDictionary: (vocab: VocabItem, lesson: LessonPackage, silent?: boolean) => void;
  onSavePhraseToDictionary?: (
    phraseEn: string,
    phraseAr: string,
    lesson: LessonPackage
  ) => void;
  onUpdateWordStatus: (wordKey: string, status: DictionaryMasteryStatus) => void;
  onMarkWordSrs: (wordKey: string, days: SrsIntervalDays) => void;
  onRecordWordPronunciation: (
    wordKey: string,
    score: number,
    spokenText?: string,
    missedWords?: string[]
  ) => void;
  onSaveLastRecording?: (snapshot: LastRecordingSnapshot) => void;
  onCompleteGrammarDrill?: (ruleId: string, passed: boolean) => void;
  onConsumeGeminiQuota: (cacheKey?: string, cacheValue?: unknown, fromCache?: boolean) => void;
  onCompleteLesson: (
    record: LessonCompletionRecord,
    newErrors: Omit<
      ErrorBankItem,
      "id" | "occurrences" | "fixedCount" | "mastered" | "lastSeenAt" | "nextReviewAt"
    >[],
    xpEarned: number
  ) => void;
}

type PlayerStep = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;
type DialogueLevelMode = "choice" | "complete" | "free";

const STEP_LABELS: Record<PlayerStep, string> = {
  1: "الاستماع بدون نص",
  2: "النص والقاموس",
  3: "القاعدة والعبارات",
  4: "الأسئلة التفاعلية",
  5: "الترديد والنطق",
  6: "الكتابة والإملاء",
  7: "الحوار التفاعلي",
  8: "عبّر بطريقتك ونقل المعنى",
  9: "النتيجة والإتقان",
};

const LEVEL_ARABIC: Record<string, string> = {
  A1: "مبتدئ",
  A2: "مبتدئ متقدم",
  B1: "متوسط",
  B2: "فوق المتوسط",
  C1: "متقدم",
};

const HELP_PHRASES = [
  {
    tag: "طلب توضيح",
    en: "Could you explain that part in simpler words, please?",
    ar: "هل يمكنك توضيح هذا الجزء بكلمات أبسط من فضلك؟",
  },
  {
    tag: "سؤال وجواب",
    en: "What happened right after that moment?",
    ar: "ماذا حدث مباشرة بعد تلك اللحظة؟",
  },
  {
    tag: "موافقة",
    en: "I agree with your point, and I would also add...",
    ar: "أتفق مع نقطتك، وأود أن أضيف أيضاً...",
  },
  {
    tag: "اختلاف مهذّب",
    en: "I understand that view, however I think another option is better.",
    ar: "أتفهم هذا الرأي، ولكن أرى أن خياراً آخر أفضل.",
  },
];

export const LessonPlayerModal: React.FC<LessonPlayerModalProps> = ({
  lesson,
  subjectNameAr,
  user,
  isOnline,
  geminiRemaining,
  geminiCache,
  dictionary,
  unifiedDictionary,
  remediateQuestionIds,
  initialSpeedMode = "normal",
  trainingTier = "standard",
  isDownloaded = false,
  attemptsUsed = 0,
  onToggleDownload,
  onClose,
  onAddToDictionary,
  onSavePhraseToDictionary,
  onUpdateWordStatus,
  onMarkWordSrs,
  onRecordWordPronunciation,
  onSaveLastRecording,
  onCompleteGrammarDrill,
  onConsumeGeminiQuota,
  onCompleteLesson,
}) => {
  const activeLesson = useMemo(() => hydrateLessonPackage(lesson), [lesson]);
  const actCfg = activeLesson.activityConfig!;
  const writingPack = activeLesson.writingPack!;
  const dictationItems = activeLesson.dictationItems!;
  const mediationTask = activeLesson.mediationTask!;

  const visibleSteps: PlayerStep[] = useMemo(() => {
    const steps: PlayerStep[] = [1, 2, 3, 4, 5];
    if (actCfg.enableGraduatedWriting || actCfg.enableDictation) steps.push(6);
    if (actCfg.enableInteractiveDialogue) steps.push(7);
    if (actCfg.enableMediation) steps.push(8);
    steps.push(9);
    return steps;
  }, [actCfg]);

  const getNextStep = (current: PlayerStep): PlayerStep => {
    const idx = visibleSteps.indexOf(current);
    if (idx === -1 || idx + 1 >= visibleSteps.length) return 9;
    return visibleSteps[idx + 1];
  };

  const getPrevStep = (current: PlayerStep): PlayerStep => {
    const idx = visibleSteps.indexOf(current);
    if (idx <= 0) return 1;
    return visibleSteps[idx - 1];
  };

  const isRemediationOnly = Boolean(remediateQuestionIds && remediateQuestionIds.length > 0);
  const [step, setStep] = useState<PlayerStep>(isRemediationOnly ? 4 : 1);
  const accent: AccentType = "en-US";
  const [speedMode, setSpeedMode] = useState<SpeechSpeedMode>(initialSpeedMode);
  const speechRate = speechRateFromMode(speedMode);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [speechNoticeAr, setSpeechNoticeAr] = useState<string | null>(null);
  const [stepGateNoticeAr, setStepGateNoticeAr] = useState<string | null>(null);
  const [latestRecording, setLatestRecording] = useState<LastRecordingSnapshot | null>(null);

  const maxQuizAttempts = lesson.maxQuizAttempts ?? 2;
  const remainingAttempts = Math.max(0, maxQuizAttempts - attemptsUsed);
  const isUngradedStory = lesson.kind === "story" && lesson.storyGraded !== true;
  const isPracticeOnly = isRemediationOnly || isUngradedStory || remainingAttempts <= 0;
  const [quizStarted, setQuizStarted] = useState<boolean>(isRemediationOnly);
  const [quizFinished, setQuizFinished] = useState<boolean>(false);

  // Step 1 timer & playback tracking
  const [listenSeconds, setListenSeconds] = useState(0);
  const [listenActive, setListenActive] = useState(false);
  const [hasPlayedStep1, setHasPlayedStep1] = useState(false);

  // Step 2 vocab inspector & saved ready phrases tracker
  const [selectedVocab, setSelectedVocab] = useState<VocabItem | null>(
    lesson.vocabulary[0] || null
  );
  const [savedPhrasesLocal, setSavedPhrasesLocal] = useState<string[]>([]);

  // Step 4 Questions
  const activeQuestions: LessonQuestion[] = useMemo(() => {
    if (isRemediationOnly && remediateQuestionIds) {
      const subset = lesson.questions.filter((q) => remediateQuestionIds.includes(q.id));
      return subset.length > 0 ? subset : lesson.questions;
    }
    return lesson.questions;
  }, [isRemediationOnly, remediateQuestionIds, lesson.questions]);

  const [qIndex, setQIndex] = useState(0);
  const [selectedOpt, setSelectedOpt] = useState<string>("");
  const [orderedWords, setOrderedWords] = useState<string[]>([]);
  const [qSubmitted, setQSubmitted] = useState(false);
  const [qIsCorrect, setQIsCorrect] = useState(false);
  const [showSimilar, setShowSimilar] = useState(false);
  const [simSelected, setSimSelected] = useState("");
  const [simSubmitted, setSimSubmitted] = useState(false);
  const [correctQIds, setCorrectQIds] = useState<string[]>([]);
  const [wrongQIds, setWrongQIds] = useState<string[]>([]);
  const [capturedErrors, setCapturedErrors] = useState<
    Omit<
      ErrorBankItem,
      "id" | "occurrences" | "fixedCount" | "mastered" | "lastSeenAt" | "nextReviewAt"
    >[]
  >([]);

  // Step 5 Shadowing + Phoneme Diagnosis (voice score kept separate from typed writing practice)
  const [shadowIndex, setShadowIndex] = useState(0);
  const [isRecordingShadow, setIsRecordingShadow] = useState(false);
  const [shadowManualText, setShadowManualText] = useState("");
  const [shadowScores, setShadowScores] = useState<
    Record<number, { score: number; text: string; missed: string[] }>
  >({});
  const [shadowTypedPractice, setShadowTypedPractice] = useState<
    Record<number, { text: string; matchedPct: number; missed: string[] }>
  >({});
  const recognizerRef = useRef<{ start: () => void; stop: () => void } | null>(null);

  // Step 6 Graduated Writing + Audio Dictation + Self-Correction Rewrite Loop
  const enabledWritingStages = useMemo<number[]>(() => {
    if (actCfg.writingStageCount === 2) return [1, 6];
    if (actCfg.writingStageCount === 4) return [1, 2, 4, 6];
    return [1, 2, 3, 4, 5, 6];
  }, [actCfg.writingStageCount]);

  const [step6Tab, setStep6Tab] = useState<"writing" | "dictation">(
    actCfg.enableGraduatedWriting ? "writing" : "dictation"
  );
  const [writingStageIdx, setWritingStageIdx] = useState(0);
  const currentWritingStage = enabledWritingStages[writingStageIdx] || 1;

  // Inputs per stage
  const [wMissingInput, setWMissingInput] = useState("");
  const [wWordOrderPicked, setWWordOrderPicked] = useState<string[]>([]);
  const [wSentOrderPicked, setWSentOrderPicked] = useState<string[]>([]);
  const [wGuidedSentInput, setWGuidedSentInput] = useState("");
  const [wGuidedParaInput, setWGuidedParaInput] = useState("");
  const [wFreeInput, setWFreeInput] = useState("");

  // Self-correction & rewrite state per stage
  const [writingStageEval, setWritingStageEval] = useState<
    Record<number, WritingEvaluationResult>
  >({});
  const [writingSelfAttempts, setWritingSelfAttempts] = useState<Record<number, number>>({});
  const [writingRevealed, setWritingRevealed] = useState<Record<number, boolean>>({});
  const [writingRewriteInputs, setWritingRewriteInputs] = useState<Record<number, string>>({});
  const [writingRewrittenDone, setWritingRewrittenDone] = useState<Record<number, boolean>>({});

  // Audio Dictation state
  const [dicIndex, setDicIndex] = useState(0);
  const [dicInput, setDicInput] = useState("");
  const [dicEvalMap, setDicEvalMap] = useState<Record<number, WritingEvaluationResult>>({});
  const [dicAttempts, setDicAttempts] = useState<Record<number, number>>({});
  const [dicRevealed, setDicRevealed] = useState<Record<number, boolean>>({});
  const [dicRewriteInput, setDicRewriteInput] = useState("");
  const [dicRewrittenDone, setDicRewrittenDone] = useState<Record<number, boolean>>({});

  // Step 7 Interactive Dialogue + Speed-Fluency Replay
  const dialogueTurns = useMemo(
    () => activeLesson.dialogue.slice(0, actCfg.dialogueTurnLimit),
    [activeLesson.dialogue, actCfg.dialogueTurnLimit]
  );
  const [userRole, setUserRole] = useState<"A" | "B">("B");
  const [hideMyLines, setHideMyLines] = useState(false);
  const [dialogueMode, setDialogueMode] = useState<DialogueLevelMode>(
    trainingTier === "support" ? "choice" : trainingTier === "challenge" ? "free" : "complete"
  );
  const [showHelpPhrases, setShowHelpPhrases] = useState(false);
  const [dialogueTurnIdx, setDialogueTurnIdx] = useState(0);
  const [dialogueInput, setDialogueInput] = useState("");
  const [isRecordingDialogue, setIsRecordingDialogue] = useState(false);
  const [turnScores, setTurnScores] = useState<Record<number, number>>({});
  const [turnFeedback, setTurnFeedback] = useState<
    Record<number, { text: string; score: number; missed: string[]; gentleTip?: string }>
  >({});
  const [dialogueElapsedSec, setDialogueElapsedSec] = useState(0);
  const [dialogueFirstSeconds, setDialogueFirstSeconds] = useState<number | null>(null);
  const [dialogueBestSeconds, setDialogueBestSeconds] = useState<number | null>(null);
  const [dialogueRun1Avg, setDialogueRun1Avg] = useState<number | null>(null);
  const [isSpeedReplayMode, setIsSpeedReplayMode] = useState(false);
  const [dialogueCompletedRun, setDialogueCompletedRun] = useState(false);
  const [storyPredictText, setStoryPredictText] = useState("");
  const [storyPredictChecked, setStoryPredictChecked] = useState<string | null>(null);

  // Step 8 Mediation + Optional Quick Socratic Follow-up
  const [mediationInput, setMediationInput] = useState("");
  const [mediationEval, setMediationEval] = useState<WritingEvaluationResult | null>(null);
  const [mediationAttempts, setMediationAttempts] = useState(0);
  const [mediationRevealed, setMediationRevealed] = useState(false);
  const [mediationRewrite, setMediationRewrite] = useState("");
  const [mediationRewriteDone, setMediationRewriteDone] = useState(false);

  const [showFreeChat, setShowFreeChat] = useState(false);
  const [chatHistory, setChatHistory] = useState<
    Array<{ sender: "ai" | "student"; text: string; hintAr?: string; feedbackAr?: string }>
  >([
    {
      sender: "ai",
      text: `Hello ${user.nameEn.split(" ")[0]}! In one short sentence, what was most useful in "${lesson.titleEn}"?`,
      hintAr: "أجب بجملة إنجليزية قصيرة من فهمك، ولا تقلق من الأخطاء.",
    },
  ]);
  const [chatInput, setChatInput] = useState("");
  const [chatLoading, setChatLoading] = useState(false);
  const [isRecordingChat, setIsRecordingChat] = useState(false);
  const [chatSecondsLeft, setChatSecondsLeft] = useState(180);

  // Step 9 Spaced Review Selection (1/3/7/14/30)
  const [srsDays, setSrsDays] = useState<SrsIntervalDays>(3);
  const [savedCompletion, setSavedCompletion] = useState(false);

  useEffect(() => {
    if (!listenActive) return;
    const t = setInterval(() => setListenSeconds((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [listenActive]);

  useEffect(() => {
    if (step !== 7 || dialogueCompletedRun) return;
    const t = setInterval(() => setDialogueElapsedSec((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [step, dialogueCompletedRun]);

  useEffect(() => {
    if (step !== 8 || !showFreeChat) return;
    const t = setInterval(() => {
      setChatSecondsLeft((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(t);
  }, [step, showFreeChat]);

  useEffect(() => {
    return () => {
      stopSpeaking();
      recognizerRef.current?.stop();
    };
  }, []);

  const currentQuestion = activeQuestions[qIndex];
  const shadowSentences =
    lesson.listeningSentences.length > 0 ? lesson.listeningSentences : [lesson.listeningPassage];

  const handleSpeak = (text: string) => {
    setIsSpeaking(true);
    speakEnglish(text, accent, speechRate, () => setIsSpeaking(false));
  };

  const handleStopSpeak = () => {
    stopSpeaking();
    setIsSpeaking(false);
  };

  const contextualGrammar = useMemo(() => getContextualGrammarForLesson(lesson), [lesson]);

  const activeUnifiedWord: UnifiedDictionaryWord | null = useMemo(() => {
    if (!selectedVocab) return null;
    const key = selectedVocab.word.toLowerCase().trim();
    const matched = unifiedDictionary.find((u) => u.key === key);
    if (matched) return matched;
    const coll = getWordCollocation(selectedVocab.word, selectedVocab.partOfSpeech);
    return {
      key,
      id: selectedVocab.id,
      word: selectedVocab.word,
      ipa: selectedVocab.ipa,
      partOfSpeech: selectedVocab.partOfSpeech,
      arabicMeaning: selectedVocab.arabicMeaning,
      primaryExample: selectedVocab.example,
      collocationEn: selectedVocab.collocationEn || coll.en,
      collocationAr: selectedVocab.collocationAr || coll.ar,
      readyPhraseEn: `We practice using "${coll.en}" clearly in class.`,
      readyPhraseAr: `نستخدم التعبير (${coll.ar}) بوضوح في الدرس.`,
      year: lesson.year,
      cefr: lesson.cefr,
      sources: [
        {
          lessonId: lesson.id,
          lessonTitleAr: lesson.titleAr,
          subjectNameAr,
          year: lesson.year,
          cefr: lesson.cefr,
          kind: lesson.kind,
          example: selectedVocab.example,
        },
      ],
      savedByStudent: dictionary.some(
        (d) => d.word.toLowerCase() === key && d.savedByStudent !== false
      ),
      masteryStatus: "new",
      hasError: false,
      errorCount: 0,
      srsIntervalDays: 1,
      nextReviewDate: addDaysISO(1),
      reviewCount: 0,
    };
  }, [selectedVocab, unifiedDictionary, lesson, subjectNameAr, dictionary]);

  const passageTokens = useMemo(() => {
    const vocabMap = new Map<string, VocabItem>();
    for (const v of lesson.vocabulary) {
      vocabMap.set(v.word.toLowerCase(), v);
    }
    return lesson.listeningPassage.split(/(\s+)/).map((tok, i) => {
      const clean = tok.toLowerCase().replace(/[^a-z]/g, "");
      const matched = vocabMap.get(clean);
      return { key: i, raw: tok, vocab: matched };
    });
  }, [lesson.listeningPassage, lesson.vocabulary]);

  const isPhraseSavedInDict = (phraseEn: string) => {
    const clean = phraseEn.toLowerCase().trim();
    return (
      savedPhrasesLocal.includes(clean) ||
      dictionary.some((d) => d.word.toLowerCase().trim() === clean && d.savedByStudent !== false)
    );
  };

  const handleSavePhrase = (phraseEn: string, phraseAr: string) => {
    const clean = phraseEn.toLowerCase().trim();
    if (!savedPhrasesLocal.includes(clean)) {
      setSavedPhrasesLocal((prev) => [...prev, clean]);
    }
    onSavePhraseToDictionary?.(phraseEn, phraseAr, lesson);
  };

  const handleCheckQuestion = () => {
    if (!currentQuestion) return;
    const answer =
      currentQuestion.type === "order" ? orderedWords.join(" ").trim() : selectedOpt;
    if (!answer) return;

    const correct = answer.trim().toLowerCase() === currentQuestion.correctAnswer.trim().toLowerCase();
    setQSubmitted(true);
    setQIsCorrect(correct);

    if (correct) {
      if (!correctQIds.includes(currentQuestion.id)) {
        setCorrectQIds((prev) => [...prev, currentQuestion.id]);
      }
    } else {
      if (!wrongQIds.includes(currentQuestion.id)) {
        setWrongQIds((prev) => [...prev, currentQuestion.id]);
      }
      setCapturedErrors((prev) => [
        ...prev,
        {
          studentCode: user.code,
          category: currentQuestion.errorCategory,
          titleAr: `خطأ في: ${currentQuestion.promptAr}`,
          wrongInput: answer,
          correctAnswer: currentQuestion.correctAnswer,
          explanationAr: currentQuestion.explanationAr,
          lessonId: lesson.id,
          lessonTitleAr: lesson.titleAr,
          srsIntervalDays: 1,
          srsStepIndex: 0,
          drillQuestion: currentQuestion.similarQuestion,
        },
      ]);
    }
  };

  const handleNextQuestion = () => {
    if (qIndex + 1 < activeQuestions.length) {
      setQIndex((i) => i + 1);
      setSelectedOpt("");
      setOrderedWords([]);
      setQSubmitted(false);
      setQIsCorrect(false);
      setShowSimilar(false);
      setSimSelected("");
      setSimSubmitted(false);
    } else {
      setQuizFinished(true);
    }
  };

  const recordLatestOnly = (text: string, score: number, missedWords: string[]) => {
    const snap: LastRecordingSnapshot = {
      text,
      score,
      missedWords,
      accent,
      recordedAt: new Date().toISOString(),
      sourceTitleAr: lesson.titleAr,
    };
    setLatestRecording(snap);
    onSaveLastRecording?.(snap);
  };

  const startVoiceCapture = (
    onDone: (transcript: string) => void,
    setBusy: (b: boolean) => void
  ) => {
    if (!isSpeechRecognitionSupported()) {
      setSpeechNoticeAr(
        "التعرف الصوتي غير مدعوم في هذا المتصفح — يمكنك استخدام حقل تدريب الكتابة بالأسفل (لا يُحتسب ضمن درجة النطق)."
      );
      setBusy(false);
      return;
    }
    setSpeechNoticeAr(null);
    setBusy(true);
    const rec = createSpeechRecognizer(
      accent,
      (transcript) => {
        onDone(transcript);
      },
      (msgAr) => {
        setSpeechNoticeAr(msgAr);
        setBusy(false);
      },
      () => {
        setBusy(false);
      }
    );
    if (rec) {
      recognizerRef.current = rec;
      rec.start();
    } else {
      setBusy(false);
    }
  };

  const evaluateShadowVoice = (spoken: string) => {
    const clean = spoken.trim();
    if (!clean) return;
    const expected = shadowSentences[shadowIndex] || "";
    const res = computeWordAccuracy(expected, clean);
    setShadowScores((prev) => ({
      ...prev,
      [shadowIndex]: { score: res.score, text: clean, missed: res.missedWords },
    }));
    recordLatestOnly(clean, res.score, res.missedWords);
  };

  const evaluateShadowTyping = (typed: string) => {
    const clean = typed.trim();
    if (!clean) return;
    const expected = shadowSentences[shadowIndex] || "";
    const res = computeWordAccuracy(expected, clean);
    setShadowTypedPractice((prev) => ({
      ...prev,
      [shadowIndex]: { text: clean, matchedPct: res.score, missed: res.missedWords },
    }));
  };

  // Graduated Writing Evaluator for Stage 1..6
  const handleEvaluateWritingStage = (stageNum: number) => {
    let raw = "";
    let config: Parameters<typeof evaluateWritingWithCategories>[1] = { minWords: 1 };

    if (stageNum === 1) {
      raw = wMissingInput;
      config = {
        expectedEn: writingPack.missingWord.targetWord,
        keywords: [writingPack.missingWord.targetWord],
        minWords: 1,
      };
    } else if (stageNum === 2) {
      raw = wWordOrderPicked.join(" ");
      config = {
        expectedEn: writingPack.wordOrder.correctSentenceEn,
        minWords: 3,
      };
    } else if (stageNum === 3) {
      raw = wSentOrderPicked.join(" ");
      config = {
        expectedEn: writingPack.sentenceOrder.correctParagraphEn,
        minWords: 6,
      };
    } else if (stageNum === 4) {
      raw = wGuidedSentInput;
      config = {
        keywords: [writingPack.guidedSentence.targetWord],
        minWords: 4,
      };
    } else if (stageNum === 5) {
      raw = wGuidedParaInput;
      config = {
        keywords: writingPack.guidedParagraph.keywords,
        minWords: 10,
      };
    } else {
      raw = wFreeInput;
      config = {
        keywords: writingPack.freeWriting.keywords,
        minWords: 10,
      };
    }

    const res = evaluateWritingWithCategories(raw, config);
    setWritingStageEval((prev) => ({ ...prev, [stageNum]: res }));
    setWritingSelfAttempts((prev) => ({ ...prev, [stageNum]: (prev[stageNum] || 0) + 1 }));
    if (res.passed && !writingRewriteInputs[stageNum]) {
      setWritingRewriteInputs((prev) => ({ ...prev, [stageNum]: raw }));
    }
  };

  const getModelForWritingStage = (stageNum: number): string => {
    if (stageNum === 1) return writingPack.missingWord.fullSentenceEn;
    if (stageNum === 2) return writingPack.wordOrder.correctSentenceEn;
    if (stageNum === 3) return writingPack.sentenceOrder.correctParagraphEn;
    if (stageNum === 4) return writingPack.guidedSentence.modelSentenceEn;
    if (stageNum === 5) return writingPack.guidedParagraph.modelParagraphEn;
    return writingPack.freeWriting.modelEn;
  };

  const handleConfirmWritingRewrite = (stageNum: number) => {
    const rw = (writingRewriteInputs[stageNum] || "").trim();
    if (rw.length < 2) return;
    setWritingRewrittenDone((prev) => ({ ...prev, [stageNum]: true }));
  };

  // Audio Dictation Evaluator
  const currentDicItem = dictationItems[dicIndex];
  const handleEvaluateDictation = () => {
    if (!currentDicItem) return;
    const res = evaluateWritingWithCategories(dicInput, {
      expectedEn: currentDicItem.expectedEn,
      keywords: [currentDicItem.expectedEn],
      minWords: currentDicItem.kind === "word" ? 1 : 3,
    });
    setDicEvalMap((prev) => ({ ...prev, [dicIndex]: res }));
    setDicAttempts((prev) => ({ ...prev, [dicIndex]: (prev[dicIndex] || 0) + 1 }));
    if (res.passed) {
      setDicRewriteInput(dicInput.trim());
    }
  };

  const handleConfirmDictationRewrite = () => {
    if (!dicRewriteInput.trim()) return;
    setDicRewrittenDone((prev) => ({ ...prev, [dicIndex]: true }));
  };

  // Dialogue Helpers: Level-adapted options & gentle feedback
  const dialogueChoiceOptions = useMemo(() => {
    const turn = dialogueTurns[dialogueTurnIdx];
    if (!turn) return [];
    const alt1 =
      dialogueTurnIdx % 3 === 0
        ? "Could you repeat that part clearly, please?"
        : dialogueTurnIdx % 3 === 1
        ? "I agree with you, and I want to add one detail."
        : "I see your view, however let us check another example.";
    const alt2 = "Sorry, I did not read the textbook at all yesterday.";
    return [turn.en, alt1, alt2];
  }, [dialogueTurns, dialogueTurnIdx]);

  const handleSubmitDialogueTurn = (spokenOverride?: string) => {
    const turn = dialogueTurns[dialogueTurnIdx];
    if (!turn) return;
    const text = (spokenOverride ?? dialogueInput).trim();
    if (!text) return;
    const res = computeWordAccuracy(turn.en, text);
    const writeEval = evaluateWritingWithCategories(text, { minWords: 2 });

    let gentleTip: string | undefined;
    if (res.score < 65 || writeEval.issues.some((i) => i.category === "قاعدة")) {
      const ruleIssue = writeEval.issues.find((i) => i.category === "قاعدة");
      gentleTip = ruleIssue
        ? `توجيه لطيف: ${ruleIssue.detailAr} — جرّب تعديل ردك وإرساله ثانية.`
        : "توجيه لطيف: اقترب أكثر من صياغة الموقف وأعد المحاولة بصوت واضح أو جملة أدق.";
    }

    setTurnScores((prev) => ({ ...prev, [dialogueTurnIdx]: res.score }));
    setTurnFeedback((prev) => ({
      ...prev,
      [dialogueTurnIdx]: {
        text,
        score: res.score,
        missed: res.missedWords,
        gentleTip,
      },
    }));
    recordLatestOnly(text, res.score, res.missedWords);
    if (!gentleTip) {
      setDialogueInput("");
    }
  };

  const handleAdvanceDialogue = () => {
    if (dialogueTurnIdx + 1 < dialogueTurns.length) {
      setDialogueTurnIdx((i) => i + 1);
      setDialogueInput("");
    } else {
      const elapsed = Math.max(4, dialogueElapsedSec);
      const avgVals = Object.values(turnScores);
      const avgScore =
        avgVals.length > 0
          ? Math.round(avgVals.reduce((a, b) => a + b, 0) / avgVals.length)
          : 82;

      if (!isSpeedReplayMode) {
        setDialogueFirstSeconds(elapsed);
        setDialogueBestSeconds((prev) => (prev === null ? elapsed : Math.min(prev, elapsed)));
        setDialogueRun1Avg(avgScore);
      } else {
        setDialogueBestSeconds((prev) => (prev === null ? elapsed : Math.min(prev, elapsed)));
      }
      setDialogueCompletedRun(true);
    }
  };

  const handleStartSpeedReplay = () => {
    setIsSpeedReplayMode(true);
    setDialogueCompletedRun(false);
    setDialogueTurnIdx(0);
    setDialogueInput("");
    setTurnScores({});
    setTurnFeedback({});
    setDialogueElapsedSec(0);
    setHideMyLines(true);
  };

  // Mediation Task Evaluator
  const handleEvaluateMediation = () => {
    if (!mediationInput.trim()) return;
    const allowArabic =
      mediationTask.taskType === "transfer_ar_en" || mediationTask.taskType === "story_retell";
    const res = evaluateWritingWithCategories(mediationInput, {
      keywords: allowArabic ? [] : mediationTask.keywords,
      minWords: 5,
      allowArabic,
    });
    setMediationEval(res);
    setMediationAttempts((c) => c + 1);
    if (res.passed && !mediationRewrite) {
      setMediationRewrite(mediationInput.trim());
    }
  };

  const handleSendSocraticChat = async (msgOverride?: string) => {
    const text = (msgOverride ?? chatInput).trim();
    const studentTurns = chatHistory.filter((m) => m.sender === "student").length;
    if (!text || studentTurns >= 5 || chatSecondsLeft <= 0) return;

    const nextHistory = [...chatHistory, { sender: "student" as const, text }];
    setChatHistory(nextHistory);
    setChatInput("");
    setChatLoading(true);

    const turnNumber = studentTurns + 1;
    const cacheKey = `chat_${lesson.id}_${turnNumber}_${hashString(text.toLowerCase())}`;

    let replyData: {
      replyEn: string;
      hintAr: string;
      feedbackAr: string;
      detectedErrors?: Array<{
        category: "grammar" | "vocabulary" | "pronunciation" | "listening";
        titleAr: string;
        ruleAr: string;
        wrongForm: string;
        correctForm: string;
      }>;
    };

    if (geminiCache[cacheKey]) {
      replyData = geminiCache[cacheKey] as typeof replyData;
      onConsumeGeminiQuota(cacheKey, replyData, true);
    } else if (isOnline && geminiRemaining > 0) {
      try {
        const controller = new AbortController();
        const timer = window.setTimeout(() => controller.abort(), 18000);
        let resp: Response;
        try {
          resp = await fetch("/api/gemini/socratic-chat", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            signal: controller.signal,
            body: JSON.stringify({
              topic: lesson.titleEn,
              cefrLevel: user.cefr,
              history: nextHistory.map((m) => ({ sender: m.sender, text: m.text })),
              userMessage: text,
              turnNumber,
            }),
          });
        } finally {
          window.clearTimeout(timer);
        }
        const parsed = resp.ok ? await resp.json().catch(() => null) : null;
        if (parsed && typeof parsed === "object" && typeof parsed.replyEn === "string" && parsed.replyEn.trim()) {
          replyData = parsed;
          onConsumeGeminiQuota(cacheKey, replyData, false);
        } else {
          replyData = socraticLocalReply(text, turnNumber);
        }
      } catch {
        replyData = socraticLocalReply(text, turnNumber);
      }
    } else {
      replyData = socraticLocalReply(text, turnNumber);
    }

    if (replyData.detectedErrors && replyData.detectedErrors.length > 0) {
      setCapturedErrors((prev) => [
        ...prev,
        ...replyData.detectedErrors!.map((e) => ({
          studentCode: user.code,
          category: e.category,
          titleAr: e.titleAr,
          wrongInput: e.wrongForm,
          correctAnswer: e.correctForm,
          explanationAr: e.ruleAr,
          lessonId: lesson.id,
          lessonTitleAr: lesson.titleAr,
          srsIntervalDays: 1 as SrsIntervalDays,
          srsStepIndex: 0,
          drillQuestion: {
            promptEn: `Choose the corrected expression for "${e.wrongForm}":`,
            options: [e.correctForm, e.wrongForm],
            correctAnswer: e.correctForm,
            explanationAr: e.ruleAr,
          },
        })),
      ]);
    }

    setChatHistory((prev) => [
      ...prev,
      {
        sender: "ai",
        text: replyData.replyEn,
        hintAr: replyData.hintAr,
        feedbackAr: replyData.feedbackAr,
      },
    ]);
    setChatLoading(false);
    speakEnglish(replyData.replyEn, accent, speechRate);
  };

  // Metrics Computation
  const quizPct = useMemo(() => {
    if (activeQuestions.length === 0) return 100;
    return Math.round((correctQIds.length / activeQuestions.length) * 100);
  }, [activeQuestions.length, correctQIds.length]);

  const hasVoicePron = Object.keys(shadowScores).length > 0;
  const pronPct = useMemo(() => {
    const vals = Object.values(shadowScores).map((x) => x.score);
    if (vals.length === 0) return isRemediationOnly ? 85 : 0;
    return Math.round(vals.reduce((a, b) => a + b, 0) / vals.length);
  }, [shadowScores, isRemediationOnly]);

  const dialoguePct = useMemo(() => {
    const vals = Object.values(turnScores);
    if (vals.length === 0) return isRemediationOnly ? 85 : 80;
    return Math.round(vals.reduce((a, b) => a + b, 0) / vals.length);
  }, [turnScores, isRemediationOnly]);

  const writingPct = useMemo(() => {
    const evals = Object.values(writingStageEval);
    if (evals.length === 0) return isRemediationOnly ? 85 : 78;
    const base = Math.round(evals.reduce((s, r) => s + r.score, 0) / evals.length);
    const rewrittenBonus = Object.values(writingRewrittenDone).filter(Boolean).length * 2;
    return Math.min(100, base + rewrittenBonus);
  }, [writingStageEval, writingRewrittenDone, isRemediationOnly]);

  const dictationPct = useMemo(() => {
    const evals = Object.values(dicEvalMap);
    if (evals.length === 0) return isRemediationOnly ? 85 : 78;
    return Math.round(evals.reduce((s, r) => s + r.score, 0) / evals.length);
  }, [dicEvalMap, isRemediationOnly]);

  const mediationPct = useMemo(() => {
    if (!mediationEval) return isRemediationOnly ? 85 : 80;
    return mediationRewriteDone ? Math.min(100, mediationEval.score + 4) : mediationEval.score;
  }, [mediationEval, mediationRewriteDone, isRemediationOnly]);

  const summaryPct = Math.round((writingPct + mediationPct) / 2);

  const overallPct = hasVoicePron || isRemediationOnly
    ? Math.round(
        quizPct * 0.35 +
          pronPct * 0.15 +
          dialoguePct * 0.15 +
          writingPct * 0.15 +
          dictationPct * 0.1 +
          mediationPct * 0.1
      )
    : Math.round(
        (quizPct * 0.35 +
          dialoguePct * 0.15 +
          writingPct * 0.15 +
          dictationPct * 0.1 +
          mediationPct * 0.1) /
          0.85
      );
  const mastered = overallPct >= 80;

  const handleFinalizeAndArchive = () => {
    if (savedCompletion) {
      onClose();
      return;
    }
    const lastShadow = Object.values(shadowScores).slice(-1)[0]?.text || "";
    const finalTranscript = latestRecording?.text || lastShadow;
    const combinedSummaryText =
      wFreeInput.trim() ||
      mediationInput.trim() ||
      wGuidedParaInput.trim() ||
      "Completed interactive lesson.";

    const record: LessonCompletionRecord = {
      id: `comp-${Date.now().toString(36)}`,
      studentCode: user.code,
      lessonId: lesson.id,
      lessonTitleAr: lesson.titleAr,
      subjectId: lesson.subjectId,
      subjectNameAr,
      year: lesson.year,
      semester: lesson.semester,
      quizScore: quizPct,
      pronunciationScore: pronPct,
      dialogueScore: dialoguePct,
      summaryScore: summaryPct,
      writingScore: writingPct,
      dictationScore: dictationPct,
      mediationScore: mediationPct,
      readingScore: quizPct,
      vocabScore: Math.min(100, Math.round((quizPct + dictationPct) / 2)),
      dialogueFirstSeconds: dialogueFirstSeconds ?? undefined,
      dialogueBestSeconds: dialogueBestSeconds ?? undefined,
      overallScore: overallPct,
      mastered,
      weakQuestionIds: wrongQIds,
      summaryText: combinedSummaryText,
      lastTranscript: finalTranscript,
      completedAt: new Date().toISOString(),
      synced: isOnline,
      srsNextDays: srsDays,
      srsNextDate: addDaysISO(srsDays),
      attemptNumber: attemptsUsed + 1,
      isPractice: isPracticeOnly,
      countsForGrade: !isPracticeOnly,
    };
    const xpEarned = mastered ? 60 : 25;
    onCompleteLesson(record, capturedErrors, xpEarned);
    setSavedCompletion(true);
  };

  const handleRestartWeakOnly = () => {
    setQIndex(0);
    setSelectedOpt("");
    setOrderedWords([]);
    setQSubmitted(false);
    setQIsCorrect(false);
    setShowSimilar(false);
    setQuizStarted(true);
    setQuizFinished(false);
    setStep(4);
  };

  const studentChatTurns = chatHistory.filter((m) => m.sender === "student").length;
  const activeShadowDiag = useMemo(
    () =>
      diagnosePhonemeAndStress(
        shadowSentences[shadowIndex] || "",
        shadowScores[shadowIndex]?.text
      ),
    [shadowSentences, shadowIndex, shadowScores]
  );

  const stageTitleMap: Record<number, string> = {
    1: "المرحلة 1: أكمل الكلمة الناقصة في جملة من النص",
    2: "المرحلة 2: رتّب الكلمات لتكوين جملة صحيحة",
    3: "المرحلة 3: رتّب الجمل لتكوين فقرة مترابطة",
    4: "المرحلة 4: اكتب جملة كاملة باستخدام الكلمة المعطاة",
    5: "المرحلة 5: اكتب فقرة قصيرة بمساعدة كلمات مفتاحية وبدايات جمل",
    6:
      lesson.kind === "story"
        ? "المرحلة 6: اكتب نهاية مختلفة مقترحة للقصة"
        : "المرحلة 6: كتابة حرة قصيرة عن موضوع الدرس",
  };

  const currentStageEval = writingStageEval[currentWritingStage];
  const currentStageAttempts = writingSelfAttempts[currentWritingStage] || 0;
  const currentStageRevealed = writingRevealed[currentWritingStage] || false;
  const currentStageRewritten = writingRewrittenDone[currentWritingStage] || false;

  const dicEval = dicEvalMap[dicIndex];
  const dicAttemptCount = dicAttempts[dicIndex] || 0;
  const dicModelRevealed = dicRevealed[dicIndex] || false;
  const dicDone = dicRewrittenDone[dicIndex] || false;

  const currentVisPos = Math.max(1, visibleSteps.indexOf(step) + 1);
  const stepProgressPct = Math.round((currentVisPos / visibleSteps.length) * 100);

  const handleGoNextStep = () => {
    setStepGateNoticeAr(null);
    if (step === 1 && !hasPlayedStep1 && listenSeconds === 0) {
      setStepGateNoticeAr("لم يكتمل الاستماع: اضغط زر التشغيل للاستماع للدرس أولاً قبل الانتقال.");
      return;
    }
    if (
      step === 5 &&
      Object.keys(shadowScores).length === 0 &&
      Object.keys(shadowTypedPractice).length === 0
    ) {
      setStepGateNoticeAr("لم يكتمل الترديد: استمع وردد جملة واحدة بالمايك أو عبر تدريب الكتابة أولاً.");
      return;
    }
    if (
      step === 6 &&
      Object.keys(writingStageEval).length === 0 &&
      Object.keys(dicEvalMap).length === 0
    ) {
      setStepGateNoticeAr("لم تكتمل الكتابة: أكمل فحص مرحلة واحدة من الكتابة أو الإملاء أولاً.");
      return;
    }
    if (step === 7 && !dialogueCompletedRun) {
      setStepGateNoticeAr("أكمل جولة الحوار بالضغط على «التبادل التالي» حتى نهاية المشهد.");
      return;
    }
    if (step === 8 && !mediationEval) {
      setStepGateNoticeAr("اكتب تعبيرك بأسلوبك واضغط «تقييم نقل المعنى» أولاً قبل عرض النتيجة النهائية.");
      return;
    }
    setStep(getNextStep(step));
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4">
      <div className="bg-white w-full max-w-4xl max-h-[94vh] rounded-2xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden">
        {/* Player Header */}
        <div className="px-3.5 sm:px-6 py-3 border-b border-slate-200 bg-slate-50 space-y-2">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] sm:text-xs text-slate-500">
                <BidiText text={subjectNameAr} />
                <span aria-hidden="true">·</span>
                <span>{LEVEL_ARABIC[lesson.cefr] || lesson.cefr}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{lesson.estimatedMinutes} دقائق</span>
              </div>
              <h2 className="text-sm sm:text-lg font-bold text-[#0F294A] leading-snug break-words mt-0.5">
                <BidiText text={lesson.titleAr} />
              </h2>
            </div>

            <button
              type="button"
              onClick={() => {
                handleStopSpeak();
                onClose();
              }}
              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:text-slate-900 hover:bg-slate-100 shrink-0"
              aria-label="إغلاق الدرس"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {onToggleDownload && (
              <button
                type="button"
                onClick={() => onToggleDownload(lesson.id)}
                className={`min-h-[34px] px-2.5 sm:px-3 py-1 rounded-lg border text-xs font-bold whitespace-nowrap flex items-center gap-1.5 transition-colors ${
                  isDownloaded
                    ? "border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                    : "border-slate-300 bg-white text-[#0F294A] hover:bg-slate-100"
                }`}
                title="حفظ الدرس للمذاكرة دون إنترنت"
              >
                {isDownloaded ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                ) : (
                  <Download className="w-3.5 h-3.5 text-[#0F294A] shrink-0" />
                )}
                <span>{isDownloaded ? "محفوظ" : "حفظ دون نت"}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setSpeedMode((m) => (m === "normal" ? "slow" : "normal"))}
              className={`min-h-[34px] px-2.5 py-1 rounded-lg border text-xs font-semibold whitespace-nowrap ${
                speedMode === "slow"
                  ? "border-amber-300 bg-amber-50 text-amber-900"
                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
              }`}
            >
              {speedMode === "slow" ? "بطيء 0.75x ✓" : "بطيء"}
            </button>
          </div>
        </div>

        {/* Single Sequential Step Title & Progress Bar (No Scrollable Tabs) */}
        <div className="px-3.5 sm:px-6 py-2.5 border-b border-slate-100 bg-white space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="text-xs sm:text-sm font-extrabold text-[#0F294A] truncate">
              الخطوة {currentVisPos} من {visibleSteps.length}: {STEP_LABELS[step]}
            </div>
            <span className="font-mono-num text-[11px] font-bold text-emerald-700 shrink-0">
              {stepProgressPct}%
            </span>
          </div>
          <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
            <div
              className="h-full bg-emerald-600 transition-all duration-300"
              style={{ width: `${stepProgressPct}%` }}
            />
          </div>
        </div>

        {/* Player Body */}
        <div className="flex-1 overflow-y-auto p-3.5 sm:p-6 space-y-4">
          {stepGateNoticeAr && (
            <div className="p-3 rounded-xl border border-amber-300 bg-amber-50 text-xs font-bold text-amber-950 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-amber-700 shrink-0" />
                <span>{stepGateNoticeAr}</span>
              </div>
              <button
                type="button"
                onClick={() => setStepGateNoticeAr(null)}
                className="text-amber-800 hover:text-amber-950 font-bold px-1.5"
              >
                ×
              </button>
            </div>
          )}

          {/* STEP 1: BLIND LISTENING (Play button as VERY FIRST visible element) */}
          {step === 1 && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setStepGateNoticeAr(null);
                      if (isSpeaking) {
                        handleStopSpeak();
                        setListenActive(false);
                      } else {
                        setHasPlayedStep1(true);
                        setListenActive(true);
                        speakEnglish(lesson.listeningPassage, "en-US", speechRate, () => {
                          setIsSpeaking(false);
                          setListenActive(false);
                        });
                        setIsSpeaking(true);
                      }
                    }}
                    className="min-h-[48px] flex-1 px-4 py-2.5 rounded-xl bg-emerald-700 text-white font-bold text-sm hover:bg-emerald-800 flex items-center justify-center gap-2"
                  >
                    {isSpeaking ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5" />}
                    <span>{isSpeaking ? "إيقاف الصوت" : "تشغيل الاستماع (إنجليزي)"}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setSpeedMode((m) => (m === "normal" ? "slow" : "normal"))
                    }
                    className={`min-h-[48px] px-4 py-2.5 rounded-xl border text-xs font-bold whitespace-nowrap ${
                      speedMode === "slow"
                        ? "border-amber-400 bg-amber-100 text-amber-950"
                        : "border-slate-300 bg-white text-slate-800 hover:bg-slate-100"
                    }`}
                  >
                    {speedMode === "slow" ? "بطيء 0.75x ✓" : "بطيء"}
                  </button>

                  <span className="min-h-[48px] px-3 py-2 rounded-xl bg-white border border-slate-200 font-mono-num text-xs font-bold text-[#0F294A] flex items-center">
                    {Math.floor(listenSeconds / 60)}:{String(listenSeconds % 60).padStart(2, "0")}
                  </span>
                </div>
                <p className="text-xs text-slate-600 text-center">
                  استمع أولاً بتركيز دون قراءة النص ({lesson.listeningTargetSeconds} ثانية مستهدفة) لتدريب الأذن.
                </p>
              </div>

              {lesson.kind === "story" && (
                <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-1.5 text-xs">
                  <div className="flex flex-wrap items-center gap-2 text-slate-700 font-semibold">
                    <span>السنة {lesson.year}</span>
                    <span aria-hidden="true">·</span>
                    <span className="text-emerald-800">
                      {LEVEL_ARABIC[lesson.cefr] || lesson.cefr}
                      {lesson.vocabRangeLabel ? ` (${lesson.vocabRangeLabel})` : ""}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{lesson.listeningTargetSeconds} ثانية</span>
                    <span aria-hidden="true">·</span>
                    <span className="text-[#0F294A] font-bold">
                      {lesson.storyGraded ? "قصة بدرجة معتمدة" : "تدريب بدون درجة"}
                    </span>
                  </div>
                  <div className="text-slate-700">
                    <strong className="text-[#0F294A]">القاعدة المستهدفة: </strong>
                    <span className="font-en" dir="ltr">
                      {lesson.targetGrammarLabel || lesson.grammarRule.titleAr}
                    </span>
                  </div>
                  <div className="text-slate-700 leading-relaxed">
                    <strong className="text-[#0F294A]">
                      الكلمات الجديدة ({Math.min(8, lesson.vocabulary.length)}):{" "}
                    </strong>
                    <span className="font-en" dir="ltr">
                      {lesson.vocabulary.slice(0, 8).map((v) => v.word).join(" · ")}
                    </span>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* STEP 2: LISTENING WITH TEXT + INTERACTIVE DICTIONARY */}
          {step === 2 && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-lg font-bold text-slate-900">2. النص التفاعلي والقاموس</h3>
                  <p className="text-sm text-slate-600">
                    اضغط على أي كلمة ملوّنة لنطقها وفتح بطاقتها، وحفظها هي وعباراتها الجاهزة في كلماتك.
                  </p>
                </div>
                <SpeakDualButtons
                  text={lesson.listeningPassage}
                  speedMode={speedMode}
                  onSpeedChange={setSpeedMode}
                  showSpeedToggle
                />
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                <div className="lg:col-span-6 rounded-2xl border border-slate-200 bg-white p-5">
                  <p className="font-en text-base sm:text-lg leading-loose text-slate-800">
                    {passageTokens.map((t) =>
                      t.vocab ? (
                        <button
                          key={t.key}
                          type="button"
                          onClick={() => {
                            setSelectedVocab(t.vocab!);
                            handleSpeak(t.vocab!.word);
                          }}
                          className={`inline px-1.5 py-0.5 mx-0.5 rounded font-semibold underline decoration-emerald-500 decoration-2 underline-offset-4 transition-colors ${
                            selectedVocab?.id === t.vocab.id
                              ? "bg-emerald-100 text-emerald-900"
                              : "bg-blue-50 text-[#0F294A] hover:bg-emerald-50"
                          }`}
                        >
                          {t.raw}
                        </button>
                      ) : (
                        <span key={t.key}>{t.raw}</span>
                      )
                    )}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-3 pt-2 border-t border-slate-100">
                    اضغط أي كلمة ملوّنة لسماع نطقها وعرض معناها وما يصاحبها من كلمات وعبارتها الجاهزة.
                  </p>
                </div>

                <div className="lg:col-span-6">
                  {activeUnifiedWord ? (
                    <UnifiedWordCard
                      item={activeUnifiedWord}
                      defaultAccent={accent}
                      compact
                      onSaveToReview={() => {
                        if (selectedVocab) onAddToDictionary(selectedVocab, lesson, false);
                      }}
                      onSavePhrase={(pEn, pAr) => handleSavePhrase(pEn, pAr)}
                      phraseAlreadySaved={isPhraseSavedInDict(
                        activeUnifiedWord.readyPhraseEn || activeUnifiedWord.collocationEn
                      )}
                      onUpdateStatus={onUpdateWordStatus}
                      onMarkSrs={onMarkWordSrs}
                      onRecordPronunciation={(wordKey, score, spokenText, missedWords) => {
                        onRecordWordPronunciation(wordKey, score, spokenText, missedWords);
                        if (spokenText) recordLatestOnly(spokenText, score, missedWords || []);
                      }}
                    />
                  ) : (
                    <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-500">
                      اضغط أي كلمة ملونة من النص لفتح بطاقتها وحفظها في كلماتك.
                    </div>
                  )}
                </div>
              </div>

              {lesson.listeningSentences.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-bold text-[#0F294A]">
                    اضغط أي جملة لسماع نطقها منفردة:
                  </div>
                  <div className="space-y-1.5">
                    {lesson.listeningSentences.map((sent, idx) => (
                      <div
                        key={idx}
                        className="p-2.5 rounded-xl border border-slate-200 bg-white flex flex-wrap items-center justify-between gap-2"
                      >
                        <button
                          type="button"
                          onClick={() => handleSpeak(sent)}
                          className="font-en text-xs sm:text-sm text-slate-800 hover:text-[#0F294A] text-left flex-1 leading-relaxed"
                        >
                          {idx + 1}. {sent}
                        </button>
                        <SpeakDualButtons text={sent} speedMode={speedMode} compact />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-2">
                <h4 className="text-sm font-bold text-slate-800">
                  مفردات الوحدة ({lesson.vocabulary.length} كلمات)
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {lesson.vocabulary.map((v) => {
                    const inDict = dictionary.some(
                      (d) =>
                        d.word.toLowerCase() === v.word.toLowerCase() &&
                        d.savedByStudent !== false
                    );
                    return (
                      <div
                        key={v.id}
                        className={`flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl border cursor-pointer transition-colors ${
                          selectedVocab?.id === v.id
                            ? "border-[#0F294A] bg-blue-50/40"
                            : "border-slate-200 bg-white hover:bg-slate-50"
                        }`}
                        onClick={() => {
                          setSelectedVocab(v);
                          handleSpeak(v.word);
                        }}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-en font-bold text-sm text-[#0F294A]">
                              {v.word}
                            </span>
                            <span className="font-en text-xs text-slate-400">{v.ipa}</span>
                          </div>
                          <div className="text-xs text-slate-700 truncate">{v.arabicMeaning}</div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <SpeakDualButtons text={v.word} speedMode={speedMode} compact />
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedVocab(v);
                              onAddToDictionary(v, lesson, false);
                            }}
                            className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold ${
                              inDict
                                ? "bg-emerald-50 text-emerald-700"
                                : "bg-slate-100 text-slate-700 hover:bg-emerald-700 hover:text-white"
                            }`}
                          >
                            {inDict ? "محفوظة في كلماتي" : "حفظ في كلماتي"}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* STEP 3: GRAMMAR IN CONTEXT & READY PHRASES */}
          {step === 3 && (
            <div className="space-y-5">
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  3. القاعدة من سياق النص أولاً والعبارات الجاهزة
                </h3>
                <p className="text-sm text-slate-600">
                  تظهر القاعدة مباشرة من جملة قرأتها الآن، وتستطيع حفظ أي عبارة جاهزة مباشرة في كلماتك.
                </p>
              </div>

              <ContextualGrammarBlock
                grammar={contextualGrammar}
                accent={accent}
                ruleId={lesson.grammarRule.id || lesson.id}
                onCompleteDrill={onCompleteGrammarDrill}
                onRecordLatestSpeech={recordLatestOnly}
              />

              <div className="space-y-2.5">
                <h4 className="text-sm font-bold text-slate-900">عبارات جاهزة للاستخدام (احفظها للتكرار المتباعد)</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {lesson.readyPhrases.map((p, idx) => {
                    const saved = isPhraseSavedInDict(p.en);
                    return (
                      <div
                        key={idx}
                        className="p-3.5 rounded-xl border border-slate-200 bg-white space-y-2"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => handleSpeak(p.en)}
                            className="space-y-0.5 text-right flex-1 min-w-0"
                          >
                            <div className="font-en text-sm font-semibold text-slate-900 hover:text-[#0F294A] text-left">
                              {p.en}
                            </div>
                            <div className="text-xs text-slate-600">{p.ar}</div>
                          </button>
                          <SpeakDualButtons text={p.en} speedMode={speedMode} compact />
                        </div>
                        {onSavePhraseToDictionary && (
                          <div className="pt-1 border-t border-slate-100 flex justify-end">
                            {saved ? (
                              <span className="text-[11px] font-bold text-emerald-700 flex items-center gap-1">
                                <CheckCircle2 className="w-3.5 h-3.5" /> محفوظة في كلماتي
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleSavePhrase(p.en, p.ar)}
                                className="px-2.5 py-1 rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-800 text-[11px] font-bold flex items-center gap-1 hover:bg-emerald-100"
                              >
                                <BookmarkPlus className="w-3.5 h-3.5" />
                                حفظ العبارة في كلماتي
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* STEP 4: INTERACTIVE QUESTIONS */}
          {step === 4 && !quizStarted && (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center space-y-4">
              <h3 className="text-xl font-bold text-[#0F294A]">
                الاختبار القصير ({activeQuestions.length} أسئلة)
              </h3>

              {isUngradedStory ? (
                <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-700 font-semibold max-w-md mx-auto">
                  هذه القصة للتدريب بدون درجات — لا تدخل كشف الدرجات.
                </div>
              ) : remainingAttempts > 0 ? (
                <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50 text-xs text-emerald-900 font-bold max-w-md mx-auto space-y-1">
                  <div className="text-sm">
                    المحاولات المتبقية المعتمدة: <span className="font-mono-num">{remainingAttempts}</span> من{" "}
                    <span className="font-mono-num">{maxQuizAttempts}</span>
                  </div>
                  <div className="text-[11px] font-normal text-emerald-800">
                    ستظهر درجتك فور انتهاء الأسئلة، وبعد نفاد المحاولات يمكنك التدريب دائماً دون تغيير درجتك.
                  </div>
                </div>
              ) : (
                <div className="p-4 rounded-xl border border-amber-200 bg-amber-50 text-xs text-amber-900 font-bold max-w-md mx-auto space-y-1">
                  <div>المحاولات المتبقية المعتمدة: 0 من {maxQuizAttempts}</div>
                  <div className="text-[11px] font-normal">
                    أنت الآن في وضع التدريب: يمكنك الحل وإعادة الدرس كما تشاء دون تغيير درجتك المعتمدة.
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={() => setQuizStarted(true)}
                className="min-h-[48px] px-7 py-2.5 rounded-xl bg-[#0F294A] text-white text-sm font-bold hover:bg-blue-950"
              >
                ابدأ الاختبار القصير
              </button>
            </div>
          )}

          {step === 4 && quizStarted && quizFinished && (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-6 text-center space-y-4">
              <div className="text-xs font-bold text-emerald-800">درجة الاختبار القصير فوراً</div>
              <div className="font-mono-num text-4xl font-extrabold text-[#0F294A]">
                {quizPct}%
              </div>
              <div className="text-sm font-bold text-slate-900">
                أجبت إجابة صحيحة على {correctQIds.length} من أصل {activeQuestions.length} أسئلة
              </div>
              <p className="text-xs text-slate-600 max-w-md mx-auto">
                {isPracticeOnly
                  ? "هذا الحل في وضع التدريب — درجتك الرسمية المعتمدة تبقى ثابتة دون تغيير."
                  : `تم رصد نتيجتك في هذه المحاولة (المتبقي بعد الاعتماد: ${Math.max(0, remainingAttempts - 1)} من ${maxQuizAttempts}).`}
              </p>
              <button
                type="button"
                onClick={() => setStep(isRemediationOnly ? 9 : getNextStep(4))}
                className="min-h-[46px] px-6 py-2.5 rounded-xl bg-emerald-700 text-white text-sm font-bold hover:bg-emerald-800"
              >
                {isRemediationOnly ? "عرض النتيجة النهائية" : "الانتقال إلى الخطوة التالية"}
              </button>
            </div>
          )}

          {step === 4 && quizStarted && !quizFinished && currentQuestion && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-lg font-bold text-slate-900">
                    {isRemediationOnly ? "إعادة الجزء الضعيف فقط" : "4. الاختبار القصير والتدريب التكيفي"}
                  </h3>
                  <div className="text-xs text-slate-500 flex flex-wrap items-center gap-2 mt-0.5">
                    <span>
                      السؤال {qIndex + 1} من {activeQuestions.length}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      المستوى:{" "}
                      {currentQuestion.difficulty === "easy"
                        ? "سهل"
                        : currentQuestion.difficulty === "medium"
                        ? "متوسط"
                        : "صعب"}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      النوع:{" "}
                      {currentQuestion.skillTagAr ||
                        (currentQuestion.errorCategory === "vocabulary"
                          ? "مفردات"
                          : currentQuestion.errorCategory === "grammar"
                          ? "قاعدة"
                          : "فهم")}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold text-[#0F294A]">
                      {isPracticeOnly ? "وضع التدريب" : `المحاولات المتبقية: ${remainingAttempts}`}
                    </span>
                  </div>
                </div>
                <div className="font-mono-num text-sm font-bold text-emerald-700">
                  الصحيح: {correctQIds.length}/{activeQuestions.length}
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
                <div className="text-sm font-semibold text-slate-600">{currentQuestion.promptAr}</div>
                <div className="font-en text-lg font-bold text-[#0F294A] leading-relaxed">
                  {currentQuestion.promptEn}
                </div>

                {currentQuestion.type === "order" ? (
                  <div className="space-y-3">
                    <div className="min-h-[52px] p-3 rounded-xl border border-slate-300 bg-slate-50 flex flex-wrap gap-2 items-center font-en">
                      {orderedWords.length === 0 ? (
                        <span className="text-xs text-slate-400">اضغط على الكلمات بالترتيب الصحيح...</span>
                      ) : (
                        orderedWords.map((w, idx) => (
                          <button
                            key={idx}
                            type="button"
                            disabled={qSubmitted}
                            onClick={() =>
                              setOrderedWords((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="px-3 py-1.5 rounded-lg bg-[#0F294A] text-white text-sm font-semibold"
                          >
                            {w}
                          </button>
                        ))
                      )}
                    </div>
                    <div className="flex flex-wrap gap-2 font-en">
                      {currentQuestion.options.map((word, idx) => {
                        const used = orderedWords.includes(word);
                        return (
                          <button
                            key={idx}
                            type="button"
                            disabled={qSubmitted || used}
                            onClick={() => setOrderedWords((prev) => [...prev, word])}
                            className={`px-3.5 py-2 rounded-xl border text-sm font-semibold transition-colors ${
                              used
                                ? "bg-slate-100 text-slate-400 border-slate-200"
                                : "bg-white text-slate-800 border-slate-300 hover:border-[#0F294A]"
                            }`}
                          >
                            {word}
                          </button>
                        );
                      })}
                      {!qSubmitted && orderedWords.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setOrderedWords([])}
                          className="px-3 py-2 rounded-xl text-xs text-slate-600 hover:bg-slate-100 flex items-center gap-1"
                        >
                          <RotateCcw className="w-3.5 h-3.5" /> مسح
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {currentQuestion.options.map((opt) => {
                      const isChosen = selectedOpt === opt;
                      const isRight = opt === currentQuestion.correctAnswer;
                      let style = "border-slate-200 bg-white text-slate-800 hover:border-[#0F294A]";
                      if (qSubmitted) {
                        if (isRight) style = "border-emerald-600 bg-emerald-50 text-emerald-900 font-bold";
                        else if (isChosen) style = "border-rose-500 bg-rose-50 text-rose-900";
                      } else if (isChosen) {
                        style = "border-[#0F294A] bg-blue-50 text-[#0F294A] font-semibold";
                      }
                      return (
                        <button
                          key={opt}
                          type="button"
                          disabled={qSubmitted}
                          onClick={() => setSelectedOpt(opt)}
                          className={`min-h-[48px] px-4 py-3 rounded-xl border text-right sm:text-center text-sm transition-colors ${style}`}
                        >
                          <span className="font-en">{opt}</span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {!qSubmitted ? (
                  <div className="flex items-center justify-between pt-2">
                    <div className="text-xs text-slate-500 flex items-center gap-1.5">
                      <HelpCircle className="w-4 h-4 text-slate-400" />
                      <span>اختر إجابتك ثم تحقق</span>
                    </div>
                    <button
                      type="button"
                      disabled={
                        currentQuestion.type === "order"
                          ? orderedWords.length === 0
                          : !selectedOpt
                      }
                      onClick={handleCheckQuestion}
                      className="min-h-[44px] px-6 py-2.5 rounded-xl bg-[#0F294A] text-white text-sm font-semibold disabled:opacity-40 hover:bg-blue-950"
                    >
                      تحقق من الإجابة
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3 pt-2 border-t border-slate-100">
                    <div
                      className={`p-3.5 rounded-xl border text-sm space-y-2 ${
                        qIsCorrect
                          ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                          : "bg-amber-50 border-amber-200 text-amber-950"
                      }`}
                    >
                      <div className="font-bold">
                        {qIsCorrect
                          ? "إجابة صحيحة! أحسنت."
                          : "حاول فهم السبب — تم حفظ الخطأ للمراجعة المتباعدة:"}
                      </div>
                      {!qIsCorrect && (
                        <div className="text-xs font-semibold">
                          1. التلميح: {currentQuestion.hintAr}
                        </div>
                      )}
                      <p className="text-xs">
                        {!qIsCorrect ? `2. الشرح: ${currentQuestion.explanationAr}` : currentQuestion.explanationAr}
                      </p>
                      {(currentQuestion.evidenceSentenceEn || lesson.listeningSentences[0]) && (
                        <div className="p-2.5 rounded-lg bg-white/80 border border-slate-200/80 flex items-center justify-between gap-2">
                          <div className="text-xs">
                            <span className="font-bold text-[#0F294A]">
                              {!qIsCorrect ? "3. الدليل من النص: " : "الدليل من النص: "}
                            </span>
                            <span className="font-en text-slate-800">
                              "{currentQuestion.evidenceSentenceEn || lesson.listeningSentences[0]}"
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              handleSpeak(
                                currentQuestion.evidenceSentenceEn || lesson.listeningSentences[0]
                              )
                            }
                            className="p-1.5 rounded-lg text-[#0F294A] hover:bg-slate-100 shrink-0"
                            aria-label="استماع لدليل الجملة"
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>

                    {!qIsCorrect && !showSimilar && (
                      <button
                        type="button"
                        onClick={() => setShowSimilar(true)}
                        className="px-4 py-2 rounded-xl bg-amber-600 text-white text-xs font-semibold hover:bg-amber-700"
                      >
                        تدرّب الآن على سؤال مشابه لتثبيت القاعدة
                      </button>
                    )}

                    {showSimilar && (
                      <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-2.5">
                        <div className="text-xs font-bold text-[#0F294A]">سؤال مشابه للتعويض:</div>
                        <div className="font-en text-sm font-semibold text-slate-900">
                          {currentQuestion.similarQuestion.promptEn}
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {currentQuestion.similarQuestion.options.map((o) => (
                            <button
                              key={o}
                              type="button"
                              disabled={simSubmitted}
                              onClick={() => setSimSelected(o)}
                              className={`px-3 py-2 rounded-lg border text-xs font-en ${
                                simSubmitted && o === currentQuestion.similarQuestion.correctAnswer
                                  ? "bg-emerald-100 border-emerald-500 text-emerald-900 font-bold"
                                  : simSelected === o
                                  ? "bg-blue-50 border-[#0F294A] text-[#0F294A]"
                                  : "bg-white border-slate-200"
                              }`}
                            >
                              {o}
                            </button>
                          ))}
                        </div>
                        {!simSubmitted ? (
                          <button
                            type="button"
                            disabled={!simSelected}
                            onClick={() => setSimSubmitted(true)}
                            className="px-4 py-1.5 rounded-lg bg-[#0F294A] text-white text-xs font-semibold disabled:opacity-40"
                          >
                            فحص السؤال المشابه
                          </button>
                        ) : (
                          <p className="text-xs text-emerald-800">
                            {currentQuestion.similarQuestion.explanationAr}
                          </p>
                        )}
                      </div>
                    )}

                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={handleNextQuestion}
                        className="min-h-[44px] px-6 py-2.5 rounded-xl bg-emerald-700 text-white text-sm font-semibold hover:bg-emerald-800"
                      >
                        {qIndex + 1 < activeQuestions.length ? "السؤال التالي" : "الانتقال للخطوة التالية"}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* STEP 5: SHADOWING, PRONUNCIATION & PHONEME/STRESS COACHING */}
          {step === 5 && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-lg font-bold text-slate-900">5. الترديد وتشخيص الصوت والنبر</h3>
                  <p className="text-sm text-slate-600">
                    استمع للجملة ثم ردّدها بالمايك لمعرفة درجة النطق (أو تدرّب بالكتابة كنشاط كتابي مستقل).
                  </p>
                </div>
                <span className="text-xs font-semibold text-slate-600">
                  جملة {shadowIndex + 1} من {shadowSentences.length}
                </span>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4">
                <button
                  type="button"
                  onClick={() => handleSpeak(shadowSentences[shadowIndex])}
                  className="w-full text-left font-en text-base sm:text-lg font-bold text-[#0F294A] hover:text-emerald-700 bg-slate-50 p-4 rounded-xl border border-slate-200 break-words"
                >
                  {shadowSentences[shadowIndex]}
                </button>

                {/* Phoneme & Minimal Pair Coaching Panel */}
                <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 space-y-2 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-[#0F294A]">تركيز النطق والنبر:</span>
                    <span className="font-bold text-indigo-800">{activeShadowDiag.focusSoundLabel}</span>
                  </div>
                  <p className="text-slate-700">{activeShadowDiag.soundErrorTipAr}</p>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <span className="text-[11px] font-bold text-slate-600">كلمتان متشابهتان بصوت واحد:</span>
                    <button
                      type="button"
                      onClick={() => handleSpeak(activeShadowDiag.minimalPair.wordA)}
                      className="px-2.5 py-1 rounded-lg bg-white border border-slate-300 font-en font-bold text-[#0F294A]"
                    >
                      🔊 {activeShadowDiag.minimalPair.wordA}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSpeak(activeShadowDiag.minimalPair.wordB)}
                      className="px-2.5 py-1 rounded-lg bg-white border border-slate-300 font-en font-bold text-[#0F294A]"
                    >
                      🔊 {activeShadowDiag.minimalPair.wordB}
                    </button>
                    <span className="text-[11px] text-slate-600">{activeShadowDiag.minimalPair.diffAr}</span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <SpeakDualButtons
                    text={shadowSentences[shadowIndex]}
                    speedMode={speedMode}
                    onSpeedChange={setSpeedMode}
                    showSpeedToggle
                  />

                  <button
                    type="button"
                    onClick={() => {
                      if (isRecordingShadow) {
                        recognizerRef.current?.stop();
                        setIsRecordingShadow(false);
                      } else {
                        startVoiceCapture(
                          (transcript) => {
                            setShadowManualText(transcript);
                            evaluateShadowVoice(transcript);
                          },
                          setIsRecordingShadow
                        );
                      }
                    }}
                    className={`min-h-[42px] px-5 py-2 rounded-xl text-white text-sm font-semibold flex items-center gap-2 ${
                      isRecordingShadow
                        ? "bg-rose-600 hover:bg-rose-700"
                        : "bg-emerald-700 hover:bg-emerald-800"
                    }`}
                  >
                    {isRecordingShadow ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                    {isRecordingShadow ? "جاري الاستماع لصوتك..." : "ابدأ الترديد بالمايك"}
                  </button>
                </div>

                {speechNoticeAr && (
                  <div className="text-xs text-amber-900 bg-amber-50 border border-amber-200 p-2.5 rounded-xl flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                    <span>{speechNoticeAr}</span>
                  </div>
                )}

                {shadowScores[shadowIndex] && (
                  <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-bold text-emerald-900">دقة التطابق النطقي بالصوت</span>
                      <span className="font-mono-num text-lg font-extrabold text-emerald-800">
                        {shadowScores[shadowIndex].score}%
                      </span>
                    </div>
                    <div className="text-xs text-slate-700">
                      النص المسجل بالمايك:{" "}
                      <span className="font-en font-semibold">
                        "{shadowScores[shadowIndex].text}"
                      </span>
                    </div>
                    {shadowScores[shadowIndex].missed.length > 0 && (
                      <div className="text-xs text-slate-700">
                        كلمات تحتاج وضوحاً أكثر:{" "}
                        <span className="font-en font-semibold text-rose-700">
                          {shadowScores[shadowIndex].missed.join(", ")}
                        </span>
                      </div>
                    )}
                  </div>
                )}

                <div className="space-y-2 pt-3 border-t border-slate-100">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <label className="text-xs font-bold text-[#0F294A]">
                      تدريب كتابة إضافي (لا يعطي درجة نطق ولا يدخل في نسبتها):
                    </label>
                    <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-bold">
                      تدريب كتابة
                    </span>
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={shadowManualText}
                      onChange={(e) => setShadowManualText(e.target.value)}
                      placeholder="اكتب الجملة بالإنجليزية للتدريب الكتابي فقط..."
                      className="font-en w-full sm:flex-1 min-w-0 px-3 py-2 rounded-xl border border-slate-300 text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => evaluateShadowTyping(shadowManualText)}
                      className="px-4 py-2 rounded-xl bg-slate-800 text-white text-xs font-semibold shrink-0"
                    >
                      فحص الكتابة
                    </button>
                  </div>

                  {shadowTypedPractice[shadowIndex] && (
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-bold text-[#0F294A]">
                          تدريب كتابة · تطابق النص المكتوب
                        </span>
                        <span className="px-2 py-0.5 rounded bg-slate-200 text-slate-800 font-bold text-[10px]">
                          تدريب كتابة فقط (خارج درجة النطق)
                        </span>
                      </div>
                      <div className="text-xs text-slate-700">
                        كتابتك:{" "}
                        <span className="font-en font-semibold">
                          "{shadowTypedPractice[shadowIndex].text}"
                        </span>
                      </div>
                      {shadowTypedPractice[shadowIndex].missed.length > 0 && (
                        <div className="text-[11px] text-amber-800">
                          كلمات ناقصة في الكتابة:{" "}
                          <span className="font-en font-semibold">
                            {shadowTypedPractice[shadowIndex].missed.join(", ")}
                          </span>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <div className="flex justify-between pt-2">
                  <button
                    type="button"
                    disabled={shadowIndex === 0}
                    onClick={() => {
                      setShadowIndex((i) => i - 1);
                      setShadowManualText("");
                    }}
                    className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold disabled:opacity-40"
                  >
                    الجملة السابقة
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (shadowIndex + 1 < shadowSentences.length) {
                        setShadowIndex((i) => i + 1);
                        setShadowManualText("");
                      } else {
                        setStep(getNextStep(5));
                      }
                    }}
                    className="px-5 py-2 rounded-xl bg-[#0F294A] text-white text-xs font-semibold"
                  >
                    {shadowIndex + 1 < shadowSentences.length ? "الجملة التالية" : "الخطوة التالية"}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* STEP 6: GRADUATED WRITING + AUDIO DICTATION + SELF-CORRECTION */}
          {step === 6 && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-lg font-bold text-slate-900">
                    بناء الكتابة المتدرج والإملاء المسموع
                  </h3>
                  <p className="text-xs text-slate-600">
                    تدرّج من الكلمة إلى الفقرة؛ يوضح لك التصحيح نوع الخطأ باللون ويدعوك لتعديله بنفسك أولاً قبل إظهار الصواب ثم إعادة الكتابة.
                  </p>
                </div>
                <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl">
                  {actCfg.enableGraduatedWriting && (
                    <button
                      type="button"
                      onClick={() => setStep6Tab("writing")}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 ${
                        step6Tab === "writing"
                          ? "bg-white text-[#0F294A] shadow-xs"
                          : "text-slate-600"
                      }`}
                    >
                      <PenTool className="w-3.5 h-3.5" /> بناء الكتابة
                    </button>
                  )}
                  {actCfg.enableDictation && (
                    <button
                      type="button"
                      onClick={() => setStep6Tab("dictation")}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 ${
                        step6Tab === "dictation"
                          ? "bg-white text-[#0F294A] shadow-xs"
                          : "text-slate-600"
                      }`}
                    >
                      <Headphones className="w-3.5 h-3.5" /> إملاء مسموع
                    </button>
                  )}
                </div>
              </div>

              {/* SUB-TAB A: GRADUATED WRITING */}
              {step6Tab === "writing" && actCfg.enableGraduatedWriting && (
                <div className="space-y-4">
                  {/* Stage Navigation Strip */}
                  <div className="flex flex-wrap gap-1.5">
                    {enabledWritingStages.map((stNum, idx) => {
                      const stDone = Boolean(writingRewrittenDone[stNum] || writingStageEval[stNum]?.passed);
                      return (
                        <button
                          key={stNum}
                          type="button"
                          onClick={() => setWritingStageIdx(idx)}
                          className={`px-3 py-1.5 rounded-lg border text-xs font-bold transition-colors ${
                            writingStageIdx === idx
                              ? "bg-[#0F294A] text-white border-[#0F294A]"
                              : stDone
                              ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                              : "bg-white text-slate-600 border-slate-200"
                          }`}
                        >
                          {idx + 1}.{" "}
                          {stNum === 1
                            ? "كلمة ناقصة"
                            : stNum === 2
                            ? "ترتيب كلمات"
                            : stNum === 3
                            ? "ترتيب جمل"
                            : stNum === 4
                            ? "جملة بكلمة"
                            : stNum === 5
                            ? "فقرة بمساعدة"
                            : lesson.kind === "story"
                            ? "نهاية مختلفة"
                            : "كتابة حرة"}
                          {stDone ? " ✓" : ""}
                        </button>
                      );
                    })}
                  </div>

                  {/* Active Stage Card */}
                  <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h4 className="text-sm font-extrabold text-[#0F294A]">
                        {stageTitleMap[currentWritingStage]}
                      </h4>
                      <span className="text-[11px] font-semibold text-slate-500">
                        دون إنترنت · مولّد من نص {lesson.kind === "story" ? "القصة" : "الدرس"}
                      </span>
                    </div>

                    {/* Stage 1: Missing Word */}
                    {currentWritingStage === 1 && (
                      <div className="space-y-3">
                        <p className="text-xs text-slate-600">{writingPack.missingWord.hintAr}</p>
                        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 font-en text-base font-bold text-[#0F294A]">
                          {writingPack.missingWord.sentenceWithBlankEn}
                        </div>
                        <input
                          type="text"
                          value={wMissingInput}
                          onChange={(e) => setWMissingInput(e.target.value)}
                          placeholder="اكتب الكلمة الناقصة فقط..."
                          className="font-en w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                        />
                      </div>
                    )}

                    {/* Stage 2: Order Words */}
                    {currentWritingStage === 2 && (
                      <div className="space-y-3">
                        <p className="text-xs text-slate-600">{writingPack.wordOrder.hintAr}</p>
                        <div className="min-h-[50px] p-3 rounded-xl border border-slate-300 bg-slate-50 flex flex-wrap gap-2 items-center font-en">
                          {wWordOrderPicked.length === 0 ? (
                            <span className="text-xs text-slate-400">اضغط الكلمات بالترتيب لتكوين جملة...</span>
                          ) : (
                            wWordOrderPicked.map((w, idx) => (
                              <button
                                key={idx}
                                type="button"
                                onClick={() =>
                                  setWWordOrderPicked((prev) => prev.filter((_, i) => i !== idx))
                                }
                                className="px-3 py-1 rounded-lg bg-[#0F294A] text-white text-sm font-semibold"
                              >
                                {w}
                              </button>
                            ))
                          )}
                        </div>
                        <div className="flex flex-wrap gap-2 font-en">
                          {writingPack.wordOrder.words.map((w, idx) => {
                            const usedCount = wWordOrderPicked.filter((x) => x === w).length;
                            const totalCount = writingPack.wordOrder.words.filter((x) => x === w).length;
                            const used = usedCount >= totalCount;
                            return (
                              <button
                                key={`${w}-${idx}`}
                                type="button"
                                disabled={used}
                                onClick={() => setWWordOrderPicked((prev) => [...prev, w])}
                                className={`px-3 py-1.5 rounded-lg border text-sm font-semibold ${
                                  used
                                    ? "bg-slate-100 text-slate-400 border-slate-200"
                                    : "bg-white text-slate-800 border-slate-300 hover:border-[#0F294A]"
                                }`}
                              >
                                {w}
                              </button>
                            );
                          })}
                          {wWordOrderPicked.length > 0 && (
                            <button
                              type="button"
                              onClick={() => setWWordOrderPicked([])}
                              className="px-3 py-1.5 rounded-lg text-xs text-slate-600 hover:bg-slate-100"
                            >
                              مسح الترتيب
                            </button>
                          )}
                        </div>
                      </div>
                    )}

                    {/* Stage 3: Order Sentences */}
                    {currentWritingStage === 3 && (
                      <div className="space-y-3">
                        <p className="text-xs text-slate-600">{writingPack.sentenceOrder.hintAr}</p>
                        <div className="min-h-[60px] p-3 rounded-xl border border-slate-300 bg-slate-50 space-y-1.5 font-en text-xs">
                          {wSentOrderPicked.length === 0 ? (
                            <span className="text-slate-400">اضغط الجمل أدناه بالترتيب لتكوين فقرة...</span>
                          ) : (
                            wSentOrderPicked.map((s, idx) => (
                              <button
                                key={idx}
                                type="button"
                                onClick={() =>
                                  setWSentOrderPicked((prev) => prev.filter((_, i) => i !== idx))
                                }
                                className="block w-full text-left p-2 rounded-lg bg-[#0F294A] text-white"
                              >
                                {idx + 1}. {s}
                              </button>
                            ))
                          )}
                        </div>
                        <div className="space-y-2 font-en text-xs">
                          {writingPack.sentenceOrder.sentences.map((s, idx) => {
                            const used = wSentOrderPicked.includes(s);
                            return (
                              <button
                                key={idx}
                                type="button"
                                disabled={used}
                                onClick={() => setWSentOrderPicked((prev) => [...prev, s])}
                                className={`w-full text-left p-3 rounded-xl border font-semibold ${
                                  used
                                    ? "bg-slate-100 text-slate-400 border-slate-200"
                                    : "bg-white text-slate-800 border-slate-300 hover:border-[#0F294A]"
                                }`}
                              >
                                {s}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Stage 4: Write Sentence with Given Word */}
                    {currentWritingStage === 4 && (
                      <div className="space-y-3">
                        <p className="text-xs text-slate-600">{writingPack.guidedSentence.hintAr}</p>
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-bold text-slate-700">الكلمة المطلوبة:</span>
                          <span className="px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 font-en font-extrabold text-emerald-900">
                            {writingPack.guidedSentence.targetWord}
                          </span>
                          <span className="text-slate-500 font-en">
                            (بداية مساعدة: {writingPack.guidedSentence.starterEn})
                          </span>
                        </div>
                        <input
                          type="text"
                          value={wGuidedSentInput}
                          onChange={(e) => setWGuidedSentInput(e.target.value)}
                          placeholder={`Write a complete sentence using "${writingPack.guidedSentence.targetWord}"...`}
                          className="font-en w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                        />
                      </div>
                    )}

                    {/* Stage 5: Guided Paragraph */}
                    {currentWritingStage === 5 && (
                      <div className="space-y-3">
                        <p className="text-xs text-slate-600">{writingPack.guidedParagraph.hintAr}</p>
                        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5 text-xs">
                          <div>
                            <strong className="text-[#0F294A]">كلمات مفتاحية: </strong>
                            <span className="font-en font-bold text-emerald-800">
                              {writingPack.guidedParagraph.keywords.join(" · ")}
                            </span>
                          </div>
                          <div>
                            <strong className="text-[#0F294A]">بدايات جمل: </strong>
                            <span className="font-en text-slate-700">
                              {writingPack.guidedParagraph.starters.join("  |  ")}
                            </span>
                          </div>
                        </div>
                        <textarea
                          rows={3}
                          value={wGuidedParaInput}
                          onChange={(e) => setWGuidedParaInput(e.target.value)}
                          placeholder="Write 2-3 connected sentences using the starters and keywords..."
                          className="font-en w-full p-3 rounded-xl border border-slate-300 text-sm"
                        />
                      </div>
                    )}

                    {/* Stage 6: Free Short Writing / Story Alternate Ending */}
                    {currentWritingStage === 6 && (
                      <div className="space-y-3">
                        <p className="text-xs font-bold text-slate-700">
                          {writingPack.freeWriting.promptAr}
                        </p>
                        <p className="font-en text-xs text-slate-500">
                          {writingPack.freeWriting.promptEn}
                        </p>
                        <textarea
                          rows={4}
                          value={wFreeInput}
                          onChange={(e) => setWFreeInput(e.target.value)}
                          placeholder={
                            lesson.kind === "story"
                              ? "Write a different ending for this story in 3 short sentences..."
                              : "Write 3 short sentences about this unit..."
                          }
                          className="font-en w-full p-3 rounded-xl border border-slate-300 text-sm"
                        />
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] text-slate-500">
                        أنواع التنبيه بالألوان:{" "}
                        <span className="text-rose-700 font-bold">إملاء</span> ·{" "}
                        <span className="text-indigo-700 font-bold">قاعدة</span> ·{" "}
                        <span className="text-orange-700 font-bold">ترتيب كلمات</span> ·{" "}
                        <span className="text-amber-700 font-bold">كلمة غير مناسبة</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => handleEvaluateWritingStage(currentWritingStage)}
                        className="px-5 py-2 rounded-xl bg-[#0F294A] text-white text-xs font-bold hover:bg-blue-950"
                      >
                        {currentStageEval && !currentStageEval.passed
                          ? "فحص تعديلي الذاتي"
                          : "فحص الكتابة"}
                      </button>
                    </div>

                    {/* Color-Coded Self-Correction & Mandatory Rewrite Loop */}
                    {currentStageEval && (
                      <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-3">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-[#0F294A]">
                            {currentStageEval.encouragementAr}
                          </span>
                          <span className="font-mono-num text-base font-extrabold text-emerald-700">
                            {currentStageEval.score}%
                          </span>
                        </div>

                        {/* Highlighted words */}
                        {currentStageEval.highlightedTokens.some((t) => t.category) && (
                          <div className="p-2.5 rounded-lg bg-white border border-slate-200 font-en text-sm flex flex-wrap gap-1.5">
                            {currentStageEval.highlightedTokens.map((tok, i) => (
                              <span
                                key={i}
                                className={
                                  tok.category === "إملاء"
                                    ? "px-1.5 py-0.5 rounded bg-rose-100 text-rose-900 font-bold underline decoration-rose-500"
                                    : tok.category === "ترتيب كلمات"
                                    ? "px-1.5 py-0.5 rounded bg-orange-100 text-orange-900 font-bold"
                                    : "text-slate-800"
                                }
                              >
                                {tok.word}
                              </span>
                            ))}
                          </div>
                        )}

                        {currentStageEval.issues.length > 0 && (
                          <div className="space-y-1.5">
                            {currentStageEval.issues.map((iss, idx) => (
                              <div
                                key={idx}
                                className={`p-2.5 rounded-lg border text-xs ${iss.badgeColorClass}`}
                              >
                                <span className="font-extrabold">[{iss.category}] </span>
                                <span>{iss.detailAr}</span>
                              </div>
                            ))}
                          </div>
                        )}

                        {/* Self-Correction Gate Before Model Reveal */}
                        {!currentStageEval.passed && !currentStageRevealed && (
                          <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                            <span className="font-semibold text-amber-950">
                              {currentStageAttempts < 2
                                ? "الخطوة التالية: عدّل النص أعلاه بنفسك أولاً ثم اضغط «فحص تعديلي الذاتي»."
                                : "بعد محاولتك الذاتية، يمكنك الآن عرض النموذج المقترح:"}
                            </span>
                            {currentStageAttempts >= 2 && (
                              <button
                                type="button"
                                onClick={() =>
                                  setWritingRevealed((p) => ({
                                    ...p,
                                    [currentWritingStage]: true,
                                  }))
                                }
                                className="px-3 py-1.5 rounded-lg bg-amber-600 text-white font-bold"
                              >
                                إظهار الصواب المقترح
                              </button>
                            )}
                          </div>
                        )}

                        {(currentStageRevealed || currentStageEval.passed) && (
                          <div className="p-2.5 rounded-lg bg-white border border-emerald-200 text-xs">
                            <strong className="text-emerald-800">الصياغة النموذجية: </strong>
                            <span className="font-en text-slate-900">
                              {getModelForWritingStage(currentWritingStage)}
                            </span>
                          </div>
                        )}

                        {/* Mandatory Rewrite Step so writing does not stop at score */}
                        <div className="pt-2 border-t border-slate-200 space-y-2">
                          <label className="block text-xs font-bold text-[#0F294A]">
                            إعادة كتابة الجملة أو الفقرة بعد التصحيح (لتثبيت الصواب):
                          </label>
                          <div className="flex flex-col sm:flex-row gap-2">
                            <input
                              type="text"
                              value={writingRewriteInputs[currentWritingStage] || ""}
                              onChange={(e) =>
                                setWritingRewriteInputs((p) => ({
                                  ...p,
                                  [currentWritingStage]: e.target.value,
                                }))
                              }
                              placeholder="أعد كتابة الصيغة الصحيحة هنا..."
                              className="font-en w-full sm:flex-1 min-w-0 px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs"
                            />
                            <button
                              type="button"
                              onClick={() => handleConfirmWritingRewrite(currentWritingStage)}
                              className="px-4 py-2 rounded-xl bg-emerald-700 text-white text-xs font-bold shrink-0"
                            >
                              {currentStageRewritten ? "تم التثبيت ✓" : "تأكيد الإعادة"}
                            </button>
                          </div>
                        </div>
                      </div>
                    )}

                    <div className="flex justify-between pt-2">
                      <button
                        type="button"
                        disabled={writingStageIdx === 0}
                        onClick={() => setWritingStageIdx((i) => i - 1)}
                        className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold disabled:opacity-40"
                      >
                        المرحلة السابقة
                      </button>
                      {writingStageIdx + 1 < enabledWritingStages.length ? (
                        <button
                          type="button"
                          onClick={() => setWritingStageIdx((i) => i + 1)}
                          className="px-4 py-2 rounded-xl bg-emerald-700 text-white text-xs font-bold"
                        >
                          المرحلة التالية
                        </button>
                      ) : actCfg.enableDictation ? (
                        <button
                          type="button"
                          onClick={() => setStep6Tab("dictation")}
                          className="px-4 py-2 rounded-xl bg-emerald-700 text-white text-xs font-bold"
                        >
                          الانتقال إلى الإملاء المسموع
                        </button>
                      ) : null}
                    </div>
                  </div>
                </div>
              )}

              {/* SUB-TAB B: AUDIO DICTATION */}
              {step6Tab === "dictation" && actCfg.enableDictation && currentDicItem && (
                <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-sm font-extrabold text-[#0F294A]">
                      إملاء مسموع ({dicIndex + 1} من {dictationItems.length})
                    </h4>
                    <span className="text-[11px] font-semibold text-slate-500">
                      {currentDicItem.kind === "word" ? "كلمة من النص" : "جملة قصيرة من النص"}
                    </span>
                  </div>

                  <p className="text-xs text-slate-700">{currentDicItem.promptAr}</p>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleSpeak(currentDicItem.expectedEn)}
                      className="min-h-[44px] px-5 py-2 rounded-xl bg-[#0F294A] text-white text-xs font-bold flex items-center gap-2"
                    >
                      <Volume2 className="w-4 h-4" />
                      استمع للإملاء
                    </button>
                    <SpeakDualButtons
                      text={currentDicItem.expectedEn}
                      speedMode={speedMode}
                      onSpeedChange={setSpeedMode}
                      showSpeedToggle
                      compact
                    />
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={dicInput}
                      onChange={(e) => setDicInput(e.target.value)}
                      placeholder="اكتب ما سمعته بدقة..."
                      className="font-en w-full sm:flex-1 min-w-0 px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                    />
                    <button
                      type="button"
                      onClick={handleEvaluateDictation}
                      className="px-5 py-2.5 rounded-xl bg-emerald-700 text-white text-xs font-bold shrink-0"
                    >
                      {dicEval && !dicEval.passed ? "فحص تعديلي" : "فحص الإملاء"}
                    </button>
                  </div>

                  {dicEval && (
                    <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-[#0F294A]">
                          {dicEval.encouragementAr}
                        </span>
                        <span className="font-mono-num font-extrabold text-emerald-700">
                          {dicEval.score}%
                        </span>
                      </div>
                      {dicEval.issues.map((iss, idx) => (
                        <div
                          key={idx}
                          className={`p-2 rounded-lg border text-xs ${iss.badgeColorClass}`}
                        >
                          <span className="font-bold">[{iss.category}] </span>
                          {iss.detailAr}
                        </div>
                      ))}

                      {!dicEval.passed && !dicModelRevealed && (
                        <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="text-amber-950 font-semibold">
                            {dicAttemptCount < 2
                              ? "استمع ثانية وصحّح الكلمة بنفسك أولاً قبل إظهار النص."
                              : "يمكنك الآن التحقق من الإملاء الصحيح:"}
                          </span>
                          {dicAttemptCount >= 2 && (
                            <button
                              type="button"
                              onClick={() => setDicRevealed((p) => ({ ...p, [dicIndex]: true }))}
                              className="px-3 py-1 rounded-lg bg-amber-600 text-white font-bold"
                            >
                              إظهار الصواب
                            </button>
                          )}
                        </div>
                      )}

                      {(dicModelRevealed || dicEval.passed) && (
                        <div className="p-2.5 rounded-lg bg-white border border-emerald-200 text-xs">
                          <strong className="text-emerald-800">النص الصحيح: </strong>
                          <span className="font-en font-bold text-slate-900">
                            {currentDicItem.expectedEn}
                          </span>
                        </div>
                      )}

                      <div className="pt-2 border-t border-slate-200 flex flex-col sm:flex-row gap-2 sm:items-center">
                        <input
                          type="text"
                          value={dicRewriteInput}
                          onChange={(e) => setDicRewriteInput(e.target.value)}
                          placeholder="أعد كتابة الإملاء الصحيح للتثبيت..."
                          className="font-en w-full sm:flex-1 min-w-0 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                        />
                        <button
                          type="button"
                          onClick={handleConfirmDictationRewrite}
                          className="px-3.5 py-1.5 rounded-lg bg-[#0F294A] text-white text-xs font-bold shrink-0"
                        >
                          {dicDone ? "تم التثبيت ✓" : "تأكيد الإعادة"}
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="flex justify-between pt-2">
                    <button
                      type="button"
                      disabled={dicIndex === 0}
                      onClick={() => {
                        setDicIndex((i) => i - 1);
                        setDicInput("");
                        setDicRewriteInput("");
                      }}
                      className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold disabled:opacity-40"
                    >
                      السابق
                    </button>
                    {dicIndex + 1 < dictationItems.length && (
                      <button
                        type="button"
                        onClick={() => {
                          setDicIndex((i) => i + 1);
                          setDicInput("");
                          setDicRewriteInput("");
                        }}
                        className="px-4 py-2 rounded-xl bg-emerald-700 text-white text-xs font-bold"
                      >
                        عنصر الإملاء التالي
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* STEP 7: INTERACTIVE TWO-ROLE DIALOGUE + STORY SCENES + SPEED REPLAY */}
          {step === 7 && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-lg font-bold text-slate-900">
                    {lesson.kind === "story"
                      ? "7. حوار وتمثيل مشهد مع شخصية من القصة"
                      : "7. الحوار التفاعلي وبناء الطلاقة"}
                  </h3>
                  <p className="text-xs text-slate-600">
                    التطبيق يؤدي دوره صوتاً وكتابة، وأنت ترد صوتاً أو كتابة مع إمكانية إعادة الحوار بزمن أقل.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-[#0F294A] font-mono-num text-xs font-bold flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" />
                    {dialogueElapsedSec} ث
                  </span>
                  <button
                    type="button"
                    onClick={() => setUserRole((r) => (r === "A" ? "B" : "A"))}
                    className="px-2.5 py-1 rounded-lg border border-slate-200 text-xs font-semibold bg-white"
                  >
                    دوري: {userRole}
                  </button>
                  <button
                    type="button"
                    onClick={() => setHideMyLines((h) => !h)}
                    className="px-2.5 py-1 rounded-lg border border-slate-200 text-xs font-semibold bg-white flex items-center gap-1"
                  >
                    {hideMyLines ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                    {hideMyLines ? "إظهار" : "إخفاء"}
                  </button>
                </div>
              </div>

              {/* Level-adapted mode & Helper Phrases toggles (auto-hidden when free mode selected) */}
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 bg-slate-50 p-3 rounded-xl border border-slate-200">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-bold text-slate-600 ml-1">طريقة الرد:</span>
                  {(
                    [
                      { id: "choice", label: "اختيار رد" },
                      { id: "complete", label: "إكمال رد" },
                      { id: "free", label: "إنشاء رد حر" },
                    ] as const
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        setDialogueMode(m.id);
                        if (m.id === "free") {
                          setShowHelpPhrases(false);
                        } else if (m.id === "choice") {
                          setShowHelpPhrases(true);
                        }
                      }}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-colors ${
                        dialogueMode === m.id
                          ? "bg-[#0F294A] text-white"
                          : "bg-white text-slate-600 border border-slate-200"
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
                {dialogueMode !== "free" ? (
                  <button
                    type="button"
                    onClick={() => setShowHelpPhrases((v) => !v)}
                    className="w-full sm:w-auto px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-bold text-center"
                  >
                    {showHelpPhrases
                      ? "إخفاء العبارات المساعدة"
                      : dialogueMode === "complete"
                      ? "عبارات مساعدة (مختصرة)"
                      : "عبارات مساعدة (توضيح / موافقة / سؤال)"}
                  </button>
                ) : (
                  <span className="text-[11px] text-slate-500 font-semibold">
                    العبارات المساعدة مخفية في وضع الرد الحر
                  </span>
                )}
              </div>

              {dialogueMode !== "free" && showHelpPhrases && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 p-3 rounded-xl bg-emerald-50/50 border border-emerald-200">
                  {(dialogueMode === "complete" ? HELP_PHRASES.slice(0, 2) : HELP_PHRASES).map((hp, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => {
                        setDialogueInput(hp.en);
                        handleSpeak(hp.en);
                      }}
                      className="text-right p-2.5 rounded-lg bg-white border border-emerald-200 hover:border-emerald-500 text-xs min-w-0"
                    >
                      <div className="font-bold text-emerald-800">{hp.tag}</div>
                      <div className="font-en text-slate-900 font-semibold break-words" dir="ltr">
                        {hp.en}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5 break-words">{hp.ar}</div>
                    </button>
                  ))}
                </div>
              )}

              {/* Story Scene Continuation when lesson is a story */}
              {lesson.kind === "story" && (
                <div className="p-3.5 rounded-xl border border-indigo-200 bg-indigo-50/40 space-y-2">
                  <div className="text-xs font-extrabold text-indigo-950">
                    تمثيل مشهد وإكمال ما ستقوله الشخصية:
                  </div>
                  <p className="text-xs text-slate-700 leading-relaxed">
                    تخيّل أنك مكان شخصية «{dialogueTurns[0]?.speakerName || "البطل"}» الآن — ماذا ستقول في الموقف التالي؟
                  </p>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={storyPredictText}
                      onChange={(e) => setStoryPredictText(e.target.value)}
                      placeholder="أكمل ما ستقوله الشخصية بالإنجليزية..."
                      className="font-en w-full sm:flex-1 min-w-0 px-3 py-2 rounded-lg border border-indigo-200 bg-white text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const evalRes = evaluateWritingWithCategories(storyPredictText, {
                          minWords: 3,
                        });
                        setStoryPredictChecked(
                          evalRes.passed
                            ? `ممتاز! جملتك تناسب الشخصية (${evalRes.score}%).`
                            : `توجيه لطيف: ${evalRes.issues[0]?.detailAr || "أضف فعلاً واضحاً للجملة."}`
                        );
                      }}
                      className="px-3.5 py-2 rounded-lg bg-indigo-900 text-white text-xs font-bold shrink-0"
                    >
                      تحقق من توقعك
                    </button>
                  </div>
                  {storyPredictChecked && (
                    <div className="text-[11px] font-bold text-indigo-900">{storyPredictChecked}</div>
                  )}
                </div>
              )}

              {/* Dialogue Turns List */}
              <div className="space-y-2.5">
                {dialogueTurns.slice(0, dialogueTurnIdx + 1).map((turn, idx) => {
                  const isMine = turn.role === userRole;
                  const scored = turnScores[idx];
                  const fb = turnFeedback[idx];
                  const turnFunction =
                    idx % 3 === 0 ? "سؤال وجواب" : idx % 3 === 1 ? "طلب توضيح" : "موافقة واختلاف";

                  return (
                    <div
                      key={turn.id}
                      className={`p-4 rounded-xl border ${
                        isMine ? "bg-blue-50/70 border-blue-200" : "bg-white border-slate-200"
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                        <span className="text-xs font-bold text-[#0F294A]">
                          {turn.speakerName} ({isMine ? "دورك" : "الشريك"}) · {turnFunction}
                        </span>
                        <div className="flex items-center gap-2">
                          {scored !== undefined && (
                            <span className="font-mono-num text-xs font-bold text-emerald-700">
                              دقة {scored}%
                            </span>
                          )}
                          <SpeakDualButtons text={turn.en} speedMode={speedMode} compact />
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleSpeak(turn.en)}
                        className="font-en text-sm font-semibold text-slate-900 hover:text-[#0F294A] text-left block w-full"
                      >
                        {isMine && hideMyLines && scored === undefined
                          ? "•••••• (أجب اعتماداً على المعنى العربي أدناه) ••••••"
                          : turn.en}
                      </button>
                      <p className="text-xs text-slate-600 mt-1">{turn.ar}</p>
                      {fb?.gentleTip && (
                        <div className="mt-2 p-2 rounded-lg bg-amber-50 border border-amber-200 text-[11px] font-semibold text-amber-900">
                          {fb.gentleTip}
                        </div>
                      )}
                      {fb && fb.missed.length > 0 && (
                        <div className="text-[11px] text-rose-700 mt-1">
                          كلمات ناقصة:{" "}
                          <span className="font-en font-semibold">{fb.missed.join(", ")}</span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Active Turn Controls OR Speed-Replay Comparison */}
              {!dialogueCompletedRun && dialogueTurns[dialogueTurnIdx] && (
                <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50 space-y-3">
                  {dialogueTurns[dialogueTurnIdx].role === userRole ? (
                    <>
                      {dialogueMode === "choice" && (
                        <div className="space-y-1.5">
                          <div className="text-xs font-bold text-[#0F294A]">اختر الرد المناسب ثم انطقه:</div>
                          <div className="space-y-1.5">
                            {dialogueChoiceOptions.map((opt, oi) => (
                              <button
                                key={oi}
                                type="button"
                                onClick={() => {
                                  setDialogueInput(opt);
                                  handleSubmitDialogueTurn(opt);
                                }}
                                className="w-full text-left font-en text-xs p-2.5 rounded-xl border border-slate-300 bg-white hover:border-[#0F294A]"
                              >
                                {opt}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {dialogueMode === "complete" && (
                        <div className="text-xs text-slate-700 bg-white p-2.5 rounded-lg border border-slate-200">
                          <span className="font-bold text-[#0F294A]">أكمل بداية الرد: </span>
                          <span className="font-en">
                            {dialogueTurns[dialogueTurnIdx].en.split(/\s+/).slice(0, 3).join(" ")} ...
                          </span>
                        </div>
                      )}

                      <div className="grid grid-cols-2 sm:flex gap-2">
                        <input
                          type="text"
                          value={dialogueInput}
                          onChange={(e) => setDialogueInput(e.target.value)}
                          placeholder="Speak or type your reply in English..."
                          className="col-span-2 sm:flex-1 min-w-0 font-en px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-sm"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            startVoiceCapture(
                              (t) => {
                                setDialogueInput(t);
                                handleSubmitDialogueTurn(t);
                              },
                              setIsRecordingDialogue
                            )
                          }
                          className={`min-h-[42px] px-3.5 py-2 rounded-xl text-white text-xs font-semibold flex items-center justify-center gap-1.5 ${
                            isRecordingDialogue ? "bg-rose-600" : "bg-emerald-700"
                          }`}
                        >
                          <Mic className="w-4 h-4 shrink-0" />
                          <span>{isRecordingDialogue ? "جاري التسجيل..." : "رد صوتي"}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSubmitDialogueTurn()}
                          className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#0F294A] text-white text-xs font-semibold flex items-center justify-center"
                        >
                          إرسال وتقييم
                        </button>
                      </div>
                    </>
                  ) : (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs text-slate-600">
                        استمع لدور الشريك ثم انتقل للتبادل التالي:
                      </span>
                      <SpeakDualButtons
                        text={dialogueTurns[dialogueTurnIdx].en}
                        speedMode={speedMode}
                        onSpeedChange={setSpeedMode}
                        showSpeedToggle
                      />
                    </div>
                  )}

                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={handleAdvanceDialogue}
                      className="px-5 py-2 rounded-xl bg-emerald-700 text-white text-xs font-bold"
                    >
                      {dialogueTurnIdx + 1 < dialogueTurns.length
                        ? "التبادل التالي"
                        : "إنهاء جولة الحوار"}
                    </button>
                  </div>
                </div>
              )}

              {dialogueCompletedRun && (
                <div className="p-5 rounded-2xl border border-emerald-200 bg-emerald-50/70 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-sm font-extrabold text-[#0F294A]">
                      {isSpeedReplayMode
                        ? "نتيجة الإعادة السريعة للطلاقة"
                        : "أكملت الحوار بنجاح! تدرّب الآن على السرعة والطلاقة"}
                    </h4>
                    <span className="font-mono-num text-xs font-bold text-emerald-800">
                      الزمن الحالي: {dialogueElapsedSec} ثانية
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-center">
                    <div className="p-3 rounded-xl bg-white border border-slate-200">
                      <div className="text-[11px] text-slate-500">الزمن الأول</div>
                      <div className="font-mono-num text-lg font-extrabold text-[#0F294A]">
                        {dialogueFirstSeconds ?? dialogueElapsedSec} ث
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-white border border-slate-200">
                      <div className="text-[11px] text-slate-500">أفضل زمن</div>
                      <div className="font-mono-num text-lg font-extrabold text-emerald-700">
                        {dialogueBestSeconds ?? dialogueElapsedSec} ث
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-white border border-slate-200">
                      <div className="text-[11px] text-slate-500">دقة النطق والأداء</div>
                      <div className="font-mono-num text-lg font-extrabold text-[#0F294A]">
                        {dialoguePct}%{" "}
                        {isSpeedReplayMode && dialogueRun1Avg !== null
                          ? `(الأول: ${dialogueRun1Avg}%)`
                          : ""}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <button
                      type="button"
                      onClick={handleStartSpeedReplay}
                      className="px-4 py-2 rounded-xl bg-[#0F294A] text-white text-xs font-bold flex items-center gap-1.5"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      إعادة الحوار بزمن أقل
                    </button>
                    <button
                      type="button"
                      onClick={() => setStep(getNextStep(7))}
                      className="px-5 py-2 rounded-xl bg-emerald-700 text-white text-xs font-bold"
                    >
                      الانتقال للخطوة التالية
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* STEP 8: EXPRESS IN YOUR OWN WAY (RETELL / SUMMARIZE WITH KEY POINTS) */}
          {step === 8 && (
            <div className="space-y-4">
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  عبّر بطريقتك ونقل المعنى
                </h3>
                <p className="text-xs text-slate-600">
                  {mediationTask.taskType === "story_retell"
                    ? "انقل أحداث القصة بأسلوبك الخاص لشخص لم يقرأها بوضوح وإيجاز."
                    : "لخّص الفكرة الأساسية أو عبّر عنها بأسلوبك الخاص دون نقل الجمل حرفياً."}
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4">
                <div className="text-xs font-extrabold text-[#0F294A]">
                  {mediationTask.promptAr}
                </div>
                {mediationTask.keyPoints && mediationTask.keyPoints.length > 0 ? (
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                    <div className="text-xs font-bold text-[#0F294A]">
                      {lesson.kind === "story"
                        ? "نقاط تلخيص أحداث القصة (3 نقاط):"
                        : "النقاط الأساسية للتعبير بأسلوبك (3 نقاط):"}
                    </div>
                    <ul className="space-y-1 list-disc list-inside text-xs text-slate-700 leading-relaxed">
                      {mediationTask.keyPoints.slice(0, 3).map((pt, idx) => (
                        <li key={idx} className="break-words">
                          {pt}
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : (
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700">
                    عبّر عن الفكرة الرئيسية للنص بأسلوبك الخاص وبجمل واضحة ومختصرة.
                  </div>
                )}

                <textarea
                  rows={4}
                  value={mediationInput}
                  onChange={(e) => setMediationInput(e.target.value)}
                  placeholder="اكتب إجابتك بوضوح وإيجاز..."
                  className="w-full p-3.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-[#0F294A]"
                />

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setShowFreeChat((v) => !v)}
                    className="text-xs font-semibold text-[#0F294A] underline"
                  >
                    {showFreeChat ? "إخفاء الحوار الحر الإضافي" : "توسيع: سؤال وجواب حر سريع"}
                  </button>
                  <button
                    type="button"
                    disabled={mediationInput.trim().length < 4}
                    onClick={handleEvaluateMediation}
                    className="min-h-[42px] px-5 py-2 rounded-xl bg-emerald-700 text-white text-xs font-bold hover:bg-emerald-800 disabled:opacity-40 flex items-center gap-1.5"
                  >
                    <Sparkles className="w-4 h-4" />
                    {mediationEval && !mediationEval.passed ? "فحص تعديلي" : "تقييم نقل المعنى"}
                  </button>
                </div>

                {mediationEval && (
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-[#0F294A]">
                        {mediationEval.encouragementAr}
                      </span>
                      <span className="font-mono-num text-base font-extrabold text-emerald-700">
                        {mediationEval.score}%
                      </span>
                    </div>
                    {mediationEval.issues.map((iss, idx) => (
                      <div key={idx} className={`p-2 rounded-lg border ${iss.badgeColorClass}`}>
                        <span className="font-bold">[{iss.category}] </span>
                        {iss.detailAr}
                      </div>
                    ))}
                    {!mediationEval.passed && !mediationRevealed && (
                      <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 flex items-center justify-between gap-2">
                        <span className="text-amber-950 font-semibold">
                          {mediationAttempts < 2
                            ? "عدّل صياغتك بنفسك أولاً قبل عرض الصياغة المقترحة."
                            : "يمكنك الآن مقارنة صياغتك بالنموذج المقترح:"}
                        </span>
                        {mediationAttempts >= 2 && (
                          <button
                            type="button"
                            onClick={() => setMediationRevealed(true)}
                            className="px-3 py-1 rounded-lg bg-amber-600 text-white font-bold"
                          >
                            إظهار المقترح
                          </button>
                        )}
                      </div>
                    )}
                    {(mediationRevealed || mediationEval.passed) && (
                      <div className="p-2.5 rounded-lg bg-white border border-emerald-200">
                        <strong className="text-emerald-800">صياغة مقترحة: </strong>
                        <span className="text-slate-900">{mediationTask.modelAnswer}</span>
                      </div>
                    )}
                    <div className="pt-2 border-t border-slate-200 flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={mediationRewrite}
                        onChange={(e) => setMediationRewrite(e.target.value)}
                        placeholder="أعد كتابة النسخة المصححة لتثبيتها..."
                        className="w-full sm:flex-1 min-w-0 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => mediationRewrite.trim() && setMediationRewriteDone(true)}
                        className="px-3.5 py-1.5 rounded-lg bg-[#0F294A] text-white font-bold shrink-0"
                      >
                        {mediationRewriteDone ? "تم التثبيت ✓" : "تأكيد الإعادة"}
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {showFreeChat && (
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                  <div className="flex items-center justify-between text-xs font-bold text-[#0F294A]">
                    <span>حوار حر قصير مع المدرب ({studentChatTurns}/5)</span>
                    <span className="font-mono-num">
                      {Math.floor(chatSecondsLeft / 60)}:
                      {String(chatSecondsLeft % 60).padStart(2, "0")}
                    </span>
                  </div>
                  <div className="space-y-2 max-h-[200px] overflow-y-auto">
                    {chatHistory.map((m, idx) => (
                      <div
                        key={idx}
                        className={`p-3 rounded-xl text-xs ${
                          m.sender === "student"
                            ? "bg-[#0F294A] text-white mr-8"
                            : "bg-white border border-slate-200 text-slate-900 ml-8"
                        }`}
                      >
                        <p className="font-en">{m.text}</p>
                        {m.feedbackAr && <p className="text-emerald-700 mt-1">{m.feedbackAr}</p>}
                        {m.hintAr && <p className="text-amber-800 mt-1">تلميح: {m.hintAr}</p>}
                      </div>
                    ))}
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={chatInput}
                      disabled={studentChatTurns >= 5 || chatLoading}
                      onChange={(e) => setChatInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") handleSendSocraticChat();
                      }}
                      placeholder="Write a short English answer..."
                      className="font-en flex-1 px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs"
                    />
                    {isSpeechRecognitionSupported() && studentChatTurns < 5 && (
                      <button
                        type="button"
                        onClick={() =>
                          startVoiceCapture((t) => handleSendSocraticChat(t), setIsRecordingChat)
                        }
                        className={`px-3 py-2 rounded-xl text-white text-xs font-bold ${
                          isRecordingChat ? "bg-rose-600" : "bg-emerald-700"
                        }`}
                      >
                        <Mic className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={!chatInput.trim() || studentChatTurns >= 5 || chatLoading}
                      onClick={() => handleSendSocraticChat()}
                      className="px-4 py-2 rounded-xl bg-[#0F294A] text-white text-xs font-bold disabled:opacity-40"
                    >
                      <Send className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* STEP 9: RESULTS, 80% MASTERY GATE & 5-STAGE SPACED SCHEDULE */}
          {step === 9 && (
            <div className="space-y-5">
              <div
                className={`rounded-2xl border p-6 text-center space-y-3 ${
                  mastered ? "bg-emerald-50 border-emerald-200" : "bg-amber-50 border-amber-200"
                }`}
              >
                <div className="w-14 h-14 mx-auto rounded-full bg-white border border-slate-200 flex items-center justify-center">
                  {mastered ? (
                    <LockOpen className="w-7 h-7 text-emerald-700" />
                  ) : (
                    <RotateCcw className="w-7 h-7 text-amber-700" />
                  )}
                </div>
                <div className="font-mono-num text-4xl font-extrabold text-[#0F294A]">
                  {overallPct}%
                </div>
                <h3 className="text-lg font-bold text-slate-900">
                  {mastered
                    ? "تجاوزت بوابة الإتقان 80%! تم فتح الوحدة التالية"
                    : "لم تحقق 80% بعد — أعد الجزء الضعيف فقط دون إعادة الدرس كاملاً"}
                </h3>
                <p className="text-xs text-slate-600">
                  {isPracticeOnly
                    ? "نتيجة تدريبية — لا تغيّر درجتك المعتمدة في كشف الدرجات."
                    : mastered
                    ? "تم حفظ تقرير الإنجاز والمهارات وتحديث بطاقتك الشخصية."
                    : `الأخطاء المسجلة (${capturedErrors.length}) أُضيفت لجدول المراجعة المتباعدة بدءاً من غد.`}
                </p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                {[
                  { label: "الاختبار", val: `${quizPct}%` },
                  { label: "النطق", val: hasVoicePron ? `${pronPct}%` : "بدون تسجيل صوتي" },
                  { label: "الحوار", val: `${dialoguePct}%` },
                  { label: "الكتابة والإملاء", val: `${Math.round((writingPct + dictationPct) / 2)}%` },
                  { label: "عبّر بطريقتك", val: `${mediationPct}%` },
                ].map((m) => (
                  <div
                    key={m.label}
                    className="p-3 rounded-xl border border-slate-200 bg-white text-center"
                  >
                    <div className="text-xs text-slate-500">{m.label}</div>
                    <div className="font-mono-num text-base sm:text-xl font-bold text-[#0F294A] mt-1">
                      {m.val}
                    </div>
                  </div>
                ))}
              </div>

              {/* 5-Stage Spaced Review Scheduler (1 / 3 / 7 / 14 / 30 days) */}
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                <div className="text-sm font-bold text-slate-900">
                  جدولة المراجعة المتباعدة (1 / 3 / 7 / 14 / 30 يوماً)
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  {SRS_SCHEDULE_DAYS.map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setSrsDays(d)}
                      className={`py-2 px-2.5 rounded-xl border text-xs font-semibold transition-colors ${
                        srsDays === d
                          ? "bg-[#0F294A] text-white border-[#0F294A]"
                          : "bg-white text-slate-700 border-slate-200"
                      }`}
                    >
                      {formatSrsIntervalAr(d)}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                {!mastered && wrongQIds.length > 0 && (
                  <button
                    type="button"
                    onClick={handleRestartWeakOnly}
                    className="min-h-[44px] px-5 py-2.5 rounded-xl bg-amber-600 text-white text-sm font-semibold hover:bg-amber-700 flex items-center gap-2"
                  >
                    <RotateCcw className="w-4 h-4" />
                    إعادة الجزء الضعيف فقط ({wrongQIds.length} أسئلة)
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleFinalizeAndArchive}
                  className="min-h-[44px] px-6 py-2.5 rounded-xl bg-emerald-700 text-white text-sm font-semibold hover:bg-emerald-800 flex items-center gap-2 mr-auto"
                >
                  <BookOpen className="w-4 h-4" />
                  {savedCompletion ? "تم الحفظ — إغلاق" : "حفظ النتيجة وتحديث مهاراتي"}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Bottom Navigation Footer inside Player */}
        {step < 9 && (
          <div className="px-3.5 sm:px-6 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-2">
            <button
              type="button"
              disabled={step === 1 || isRemediationOnly}
              onClick={() => {
                setStepGateNoticeAr(null);
                setStep(getPrevStep(step));
              }}
              className="min-h-[42px] px-3.5 sm:px-4 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700 disabled:opacity-40 flex items-center gap-1.5"
            >
              <ArrowRight className="w-4 h-4 shrink-0" />
              <span>الخطوة السابقة</span>
            </button>

            <div className="text-xs text-slate-500 hidden sm:block">
              {STEP_LABELS[step]} ({currentVisPos}/{visibleSteps.length})
            </div>

            {step !== 4 && (
              <button
                type="button"
                onClick={handleGoNextStep}
                className="min-h-[42px] px-4 sm:px-5 py-2 rounded-xl bg-[#0F294A] text-white text-xs font-semibold hover:bg-blue-950 flex items-center gap-1.5"
              >
                <MessageSquare className="w-4 h-4 shrink-0" />
                <span>{getNextStep(step) === 9 ? "عرض النتيجة النهائية" : "الخطوة التالية"}</span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
