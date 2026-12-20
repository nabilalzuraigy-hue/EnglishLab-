import { preprocessPageImage } from "./imagePreprocessService";

export interface ExtractedDetectedQuestion {
  promptEn: string;
  options?: string[];
  correctAnswer?: string;
  hasAnswer?: boolean;
}

export interface ExtractedFileResultItem {
  name: string;
  sizeKb: number;
  kind: "image" | "pdf" | "word" | "text" | "other";
  ok: boolean;
  enhancedPreviewUrl?: string;
  adjustmentsAr: string[];
  extractedText?: string;
  errorAr?: string;
}

export interface MultiFileExtractionResult {
  combinedText: string;
  items: ExtractedFileResultItem[];
  uncertainWords: string[];
  detectedQuestions: ExtractedDetectedQuestion[];
  noticeAr: string | null;
}

function readFileAsText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () =>
      resolve(typeof reader.result === "string" ? reader.result : "");
    reader.onerror = () => reject(new Error("تعذّر قراءة الملف النصي"));
    reader.readAsText(file);
  });
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const res = typeof reader.result === "string" ? reader.result : "";
      const commaIdx = res.indexOf(",");
      resolve(commaIdx >= 0 ? res.slice(commaIdx + 1) : res);
    };
    reader.onerror = () => reject(new Error("تعذّر قراءة الملف"));
    reader.readAsDataURL(file);
  });
}

export async function extractTextFromUploadedFiles(
  files: File[],
  isOnline: boolean,
  onProgress?: (index: number, total: number, fileName: string) => void
): Promise<MultiFileExtractionResult> {
  const items: ExtractedFileResultItem[] = [];
  const textParts: string[] = [];
  const uncertainSet = new Set<string>();
  const detectedQuestions: ExtractedDetectedQuestion[] = [];

  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    onProgress?.(i + 1, files.length, file.name);

    const ext = file.name.split(".").pop()?.toLowerCase() || "";
    const sizeKb = Math.max(1, Math.round(file.size / 1024));
    const isImage =
      file.type.startsWith("image/") ||
      ["jpg", "jpeg", "png", "webp", "bmp", "heic", "gif"].includes(ext);
    const isPdf = file.type === "application/pdf" || ext === "pdf";
    const isDocx =
      ext === "docx" ||
      file.type.includes("wordprocessingml");
    const isPlainText = ext === "txt" || ext === "md" || file.type.startsWith("text/");

    if (isPlainText) {
      try {
        const txt = (await readFileAsText(file)).trim();
        if (txt.length > 0) {
          textParts.push(
            files.length > 1 ? `--- ${file.name} ---\n${txt}` : txt
          );
          items.push({
            name: file.name,
            sizeKb,
            kind: "text",
            ok: true,
            adjustmentsAr: ["تمت قراءة الملف النصي مباشرة"],
            extractedText: txt,
          });
        } else {
          items.push({
            name: file.name,
            sizeKb,
            kind: "text",
            ok: false,
            adjustmentsAr: [],
            errorAr: "الملف النصي فارغ.",
          });
        }
      } catch {
        items.push({
          name: file.name,
          sizeKb,
          kind: "text",
          ok: false,
          adjustmentsAr: [],
          errorAr: "تعذّر قراءة الملف النصي.",
        });
      }
      continue;
    }

    if (isImage) {
      try {
        const prep = await preprocessPageImage(file);
        if (prep.isTooBlank) {
          items.push({
            name: file.name,
            sizeKb,
            kind: "image",
            ok: false,
            enhancedPreviewUrl: prep.enhancedDataUrl,
            adjustmentsAr: prep.adjustmentsAr,
            errorAr: "هذه الصورة فارغة أو باهتة جداً. جرّب صورة أوضح.",
          });
          continue;
        }

        if (!isOnline) {
          items.push({
            name: file.name,
            sizeKb,
            kind: "image",
            ok: false,
            enhancedPreviewUrl: prep.enhancedDataUrl,
            adjustmentsAr: prep.adjustmentsAr,
            errorAr:
              "تحويل الصورة إلى نص يتطلب اتصالاً بالإنترنت. يمكنك لصق النص يدوياً.",
          });
          continue;
        }

        const resp = await fetch("/api/gemini/extract-page", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            imageBase64: prep.base64,
            mimeType: prep.mimeType,
            fileName: file.name,
          }),
        });

        const data = await resp.json().catch(() => ({}));
        if (!resp.ok || !data.readable || !String(data.extractedText || "").trim()) {
          items.push({
            name: file.name,
            sizeKb,
            kind: "image",
            ok: false,
            enhancedPreviewUrl: prep.enhancedDataUrl,
            adjustmentsAr: prep.adjustmentsAr,
            errorAr:
              data.errorAr ||
              "تعذّر استخراج النص من هذه الصورة. جرّب صورة أوضح أو الصق النص.",
          });
          continue;
        }

        const extracted = String(data.extractedText).trim();
        textParts.push(
          files.length > 1 ? `--- صفحة ${i + 1}: ${file.name} ---\n${extracted}` : extracted
        );
        if (Array.isArray(data.uncertainWords)) {
          data.uncertainWords.forEach((w: unknown) => {
            const clean = String(w).trim();
            if (clean) uncertainSet.add(clean);
          });
        }
        if (Array.isArray(data.detectedQuestions)) {
          detectedQuestions.push(...data.detectedQuestions);
        }
        items.push({
          name: file.name,
          sizeKb,
          kind: "image",
          ok: true,
          enhancedPreviewUrl: prep.enhancedDataUrl,
          adjustmentsAr: prep.adjustmentsAr,
          extractedText: extracted,
        });
      } catch {
        items.push({
          name: file.name,
          sizeKb,
          kind: "image",
          ok: false,
          adjustmentsAr: [],
          errorAr: "تعذّر تحويل الصورة إلى نص.",
        });
      }
      continue;
    }

    if (isPdf || isDocx) {
      if (isPdf && !isOnline) {
        items.push({
          name: file.name,
          sizeKb,
          kind: "pdf",
          ok: false,
          adjustmentsAr: [],
          errorAr:
            "استخراج النص من ملفات PDF المصوّرة يتطلب اتصالاً بالإنترنت.",
        });
        continue;
      }

      if (file.size > 16 * 1024 * 1024) {
        items.push({
          name: file.name,
          sizeKb,
          kind: isPdf ? "pdf" : "word",
          ok: false,
          adjustmentsAr: [],
          errorAr:
            "حجم الملف كبير جداً (أكثر من 16 ميجابايت). يرجى تقسيمه أو نسخ النص ولصقه.",
        });
        continue;
      }

      try {
        const fileBase64 = await readFileAsBase64(file);
        const resp = await fetch("/api/gemini/extract-page", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            fileBase64,
            mimeType: isPdf
              ? "application/pdf"
              : "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            fileName: file.name,
          }),
        });

        const data = await resp.json().catch(() => ({}));
        if (!resp.ok || !data.readable || !String(data.extractedText || "").trim()) {
          items.push({
            name: file.name,
            sizeKb,
            kind: isPdf ? "pdf" : "word",
            ok: false,
            adjustmentsAr: [],
            errorAr:
              data.errorAr ||
              "تعذّر استخراج النص من هذا الملف. تأكد أنه غير محمي أو الصق النص يدوياً.",
          });
          continue;
        }

        const extracted = String(data.extractedText).trim();
        textParts.push(
          files.length > 1 ? `--- ${file.name} ---\n${extracted}` : extracted
        );
        if (Array.isArray(data.uncertainWords)) {
          data.uncertainWords.forEach((w: unknown) => {
            const clean = String(w).trim();
            if (clean) uncertainSet.add(clean);
          });
        }
        if (Array.isArray(data.detectedQuestions)) {
          detectedQuestions.push(...data.detectedQuestions);
        }
        items.push({
          name: file.name,
          sizeKb,
          kind: isPdf ? "pdf" : "word",
          ok: true,
          adjustmentsAr: [
            isPdf
              ? "تم استخراج النص من PDF (يدعم الصفحات المصورة والنصية)"
              : "تم استخراج نص مستند Word بنجاح",
          ],
          extractedText: extracted,
        });
      } catch {
        items.push({
          name: file.name,
          sizeKb,
          kind: isPdf ? "pdf" : "word",
          ok: false,
          adjustmentsAr: [],
          errorAr: "تعذّر قراءة الملف على الخادم.",
        });
      }
      continue;
    }

    // Legacy binary formats like .doc (Word 97-2003)
    items.push({
      name: file.name,
      sizeKb,
      kind: "other",
      ok: false,
      adjustmentsAr: [],
      errorAr:
        "صيغة .doc القديمة غير مدعومة تلقائياً؛ يرجى حفظ الملف بصيغة PDF أو DOCX أو تصوير الصفحات كصور.",
    });
  }

  const combinedText = textParts.join("\n\n").trim();
  const okCount = items.filter((it) => it.ok).length;
  const failedItems = items.filter((it) => !it.ok);

  let noticeAr: string | null = null;
  if (okCount === 0 && failedItems.length > 0) {
    noticeAr = failedItems[0].errorAr || "تعذّر استخراج النص من الملفات المرفوعة.";
  } else if (failedItems.length > 0) {
    noticeAr = `تم استخراج ${okCount} من ${items.length} ملفات. تعذر استخراج: ${failedItems
      .map((f) => f.name)
      .join("، ")}.`;
  }

  return {
    combinedText,
    items,
    uncertainWords: Array.from(uncertainSet),
    detectedQuestions,
    noticeAr,
  };
}
