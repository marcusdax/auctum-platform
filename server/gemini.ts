import { GoogleGenAI } from "@google/genai";

export const GEMINI_MODELS = {
  CHAT_CARBON: "gemini-4-carbon",
  CHAT_NEON: "gemini-4-neon",
  CHAT_HYDROGEN: "gemini-4-hydrogen",
  CHAT_FAST: "gemini-3.1-flash-lite",
  DECISION: "gemini-decision-1",
  EMBEDDING: "gemini-embedding-2",
  IMAGE: "gemini-nano-banana-2.1",
  LIVE_VOICE: "gemini-3.8-live",
  LIVE_TRANSLATE: "gemini-3.5-live-translate-preview",
  LIVE_TRANSCRIBE: "gemini-3.5-transcribe-live",
  TRANSCRIBE: "gemini-3.5-transcribe",
} as const;

export const ALLOWED_CHAT_MODELS = new Set<string>([
  GEMINI_MODELS.CHAT_CARBON,
  GEMINI_MODELS.CHAT_NEON,
  GEMINI_MODELS.CHAT_HYDROGEN,
  GEMINI_MODELS.CHAT_FAST,
]);

function requireApiKey(): string {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured on the server.");
  }
  return apiKey;
}

export function getGeminiClient(): GoogleGenAI {
  return new GoogleGenAI({
    apiKey: requireApiKey(),
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

export function getDecisionsClient(): GoogleGenAI {
  return new GoogleGenAI({
    apiKey: requireApiKey(),
    apiVersion: "v1beta",
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

export function isGemini4Model(model: string): boolean {
  return model.startsWith("gemini-4-");
}
