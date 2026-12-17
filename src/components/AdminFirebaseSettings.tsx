import React, { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Cloud,
  Database,
  FolderTree,
  HardDrive,
  KeyRound,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Wifi,
  WifiOff,
} from "lucide-react";
import { EnglishLabState } from "../types/englishlab";
import {
  buildFirestoreArchivePath,
  clearPublicFirebaseConfig,
  FirebaseRuntimeStatus,
  loadSavedPublicFirebaseConfig,
  parseAndValidateFirebaseConfigJson,
  savePublicFirebaseConfig,
  signInWithFirebaseGoogle,
  signOutFirebase,
  testFirestoreConnection,
} from "../services/firebaseService";

interface AdminFirebaseSettingsProps {
  state: EnglishLabState;
  isOnline: boolean;
  serverHealth: { geminiConfigured: boolean; model: string } | null;
  firebaseStatus: FirebaseRuntimeStatus;
  onRefreshFirebaseStatus: (next: FirebaseRuntimeStatus) => void;
  onFlushSyncQueue: () => void;
  onNotify: (msg: string) => void;
}

export const AdminFirebaseSettings: React.FC<AdminFirebaseSettingsProps> = ({
  state,
  isOnline,
  serverHealth,
  firebaseStatus,
  onRefreshFirebaseStatus,
  onFlushSyncQueue,
  onNotify,
}) => {
  const existingCfg = loadSavedPublicFirebaseConfig();
  const [configText, setConfigText] = useState<string>(
    existingCfg ? JSON.stringify(existingCfg, null, 2) : ""
  );
  const [configError, setConfigError] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);

  const sampleArchivePath = state.archiveEntries[0]
    ? buildFirestoreArchivePath(state.archiveEntries[0])
    : "archive/2026-2027/y1/s1/10/sub-1/arch-1";

  const handleSaveConfig = async () => {
    setConfigError(null);
    const parsed = parseAndValidateFirebaseConfigJson(configText);
    if (parsed.errorAr || !parsed.config) {
      setConfigError(parsed.errorAr || "صيغة الإعداد غير صحيحة.");
      return;
    }
    savePublicFirebaseConfig(parsed.config);
    setTesting(true);
    try {
      const status = await testFirestoreConnection();
      onRefreshFirebaseStatus(status);
      onNotify(
        `تم ربط إعدادات مشروع Firebase (${parsed.config.projectId}) وتفعيل IndexedDB Offline Persistence.`
      );
    } finally {
      setTesting(false);
    }
  };

  const handleResetDemo = () => {
    clearPublicFirebaseConfig();
    setConfigText("");
    setConfigError(null);
    onRefreshFirebaseStatus({
      mode: "demo",
      configured: false,
      projectId: null,
      firestoreDatabaseId: "(default)",
      offlinePersistenceEnabled: true,
      connectionState: "demo_local",
      authUid: null,
      authEmail: null,
      lastError: null,
    });
    onNotify("تمت العودة للوضع التجريبي المحلي بدون توقف العرض.");
  };

  const handleTestNow = async () => {
    setTesting(true);
    try {
      const next = await testFirestoreConnection();
      onRefreshFirebaseStatus(next);
      onNotify(
        next.configured
          ? `حالة الاتصال بـ Firebase: ${
              next.connectionState === "connected" ? "متصل" : "أوفلاين محلي"
            }`
          : "التطبيق يعمل حالياً في الوضع التجريبي المحلي جاهز للعرض."
      );
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Runtime Mode Summary */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-[#0F294A] flex items-center gap-2">
              <Cloud className="w-5 h-5 text-emerald-700" />
              إعدادات تشغيل النظام والمزامنة والاحتفاظ بالبيانات (للأدمن فقط)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              إدارة الاتصال السحابي والمزامنة التلقائية والاحتفاظ بالنسخ محلياً على جهازك لتعمل أوفلاين دون انقطاع.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleTestNow}
              disabled={testing}
              className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-[#0F294A] hover:bg-slate-50 flex items-center gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${testing ? "animate-spin" : ""}`} />
              فحص الاتصال
            </button>
            <button
              type="button"
              onClick={onFlushSyncQueue}
              className="min-h-[40px] px-3.5 py-2 rounded-xl bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800 flex items-center gap-1.5"
            >
              <Database className="w-3.5 h-3.5" />
              مزامنة الآن ({state.syncQueue.length})
            </button>
          </div>
        </div>

        {/* 4 Status Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 space-y-1">
            <div className="text-[11px] text-slate-500">وضع التشغيل الحالي</div>
            <div className="text-xs font-bold text-[#0F294A] flex items-center gap-1.5">
              {firebaseStatus.configured ? (
                <>
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                  <span>مربوط بـ Firebase ({firebaseStatus.projectId})</span>
                </>
              ) : (
                <>
                  <HardDrive className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>وضع تجريبي محلي (يعمل دون توقف)</span>
                </>
              )}
            </div>
          </div>

          <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 space-y-1">
            <div className="text-[11px] text-slate-500">حالة الشبكة والمزامنة</div>
            <div className="text-xs font-bold flex items-center gap-1.5">
              {isOnline ? (
                <>
                  <Wifi className="w-4 h-4 text-emerald-700 shrink-0" />
                  <span className="text-emerald-800">
                    متصل · {state.syncQueue.length} بانتظار المزامنة
                  </span>
                </>
              ) : (
                <>
                  <WifiOff className="w-4 h-4 text-amber-700 shrink-0" />
                  <span className="text-amber-800">
                    أوفلاين · {state.syncQueue.length} محفوظ محلياً
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 space-y-1">
            <div className="text-[11px] text-slate-500">الاحتفاظ المحلي التلقائي</div>
            <div className="text-xs font-bold text-[#0F294A] flex items-center gap-1.5">
              <Database className="w-4 h-4 text-emerald-700 shrink-0" />
              <span>مفعّل (يعمل بدون انترنت)</span>
            </div>
          </div>

          <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 space-y-1">
            <div className="text-[11px] text-slate-500">حالة الحساب السحابي</div>
            <div className="text-xs font-bold text-[#0F294A] truncate">
              {firebaseStatus.authEmail
                ? `${firebaseStatus.authEmail}`
                : firebaseStatus.configured
                ? "بانتظار تسجيل الدخول للحساب"
                : "محاكاة دخول الأدمن/الدكتور/الطالب بالأكواد"}
            </div>
          </div>
        </div>

        {firebaseStatus.lastError && (
          <div className="p-3 rounded-xl border border-amber-200 bg-amber-50 text-xs text-amber-950 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <span>{firebaseStatus.lastError}</span>
          </div>
        )}
      </section>

      {/* Paste configuration + Step-by-Step Guide */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
          <h3 className="text-base font-bold text-[#0F294A] flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-emerald-700" />
            إعدادات الربط السحابي (ألصق بيانات الربط هنا عند جاهزيتها)
          </h3>
          <p className="text-xs text-slate-600 leading-relaxed">
            عند إعداد الخدمة السحابية، الصق بيانات الاتصال أدناه أو أرسلها لتثبيتها في المشروع قبل النشر.
          </p>

          <textarea
            value={configText}
            onChange={(e) => setConfigText(e.target.value)}
            rows={7}
            dir="ltr"
            placeholder={`{\n  "apiKey": "...",\n  "authDomain": "...",\n  "projectId": "...",\n  "storageBucket": "...",\n  "messagingSenderId": "...",\n  "appId": "..."\n}`}
            className="w-full p-3 rounded-xl border border-slate-300 bg-slate-50 font-mono-num text-xs text-slate-800 focus:outline-none focus:border-[#0F294A]"
          />

          {configError && (
            <div className="p-3 rounded-xl border border-rose-200 bg-rose-50 text-xs text-rose-800 font-semibold">
              {configError}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleSaveConfig}
              disabled={!configText.trim() || testing}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-[#0F294A] text-white text-xs font-semibold hover:bg-blue-950 disabled:opacity-40"
            >
              حفظ واختبار الاتصال
            </button>

            {firebaseStatus.configured && (
              <>
                <button
                  type="button"
                  onClick={handleResetDemo}
                  className="min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-1"
                >
                  <Trash2 className="w-3.5 h-3.5" /> الوضع التجريبي المحلي
                </button>
                {firebaseStatus.authUid ? (
                  <button
                    type="button"
                    onClick={() =>
                      void signOutFirebase().then(() => handleTestNow())
                    }
                    className="min-h-[42px] px-3.5 py-2 rounded-xl border border-rose-200 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                  >
                    تسجيل خروج الحساب
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      void signInWithFirebaseGoogle()
                        .then(() => handleTestNow())
                        .catch((err: unknown) =>
                          setConfigError(
                            err instanceof Error ? err.message : "فشل تسجيل الدخول"
                          )
                        )
                    }
                    className="min-h-[42px] px-3.5 py-2 rounded-xl bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800"
                  >
                    دخول عبر حساب Google
                  </button>
                )}
              </>
            )}
          </div>
        </section>

        {/* Connection Steps + Security Alert + Archive Path */}
        <div className="space-y-5">
          <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
            <h3 className="text-base font-bold text-[#0F294A] flex items-center gap-2">
              <FolderTree className="w-5 h-5 text-emerald-700" />
              خطوات النشر والإعداد السحابي
            </h3>
            <ol className="text-xs text-slate-700 space-y-2 list-decimal pr-4 leading-relaxed">
              <li>
                أنشئ مشروعاً سحابياً وأضف تطبيق ويب للحصول على إعدادات الاتصال.
              </li>
              <li>
                فعّل قاعدة البيانات السحابية وحسابات الدخول ومساحة تخزين الملفات والتقارير.
              </li>
              <li>
                مسارات الأرشيف تُحفظ تلقائياً بشكل مجلدات شهرية:{" "}
                <span className="font-en font-semibold text-[#0F294A] break-all">
                  {sampleArchivePath}
                </span>
              </li>
              <li>
                قواعد الأمان جاهزة ومطبقة: الطالب بياناته وسنته فقط ولا يرى درجات غيره، الدكتور مادته وسنته فقط، والأدمن الكل.
              </li>
              <li>
                نفّذ البناء والنشر عبر سطر الأوامر المعتمد للنشر.
              </li>
            </ol>
          </section>

          <section className="rounded-2xl border border-amber-200 bg-amber-50/70 p-5 space-y-2.5">
            <h3 className="text-sm font-bold text-amber-950 flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-amber-700" />
              أمان مساعد الدرس وحدّ الاستخدام اليومي (للأدمن فقط)
            </h3>
            <p className="text-xs text-amber-950 leading-relaxed">
              <strong>معلومة أمان:</strong> المساعد الذكي محمي تماماً ومخفي عن الواجهة لضمان الخصوصية وسلاسة الأداء.
            </p>
            <div className="p-3 rounded-xl bg-white border border-amber-200 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-slate-700">
                حالة الخدمة:{" "}
                <strong className={serverHealth?.geminiConfigured ? "text-emerald-700" : "text-amber-700"}>
                  {serverHealth?.geminiConfigured
                    ? "المساعد جاهز وآمن تماماً"
                    : "وضع الحفظ المحلي (بدون تعريض مفتاح)"}
                </strong>
              </span>
              <span className="font-mono-num font-bold text-[#0F294A]">
                حد الاستخدام اليومي: {state.geminiQuota.usedToday}/{state.geminiQuota.dailyLimit}
              </span>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
