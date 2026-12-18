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
  hiddenByStaff?: boolean;
  scheduledPublishAt?: string;
  maxQuizAttempts?: number;
  storyGraded?: boolean;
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
  fixedCount: number; // reaches 3 => mastered
  mastered: boolean;
  lastSeenAt: string;
  nextReviewAt: string;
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
  sourceLessonTitle: string;
  year?: 1 | 2 | 3 | 4;
  cefr?: CefrLevel;
  sources?: WordSourceRef[];
  masteryStatus?: DictionaryMasteryStatus;
  savedByStudent?: boolean;
  lastPronunciationScore?: number;
  srsIntervalDays: 1 | 3 | 7;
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
  overallScore: number;
  mastered: boolean; // >= 80%
  weakQuestionIds: string[];
  summaryText: string;
  lastTranscript: string;
  completedAt: string;
  synced: boolean;
  srsNextDays: 1 | 3 | 7;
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
}
