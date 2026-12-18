import { AccentType } from "../types/englishlab";

export type SpeechSpeedMode = "slow" | "normal";

export function speechRateFromMode(mode: SpeechSpeedMode): number {
  return mode === "slow" ? 0.74 : 0.96;
}

export function isSpeechSynthesisSupported(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

export function isSpeechRecognitionSupported(): boolean {
  if (typeof window === "undefined") return false;
  const win = window as unknown as Record<string, unknown>;
  return Boolean(win.SpeechRecognition || win.webkitSpeechRecognition);
}

export interface DeviceVoiceStatus {
  supported: boolean;
  hasUS: boolean;
  hasUK: boolean;
  usVoiceName?: string;
  ukVoiceName?: string;
  totalEnglishVoices: number;
  voicesLoaded: boolean;
}

function normalizeLang(lang: string): string {
  return lang.toLowerCase().replace(/_/g, "-").trim();
}

export function inspectDeviceVoices(): DeviceVoiceStatus {
  if (!isSpeechSynthesisSupported()) {
    return {
      supported: false,
      hasUS: false,
      hasUK: false,
      totalEnglishVoices: 0,
      voicesLoaded: true,
    };
  }
  const voices = window.speechSynthesis.getVoices();
  const enVoices = voices.filter((v) => normalizeLang(v.lang).startsWith("en"));

  const usVoice = enVoices.find((v) => normalizeLang(v.lang).startsWith("en-us"));
  const ukVoice = enVoices.find((v) => normalizeLang(v.lang).startsWith("en-gb"));

  return {
    supported: true,
    hasUS: Boolean(usVoice),
    hasUK: Boolean(ukVoice),
    usVoiceName: usVoice?.name,
    ukVoiceName: ukVoice?.name,
    totalEnglishVoices: enVoices.length,
    voicesLoaded: voices.length > 0,
  };
}

export function subscribeToVoiceChanges(callback: () => void): () => void {
  if (!isSpeechSynthesisSupported()) return () => {};
  const synth = window.speechSynthesis;
  const handler = () => callback();
  if (typeof synth.addEventListener === "function") {
    synth.addEventListener("voiceschanged", handler);
    return () => synth.removeEventListener("voiceschanged", handler);
  }
  synth.onvoiceschanged = handler;
  return () => {
    if (synth.onvoiceschanged === handler) {
      synth.onvoiceschanged = null;
    }
  };
}

export function stopSpeaking(): void {
  if (isSpeechSynthesisSupported()) {
    window.speechSynthesis.cancel();
  }
}

export function speakEnglish(
  text: string,
  accent: AccentType = "en-US",
  rate = 0.96,
  onEnd?: () => void
): { usedFallbackToUS: boolean } {
  if (!isSpeechSynthesisSupported() || !text.trim()) {
    if (onEnd) setTimeout(onEnd, 350);
    return { usedFallbackToUS: false };
  }

  window.speechSynthesis.cancel();
  const voices = window.speechSynthesis.getVoices();
  const targetPrefix = accent.toLowerCase();

  const exactMatch =
    voices.find((v) => normalizeLang(v.lang) === targetPrefix) ||
    voices.find((v) => normalizeLang(v.lang).startsWith(targetPrefix));

  const usFallback =
    voices.find((v) => normalizeLang(v.lang).startsWith("en-us")) ||
    voices.find((v) => normalizeLang(v.lang).startsWith("en"));

  const usedFallbackToUS = accent === "en-GB" && !exactMatch && Boolean(usFallback);
  const chosenVoice = exactMatch || usFallback;

  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = exactMatch ? accent : chosenVoice?.lang || "en-US";
  utterance.rate = rate;
  if (chosenVoice) {
    utterance.voice = chosenVoice;
  }
  utterance.onend = () => {
    if (onEnd) onEnd();
  };
  utterance.onerror = () => {
    if (onEnd) onEnd();
  };
  window.speechSynthesis.speak(utterance);

  return { usedFallbackToUS };
}

export function mapSpeechErrorToArabic(code: string): string {
  switch (code) {
    case "not-allowed":
    case "service-not-allowed":
      return "لم يتم السماح بالوصول للميكروفون — استخدم بديل الكتابة الفوري أدناه وسيحسب لك نفس الدرجة التدريبية.";
    case "audio-capture":
      return "تعذّر العثور على ميكروفون نشط — استخدم بديل الكتابة الفوري أدناه.";
    case "no-speech":
      return "لم يتم التقاط صوت واضح — اقترب من الميكروفون وحاول مجدداً أو اكتب الجملة بالأسفل.";
    case "network":
      return "ميزة تحويل الصوت لنص في هذا المتصفح تحتاج اتصالاً لحظياً — يمكنك استخدام بديل الكتابة الفوري دون إنترنت بنفس الدرجة.";
    default:
      return "تعذّر التعرف الصوتي الآن — استخدم بديل الكتابة الفوري أدناه بنفس الدرجة التدريبية.";
  }
}

export interface RecognitionController {
  start: () => void;
  stop: () => void;
}

export function createSpeechRecognizer(
  accent: AccentType,
  onTranscript: (text: string) => void,
  onError: (msgAr: string, rawCode: string) => void,
  onEnd: () => void
): RecognitionController | null {
  if (typeof window === "undefined") return null;
  const win = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionInstance;
    webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
  };
  const Rec = win.SpeechRecognition || win.webkitSpeechRecognition;
  if (!Rec) return null;

  const recognition = new Rec();
  recognition.lang = accent;
  recognition.interimResults = false;
  recognition.maxAlternatives = 1;

  recognition.onresult = (event: SpeechRecognitionEventLike) => {
    const transcript = event.results?.[0]?.[0]?.transcript || "";
    onTranscript(transcript);
  };
  recognition.onerror = (event: { error?: string }) => {
    const raw = event.error || "microphone_error";
    onError(mapSpeechErrorToArabic(raw), raw);
  };
  recognition.onend = () => {
    onEnd();
  };

  return {
    start: () => {
      try {
        recognition.start();
      } catch {
        onError(mapSpeechErrorToArabic("audio-capture"), "start_failed");
        onEnd();
      }
    },
    stop: () => {
      try {
        recognition.stop();
      } catch {
        // Ignore stop errors
      }
    },
  };
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<ArrayLike<{ transcript: string }>>;
}

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export function computeWordAccuracy(
  expected: string,
  spoken: string
): { score: number; matchedWords: string[]; missedWords: string[] } {
  const clean = (s: string) =>
    s
      .toLowerCase()
      .replace(/[^a-z0-9'\s]/g, " ")
      .split(/\s+/)
      .filter(Boolean);

  const expWords = clean(expected);
  const spkWords = clean(spoken);

  if (expWords.length === 0) return { score: 100, matchedWords: [], missedWords: [] };
  if (spkWords.length === 0) return { score: 0, matchedWords: [], missedWords: expWords };

  const spkSet = new Set(spkWords);
  const matchedWords: string[] = [];
  const missedWords: string[] = [];

  for (const w of expWords) {
    if (spkSet.has(w)) {
      matchedWords.push(w);
    } else {
      missedWords.push(w);
    }
  }

  const ratio = matchedWords.length / expWords.length;
  const score = Math.min(100, Math.max(25, Math.round(ratio * 100)));
  return { score, matchedWords, missedWords };
}
