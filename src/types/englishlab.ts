export type UserRole = "admin" | "doctor" | "student";
export type CefrLevel = "A1" | "A2" | "B1" | "B2" | "C1";
export type AccentType = "en-US" | "en-GB";
export type QuestionType = "mcq" | "tf" | "fill" | "order" | "meaning";
export type QuestionDifficulty = "easy" | "medium" | "hard";
export type ErrorCategory = "grammar" | "vocabulary" | "pronunciation" | "listening";
export type StorySection = "world" | "sami" | "thriller" | "course_sim";
export type FontScaleMode = "normal" | "large" | "xlarge";

export interface UserAccount {
  code: string;
  nameAr: string;
  nameEn: string;
  role: UserRole;
  year: 1 | 2 | 3 | 4;
  semester: 1 | 2;
  cefr: CefrLevel;
  xp: number;
  streak: number;
  dailyGoalMinutes: number;
  accent: AccentType;
  assignedSubjectIds?: string[]; // For doctors
  assignedYears?: Array<1 | 2 | 3 | 4>; // For doctors
  isHeadOfDept?: boolean;
  isActive?: boolean;
  placementCompleted: boolean;
  badges: string[];
  lastActiveDate: string;
  isDemo?: boolean;
}

export interface Subject {
  id: string;
  nameEn: string;
  nameAr: string;
  year: 1 | 2 | 3 | 4;
  semester: 1 | 2;
  doctorCode: string;
  doctorNameAr: string;
  cefrTarget: CefrLevel;
  descriptionAr: string;
  isDemo?: boolean;
}

export interface VocabItem {
  id: string;
  word: string;
  ipa: string;
  partOfSpeech: string;
  arabicMeaning: string;
  example: string;
  collocationEn?: string;
  collocationAr?: string;
}

export interface GrammarPracticeQuestion {
  id: string;
  promptEn: string;
  options: string[];
  correctAnswer: string;
  explanationAr: string;
}

export interface GrammarRule {
  id?: string;
  titleAr: string;
  formulaEn: string;
  explanationAr: string;
  examples: string[];
  noticeSentenceEn?: string;
  whatChangedAr?: string;
  arabicContrastAlertAr?: string;
  practiceQuestions?: GrammarPracticeQuestion[];
  speakSentenceEn?: string;
}

export interface ReadyPhrase {
  en: string;
  ar: string;
}

export interface DialogueTurn {
  id: string;
  role: "A" | "B";
  speakerName: string;
  en: string;
  ar: string;
}

export interface SimilarQuestion {
  promptEn: string;
  options: string[];
  correctAnswer: string;
  explanationAr: string;
}

export interface LessonQuestion {
  id: string;
  type: QuestionType;
  difficulty: QuestionDifficulty;
  errorCategory: ErrorCategory;
  skillTagAr?: "فهم" | "مفردات" | "قاعدة";
  promptEn: string;
  promptAr: string;
  options: string[];
  correctAnswer: string;
  hintAr: string;
  explanationAr: string;
  evidenceSentenceEn?: string;
  similarQuestion: SimilarQuestion;
}

export type SrsIntervalDays = 1 | 3 | 7 | 14 | 30;
export type SkillKey =
  | "writing"
  | "reading"
  | "listening"
  | "speaking"
  | "pronunciation"
  | "vocabulary"
  | "dictation";
export type SkillTrend = "up" | "flat" | "down";

export interface StudentSkillSnapshot {
  score: number;
  previousScore: number;
  trend: SkillTrend;
  updatedAt: string;
}

export type WeeklyGoalOption =
  | "review_errors"
  | "master_words"
  | "dialogue_fluency"
  | "writing_practice";

export interface WeeklyCanDoCheck {
  id: string;
  statementAr: string;
  rating: "yes" | "partly" | "need_more";
}

export interface WeeklySelfEvalRecord {
  weekKey: string;
  goalId: WeeklyGoalOption;
  canDoChecks: WeeklyCanDoCheck[];
  completedAt: string;
}

export interface StudentSkillProfile {
  skills: Record<SkillKey, StudentSkillSnapshot>;
  placementDomainScores?: {
    reading: number;
    listening: number;
    vocabulary: number;
    writing: number;
  };
  trainingTier?: "support" | "standard" | "challenge";
  weeklyGoal?: {
    goalId: WeeklyGoalOption;
    targetCount: number;
    startedAt: string;
  };
  weeklySelfEvals?: WeeklySelfEvalRecord[];
}

export interface LessonActivityConfig {
  enableGraduatedWriting: boolean;
  enableDictation: boolean;
  enableInteractiveDialogue: boolean;
  enableMediation: boolean;
  writingStageCount: 2 | 4 | 6;
  dialogueTurnLimit: 3 | 4 | 6;
}

export interface GraduatedWritingPack {
  missingWord: {
    sentenceWithBlankEn: string;
    fullSentenceEn: string;
    targetWord: string;
    hintAr: string;
  };
  wordOrder: {
    words: string[];
    correctSentenceEn: string;
    hintAr: string;
  };
  sentenceOrder: {
    sentences: string[];
    correctParagraphEn: string;
    hintAr: string;
  };
  guidedSentence: {
    targetWord: string;
    starterEn: string;
    modelSentenceEn: string;
    hintAr: string;
  };
  guidedParagraph: {
    keywords: string[];
    starters: string[];
    modelParagraphEn: string;
    hintAr: string;
  };
  freeWriting: {
    promptAr: string;
    promptEn: string;
    modelEn: string;
    keywords: string[];
    isStoryEnding?: boolean;
  };
}

export interface DictationItem {
  id: string;
  promptAr: string;
  expectedEn: string;
  kind: "word" | "sentence";
}

export interface MediationTask {
  taskType: "summary_2_sentences" | "explain_classmate" | "transfer_ar_en" | "story_retell";
  promptAr: string;
  promptEn: string;
  sourceTextEn?: string;
  sourceTextAr?: string;
  modelAnswer: string;
  keywords: string[];
  keyPoints?: string[];
}

export interface LessonPackage {
  id: string;
  kind: "curriculum" | "story";
  subjectId: string;
  storySection?: StorySection;
  storySectionAr?: string;
  storyCefrRange?: string; // e.g., "A1-A2", "A2-B1", "B1-B2", "B2-C1"
  vocabRangeLabel?: string; // e.g., "300-600 كلمة"
  targetGrammarLabel?: string; // e.g., "Past Simple"
  sourceCourseLessonId?: string;
  sourceCourseLessonTitleAr?: string;
  unitNumber: number;
  year: 1 | 2 | 3 | 4;
  semester: 1 | 2;
  titleEn: string;
  titleAr: string;
  cefr: CefrLevel;
  estimatedMinutes: number;
  listeningTargetSeconds: number;
  dialogueTargetMinutes: number;
  authorCode: string;
  authorNameAr: string;
  publishedAt: string;
  version: number;
  bundleSizeKb: number;
  rawSourceText?: string;
  listeningPassage: string;
  listeningSentences: string[];
  vocabulary: VocabItem[];
  grammarRule: GrammarRule;
  readyPhrases: ReadyPhrase[];
  dialogue: DialogueTurn[];
  summaryPromptEn: string;
  summaryPromptAr: string;
  questions: LessonQuestion[];
  unlockedByDefault?: boolean;
  unlockCostXp?: number;
  validationReport?: {
    passed: boolean;
    totalQuestions: number;
    easyCount: number;
    mediumCount: number;
    hardCount: number;
    removedWeakCount: number;
    checksAr: string[];
  };
  reviewedByStaff?: boolean;
  approvalStatus?: "draft" | "published";
  isDemo?: boolean;
  hiddenByStaff?: boolean;
  scheduledPublishAt?: string;
  maxQuizAttempts?: number;
  storyGraded?: boolean;
  activityConfig?: LessonActivityConfig;
  writingPack?: GraduatedWritingPack;
  dictationItems?: DictationItem[];
  mediationTask?: MediationTask;
}

export interface ErrorBankItem {
  id: string;
  studentCode: string;
  category: ErrorCategory;
  titleAr: string;
  wrongInput: string;
  correctAnswer: string;
  explanationAr: string;
  lessonId: string;
  lessonTitleAr: string;
  occurrences: number;
  fixedCount: number; // advances on spaced schedule
  mastered: boolean;
  lastSeenAt: string;
  nextReviewAt: string;
  srsIntervalDays?: SrsIntervalDays;
  srsStepIndex?: number; // 0..4 => 1, 3, 7, 14, 30 days
  drillQuestion: SimilarQuestion;
}

export type DictionaryMasteryStatus = "new" | "learning" | "mastered";

export interface WordSourceRef {
  lessonId: string;
  lessonTitleAr: string;
  subjectNameAr: string;
  year: 1 | 2 | 3 | 4;
  cefr: CefrLevel;
  kind: "curriculum" | "story";
  example: string;
}

export interface DictionaryEntry {
  id: string;
  word: string;
  ipa: string;
  partOfSpeech?: string;
  arabicMeaning: string;
  example: string;
  collocationEn?: string;
  collocationAr?: string;
  readyPhraseEn?: string;
  readyPhraseAr?: string;
  entryKind?: "word" | "phrase";
  sourceLessonTitle: string;
  year?: 1 | 2 | 3 | 4;
  cefr?: CefrLevel;
  sources?: WordSourceRef[];
  masteryStatus?: DictionaryMasteryStatus;
  savedByStudent?: boolean;
  lastPronunciationScore?: number;
  srsIntervalDays: SrsIntervalDays;
  srsStepIndex?: number;
  nextReviewDate: string;
  reviewCount: number;
}

export type GrammarMasteryStatus = "not_started" | "learning" | "mastered";

export interface GrammarMapRule {
  id: string;
  year: 1 | 2 | 3 | 4;
  cefr: CefrLevel;
  cefrRange: string;
  titleAr: string;
  titleEn: string;
  noticeSentenceEn: string;
  whatChangedAr: string;
  explanationAr: string;
  examples: [string, string];
  arabicContrastAlertAr?: string;
  practiceQuestions: GrammarPracticeQuestion[];
  speakSentenceEn: string;
  linkedLessonId: string;
  linkedLessonTitleAr: string;
  errorKeywords: string[];
}

export interface LessonCompletionRecord {
  id: string;
  studentCode: string;
  lessonId: string;
  lessonTitleAr: string;
  subjectId: string;
  subjectNameAr: string;
  year: 1 | 2 | 3 | 4;
  semester: 1 | 2;
  quizScore: number;
  pronunciationScore: number;
  dialogueScore: number;
  summaryScore: number;
  writingScore?: number;
  dictationScore?: number;
  mediationScore?: number;
  readingScore?: number;
  vocabScore?: number;
  dialogueFirstSeconds?: number;
  dialogueBestSeconds?: number;
  overallScore: number;
  mastered: boolean; // >= 80%
  weakQuestionIds: string[];
  summaryText: string;
  lastTranscript: string;
  completedAt: string;
  synced: boolean;
  srsNextDays: SrsIntervalDays;
  srsNextDate: string;
  attemptNumber?: number;
  isPractice?: boolean;
  countsForGrade?: boolean;
  academicYear?: string;
  archivedCohort?: boolean;
}

export type ArchiveItemType =
  | "raw_source"
  | "lesson_version"
  | "story_pack"
  | "student_report"
  | "collective_errors";

export interface ArchiveEntry {
  id: string;
  academicYear: string; // e.g., "2026-2027"
  year: 1 | 2 | 3 | 4;
  semester: 1 | 2;
  monthKey: string; // e.g., "10"
  monthLabelAr: string; // e.g., "10 أكتوبر"
  subjectId: string;
  subjectNameAr: string;
  unitOrReportName: string;
  itemType: ArchiveItemType;
  version: number;
  authorCode: string;
  authorNameAr: string;
  studentCode?: string;
  studentNameAr?: string;
  createdAt: string;
  synced: boolean;
  lockedReadOnly?: boolean;
  payloadSummaryAr: string;
  metrics?: {
    overallScore?: number;
    pronunciationScore?: number;
    dialogueScore?: number;
    summaryScore?: number;
    lastTranscript?: string;
  };
  lessonSnapshot?: LessonPackage;
  rawTextSnapshot?: string;
  isDemo?: boolean;
}

export interface ManualArchiveFolder {
  id: string;
  academicYear: string;
  year: 1 | 2 | 3 | 4;
  semester: 1 | 2;
  monthKey: string;
  monthLabelAr: string;
  subjectNameAr: string;
  folderName: string;
  createdAt: string;
  createdBy: string;
}

export interface CefrCanDoSkill {
  id: string;
  level: CefrLevel;
  skillDomain: "Listening" | "Speaking" | "Reading" | "Writing" | "Grammar";
  skillDomainAr: string;
  canDoAr: string;
  canDoEn: string;
  linkedLessonId: string;
  linkedLessonTitleAr: string;
}

export interface CohortStudentSummary {
  code: string;
  nameAr: string;
  year: 1 | 2 | 3 | 4;
  semester: 1 | 2;
  cefr: CefrLevel;
  xp: number;
  streak: number;
  completionPct: number;
  avgScore: number;
  avgPronunciation: number;
  avgDialogue: number;
  avgSummary: number;
  masteryCount: number;
  lastActiveDate?: string;
  isDemo?: boolean;
}

export type CohortStudentStats = CohortStudentSummary;

export interface GeminiQuotaState {
  dateKey: string; // YYYY-MM-DD
  usedToday: number;
  dailyLimit: number;
  cacheHits: number;
  upgradePlannedNotice: string;
}

export interface SyncQueueItem {
  id: string;
  labelAr: string;
  createdAt: string;
  kind: "archive" | "progress" | "error_bank" | "lesson_publish";
}

export interface VoiceCheckState {
  completed: boolean;
  testedAt?: string;
  hasUS: boolean;
  hasUK: boolean;
  usVoiceName?: string;
  ukVoiceName?: string;
  usHeardClearly?: boolean;
  ukHeardClearly?: boolean;
  preferredAccent: AccentType;
}

export interface LastRecordingSnapshot {
  text: string;
  score: number;
  missedWords: string[];
  accent: AccentType;
  recordedAt: string;
  sourceTitleAr: string;
}

export interface EnglishLabState {
  currentUserCode: string;
  accounts: UserAccount[];
  subjects: Subject[];
  lessons: LessonPackage[];
  downloadedLessonIds: string[];
  unlockedStoryIds: string[];
  completions: LessonCompletionRecord[];
  errorBank: ErrorBankItem[];
  dictionary: DictionaryEntry[];
  archiveEntries: ArchiveEntry[];
  manualFolders: ManualArchiveFolder[];
  lockedSemesters: string[]; // e.g., ["2025-2026-S1"]
  cohortStudents: CohortStudentSummary[];
  geminiQuota: GeminiQuotaState;
  geminiCache: Record<string, unknown>;
  isOnlineSimulated: boolean;
  syncQueue: SyncQueueItem[];
  weeklySimResults: Array<{
    id: string;
    date: string;
    examScore: number;
    speakingScore: number;
    notesAr: string;
  }>;
  dailyReminderTime: string;
  dailyPlanCompletedSteps: string[];
  grammarProgress?: Record<string, GrammarMasteryStatus>;
  voiceCheck?: VoiceCheckState;
  speechSpeed?: "slow" | "normal";
  fontScale?: FontScaleMode;
  lastBackupAt?: string;
  academicYearLabel?: string;
  lastRecording?: LastRecordingSnapshot;
  studentProfiles?: Record<string, StudentSkillProfile>;
  doctorAssignedLibraryStories?: Array<{
    storyId: string;
    subjectId: string;
    doctorCode: string;
    doctorNameAr: string;
    assignedAt: string;
  }>;
  isAppFrozen?: boolean;
}
