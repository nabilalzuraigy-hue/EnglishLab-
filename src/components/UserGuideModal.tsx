import React, { useEffect, useState } from "react";
import {
  Archive,
  BarChart3,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  Compass,
  FileText,
  GraduationCap,
  Headphones,
  HelpCircle,
  Layers,
  MessageSquare,
  Mic,
  Pause,
  Play,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Sparkles,
  UserCheck,
  Users,
  Volume2,
  WifiOff,
  X,
} from "lucide-react";

export type GuideSectionId = "student" | "doctor" | "head" | "offline";

interface UserGuideModalProps {
  initialSection?: GuideSectionId;
  onClose: () => void;
}

const LESSON_JOURNEY_STEPS = [
  {
    num: 1,
    titleAr: "الاستماع بدون نص",
    badgeAr: "الاستماع",
    detailAr:
      "تبدأ كل وحدة بزر تشغيل الاستماع في أعلى الشاشة مع خيار (بطيء) ومؤقت زمني لتعويد الأذن على الفهم قبل رؤية النص.",
    icon: Headphones,
    tone: "bg-sky-50 border-sky-200 text-sky-900",
  },
  {
    num: 2,
    titleAr: "الاستماع مع النص",
    badgeAr: "الربط",
    detailAr:
      "يظهر النص الإنجليزي مع المتابعة الصوتية والترجمة المساندة لربط الصوت بشكل الكلمة والجملة.",
    icon: Volume2,
    tone: "bg-indigo-50 border-indigo-200 text-indigo-900",
  },
  {
    num: 3,
    titleAr: "القراءة والمفردات السياقية",
    badgeAr: "المفردات",
    detailAr:
      "استكشف الكلمات الجديدة داخل سياقها، واضغط على أي كلمة لنطقها وحفظها في مراجعتك الشخصية.",
    icon: BookOpen,
    tone: "bg-emerald-50 border-emerald-200 text-emerald-900",
  },
  {
    num: 4,
    titleAr: "التمارين التفاعلية",
    badgeAr: "الفهم",
    detailAr:
      "أسئلة متنوعة تقيس الفهم والقواعد، وأي خطأ ينتقل تلقائياً إلى بنك الأخطاء للمراجعة المتباعدة.",
    icon: CheckCircle2,
    tone: "bg-amber-50 border-amber-200 text-amber-900",
  },
  {
    num: 5,
    titleAr: "التظليل الصوتي والنطق",
    badgeAr: "النطق",
    detailAr:
      "ردّد الجمل صوتياً لتقييم النطق، وإذا تعذّر استخدام الميكروفون يتوفر تدريب كتابي يُحسب خارج درجة النطق.",
    icon: Mic,
    tone: "bg-rose-50 border-rose-200 text-rose-900",
  },
  {
    num: 6,
    titleAr: "الكتابة الموجهة",
    badgeAr: "الكتابة",
    detailAr:
      "تدرّب على بناء الجملة والفقرة خطوة بخطوة باستخدام كلمات وبدايات مساعدة.",
    icon: FileText,
    tone: "bg-teal-50 border-teal-200 text-teal-900",
  },
  {
    num: 7,
    titleAr: "الحوار التفاعلي",
    badgeAr: "المحادثة",
    detailAr:
      "انتقل تدريجياً من الاختيار إلى الإكمال ثم وضع (إنشاء رد حر) الذي يختبر قدراتك دون عبارات مساعدة.",
    icon: MessageSquare,
    tone: "bg-violet-50 border-violet-200 text-violet-900",
  },
  {
    num: 8,
    titleAr: "عبّر بطريقتك",
    badgeAr: "نقل المعنى",
    detailAr:
      "تظهر لك ٣ نقاط رئيسية من الدرس لتشرح الفكرة بأسلوبك الخاص دون نسخ حرفي للنص.",
    icon: Sparkles,
    tone: "bg-cyan-50 border-cyan-200 text-cyan-900",
  },
  {
    num: 9,
    titleAr: "النتيجة والتكرار المتباعد",
    badgeAr: "الإتقان",
    detailAr:
      "استعرض ملخص درجاتك وأضف المفردات الصعبة إلى جدول المراجعة الذكية لترسيخها.",
    icon: Compass,
    tone: "bg-emerald-50 border-emerald-200 text-emerald-900",
  },
];

const GUIDE_TABS: Array<{
  id: GuideSectionId;
  labelAr: string;
  icon: typeof GraduationCap;
}> = [
  { id: "student", labelAr: "الطالب", icon: GraduationCap },
  { id: "doctor", labelAr: "الدكتور", icon: BookOpen },
  { id: "head", labelAr: "رئيس القسم", icon: ShieldCheck },
  { id: "offline", labelAr: "التثبيت والأوفلاين", icon: Smartphone },
];

export const UserGuideModal: React.FC<UserGuideModalProps> = ({
  initialSection = "student",
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<GuideSectionId>(initialSection);
  const [journeyStepIdx, setJourneyStepIdx] = useState(0);
  const [autoPlayJourney, setAutoPlayJourney] = useState(true);
  const [openFaqId, setOpenFaqId] = useState<string | null>("faq-1");

  useEffect(() => {
    if (activeTab !== "student" || !autoPlayJourney) return;
    const timer = window.setInterval(() => {
      setJourneyStepIdx((prev) => (prev + 1) % LESSON_JOURNEY_STEPS.length);
    }, 3400);
    return () => window.clearInterval(timer);
  }, [activeTab, autoPlayJourney]);

  const currentStep = LESSON_JOURNEY_STEPS[journeyStepIdx];
  const StepIcon = currentStep.icon;
  const journeyProgressPct = Math.round(
    ((journeyStepIdx + 1) / LESSON_JOURNEY_STEPS.length) * 100
  );

  const toggleFaq = (id: string) => {
    setOpenFaqId((prev) => (prev === id ? null : id));
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4 el-modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="دليل المستخدم"
        className="bg-white w-full max-w-2xl max-h-[92vh] rounded-3xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden el-modal-sheet"
      >
        {/* Header */}
        <div className="bg-gradient-to-l from-[#0F294A] via-[#153966] to-[#0F294A] text-white px-4 py-4 sm:px-6 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-white/10 border border-white/20 p-1.5 flex items-center justify-center shrink-0 el-float-slow">
              <img
                src="/department-header-icon.png"
                alt="شعار قسم اللغة الإنجليزية"
                className="w-full h-full rounded-xl bg-white object-contain"
              />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-extrabold leading-tight flex items-center gap-1.5">
                <span>دليل استخدام</span>
                <span className="font-en text-emerald-300">EnglishLab</span>
              </h2>
              <p className="text-[11px] sm:text-xs text-slate-200 mt-0.5 leading-snug">
                شرح مبسط وتفاعلي للطالب والدكتور ورئيس القسم
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق دليل المستخدم"
            className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Role Selector Tabs */}
        <div className="px-3 sm:px-6 pt-3 pb-2.5 bg-slate-50 border-b border-slate-200 shrink-0">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 sm:gap-2">
            {GUIDE_TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`min-h-[40px] px-2.5 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                    isActive
                      ? "bg-[#0F294A] text-white shadow-sm scale-[1.01]"
                      : "bg-white text-slate-700 border border-slate-200 hover:border-[#0F294A]/40 hover:bg-slate-100"
                  }`}
                >
                  <Icon
                    className={`w-3.5 h-3.5 shrink-0 ${
                      isActive ? "text-emerald-300" : "text-emerald-700"
                    }`}
                  />
                  <span className="truncate">{tab.labelAr}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-3.5 sm:px-6 py-4 space-y-4">
          {activeTab === "student" && (
            <div key="tab-student" className="space-y-4 el-tab-enter">
              {/* Interactive Animated 9-Step Journey */}
              <div className="rounded-2xl border border-emerald-200 bg-gradient-to-b from-emerald-50/70 to-white p-3.5 sm:p-4 space-y-3 el-stagger-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-600 el-guide-pulse shrink-0" />
                    <h3 className="text-xs sm:text-sm font-extrabold text-[#0F294A]">
                      رحلة الدرس التفاعلي (٩ خطوات متسلسلة)
                    </h3>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setAutoPlayJourney((v) => !v)}
                      className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-[11px] font-bold text-slate-700 hover:bg-slate-50 flex items-center gap-1"
                    >
                      {autoPlayJourney ? (
                        <>
                          <Pause className="w-3 h-3 text-amber-600" />
                          <span>إيقاف العرض</span>
                        </>
                      ) : (
                        <>
                          <Play className="w-3 h-3 text-emerald-700" />
                          <span>تشغيل العرض</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAutoPlayJourney(false);
                        setJourneyStepIdx((prev) => (prev + 1) % LESSON_JOURNEY_STEPS.length);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-[#0F294A] text-white text-[11px] font-bold hover:bg-blue-950"
                    >
                      التالي
                    </button>
                  </div>
                </div>

                {/* Animated Step Progress Bar */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] font-bold text-slate-600">
                    <span>
                      الخطوة {currentStep.num} من {LESSON_JOURNEY_STEPS.length}:{" "}
                      <strong className="text-[#0F294A]">{currentStep.titleAr}</strong>
                    </span>
                    <span className="font-mono-num text-emerald-700">{journeyProgressPct}%</span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-slate-200 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-l from-emerald-500 to-[#0F294A] transition-all duration-500 ease-out"
                      style={{ width: `${journeyProgressPct}%` }}
                    />
                  </div>
                </div>

                {/* Step Selector Dots */}
                <div className="grid grid-cols-5 sm:grid-cols-9 gap-1.5 sm:gap-1">
                  {LESSON_JOURNEY_STEPS.map((st, idx) => {
                    const selected = idx === journeyStepIdx;
                    const passed = idx < journeyStepIdx;
                    return (
                      <button
                        key={st.num}
                        type="button"
                        onClick={() => {
                          setAutoPlayJourney(false);
                          setJourneyStepIdx(idx);
                        }}
                        aria-label={`الخطوة ${st.num}: ${st.titleAr}`}
                        className={`h-7 rounded-lg text-[11px] font-mono-num font-bold transition-all ${
                          selected
                            ? "bg-[#0F294A] text-white shadow-xs scale-105"
                            : passed
                            ? "bg-emerald-100 text-emerald-800 border border-emerald-300"
                            : "bg-white text-slate-500 border border-slate-200 hover:bg-slate-50"
                        }`}
                      >
                        {st.num}
                      </button>
                    );
                  })}
                </div>

                {/* Animated Active Step Card */}
                <div
                  key={`step-preview-${currentStep.num}`}
                  className={`rounded-xl border p-3 flex items-start gap-3 el-tab-enter ${currentStep.tone}`}
                >
                  <div className="w-9 h-9 rounded-xl bg-white/80 border border-black/5 flex items-center justify-center shrink-0">
                    <StepIcon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-extrabold">{currentStep.titleAr}</span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-white/80 border border-black/5">
                        {currentStep.badgeAr}
                      </span>
                    </div>
                    <p className="text-xs leading-relaxed opacity-90">{currentStep.detailAr}</p>
                  </div>
                </div>
              </div>

              {/* Student Tabs Overview */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-2xl border border-slate-200 bg-white p-3.5 space-y-1.5 el-card-hover el-stagger-2">
                  <div className="flex items-center gap-2 text-xs font-extrabold text-[#0F294A]">
                    <UserCheck className="w-4 h-4 text-emerald-700 shrink-0" />
                    <span>١. الدخول وفحص الصوت</span>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    سجّل دخولك بالكود الجامعي المستلم من رئيس القسم. من «اليوم» يمكنك ضبط مستواك عبر اختبار تحديد المستوى السريع، وفحص الصوت الإنجليزي الموحّد على جهازك مع خيار سرعة (بطيء).
                  </p>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-3.5 space-y-1.5 el-card-hover el-stagger-3">
                  <div className="flex items-center gap-2 text-xs font-extrabold text-[#0F294A]">
                    <BookOpen className="w-4 h-4 text-emerald-700 shrink-0" />
                    <span>٢. المواد والأرشيف الشهري</span>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    في تبويب «المواد» تصفح مواد سنتك وفصلك الدراسي، وافتح الوحدات المنشورة من دكتور المادة. ستجد ملفات الأرشيف الشهري مرتبة داخل كل وحدة، كما يمكنك حفظ الوحدة للعمل دون إنترنت.
                  </p>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-3.5 space-y-1.5 el-card-hover el-stagger-4">
                  <div className="flex items-center gap-2 text-xs font-extrabold text-[#0F294A]">
                    <Headphones className="w-4 h-4 text-emerald-700 shrink-0" />
                    <span>٣. القصص ومصدرها</span>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    تنقسم القصص إلى قسمين واضحين: «قصص دكتوري» التي رفعها أستاذ المادة، و«مكتبة EnglishLab» المسندة لك، مع ظهور اسم المصدر أسفل عنوان كل قصة قبل فتحها.
                  </p>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-3.5 space-y-1.5 el-card-hover el-stagger-5">
                  <div className="flex items-center gap-2 text-xs font-extrabold text-[#0F294A]">
                    <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>٤. المراجعة والتقدم</span>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    في «المراجعة» تتجمع أخطاؤك ومفرداتك تلقائياً بنظام التكرار المتباعد لتراجعها قبل نسيانها، وفي «تقدمي» تتابع رصيدك ومهاراتك السبع وهدفك الأسبوعي.
                  </p>
                </div>
              </div>
            </div>
          )}

          {activeTab === "doctor" && (
            <div key="tab-doctor" className="space-y-3 el-tab-enter">
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-700 leading-relaxed el-stagger-1">
                تظهر لك في <strong className="text-[#0F294A]">«مادتي»</strong> المواد المسندة إليك للتدريس فقط، ومنها تدير وحداتك وقصصك وتتابع طلابك مباشرة دون الحاجة لمراجعة أو انتظار اعتماد.
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-2xl border border-slate-200 bg-white p-3.5 space-y-1.5 el-card-hover el-stagger-2">
                  <div className="flex items-center gap-2 text-xs font-extrabold text-[#0F294A]">
                    <Layers className="w-4 h-4 text-emerald-700 shrink-0" />
                    <span>رفع مادتي وإنشاء الوحدات</span>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    اضغط «رفع مادتي» داخل تبويب مادتي لتحويل نص الدرس أو الملخص إلى وحدة تفاعلية من ٩ خطوات، واختر إما <strong>حفظ مسودة</strong> (تبقى خاصة بك) أو <strong>نشر للطلاب</strong> فوراً.
                  </p>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-3.5 space-y-1.5 el-card-hover el-stagger-3">
                  <div className="flex items-center gap-2 text-xs font-extrabold text-[#0F294A]">
                    <RotateCcw className="w-4 h-4 text-emerald-700 shrink-0" />
                    <span>الرصيد اليومي للإنشاء</span>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    يظهر في أعلى مادتي مؤشر: <strong>وحدات وقصص يمكنك إنشاؤها اليوم (٥ يومياً)</strong>. كل وحدة أو قصة جديدة تنقص من رصيد اليوم، ويتجدد الرصيد تلقائياً في اليوم التالي.
                  </p>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-3.5 space-y-1.5 el-card-hover el-stagger-4">
                  <div className="flex items-center gap-2 text-xs font-extrabold text-[#0F294A]">
                    <Headphones className="w-4 h-4 text-emerald-700 shrink-0" />
                    <span>أ- قصصي / ب- مكتبة EnglishLab</span>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    من «+ إنشاء قصة» أنشئ قصصك الخاصة وتحكم في نشرها أو تعديلها أو حذفها ضمن قسم <strong>أ- قصصي</strong>، بينما يتيح قسم <strong>ب- مكتبة EnglishLab</strong> معاينة القصص الجاهزة وإسنادها لطلابك.
                  </p>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-3.5 space-y-1.5 el-card-hover el-stagger-5">
                  <div className="flex items-center gap-2 text-xs font-extrabold text-[#0F294A]">
                    <BarChart3 className="w-4 h-4 text-emerald-700 shrink-0" />
                    <span>متابعة طلابي والتنبيهات</span>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    ابحث عن أي طالب بالاسم، وراقب تنبيهات <strong>المتعثر</strong> و<strong>المنقطع عن النشاط</strong>، واضغط على صف الطالب لفتح تفاصيله ومؤشراته في المهارات السبع.
                  </p>
                </div>
              </div>

              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3.5 flex items-start gap-2.5 text-xs text-emerald-950 el-stagger-6">
                <Archive className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                <p className="leading-relaxed">
                  <strong>الأرشيف الشهري:</strong> يُحفظ أرشيف كل وحدة وملفاتها الشهرية داخل بطاقة الوحدة نفسها ليسهل الرجوع إليها دون تكرار أسفل كل مادة.
                </p>
              </div>
            </div>
          )}

          {activeTab === "head" && (
            <div key="tab-head" className="space-y-3 el-tab-enter">
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-700 leading-relaxed el-stagger-1">
                تفتح لوحة رئيس القسم مباشرة على تبويب <strong className="text-[#0F294A]">«شؤون القسم»</strong> لإدارة المواد والدكاترة والطلاب، مع تبويبي <strong className="text-[#0F294A]">«متابعة طلابي»</strong> و<strong className="text-[#0F294A]">«مادتي»</strong> في الشريط السفلي.
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-2xl border border-slate-200 bg-white p-3.5 space-y-1.5 el-card-hover el-stagger-2">
                  <div className="flex items-center gap-2 text-xs font-extrabold text-[#0F294A]">
                    <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
                    <span>إدارة المواد وإسناد الدكاترة</span>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    من «المواد والدكاترة» في شؤون القسم أضف مواد جديدة أو عدّلها أو احذفها، وأسند كل مادة لأستاذها لتظهر له تلقائياً في مادته.
                  </p>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-3.5 space-y-1.5 el-card-hover el-stagger-3">
                  <div className="flex items-center gap-2 text-xs font-extrabold text-[#0F294A]">
                    <Users className="w-4 h-4 text-emerald-700 shrink-0" />
                    <span>أكواد الطلاب وكشف الدفعات</span>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    أصدر أكواد الدخول للدكاترة والطلاب، عطّل أو أعد إصدار كود أي طالب، واستورد كشوف الدفعات أو صدّر التقارير والدرجات بصيغة إكسل.
                  </p>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-3.5 space-y-1.5 el-card-hover el-stagger-4">
                  <div className="flex items-center gap-2 text-xs font-extrabold text-[#0F294A]">
                    <BookOpen className="w-4 h-4 text-emerald-700 shrink-0" />
                    <span>مراقبة وحدات وقصص القسم</span>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    استعرض كل ما نشره الدكاترة في القسم مع صلاحية <strong>إخفاء أو إظهار</strong> الوحدة أو القصة عند الحاجة، دون التدخل في تعديل أو حذف محتوى الدكتور.
                  </p>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-3.5 space-y-1.5 el-card-hover el-stagger-5">
                  <div className="flex items-center gap-2 text-xs font-extrabold text-[#0F294A]">
                    <Layers className="w-4 h-4 text-emerald-700 shrink-0" />
                    <span>مادتي (المقررات المسندة لك)</span>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    تبويب «مادتي» يعرض فقط المواد المسندة لرئيس القسم للتدريس (إن وُجدت)، ويفصلها تماماً عن مواد بقية الدكاترة في شؤون القسم.
                  </p>
                </div>
              </div>
            </div>
          )}

          {activeTab === "offline" && (
            <div key="tab-offline" className="space-y-3 el-tab-enter">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-2xl border border-slate-200 bg-white p-3.5 space-y-1.5 el-card-hover el-stagger-1">
                  <div className="flex items-center gap-2 text-xs font-extrabold text-[#0F294A]">
                    <Smartphone className="w-4 h-4 text-emerald-700 shrink-0" />
                    <span>تثبيت التطبيق على الجوال</span>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    اضغط زر <strong>«ثبّت التطبيق»</strong> في أعلى الشاشة أو صفحة الدخول لإضافة EnglishLab إلى الشاشة الرئيسية لجوالك كأي تطبيق مستقل.
                  </p>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-3.5 space-y-1.5 el-card-hover el-stagger-2">
                  <div className="flex items-center gap-2 text-xs font-extrabold text-[#0F294A]">
                    <WifiOff className="w-4 h-4 text-emerald-700 shrink-0" />
                    <span>العمل دون إنترنت (أوفلاين)</span>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    بعد الفتح الأول وحفظ الدروس أو القصص على جهازك، يمكنك المذاكرة والاستماع وحل التمارين دون إنترنت، وتُحفظ نتائجك محلياً وتتم مزامنتها عند عودة الاتصال.
                  </p>
                </div>
              </div>

              {/* Animated Accordions */}
              <div className="space-y-2 el-stagger-3">
                {[
                  {
                    id: "faq-1",
                    q: "ما معنى وسم (بيانات تجريبية) على بعض البطاقات؟",
                    a: "يظهر وسم «بيانات تجريبية» لتمييز المواد والوحدات والقصص والطلاب الافتراضيين للتجربة عن المحتوى والبيانات الفعلية التي يرفعها الدكتور أو يضيفها رئيس القسم.",
                  },
                  {
                    id: "faq-2",
                    q: "كيف أضبط حجم الخط أو سرعة النطق؟",
                    a: "من تبويب «حسابي» اختر حجم الخط (عادي / كبير / كبير جداً) وسرعة النطق (عادي أو بطيء)، كما يمكنك تبديل سرعة البطء مباشرة أثناء الاستماع داخل الدرس.",
                  },
                  {
                    id: "faq-3",
                    q: "من أراجع عند وجود مشكلة في الحساب أو المادة؟",
                    a: "الطالب يراجع دكتور المادة في المقرر أو الكود، والدكتور يراجع رئيس القسم لأي تعديلات في المواد أو الصلاحيات.",
                  },
                ].map((item) => {
                  const isOpen = openFaqId === item.id;
                  return (
                    <div
                      key={item.id}
                      className="rounded-2xl border border-slate-200 bg-white overflow-hidden"
                    >
                      <button
                        type="button"
                        onClick={() => toggleFaq(item.id)}
                        className="w-full px-4 py-3 flex items-center justify-between gap-2 text-right text-xs font-bold text-[#0F294A] hover:bg-slate-50 transition-colors"
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <HelpCircle className="w-4 h-4 text-emerald-700 shrink-0" />
                          <span className="leading-snug">{item.q}</span>
                        </span>
                        <ChevronDown
                          className={`w-4 h-4 text-slate-400 shrink-0 transition-transform duration-200 ${
                            isOpen ? "rotate-180 text-[#0F294A]" : ""
                          }`}
                        />
                      </button>
                      <div className="el-accordion-grid" data-open={isOpen}>
                        <div className="el-accordion-inner">
                          <p className="px-4 pb-3.5 pt-1 text-xs text-slate-600 leading-relaxed border-t border-slate-100">
                            {item.a}
                          </p>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 py-3 sm:px-6 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-3 shrink-0">
          <div className="text-[11px] font-semibold text-slate-500">
            قسم اللغة الإنجليزية — كلية التربية · جامعة إب
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[38px] px-5 py-1.5 rounded-xl bg-[#0F294A] text-white text-xs font-bold hover:bg-blue-950 transition-colors shrink-0"
          >
            إغلاق الدليل
          </button>
        </div>
      </div>
    </div>
  );
};
