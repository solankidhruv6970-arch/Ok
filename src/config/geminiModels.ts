const readEnv = (key: string, fallback: string): string => {
  if (typeof process !== "undefined" && process.env && process.env[key]) {
    return String(process.env[key]).trim();
  }
  return fallback;
};

export const GEMINI_MODELS = {
  // Real-time bidirectional voice & vision (v1beta Live API)
  LIVE: readEnv("GEMINI_LIVE_MODEL", "gemini-4-live"),
  // Primary chat & reasoning model
  CHAT: readEnv("GEMINI_CHAT_MODEL", "gemini-4-hydrogen"),
  // Lightweight fallback model on transient 503/429
  CHAT_FALLBACK: readEnv("GEMINI_CHAT_FALLBACK_MODEL", "gemini-3.1-flash-lite"),
  // Low-latency Text-to-Speech model (v1beta)
  TTS: readEnv("GEMINI_TTS_MODEL", "gemini-3.8-flash-lite-tts"),
} as const;
