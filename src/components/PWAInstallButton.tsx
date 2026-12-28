import React, { useState } from "react";
import { CheckCircle2, X } from "lucide-react";
import { usePWAInstall } from "../hooks/usePWAInstall";

interface PWAInstallButtonProps {
  variant?: "header" | "card" | "login";
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = "header",
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    if (variant === "header") return null;
    if (variant === "login") {
      return (
        <div className="w-full min-h-[44px] px-3 py-2 rounded-2xl border border-emerald-300/30 bg-emerald-400/15 text-emerald-100 text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap">
          <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" />
          <span>التطبيق مثبّت على جهازك</span>
        </div>
      );
    }
    return (
      <div className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-800 text-xs font-bold">
        <CheckCircle2 className="w-4 h-4 shrink-0" />
        <span>التطبيق مثبّت على شاشة جوالك</span>
      </div>
    );
  }

  const handleClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (!accepted) setShowGuide(true);
    } else {
      setShowGuide(true);
    }
  };

  const buttonClass =
    variant === "login"
      ? "w-full min-h-[44px] px-4 py-2 rounded-2xl border border-emerald-300/30 bg-emerald-400/15 text-emerald-100 text-xs font-bold hover:bg-emerald-400/25 flex items-center justify-center gap-2 transition-colors whitespace-nowrap el-card-hover"
      : variant === "card"
      ? "w-full sm:w-auto min-h-[42px] px-5 py-2 rounded-xl border border-emerald-300 bg-emerald-50 text-emerald-900 text-xs font-bold hover:bg-emerald-100 flex items-center justify-center gap-2 transition-colors"
      : "min-h-[34px] px-2 sm:px-3 py-1 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-900 text-[11px] sm:text-xs font-semibold hover:bg-emerald-100 whitespace-nowrap shrink-0 flex items-center gap-1";

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        className={buttonClass}
        title="تثبيت التطبيق على الشاشة الرئيسية"
      >
        <img
          src="/department-header-icon.png"
          alt="أيقونة التطبيق"
          className="w-4 h-4 sm:w-5 sm:h-5 rounded-md border border-emerald-200 bg-white object-contain shrink-0"
        />
        {variant === "header" ? (
          <>
            <span className="sm:hidden">تثبيت</span>
            <span className="hidden sm:inline">ثبّت التطبيق</span>
          </>
        ) : (
          <span>ثبّت التطبيق</span>
        )}
      </button>

      {showGuide && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-sm rounded-2xl border border-slate-200 p-5 space-y-3 text-right">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-bold text-[#0F294A] flex items-center gap-2">
                <img
                  src="/department-header-icon.png"
                  alt="أيقونة التطبيق"
                  className="w-7 h-7 rounded-lg border border-slate-200 bg-white p-0.5 object-contain shrink-0"
                />
                تثبيت التطبيق على الشاشة الرئيسية
              </h3>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100"
                aria-label="إغلاق"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {isIOS ? (
              <ol className="text-xs text-slate-700 space-y-2 leading-relaxed list-decimal pr-4">
                <li>اضغط على زر المشاركة في أسفل شاشة الجوال.</li>
                <li>مرّر للأسفل واختر <strong>إضافة إلى الشاشة الرئيسية</strong>.</li>
                <li>اضغط <strong>إضافة</strong> ليظهر التطبيق مع تطبيقات جوالك ويعمل دون إنترنت.</li>
              </ol>
            ) : (
              <ol className="text-xs text-slate-700 space-y-2 leading-relaxed list-decimal pr-4">
                <li>اضغط على قائمة المتصفح (الثلاث نقاط في أعلى أو أسفل الشاشة).</li>
                <li>اختر <strong>تثبيت التطبيق</strong> أو <strong>إضافة إلى الشاشة الرئيسية</strong>.</li>
                <li>بعد التثبيت يمكنك فتح دروسك المحفوظة والمذاكرة دون إنترنت في أي وقت.</li>
              </ol>
            )}
            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full py-2.5 rounded-xl bg-[#0F294A] text-white text-xs font-semibold hover:bg-blue-950"
            >
              فهمت
            </button>
          </div>
        </div>
      )}
    </>
  );
};
