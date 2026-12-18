import * as XLSX from "xlsx";
import { SEMESTER_LABELS, YEAR_LABELS } from "../data/seedData";
import { EnglishLabState } from "../types/englishlab";

export function exportFullExcelBackup(state: EnglishLabState): { filename: string; exportedAt: string } {
  const exportedAt = new Date().toISOString();
  const datePart = exportedAt.slice(0, 10);
  const filename = `EnglishLab-Backup-${datePart}.xlsx`;

  const wb = XLSX.utils.book_new();

  // Sheet 1: Students
  const studentAccounts = state.accounts.filter((a) => a.role === "student");
  const cohortMap = new Map(state.cohortStudents.map((c) => [c.code, c]));
  const studentsRows = studentAccounts.map((stu) => {
    const stats = cohortMap.get(stu.code);
    return {
      "كود الطالب": stu.code,
      "الاسم": stu.nameAr,
      "السنة الدراسية": YEAR_LABELS[stu.year],
      "الفصل": SEMESTER_LABELS[stu.semester],
      "حالة الكود": stu.isActive === false ? "موقوف" : "مفعّل",
      "النقاط": stu.xp,
      "نسبة الإكمال %": stats?.completionPct ?? 0,
      "المتوسط العام %": stats?.avgScore ?? 0,
      "متوسط النطق %": stats?.avgPronunciation ?? 0,
      "متوسط الحوار %": stats?.avgDialogue ?? 0,
      "متوسط التلخيص %": stats?.avgSummary ?? 0,
      "الوحدات المتقنة": stats?.masteryCount ?? 0,
    };
  });
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(studentsRows.length > 0 ? studentsRows : [{ "ملاحظة": "لا يوجد طلاب" }]),
    "الطلاب"
  );

  // Sheet 2: Doctors
  const doctorAccounts = state.accounts.filter((a) => a.role === "doctor");
  const doctorsRows = doctorAccounts.map((doc) => {
    const subs = state.subjects.filter(
      (s) =>
        s.doctorCode === doc.code ||
        s.doctorNameAr === doc.nameAr ||
        (doc.assignedSubjectIds && doc.assignedSubjectIds.includes(s.id))
    );
    return {
      "كود الدكتور": doc.code,
      "الاسم": doc.nameAr,
      "الدور": doc.isHeadOfDept ? "رئيس القسم" : "أستاذ المادة",
      "حالة الكود": doc.isActive === false ? "موقوف" : "مفعّل",
      "المواد المسندة": subs.map((s) => `${s.nameAr} (${YEAR_LABELS[s.year]})`).join("، ") || "غير محدد",
    };
  });
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(doctorsRows.length > 0 ? doctorsRows : [{ "ملاحظة": "لا يوجد دكاترة" }]),
    "الدكاترة"
  );

  // Sheet 3: Subjects
  const subjectsRows = state.subjects.map((sub) => ({
    "المعرف": sub.id,
    "اسم المادة بالعربي": sub.nameAr,
    "الاسم بالإنجليزي": sub.nameEn,
    "السنة": YEAR_LABELS[sub.year],
    "الفصل": SEMESTER_LABELS[sub.semester],
    "أستاذ المادة": sub.doctorNameAr,
    "كود الأستاذ": sub.doctorCode,
  }));
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(subjectsRows.length > 0 ? subjectsRows : [{ "ملاحظة": "لا توجد مواد" }]),
    "المواد"
  );

  // Sheet 4: Access Codes
  const codesRows = state.accounts.map((acc) => ({
    "الكود": acc.code,
    "الاسم": acc.nameAr,
    "الدور":
      acc.role === "student"
        ? "طالب"
        : acc.isHeadOfDept
        ? "رئيس القسم"
        : acc.role === "doctor"
        ? "أستاذ المادة"
        : "مشرف",
    "السنة": YEAR_LABELS[acc.year],
    "الفصل": SEMESTER_LABELS[acc.semester],
    "الحالة": acc.isActive === false ? "موقوف" : "مفعّل",
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(codesRows), "الأكواد");

  // Sheet 5: Official Grades & Completions
  const accountMap = new Map(state.accounts.map((a) => [a.code, a]));
  const lessonMap = new Map(state.lessons.map((l) => [l.id, l]));
  const gradesRows = state.completions.map((comp) => {
    const stu = accountMap.get(comp.studentCode);
    const les = lessonMap.get(comp.lessonId);
    return {
      "كود الطالب": comp.studentCode,
      "اسم الطالب": stu?.nameAr || comp.studentCode,
      "المادة": comp.subjectNameAr,
      "الدرس": les?.hiddenByStaff ? `${comp.lessonTitleAr} (درس مخفي)` : comp.lessonTitleAr,
      "السنة": YEAR_LABELS[comp.year],
      "الفصل": SEMESTER_LABELS[comp.semester],
      "العام الدراسي": comp.academicYear || state.academicYearLabel || "",
      "نوع السجل": comp.countsForGrade === false ? "تدريب غير محتسب" : comp.archivedCohort ? "أرشيف سنة سابقة" : "درجة معتمدة",
      "درجة الاختبار %": comp.quizScore,
      "درجة النطق %": comp.pronunciationScore,
      "درجة الحوار %": comp.dialogueScore,
      "درجة التلخيص %": comp.summaryScore,
      "المجموع %": comp.overallScore,
      "الحالة": comp.mastered ? "متقن" : "بحاجة لمراجعة",
      "تاريخ الإنجاز": comp.completedAt.slice(0, 10),
    };
  });
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(gradesRows.length > 0 ? gradesRows : [{ "ملاحظة": "لا توجد درجات بعد" }]),
    "الدرجات"
  );

  // Sheet 6: Backup Info
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet([
      {
        "اسم المنصة": "EnglishLab",
        "تاريخ النسخة الاحتياطية": datePart,
        "العام الدراسي الحالي": state.academicYearLabel || "",
        "عدد الطلاب": studentAccounts.length,
        "عدد الدكاترة": doctorAccounts.length,
        "عدد المواد": state.subjects.length,
        "عدد الدروس والقصص": state.lessons.length,
        "عدد سجلات الدرجات": state.completions.length,
      },
    ]),
    "معلومات النسخة"
  );

  XLSX.writeFile(wb, filename);
  return { filename, exportedAt };
}
