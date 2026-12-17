import React, { useState } from "react";
import { Download, Smartphone, X } from "lucide-react";
import { usePWAInstall } from "../hooks/usePWAInstall";

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className="min-h-[36px] px-3 py-1.5 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-900 text-xs font-semibold hover:bg-emerald-100 whitespace-nowrap shrink-0 flex items-center gap-1.5"
      >
        <Download className="w-3.5 h-3.5" />
        <span>تثبيت التطبيق</span>
      </button>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setShowGuide(true)}
        className="min-h-[36px] px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-[#0F294A] text-xs font-semibold hover:bg-slate-50 whitespace-nowrap shrink-0 flex items-center gap-1.5"
        title="إضافة لشاشة الجوال"
      >
        <Smartphone className="w-3.5 h-3.5 text-emerald-700" />
        <span className="hidden sm:inline">أضف للشاشة</span>
      </button>

      {showGuide && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-sm rounded-2xl border border-slate-200 p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#0F294A] flex items-center gap-2">
                <Smartphone className="w-4 h-4 text-emerald-700" />
                تثبيت EnglishLab على الجوال (PWA)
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
                <li>افتح التطبيق في متصفح Safari على iPhone أو iPad.</li>
                <li>اضغط زر المشاركة <strong>Share</strong> أسفل الشاشة.</li>
                <li>اختر <strong>إضافة إلى الشاشة الرئيسية (Add to Home Screen)</strong>.</li>
              </ol>
            ) : (
              <ol className="text-xs text-slate-700 space-y-2 leading-relaxed list-decimal pr-4">
                <li>من قائمة المتصفح (Chrome / Edge) أعلى أو أسفل الشاشة اختر <strong>تثبيت التطبيق</strong> أو <strong>الإضافة إلى الشاشة الرئيسية</strong>.</li>
                <li>يعمل التطبيق بعد التثبيت أوفلاين بالكامل على جهازك مع حفظ الدروس والمفردات.</li>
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
