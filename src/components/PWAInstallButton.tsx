import React, { useState } from "react";
import { createPortal } from "react-dom";
import { CheckCircle2, Download, ExternalLink, Loader2, Share, X } from "lucide-react";
import { usePWAInstall } from "../hooks/usePWAInstall";

interface PWAInstallButtonProps {
  variant?: "header" | "card" | "login";
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = "header",
}) => {
  const {
    isInstallable,
    isInstalled,
    isIOS,
    isInAppBrowser,
    isInstalling,
    showInstalledModal,
    install,
    dismissInstalledModal,
  } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  const handleClick = async () => {
    if (isInstalling) return;
    if (isInstallable) {
      const result = await install();
      // Only show fallback instructions if the browser cannot prompt directly
      if (result === "unavailable") {
        setShowGuide(true);
      }
      return;
    }
    setShowGuide(true);
  };

  const buttonClass =
    variant === "login"
      ? "w-full min-h-[44px] px-4 py-2 rounded-2xl border border-emerald-200 bg-emerald-50/90 text-emerald-900 text-xs font-bold hover:bg-emerald-100 flex items-center justify-center gap-2 transition-colors whitespace-nowrap el-card-hover disabled:opacity-70"
      : variant === "card"
      ? "w-full sm:w-auto min-h-[42px] px-5 py-2 rounded-xl border border-emerald-300 bg-emerald-50 text-emerald-900 text-xs font-bold hover:bg-emerald-100 flex items-center justify-center gap-2 transition-colors disabled:opacity-70"
      : "min-h-[34px] px-2 sm:px-3 py-1 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-900 text-[11px] sm:text-xs font-semibold hover:bg-emerald-100 whitespace-nowrap shrink-0 flex items-center gap-1 disabled:opacity-70";

  const installedModal =
    showInstalledModal && typeof document !== "undefined"
      ? createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="pwa-installed-title"
            className="fixed inset-0 z-[100] bg-slate-950/65 backdrop-blur-sm flex items-center justify-center p-4 el-modal-backdrop"
          >
            <div className="bg-white w-full max-w-sm rounded-3xl border border-emerald-200 p-6 space-y-4 text-center shadow-2xl el-modal-sheet">
              <div className="relative w-20 h-20 mx-auto">
                <div className="w-20 h-20 rounded-2xl border border-slate-200 bg-white p-2 shadow-sm flex items-center justify-center">
                  <img
                    src="/department-header-icon.png"
                    alt="EnglishLab"
                    className="w-full h-full object-contain rounded-xl"
                  />
                </div>
                <span className="absolute -bottom-1.5 -left-1.5 w-8 h-8 rounded-full bg-emerald-600 text-white border-2 border-white flex items-center justify-center shadow-md">
                  <CheckCircle2 className="w-5 h-5" />
                </span>
              </div>

              <div className="space-y-1.5">
                <h3
                  id="pwa-installed-title"
                  className="text-lg font-extrabold text-[#0F294A]"
                >
                  تم التثبيت بنجاح
                </h3>
                <p className="text-sm text-slate-700 leading-relaxed font-medium">
                  تم التثبيت كأيقونة في سطح شاشتك الرئيسية بنجاح. يمكنك الآن فتح التطبيق مباشرة من الأيقونة على جوالك والمذاكرة دون إنترنت.
                </p>
              </div>

              <button
                type="button"
                onClick={dismissInstalledModal}
                className="w-full min-h-[46px] rounded-2xl bg-[#0F294A] text-white text-sm font-bold hover:bg-[#13355f] active:scale-[0.99] transition-all shadow-md"
              >
                حسناً، فهمت
              </button>
            </div>
          </div>,
          document.body
        )
      : null;

  const fallbackGuideModal =
    showGuide && typeof document !== "undefined"
      ? createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="pwa-guide-title"
            className="fixed inset-0 z-[100] bg-slate-950/65 backdrop-blur-sm flex items-center justify-center p-4 el-modal-backdrop"
          >
            <div className="bg-white w-full max-w-sm rounded-3xl border border-slate-200 p-5 space-y-4 text-right shadow-2xl el-modal-sheet">
              <div className="flex items-center justify-between gap-2">
                <h3
                  id="pwa-guide-title"
                  className="text-base font-extrabold text-[#0F294A] flex items-center gap-2 min-w-0"
                >
                  <img
                    src="/department-header-icon.png"
                    alt="أيقونة التطبيق"
                    className="w-7 h-7 rounded-lg border border-slate-200 bg-white p-0.5 object-contain shrink-0"
                  />
                  <span className="truncate">تثبيت التطبيق على شاشتك</span>
                </h3>
                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  className="p-1.5 rounded-xl hover:bg-slate-100 text-slate-500 shrink-0"
                  aria-label="إغلاق"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {isInAppBrowser ? (
                <div className="space-y-2.5 text-xs text-slate-700 leading-relaxed">
                  <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 font-semibold flex items-start gap-2">
                    <ExternalLink className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>
                      أنت تفتح الرابط من داخل تطبيق مراسلة لا يدعم التثبيت المباشر.
                    </span>
                  </div>
                  <p>
                    اضغط على القائمة في الأعلى واختر <strong>الفتح في Chrome</strong> أو <strong>Samsung Internet</strong>، ثم اضغط <strong>تثبيت التطبيق</strong> ليُضاف مباشرة كأيقونة على سطح شاشتك.
                  </p>
                </div>
              ) : isIOS ? (
                <div className="space-y-2.5 text-xs text-slate-700 leading-relaxed">
                  <p className="text-slate-600">
                    في أجهزة آيفون وأيباد يتيح النظام إضافة الأيقونة بخطوتين بسيطتين فقط:
                  </p>
                  <ol className="space-y-2 list-decimal pr-4">
                    <li className="leading-relaxed">
                      اضغط على زر <strong>المشاركة</strong>{" "}
                      <Share className="w-3.5 h-3.5 inline-block mx-0.5 text-[#0F294A]" />{" "}
                      في شريط Safari.
                    </li>
                    <li className="leading-relaxed">
                      اختر <strong>إضافة إلى الشاشة الرئيسية</strong> ثم اضغط{" "}
                      <strong>إضافة</strong> لتظهر أيقونة التطبيق مباشرة على شاشتك.
                    </li>
                  </ol>
                </div>
              ) : (
                <div className="space-y-2.5 text-xs text-slate-700 leading-relaxed">
                  <p className="text-slate-600">
                    لم يعرض متصفحك نافذة التثبيت التلقائي بعد (أو التطبيق مثبّت مسبقاً على جهازك).
                  </p>
                  <ol className="space-y-2 list-decimal pr-4">
                    <li>
                      إذا لم تجد الأيقونة على شاشتك، اضغط قائمة المتصفح (الثلاث نقاط).
                    </li>
                    <li>
                      اختر <strong>تثبيت التطبيق</strong> أو{" "}
                      <strong>إضافة إلى الشاشة الرئيسية</strong>.
                    </li>
                  </ol>
                </div>
              )}

              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="w-full min-h-[44px] rounded-2xl bg-[#0F294A] text-white text-xs font-bold hover:bg-[#13355f] transition-colors"
              >
                حسناً
              </button>
            </div>
          </div>,
          document.body
        )
      : null;

  if (isInstalled) {
    if (variant === "header") {
      return installedModal;
    }
    if (variant === "login") {
      return (
        <>
          <div className="w-full min-h-[44px] px-3 py-2 rounded-2xl border border-emerald-200 bg-emerald-50/90 text-emerald-900 text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>مثبّت على جهازك</span>
          </div>
          {installedModal}
        </>
      );
    }
    return (
      <>
        <div className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-800 text-xs font-bold">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>التطبيق مثبّت على شاشة جوالك</span>
        </div>
        {installedModal}
      </>
    );
  }

  return (
    <>
      <button
        type="button"
        disabled={isInstalling}
        onClick={() => void handleClick()}
        className={buttonClass}
        title="تثبيت التطبيق مباشرة كأيقونة على شاشتك"
      >
        {isInstalling ? (
          <Loader2 className="w-4 h-4 text-emerald-700 animate-spin shrink-0" />
        ) : (
          <Download className="w-4 h-4 text-emerald-700 shrink-0" />
        )}
        {variant === "header" ? (
          <>
            <span className="sm:hidden">تثبيت</span>
            <span className="hidden sm:inline">تثبيت التطبيق</span>
          </>
        ) : (
          <span>{isInstalling ? "جارٍ التثبيت..." : "تثبيت التطبيق"}</span>
        )}
      </button>

      {installedModal}
      {fallbackGuideModal}
    </>
  );
};
