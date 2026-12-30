import { FirebaseApp, getApps, initializeApp } from "firebase/app";
import {
  Auth,
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  User as FirebaseUser,
} from "firebase/auth";
import {
  doc,
  Firestore,
  getDocFromServer,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  serverTimestamp,
  setDoc,
} from "firebase/firestore";
import {
  FirebaseStorage,
  getStorage,
  ref as storageRef,
  uploadString,
} from "firebase/storage";
import { ArchiveEntry, ErrorBankItem, LessonCompletionRecord } from "../types/englishlab";

export enum OperationType {
  CREATE = "create",
  UPDATE = "update",
  DELETE = "delete",
  LIST = "list",
  GET = "get",
  WRITE = "write",
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: Array<{
      providerId?: string | null;
      email?: string | null;
    }>;
  };
}

export interface PublicFirebaseWebConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId: string;
  firestoreDatabaseId?: string;
}

export interface FirebaseRuntimeStatus {
  mode: "demo" | "firebase";
  configured: boolean;
  projectId: string | null;
  firestoreDatabaseId: string;
  offlinePersistenceEnabled: boolean;
  connectionState: "demo_local" | "connected" | "offline" | "config_error";
  authUid: string | null;
  authEmail: string | null;
  lastError: string | null;
}

const PUBLIC_FIREBASE_CONFIG_KEY = "englishlab_firebase_public_config_v1";

let appInstance: FirebaseApp | null = null;
let dbInstance: Firestore | null = null;
let authInstance: Auth | null = null;
let storageInstance: FirebaseStorage | null = null;
let activeConfigCache: PublicFirebaseWebConfig | null = null;
let lastConnectionState: FirebaseRuntimeStatus["connectionState"] = "demo_local";
let lastInitError: string | null = null;

function readEnvConfig(): PublicFirebaseWebConfig | null {
  const env = (import.meta as { env?: Record<string, string | undefined> }).env ?? {};
  const apiKey = env.VITE_FIREBASE_API_KEY?.trim();
  const authDomain = env.VITE_FIREBASE_AUTH_DOMAIN?.trim();
  const projectId = env.VITE_FIREBASE_PROJECT_ID?.trim();
  const appId = env.VITE_FIREBASE_APP_ID?.trim();
  if (!apiKey || !projectId || !appId || projectId === "YOUR_FIREBASE_PROJECT_ID") {
    return null;
  }
  return {
    apiKey,
    authDomain: authDomain || `${projectId}.firebaseapp.com`,
    projectId,
    storageBucket:
      env.VITE_FIREBASE_STORAGE_BUCKET?.trim() || `${projectId}.appspot.com`,
    messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID?.trim() || "",
    appId,
    firestoreDatabaseId: env.VITE_FIREBASE_DATABASE_ID?.trim() || "(default)",
  };
}

export function loadSavedPublicFirebaseConfig(): PublicFirebaseWebConfig | null {
  try {
    if (typeof localStorage !== "undefined") {
      const raw = localStorage.getItem(PUBLIC_FIREBASE_CONFIG_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as PublicFirebaseWebConfig;
        if (parsed.apiKey && parsed.projectId && parsed.appId) {
          return parsed;
        }
      }
    }
  } catch {
    // Ignore malformed local storage config
  }
  return {
    apiKey: "AIzaSyCSU3qb5tVo9dd-pJdOQjhQoGoukLczuFk",
    authDomain: "englishlab-yemen.firebaseapp.com",
    projectId: "englishlab-yemen",
    storageBucket: "englishlab-yemen.firebasestorage.app",
    messagingSenderId: "244309989764",
    appId: "1:244309989764:web:f58d92407857fbe97ea5d1",
    firestoreDatabaseId: "(default)",
  };
}

export function parseAndValidateFirebaseConfigJson(rawInput: string): {
  config?: PublicFirebaseWebConfig;
  errorAr?: string;
} {
  const cleaned = rawInput
    .trim()
    .replace(/^(const|let|var)\s+\w+\s*=\s*/, "")
    .replace(/;\s*$/, "")
    // Support unquoted JS object keys like apiKey: "..."
    .replace(/([{,]\s*)([a-zA-Z_][a-zA-Z0-9_]*)(\s*:)/g, '$1"$2"$3')
    // Support single-quoted values
    .replace(/'([^']*)'/g, '"$1"')
    .replace(/,\s*}/g, "}");

  try {
    const obj = JSON.parse(cleaned) as Record<string, unknown>;
    if ("geminiApiKey" in obj || "GEMINI_API_KEY" in obj) {
      return {
        errorAr:
          "يُمنع وضع مفتاح Gemini داخل إعدادات الواجهة. أدخل كائن firebaseConfig العام فقط.",
      };
    }
    const apiKey = String(obj.apiKey || "").trim();
    const projectId = String(obj.projectId || "").trim();
    const appId = String(obj.appId || "").trim();
    const authDomain = String(obj.authDomain || `${projectId}.firebaseapp.com`).trim();
    if (!apiKey || !projectId || !appId) {
      return {
        errorAr:
          "الكائن ناقص: يجب أن يحتوي على apiKey و projectId و appId على الأقل.",
      };
    }
    return {
      config: {
        apiKey,
        authDomain,
        projectId,
        storageBucket: String(obj.storageBucket || `${projectId}.appspot.com`).trim(),
        messagingSenderId: String(obj.messagingSenderId || "").trim(),
        appId,
        firestoreDatabaseId: String(obj.firestoreDatabaseId || "(default)").trim(),
      },
    };
  } catch {
    return {
      errorAr:
        "تعذر قراءة JSON. الصق كائن firebaseConfig مباشرة كما هو من Firebase Console.",
    };
  }
}

export function savePublicFirebaseConfig(config: PublicFirebaseWebConfig): void {
  if (typeof localStorage !== "undefined") {
    localStorage.setItem(PUBLIC_FIREBASE_CONFIG_KEY, JSON.stringify(config));
  }
  appInstance = null;
  dbInstance = null;
  authInstance = null;
  storageInstance = null;
  activeConfigCache = config;
}

export function clearPublicFirebaseConfig(): void {
  if (typeof localStorage !== "undefined") {
    localStorage.removeItem(PUBLIC_FIREBASE_CONFIG_KEY);
  }
  appInstance = null;
  dbInstance = null;
  authInstance = null;
  storageInstance = null;
  activeConfigCache = null;
  lastConnectionState = "demo_local";
  lastInitError = null;
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const user = authInstance?.currentUser;
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    authInfo: {
      userId: user?.uid ?? null,
      email: user?.email ?? null,
      emailVerified: user?.emailVerified ?? null,
      isAnonymous: user?.isAnonymous ?? null,
      tenantId: user?.tenantId ?? null,
      providerInfo:
        user?.providerData?.map((p) => ({
          providerId: p.providerId,
          email: p.email,
        })) || [],
    },
  };
  console.error("Firestore Error: ", JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function ensureFirebaseInitialized(): {
  configured: boolean;
  app: FirebaseApp | null;
  db: Firestore | null;
  auth: Auth | null;
  storage: FirebaseStorage | null;
  config: PublicFirebaseWebConfig | null;
} {
  const cfg = activeConfigCache || loadSavedPublicFirebaseConfig();
  if (!cfg) {
    lastConnectionState = "demo_local";
    return {
      configured: false,
      app: null,
      db: null,
      auth: null,
      storage: null,
      config: null,
    };
  }

  activeConfigCache = cfg;

  if (!appInstance) {
    try {
      const existingApps = getApps();
      appInstance =
        existingApps.find((a) => a.options.projectId === cfg.projectId) ||
        initializeApp({
          apiKey: cfg.apiKey,
          authDomain: cfg.authDomain,
          projectId: cfg.projectId,
          storageBucket: cfg.storageBucket,
          messagingSenderId: cfg.messagingSenderId,
          appId: cfg.appId,
        });

      const databaseId =
        cfg.firestoreDatabaseId && cfg.firestoreDatabaseId !== "(default)"
          ? cfg.firestoreDatabaseId
          : undefined;

      dbInstance = initializeFirestore(
        appInstance,
        {
          experimentalAutoDetectLongPolling: true,
          localCache: persistentLocalCache({
            tabManager: persistentMultipleTabManager(),
          }),
        },
        databaseId
      );
      authInstance = getAuth(appInstance);
      storageInstance = getStorage(appInstance);
      lastInitError = null;
    } catch (err: unknown) {
      lastInitError = err instanceof Error ? err.message : "Firebase init error";
      lastConnectionState = "config_error";
      return {
        configured: false,
        app: null,
        db: null,
        auth: null,
        storage: null,
        config: cfg,
      };
    }
  }

  return {
    configured: true,
    app: appInstance,
    db: dbInstance,
    auth: authInstance,
    storage: storageInstance,
    config: cfg,
  };
}

export async function testFirestoreConnection(): Promise<FirebaseRuntimeStatus> {
  const { configured, db, auth, config } = ensureFirebaseInitialized();
  if (!configured || !db || !config) {
    return getFirebaseRuntimeStatus();
  }

  if (typeof navigator !== "undefined" && !navigator.onLine) {
    lastConnectionState = "offline";
    lastInitError =
      "الجهاز أوفلاين حالياً — يعمل التطبيق بالتخزين المحلي حتى يعود الاتصال.";
    return getFirebaseRuntimeStatus();
  }

  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      getDocFromServer(doc(db, "test", "connection")),
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new Error("the client is offline (timeout)")),
          5000
        );
      }),
    ]);
    lastConnectionState = "connected";
    lastInitError = null;
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    if (
      msg.includes("the client is offline") ||
      msg.includes("unavailable") ||
      msg.includes("Could not reach Cloud Firestore")
    ) {
      lastConnectionState = "offline";
      lastInitError =
        "الجهاز أوفلاين أو لم يتم الوصول لـ Firestore بعد — التخزين المحلي متاح.";
    } else if (msg.includes("Missing or insufficient permissions")) {
      // Rules are active and server is reachable!
      lastConnectionState = "connected";
      lastInitError = null;
    } else {
      lastConnectionState = "config_error";
      lastInitError = msg;
    }
  } finally {
    if (timer) clearTimeout(timer);
  }

  return {
    mode: "firebase",
    configured: true,
    projectId: config.projectId,
    firestoreDatabaseId: config.firestoreDatabaseId || "(default)",
    offlinePersistenceEnabled: true,
    connectionState: lastConnectionState,
    authUid: auth?.currentUser?.uid ?? null,
    authEmail: auth?.currentUser?.email ?? null,
    lastError: lastInitError,
  };
}

export function getFirebaseRuntimeStatus(): FirebaseRuntimeStatus {
  const cfg = activeConfigCache || loadSavedPublicFirebaseConfig();
  if (!cfg) {
    return {
      mode: "demo",
      configured: false,
      projectId: null,
      firestoreDatabaseId: "(default)",
      offlinePersistenceEnabled: true,
      connectionState: "demo_local",
      authUid: null,
      authEmail: null,
      lastError: null,
    };
  }

  return {
    mode: "firebase",
    configured: true,
    projectId: cfg.projectId,
    firestoreDatabaseId: cfg.firestoreDatabaseId || "(default)",
    offlinePersistenceEnabled: true,
    connectionState: lastConnectionState,
    authUid: authInstance?.currentUser?.uid ?? null,
    authEmail: authInstance?.currentUser?.email ?? null,
    lastError: lastInitError,
  };
}

export function subscribeToFirebaseAuth(
  cb: (user: FirebaseUser | null) => void
): () => void {
  const { configured, auth } = ensureFirebaseInitialized();
  if (!configured || !auth) {
    cb(null);
    return () => {};
  }
  return onAuthStateChanged(auth, cb);
}

export async function signInWithFirebaseGoogle(): Promise<FirebaseUser | null> {
  const { configured, auth } = ensureFirebaseInitialized();
  if (!configured || !auth) {
    throw new Error("Firebase غير مربوط بعد — أضف firebaseConfig من إعدادات الأدمن.");
  }
  const provider = new GoogleAuthProvider();
  const res = await signInWithPopup(auth, provider);
  return res.user;
}

export async function signInWithFirebaseEmail(
  email: string,
  password: string
): Promise<FirebaseUser | null> {
  const { configured, auth } = ensureFirebaseInitialized();
  if (!configured || !auth) {
    throw new Error("Firebase غير مربوط بعد — أضف firebaseConfig من إعدادات الأدمن.");
  }
  const res = await signInWithEmailAndPassword(auth, email, password);
  return res.user;
}

export async function signOutFirebase(): Promise<void> {
  if (!authInstance) return;
  await signOut(authInstance);
}

/**
 * Exact hierarchical Firestore Archive path matching:
 * archive / academicYear / y{year} / s{semester} / monthKey / subjectId / entryId
 */
export function buildFirestoreArchivePath(entry: ArchiveEntry): string {
  const safeAcademic = entry.academicYear.replace(/[^a-zA-Z0-9_-]/g, "-");
  const safeMonth = entry.monthKey.replace(/[^a-zA-Z0-9_-]/g, "-");
  const safeSubject = entry.subjectId.replace(/[^a-zA-Z0-9_-]/g, "-");
  const safeId = entry.id.replace(/[^a-zA-Z0-9_-]/g, "-");
  return `archive/${safeAcademic}/y${entry.year}/s${entry.semester}/${safeMonth}/${safeSubject}/${safeId}`;
}

export async function syncArchiveEntryToFirestore(
  entry: ArchiveEntry,
  authorUid: string
): Promise<{ syncedToCloud: boolean; path: string }> {
  const path = buildFirestoreArchivePath(entry);
  const { configured, db, auth } = ensureFirebaseInitialized();
  if (!configured || !db || !auth?.currentUser) {
    return { syncedToCloud: false, path };
  }

  try {
    await setDoc(doc(db, path), {
      id: entry.id,
      itemType: entry.itemType,
      academicYear: entry.academicYear,
      year: entry.year,
      semester: entry.semester,
      subjectId: entry.subjectId,
      authorUid,
      ...(entry.studentCode ? { studentUid: authorUid } : {}),
      unitOrReportName: entry.unitOrReportName.slice(0, 200),
      payloadSummaryAr: entry.payloadSummaryAr.slice(0, 1000),
      ...(entry.metrics?.lastTranscript
        ? { lastTranscript: entry.metrics.lastTranscript.slice(0, 1000) }
        : {}),
      lockedReadOnly: Boolean(entry.lockedReadOnly),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return { syncedToCloud: true, path };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function syncProgressToFirestore(
  record: LessonCompletionRecord,
  studentUid: string
): Promise<boolean> {
  const { configured, db, auth } = ensureFirebaseInitialized();
  if (!configured || !db || !auth?.currentUser) {
    return false;
  }
  const path = `studentProgress/${record.id}`;
  try {
    await setDoc(doc(db, "studentProgress", record.id), {
      id: record.id,
      studentUid,
      studentCode: record.studentCode,
      subjectId: record.subjectId,
      lessonId: record.lessonId,
      year: record.year,
      semester: record.semester,
      overallScore: record.overallScore,
      pronunciationScore: record.pronunciationScore,
      dialogueScore: record.dialogueScore,
      summaryScore: record.summaryScore,
      mastered: record.mastered,
      lastTranscript: (record.lastTranscript || "").slice(0, 1000),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function syncErrorBankItemToFirestore(
  item: ErrorBankItem,
  studentUid: string
): Promise<boolean> {
  const { configured, db, auth } = ensureFirebaseInitialized();
  if (!configured || !db || !auth?.currentUser) {
    return false;
  }
  const path = `errorBank/${item.id}`;
  try {
    await setDoc(doc(db, "errorBank", item.id), {
      id: item.id,
      studentUid,
      lessonId: item.lessonId,
      category: item.category,
      titleAr: item.titleAr.slice(0, 200),
      occurrences: item.occurrences,
      fixedCount: item.fixedCount,
      mastered: item.mastered,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function uploadCourseSourceToStorage(
  year: 1 | 2 | 3 | 4,
  semester: 1 | 2,
  subjectId: string,
  fileName: string,
  rawText: string
): Promise<{ storagePath: string; uploadedToCloud: boolean }> {
  const cleanName = fileName.replace(/[^a-zA-Z0-9._-]/g, "_");
  const path = `courses/y${year}/s${semester}/${subjectId}/${cleanName}`;
  const { configured, storage, auth } = ensureFirebaseInitialized();
  if (!configured || !storage || !auth?.currentUser) {
    return { storagePath: path, uploadedToCloud: false };
  }
  await uploadString(storageRef(storage, path), rawText, "raw", {
    contentType: "text/plain;charset=utf-8",
  });
  return { storagePath: path, uploadedToCloud: true };
}

export async function uploadReportExportToStorage(
  academicYear: string,
  uid: string,
  fileName: string,
  jsonPayload: string
): Promise<{ storagePath: string; uploadedToCloud: boolean }> {
  const cleanName = fileName.replace(/[^a-zA-Z0-9._-]/g, "_");
  const path = `exports/${academicYear}/${uid}/${cleanName}`;
  const { configured, storage, auth } = ensureFirebaseInitialized();
  if (!configured || !storage || !auth?.currentUser) {
    return { storagePath: path, uploadedToCloud: false };
  }
  await uploadString(storageRef(storage, path), jsonPayload, "raw", {
    contentType: "application/json;charset=utf-8",
  });
  return { storagePath: path, uploadedToCloud: true };
}
