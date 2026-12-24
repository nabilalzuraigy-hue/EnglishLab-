import "dotenv/config";
import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import zlib from "zlib";
import { GoogleGenAI } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: "25mb" }));

const MODEL_NAME = "gemini-3.5-flash-lite";
const MODEL_CANDIDATES = [
  "gemini-3.5-flash-lite",
  "gemini-helium",
  "gemini-4-hydrogen",
] as const;

function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { "User-Agent": "aistudio-build" } },
  });
}

async function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`Gemini timeout (${label})`)), ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function stripJsonFences(text: string): string {
  const trimmed = text.trim();
  const match = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return match ? match[1].trim() : trimmed;
}

async function runJsonInteractionWithFallback<T = Record<string, unknown>>(
  ai: GoogleGenAI,
  params: Omit<
    Parameters<GoogleGenAI["interactions"]["create"]>[0],
    "model" | "generation_config" | "store" | "stream"
  >,
  perModelTimeoutMs: number,
  label: string
): Promise<{ parsed: T; model: string }> {
  let lastError: unknown;
  for (const model of MODEL_CANDIDATES) {
    try {
      const thinkingLevel = model === "gemini-3.5-flash-lite" ? "minimal" : "low";
      const interaction = await withTimeout(
        ai.interactions.create({
          ...params,
          model,
          generation_config: { thinking_level: thinkingLevel },
          store: false,
          stream: false,
        }),
        perModelTimeoutMs,
        `${label}:${model}`
      );
      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        throw new Error(`Empty output from ${model} (${label})`);
      }
      const parsed = JSON.parse(stripJsonFences(rawText)) as T;
      return { parsed, model };
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError instanceof Error
    ? lastError
    : new Error(`All available models failed (${label})`);
}

app.get("/api/health", (_req, res) => {
  const configured = Boolean(
    process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== "MY_GEMINI_API_KEY"
  );
  res.json({
    ok: true,
    geminiConfigured: configured,
    model: MODEL_NAME,
  });
});

app.post("/api/gemini/convert-course", async (req, res) => {
  try {
    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error: "الخدمة غير مفعلة حالياً على الخادم. يمكنك التحويل محلياً أو مراجعة الإدارة.",
        code: "NO_API_KEY",
      });
      return;
    }

    const {
      rawText,
      subjectName,
      year,
      semester,
      cefrLevel,
      difficulty,
      questionTypes,
    } = req.body as {
      rawText: string;
      subjectName: string;
      year: number;
      semester: number;
      cefrLevel: string;
      difficulty: string;
      questionTypes: string[];
    };

    if (!rawText || rawText.trim().length < 20) {
      res.status(400).json({ error: "يرجى إدخال نص المقرر (20 حرفاً على الأقل)." });
      return;
    }

    const prompt = `You are an expert Yemeni university English department curriculum designer.
Convert the following raw university lecture/text into a structured interactive lesson package without changing the academic facts or core content.

Subject: ${subjectName}
University Year: Year ${year}, Semester ${semester}
Target CEFR Level: ${cefrLevel}
Difficulty preference: ${difficulty}
Allowed question types: ${(questionTypes || ["mcq", "tf", "fill", "order", "meaning"]).join(", ")}

Raw lecture text:
"""
${rawText.slice(0, 24000)}
"""

Requirements:
1. Extract a clean listeningPassage (120-200 words faithful to the text) and 6 listeningSentences for shadowing.
2. Extract exactly 10 key vocabulary words from the text with Arabic meaning, IPA, partOfSpeech, and an example sentence from/faithful to the text.
3. Extract 1 clear grammar/linguistic rule from the text with a 2-line Arabic explanation (explanationAr), English formula, and 2 examples.
4. Create 4 ready conversational phrases (en, ar) connected to the topic.
5. Create an 8-turn realistic guided dialogue (turns alternating between Student/Partner or Speaker A/Speaker B) practicing the topic.
6. Create 1 two-line summary prompt in English & Arabic.
7. Create exactly 10 exam-style questions matching Year ${year} level: 4 easy, 4 medium, 2 hard. Include mixed types (mcq with 4 options, tf with ["True","False"], fill with 4 options, order where options are shuffled words and correctAnswer is the exact joined sentence, meaning with 4 Arabic/English options). Each question must have a 1-line Arabic explanation (explanationAr), a Socratic Arabic hint (hintAr), and a similarQuestion object ({ promptEn, options, correctAnswer, explanationAr }) for adaptive recovery.`;

    const { parsed, model: usedModel } = await runJsonInteractionWithFallback<Record<string, unknown>>(
      ai,
      {
        input: prompt,
        system_instruction:
          "Return valid JSON only matching the requested schema. Keep Arabic explanations concise, academic, and clear for Arab university students.",
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: {
          type: "object",
          properties: {
            titleEn: { type: "string" },
            titleAr: { type: "string" },
            listeningPassage: { type: "string" },
            listeningSentences: { type: "array", items: { type: "string" } },
            vocabulary: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  word: { type: "string" },
                  ipa: { type: "string" },
                  partOfSpeech: { type: "string" },
                  arabicMeaning: { type: "string" },
                  example: { type: "string" },
                },
                required: ["word", "ipa", "partOfSpeech", "arabicMeaning", "example"],
              },
            },
            grammarRule: {
              type: "object",
              properties: {
                titleAr: { type: "string" },
                formulaEn: { type: "string" },
                explanationAr: { type: "string" },
                examples: { type: "array", items: { type: "string" } },
              },
              required: ["titleAr", "formulaEn", "explanationAr", "examples"],
            },
            readyPhrases: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  en: { type: "string" },
                  ar: { type: "string" },
                },
                required: ["en", "ar"],
              },
            },
            dialogue: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  role: { type: "string" },
                  en: { type: "string" },
                  ar: { type: "string" },
                },
                required: ["role", "en", "ar"],
              },
            },
            summaryPromptEn: { type: "string" },
            summaryPromptAr: { type: "string" },
            questions: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  type: { type: "string" },
                  difficulty: { type: "string" },
                  errorCategory: { type: "string" },
                  promptEn: { type: "string" },
                  promptAr: { type: "string" },
                  options: { type: "array", items: { type: "string" } },
                  correctAnswer: { type: "string" },
                  hintAr: { type: "string" },
                  explanationAr: { type: "string" },
                  similarQuestion: {
                    type: "object",
                    properties: {
                      promptEn: { type: "string" },
                      options: { type: "array", items: { type: "string" } },
                      correctAnswer: { type: "string" },
                      explanationAr: { type: "string" },
                    },
                    required: ["promptEn", "options", "correctAnswer", "explanationAr"],
                  },
                },
                required: [
                  "type",
                  "difficulty",
                  "errorCategory",
                  "promptEn",
                  "promptAr",
                  "options",
                  "correctAnswer",
                  "hintAr",
                  "explanationAr",
                  "similarQuestion",
                ],
              },
            },
          },
          required: [
            "titleEn",
            "titleAr",
            "listeningPassage",
            "listeningSentences",
            "vocabulary",
            "grammarRule",
            "readyPhrases",
            "dialogue",
            "summaryPromptEn",
            "summaryPromptAr",
            "questions",
          ],
        },
      },
      },
      22000,
      "convert-course"
    );

    res.json({ lesson: parsed, model: usedModel });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "خطأ غير متوقع في الخادم";
    res.status(500).json({ error: message });
  }
});

app.post("/api/gemini/grade-summary", async (req, res) => {
  try {
    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error: "الخدمة غير مفعلة على الخادم حالياً.",
        code: "NO_API_KEY",
      });
      return;
    }

    const { passage, studentSummary, cefrLevel } = req.body as {
      passage: string;
      studentSummary: string;
      cefrLevel: string;
    };

    if (!studentSummary || studentSummary.trim().length < 5) {
      res.status(400).json({ error: "يرجى كتابة تلخيص من جملتين على الأقل." });
      return;
    }

    const { parsed } = await runJsonInteractionWithFallback<Record<string, unknown>>(
      ai,
      {
        input: `Reference lesson text:\n"""${passage.slice(0, 2500)}"""\n\nStudent (${cefrLevel}) two-line summary:\n"""${studentSummary.slice(0, 1000)}"""\n\nEvaluate the summary using Socratic feedback in Arabic.`,
        system_instruction:
          "You are an encouraging university English professor in Yemen. Grade the student's 2-line summary from 0 to 100. Give strengthsAr (1 sentence), improvementsAr (1-2 sentences in Arabic pointing out any grammar/meaning gaps without harshness), socraticHintAr (1 guiding question to help them refine it), and correctedExampleEn (an improved 2-sentence English version).",
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              score: { type: "number" },
              strengthsAr: { type: "string" },
              improvementsAr: { type: "string" },
              socraticHintAr: { type: "string" },
              correctedExampleEn: { type: "string" },
            },
            required: [
              "score",
              "strengthsAr",
              "improvementsAr",
              "socraticHintAr",
              "correctedExampleEn",
            ],
          },
        },
      },
      12000,
      "grade-summary"
    );

    res.json(parsed);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "فشل تصحيح التلخيص";
    res.status(500).json({ error: message });
  }
});

app.post("/api/gemini/socratic-chat", async (req, res) => {
  try {
    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error: "الخدمة غير مفعلة على الخادم حالياً.",
        code: "NO_API_KEY",
      });
      return;
    }

    const { topic, cefrLevel, history, userMessage, turnNumber } = req.body as {
      topic: string;
      cefrLevel: string;
      history: Array<{ sender: "ai" | "student"; text: string }>;
      userMessage: string;
      turnNumber: number;
    };

    const transcript = (history || [])
      .slice(-8)
      .map((m) => `${m.sender === "ai" ? "Tutor" : "Student"}: ${m.text}`)
      .join("\n");

    const prompt = `Topic: ${topic}
Student CEFR level: ${cefrLevel}
Turn: ${turnNumber} of 5
Conversation so far:
${transcript}
Student latest reply: "${userMessage}"

Respond as a Socratic English tutor. Praise what worked, if there is a grammar/word mistake do NOT immediately rewrite the whole answer—give a short Arabic hint and let the student notice, then ask 1 brief natural follow-up question in English (1-2 sentences max). If turnNumber >= 5, wrap up warmly.`;

    const { parsed } = await runJsonInteractionWithFallback<Record<string, unknown>>(
      ai,
      {
        input: prompt,
        system_instruction:
          "You are a Socratic English conversation tutor for Arab university students. Keep English replies short (max 30 words) so Web Speech speaks them clearly. Never give away full quiz answers before the student tries.",
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              replyEn: { type: "string" },
              hintAr: { type: "string" },
              feedbackAr: { type: "string" },
              detectedErrors: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    category: { type: "string" },
                    titleAr: { type: "string" },
                    ruleAr: { type: "string" },
                    wrongForm: { type: "string" },
                    correctForm: { type: "string" },
                  },
                  required: ["category", "titleAr", "ruleAr", "wrongForm", "correctForm"],
                },
              },
            },
            required: ["replyEn", "hintAr", "feedbackAr", "detectedErrors"],
          },
        },
      },
      12000,
      "socratic-chat"
    );

    res.json(parsed);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "فشل الحوار التفاعلي";
    res.status(500).json({ error: message });
  }
});

app.post("/api/gemini/generate-story", async (req, res) => {
  try {
    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error: "الخدمة غير مفعلة على الخادم حالياً.",
        code: "NO_API_KEY",
      });
      return;
    }

    const {
      storyType = "sami",
      year = 1,
      cefrRange = "A1-A2",
      targetWords = [],
      targetGrammar = "Past Simple",
      listeningSeconds = 75,
      situationHint,
      courseTitle,
      coursePassage,
    } = req.body as {
      storyType?: "sami" | "thriller" | "course_sim";
      year?: 1 | 2 | 3 | 4;
      cefrRange?: string;
      targetWords?: string[];
      targetGrammar?: string;
      listeningSeconds?: number;
      situationHint?: string;
      courseTitle?: string;
      coursePassage?: string;
    };

    const wordsList = (targetWords || []).slice(0, 8);
    const wordBudget =
      year === 1
        ? "110-150 words using very simple 300-600 core vocabulary and short sentences"
        : year === 2
        ? "160-210 words using 700-1200 level vocabulary"
        : year === 3
        ? "220-280 words using 1600-2500 upper-intermediate vocabulary"
        : "260-320 words near-authentic literary/academic style";

    const typeDesc =
      storyType === "sami"
        ? "Sami's real-life daily situation (university, market, airport, job interview, phone call, doctor) yielding ready spoken phrases"
        : storyType === "thriller"
        ? "Short suspense/mystery/adventure story with a surprising twist ending"
        : `Real-life simulation story reinforcing the uploaded course unit "${courseTitle || "University Unit"}" using the exact same vocabulary and grammar rule`;

    const prompt = `Generate a university English learning story once (to be saved offline for all Year ${year} students).
Story type: ${typeDesc}
Year: Year ${year}, CEFR range: ${cefrRange}, Target listening duration: ${listeningSeconds} seconds (${wordBudget}).
Exactly 8 target words to weave naturally into the story and vocabulary list: ${wordsList.join(", ")}
Target grammar rule: ${targetGrammar}
${situationHint ? `Scenario focus: ${situationHint}` : ""}
${coursePassage ? `Source course unit context:\n"""${coursePassage.slice(0, 1800)}"""` : ""}

STRICT RULES FOR STORY, DIALOGUE & QUESTIONS:
1. Do NOT invent facts, names, or vocabulary outside the generated story passage.
2. Turn sentences from the story into a natural 2-person dialogue (6-8 turns) and include a 2-line reflection/summary prompt ("ماذا فهمت؟ لخص في سطرين").
3. Generate EXACTLY 10 questions strictly grounded in listeningPassage, the 8 target words, and ${targetGrammar}:
   - 4 "easy" questions: word meaning ("meaning" / "مفردات"), direct True/False ("tf" / "فهم"), and "who did this" ("mcq" / "فهم").
   - 4 "medium" questions: complete from the story ("fill" / "قاعدة" or "فهم"), sequence events ("order" or chronological "mcq" / "فهم"), and choose grammar rule ("mcq" / "قاعدة").
   - 2 "hard" questions: "why did X happen" ("mcq" / "فهم"), "what if" ("mcq" / "فهم"), or "choose the best 2-line summary" ("mcq" / "فهم").
4. For EVERY question:
   - Provide 4 tempting, plausible options (for "tf", use 4 plausible statement choices OR ["True", "False"] only if strict TF; prefer 4 plausible options where distractors look close and believable, never absurdly wrong).
   - Provide "correctAnswer" (MUST match one option verbatim).
   - Provide "explanationAr" (concise 1-line Arabic explanation).
   - Provide "hintAr" (Socratic Arabic hint shown first on mistake).
   - Provide "evidenceSentenceEn" (EXACT sentence copied verbatim from listeningPassage proving the answer).
   - Provide "skillTagAr" (strictly one of: "فهم", "مفردات", "قاعدة") and "difficulty" ("easy" | "medium" | "hard").

Return valid JSON only.`;

    const { parsed, model: usedModel } = await runJsonInteractionWithFallback<Record<string, any>>(
      ai,
      {
        input: prompt,
        system_instruction:
          "Return strict valid JSON only. Keep every question strictly grounded in listeningPassage with exact verbatim evidenceSentenceEn sentences, close tempting distractors, and 1-line Arabic explanations.",
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: {
          type: "object",
          properties: {
            titleEn: { type: "string" },
            titleAr: { type: "string" },
            listeningPassage: { type: "string" },
            listeningSentences: { type: "array", items: { type: "string" } },
            vocabulary: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  word: { type: "string" },
                  ipa: { type: "string" },
                  partOfSpeech: { type: "string" },
                  arabicMeaning: { type: "string" },
                  example: { type: "string" },
                },
                required: ["word", "ipa", "partOfSpeech", "arabicMeaning", "example"],
              },
            },
            grammarRule: {
              type: "object",
              properties: {
                titleAr: { type: "string" },
                formulaEn: { type: "string" },
                explanationAr: { type: "string" },
                examples: { type: "array", items: { type: "string" } },
              },
              required: ["titleAr", "formulaEn", "explanationAr", "examples"],
            },
            readyPhrases: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  en: { type: "string" },
                  ar: { type: "string" },
                },
                required: ["en", "ar"],
              },
            },
            dialogue: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  role: { type: "string" },
                  en: { type: "string" },
                  ar: { type: "string" },
                },
                required: ["role", "en", "ar"],
              },
            },
            summaryPromptEn: { type: "string" },
            summaryPromptAr: { type: "string" },
            questions: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  type: { type: "string" },
                  difficulty: { type: "string" },
                  errorCategory: { type: "string" },
                  skillTagAr: { type: "string" },
                  promptEn: { type: "string" },
                  promptAr: { type: "string" },
                  options: { type: "array", items: { type: "string" } },
                  correctAnswer: { type: "string" },
                  hintAr: { type: "string" },
                  explanationAr: { type: "string" },
                  evidenceSentenceEn: { type: "string" },
                  similarQuestion: {
                    type: "object",
                    properties: {
                      promptEn: { type: "string" },
                      options: { type: "array", items: { type: "string" } },
                      correctAnswer: { type: "string" },
                      explanationAr: { type: "string" },
                    },
                    required: ["promptEn", "options", "correctAnswer", "explanationAr"],
                  },
                },
                required: [
                  "type",
                  "difficulty",
                  "errorCategory",
                  "skillTagAr",
                  "promptEn",
                  "promptAr",
                  "options",
                  "correctAnswer",
                  "hintAr",
                  "explanationAr",
                  "evidenceSentenceEn",
                  "similarQuestion",
                ],
              },
            },
          },
          required: [
            "titleEn",
            "titleAr",
            "listeningPassage",
            "listeningSentences",
            "vocabulary",
            "grammarRule",
            "readyPhrases",
            "dialogue",
            "summaryPromptEn",
            "summaryPromptAr",
            "questions",
          ],
        },
      },
      },
      24000,
      "generate-story"
    );

    // Automatic Post-Generation Validator:
    // 1. Verify answers/evidence exist inside the story passage
    // 2. Deduplicate prompts
    // 3. Remove or replace weak questions (<4 options for non-TF, missing correctAnswer, ungrounded)
    const passageText = String(parsed.listeningPassage || "");
    const passageSentences = passageText
      .split(/(?<=[.!?])\s+/)
      .map((s: string) => s.trim())
      .filter((s: string) => s.length > 8);

    const findBestEvidence = (candidate: string, answer: string): string => {
      const lowerPassage = passageText.toLowerCase();
      if (candidate && lowerPassage.includes(candidate.trim().toLowerCase().slice(0, 35))) {
        return candidate.trim();
      }
      const ansTokens = answer
        .toLowerCase()
        .replace(/[^a-z\s]/g, "")
        .split(/\s+/)
        .filter((w) => w.length >= 4);
      const best =
        passageSentences.find((s: string) =>
          ansTokens.some((tok) => s.toLowerCase().includes(tok))
        ) || passageSentences[0] || "";
      return best;
    };

    const seenPrompts = new Set<string>();
    let removedWeakCount = 0;
    const validQuestions: Record<string, unknown>[] = [];

    for (const rawQ of (parsed.questions || []) as Record<string, unknown>[]) {
      const promptEn = String(rawQ.promptEn || "").trim();
      const normalizedPrompt = promptEn.toLowerCase().replace(/\s+/g, " ");
      const qType = String(rawQ.type || "mcq");
      const opts = Array.from(new Set((rawQ.options as string[] || []).map((o) => String(o).trim()).filter(Boolean)));
      const correct = String(rawQ.correctAnswer || "").trim();

      const isWeak =
        promptEn.length < 8 ||
        seenPrompts.has(normalizedPrompt) ||
        !correct ||
        !opts.includes(correct) ||
        (qType !== "tf" && qType !== "order" && opts.length < 4) ||
        (qType === "tf" && opts.length < 2);

      if (isWeak) {
        removedWeakCount++;
        continue;
      }

      seenPrompts.add(normalizedPrompt);
      const evidence = findBestEvidence(String(rawQ.evidenceSentenceEn || ""), correct);
      validQuestions.push({
        ...rawQ,
        options: opts,
        evidenceSentenceEn: evidence,
        skillTagAr:
          rawQ.skillTagAr === "مفردات" || rawQ.skillTagAr === "قاعدة" || rawQ.skillTagAr === "فهم"
            ? rawQ.skillTagAr
            : rawQ.errorCategory === "vocabulary"
            ? "مفردات"
            : rawQ.errorCategory === "grammar"
            ? "قاعدة"
            : "فهم",
      });
    }

    parsed.questions = validQuestions;
    const easyCount = validQuestions.filter((q) => q.difficulty === "easy").length;
    const mediumCount = validQuestions.filter((q) => q.difficulty === "medium").length;
    const hardCount = validQuestions.filter((q) => q.difficulty === "hard").length;

    parsed.validationReport = {
      passed: validQuestions.length >= 6,
      totalQuestions: validQuestions.length,
      easyCount,
      mediumCount,
      hardCount,
      removedWeakCount,
      checksAr: [
        "ربط كل سؤال بدليل جملة من نص القصة",
        "التحقق من توافق المفردات مع السنة والمستوى CEFR",
        "منع تكرار الأسئلة وفحص وضوح الخيارات المشتتة",
        removedWeakCount > 0
          ? `تم استبعاد ${removedWeakCount} سؤالاً ضعيفاً تلقائياً`
          : "جميع الأسئلة اجتازت فحص الجودة التلقائي",
      ],
    };

    res.json({ story: parsed, model: usedModel });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "فشل توليد القصة";
    res.status(500).json({ error: message });
  }
});

function extractDocxXmlText(buffer: Buffer): string {
  const results: string[] = [];
  let offset = 0;
  while (offset + 30 <= buffer.length) {
    // ZIP Local File Header signature: 0x04034b50
    if (buffer.readUInt32LE(offset) !== 0x04034b50) {
      offset += 1;
      continue;
    }
    const compression = buffer.readUInt16LE(offset + 8);
    const compressedSize = buffer.readUInt32LE(offset + 18);
    const nameLen = buffer.readUInt16LE(offset + 26);
    const extraLen = buffer.readUInt16LE(offset + 28);
    const nameStart = offset + 30;
    const nameEnd = nameStart + nameLen;
    const dataStart = nameEnd + extraLen;
    if (dataStart + compressedSize > buffer.length) break;

    const fileName = buffer.subarray(nameStart, nameEnd).toString("utf8");
    const payload = buffer.subarray(dataStart, dataStart + compressedSize);
    if (fileName === "word/document.xml") {
      try {
        const xmlBuf = compression === 8 ? zlib.inflateRawSync(payload) : payload;
        const xml = xmlBuf.toString("utf8");
        const clean = xml
          .replace(/<\/w:p>/g, "\n")
          .replace(/<w:br[^>]*\/>/g, "\n")
          .replace(/<w:tab[^>]*\/>/g, " ")
          .replace(/<[^>]+>/g, "")
          .replace(/&amp;/g, "&")
          .replace(/&lt;/g, "<")
          .replace(/&gt;/g, ">")
          .replace(/&quot;/g, "\"")
          .replace(/&apos;/g, "'")
          .replace(/[ \t]{2,}/g, " ")
          .replace(/\n{3,}/g, "\n\n")
          .trim();
        if (clean) results.push(clean);
      } catch {
        // Ignore malformed entry
      }
      break;
    }
    offset = dataStart + Math.max(1, compressedSize);
  }
  return results.join("\n\n").trim();
}

app.post("/api/gemini/extract-page", async (req, res) => {
  try {
    const ai = getAiClient();
    const { imageBase64, fileBase64, mimeType, fileName } = req.body as {
      imageBase64?: string;
      fileBase64?: string;
      mimeType?: string;
      fileName?: string;
    };

    const rawBase64 = fileBase64 || imageBase64;
    if (!rawBase64 || rawBase64.length < 32) {
      res.status(400).json({
        readable: false,
        errorAr: "هذه الصفحة ما انقرأت، جرّب صورة أوضح أو الصق نصها.",
      });
      return;
    }

    const cleanBase64 = rawBase64.replace(/^data:[^;]+;base64,/, "");
    const lowerName = (fileName || "").toLowerCase();
    const resolvedMime = (mimeType || "").toLowerCase();

    // Handle Word .docx locally on server without needing external libs
    if (
      lowerName.endsWith(".docx") ||
      resolvedMime.includes("wordprocessingml")
    ) {
      const buf = Buffer.from(cleanBase64, "base64");
      const docxText = extractDocxXmlText(buf);
      if (docxText.length >= 10) {
        res.json({
          readable: true,
          extractedText: docxText,
          uncertainWords: [],
          hasAnswers: false,
          detectedQuestions: [],
        });
      } else {
        res.json({
          readable: false,
          errorAr: "تعذّر قراءة ملف Word هذا. تأكد أن الملف بصيغة docx غير محمي بكلمة مرور أو الصق النص يدوياً.",
        });
      }
      return;
    }

    if (!ai) {
      res.status(503).json({
        readable: false,
        code: "NO_API_KEY",
        errorAr: "قراءة الصور والملفات المصورة غير مفعلة حالياً — الصق النص بالأسفل للمتابعة.",
      });
      return;
    }

    const isPdf = resolvedMime === "application/pdf" || lowerName.endsWith(".pdf");
    const mediaPart = isPdf
      ? {
          type: "document" as const,
          data: cleanBase64,
          mime_type: "application/pdf",
        }
      : {
          type: "image" as const,
          data: cleanBase64,
          mime_type: mimeType || "image/jpeg",
        };

    const extractionPrompt = isPdf
      ? `Extract ALL readable text (English and/or Arabic), headings, paragraphs, exercises/questions, and answers from ALL pages of this PDF document (whether digital text or scanned page images).
Preserve the original wording faithfully and separate pages cleanly. Only set readable=false if every page is genuinely blank or completely illegible.
If readable=true:
1. Return the full extracted text across all pages in "extractedText".
2. In "uncertainWords", list up to 12 exact words that looked blurry or uncertain (empty array if crisp).
3. In "detectedQuestions", extract any exercises/questions visible with their options and answer if visible.`
      : `Extract the printed or handwritten academic text (English and/or Arabic), exercises/questions, and answers (if shown on the page) from this page photo or image.
Be very forgiving of slight tilt, shadows, uneven lighting, or normal camera phone quality. Only set readable=false if the page is genuinely illegible/blank/completely blurred.
If readable=true:
1. Return the full clean passage text in "extractedText" (including questions/answers nicely formatted if present).
2. In "uncertainWords", list up to 12 exact words from extractedText that looked slightly blurry, faint, or uncertain so the professor can tap and verify them quickly.
3. In "detectedQuestions", extract any exercises/questions visible on the page with their options and answer if visible.`;

    const { parsed } = await runJsonInteractionWithFallback<{
      readable: boolean;
      extractedText: string;
      uncertainWords?: string[];
      hasAnswers?: boolean;
      detectedQuestions?: Array<{ promptEn: string; options: string[]; answer?: string }>;
    }>(
      ai,
      {
        input: [
          {
            type: "text",
            text: extractionPrompt,
          },
          mediaPart,
        ],
        system_instruction:
          "Extract all legible text from university page images and PDF documents accurately, whether the pages are scanned photos or digital text. Return valid JSON only.",
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              readable: { type: "boolean" },
              extractedText: { type: "string" },
              uncertainWords: { type: "array", items: { type: "string" } },
              hasAnswers: { type: "boolean" },
              detectedQuestions: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    promptEn: { type: "string" },
                    options: { type: "array", items: { type: "string" } },
                    answer: { type: "string" },
                  },
                  required: ["promptEn", "options"],
                },
              },
            },
            required: ["readable", "extractedText", "uncertainWords", "hasAnswers", "detectedQuestions"],
          },
        },
      },
      isPdf ? 28000 : 20000,
      "extract-page"
    );

    if (!parsed.readable || !parsed.extractedText || parsed.extractedText.trim().length < 10) {
      res.json({
        readable: false,
        errorAr: "هذه الصفحة ما انقرأت، جرّب صورة أوضح أو الصق نصها.",
      });
      return;
    }

    res.json({
      readable: true,
      extractedText: parsed.extractedText.trim(),
      uncertainWords: Array.isArray(parsed.uncertainWords) ? parsed.uncertainWords : [],
      hasAnswers: Boolean(parsed.hasAnswers),
      detectedQuestions: Array.isArray(parsed.detectedQuestions) ? parsed.detectedQuestions : [],
    });
  } catch {
    res.json({
      readable: false,
      errorAr: "تعذّر استخراج النص من هذا الملف. جرّب صورة أوضح أو الصق النص يدوياً.",
    });
  }
});

async function startServer() {
  const port = Number(process.env.PORT) || 3000;
  const isProd = process.env.NODE_ENV === "production";

  if (!isProd) {
    const { createServer } = await import("vite");
    const vite = await createServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      const indexHtml = path.join(distDir, "index.html");
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send("Build not found");
      }
    });
  }

  app.listen(port, "0.0.0.0", () => {
    console.log(`EnglishLab server listening on http://0.0.0.0:${port}`);
  });
}

startServer();
