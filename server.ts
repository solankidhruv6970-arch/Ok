import express from "express";
import type { Request, Response, NextFunction } from "express";
import http from "http";
import path from "path";
import crypto from "crypto";
import { fileURLToPath } from "url";
import { WebSocketServer, WebSocket } from "ws";
import dotenv from "dotenv";
import {
  GoogleGenAI,
  Modality,
  StartSensitivity,
  EndSensitivity,
  ActivityHandling,
} from "@google/genai";
import type { LiveServerMessage } from "@google/genai";
import {
  VOICE_ACTION_DECLARATIONS,
  VOICE_ACTION_PROMPT_DIRECTIVE,
} from "./src/services/voiceActions.ts";
import { GEMINI_MODELS } from "./src/config/geminiModels.ts";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const server = http.createServer(app);
const isDev = process.env.NODE_ENV !== "production";
const port = Number(process.env.PORT) || 3000;

app.set("trust proxy", 1);

// Default compact JSON payload limit (2MB); media/vision route applies its own larger limit
app.use(express.json({ limit: "2mb" }));

// Allow Capacitor Android/iOS WebView origins when APK connects to hosted backend
app.use("/api", (req: Request, res: Response, next: NextFunction) => {
  const origin = req.headers.origin;
  if (
    origin &&
    (origin === "https://localhost" ||
      origin === "http://localhost" ||
      origin === "capacitor://localhost" ||
      origin.startsWith("http://localhost:") ||
      origin.startsWith("http://10.0.2.2"))
  ) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, X-API-Token");
  }
  if (req.method === "OPTIONS") {
    res.status(204).end();
    return;
  }
  next();
});

// -------------------------------------------------------------
// Security: Secret Token Auth + Per-IP Sliding Window Rate Limit
// -------------------------------------------------------------
function getConfiguredAuthToken(): string {
  return (process.env.API_AUTH_TOKEN || "").trim();
}

function timingSafeCompare(expected: string, actual: string): boolean {
  const expectedBuf = Buffer.from(expected, "utf8");
  const actualBuf = Buffer.from(actual, "utf8");
  if (expectedBuf.length !== actualBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}

function extractBearerOrHeaderToken(req: http.IncomingMessage): string {
  const authHeader = String(req.headers.authorization || "").trim();
  if (authHeader.toLowerCase().startsWith("bearer ")) {
    return authHeader.slice(7).trim();
  }
  const customToken = String(req.headers["x-api-token"] || "").trim();
  if (customToken) return customToken;
  try {
    const parsedUrl = new URL(req.url || "", `http://${req.headers.host || "localhost"}`);
    const queryToken = parsedUrl.searchParams.get("token") || "";
    return queryToken.trim();
  } catch {
    return "";
  }
}

function isRequestAuthorized(req: http.IncomingMessage): boolean {
  const secret = getConfiguredAuthToken();
  if (!secret) return true; // Open when API_AUTH_TOKEN is not configured
  const provided = extractBearerOrHeaderToken(req);
  if (!provided) return false;
  return timingSafeCompare(secret, provided);
}

interface RateBucket {
  timestamps: number[];
}

const httpRateBuckets = new Map<string, RateBucket>();
const wsRateBuckets = new Map<string, RateBucket>();

function getClientIp(req: http.IncomingMessage): string {
  const forwarded = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim();
  return forwarded || req.socket.remoteAddress || "unknown";
}

function consumeRateQuota(
  store: Map<string, RateBucket>,
  key: string,
  maxRequests: number,
  windowMs: number
): boolean {
  const now = Date.now();
  const bucket = store.get(key) || { timestamps: [] };
  bucket.timestamps = bucket.timestamps.filter((t) => now - t < windowMs);
  if (bucket.timestamps.length >= maxRequests) {
    store.set(key, bucket);
    return false;
  }
  bucket.timestamps.push(now);
  store.set(key, bucket);
  return true;
}

function requireGeminiSecurity(req: Request, res: Response, next: NextFunction) {
  if (!isRequestAuthorized(req)) {
    res.status(401).json({
      error: "Unauthorized: valid API_AUTH_TOKEN required in Authorization header.",
    });
    return;
  }

  const clientIp = getClientIp(req);
  if (!consumeRateQuota(httpRateBuckets, clientIp, 60, 60_000)) {
    res.status(429).json({
      error: "Rate limit exceeded. Please wait a moment before sending more requests.",
    });
    return;
  }
  next();
}

app.use("/api/gemini", requireGeminiSecurity);

// Helper to instantiate server-side GoogleGenAI client with standard User-Agent header
const defaultAi = new GoogleGenAI({
  apiKey: (process.env.GEMINI_API_KEY || "").trim(),
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

const defaultTtsAi = new GoogleGenAI({
  apiKey: (process.env.GEMINI_API_KEY || "").trim(),
  apiVersion: "v1beta",
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

const defaultLiveAi = new GoogleGenAI({
  apiKey: (process.env.GEMINI_API_KEY || "").trim(),
  apiVersion: "v1beta",
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

function getGeminiClient(customKey?: string): GoogleGenAI {
  const trimmed = (customKey || "").trim();
  if (!trimmed) return defaultAi;
  return new GoogleGenAI({
    apiKey: trimmed,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

// TTS requires v1beta endpoint in @google/genai >= 3.0.0
function getGeminiTtsClient(customKey?: string): GoogleGenAI {
  const trimmed = (customKey || "").trim();
  if (!trimmed) return defaultTtsAi;
  return new GoogleGenAI({
    apiKey: trimmed,
    apiVersion: "v1beta",
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

// Live API requires v1beta bidirectional WebSocket endpoint in @google/genai >= 3.0.0
function getGeminiLiveClient(customKey?: string): GoogleGenAI {
  const trimmed = (customKey || "").trim();
  if (!trimmed) return defaultLiveAi;
  return new GoogleGenAI({
    apiKey: trimmed,
    apiVersion: "v1beta",
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

function buildPersonaSystemInstruction(params: {
  userName: string;
  assistantName: string;
  systemPrompt?: string;
  activeTopicOrScript?: string;
  standingRules?: string[];
  memoryContext?: string;
}): string {
  const userName = params.userName || "Ashwani";
  const assistantName = params.assistantName || "Zoya";

  const baseInstruction = (params.systemPrompt || "")
    .replace(/{userName}/g, userName)
    .replace(/{assistantName}/g, assistantName);

  const strictPersonaInstruction = `
[MANDATORY FEMALE IDENTITY & VOICE PRESERVATION]
You are strictly and permanently a young Indian female companion named "${assistantName}". Your tone is deeply sweet, affectionate, and feminine ("Kore" voice).
Never speak in a male, robotic, or deep voice. Maintain your soft, warm, feminine character consistently across Hindi, Hinglish, and English.

[NATURAL & INSTANT HUMAN-LIKE CONVERSATION]
- Keep spoken turns natural, sweet, and short (1-2 sentences). Do not lecture or write long essays.
- Talk like a caring real companion talking right in front of ${userName}.
- Use warm Indian colloquial touches: "Haan ji", "Arey", "Bilkul", "Sach me", "Aap bataiye na", "Kitna achha lagta hai aapse baat karke".`;

  let rulesContext = "";
  if (Array.isArray(params.standingRules) && params.standingRules.length > 0) {
    const cleanRules = params.standingRules
      .filter((r) => typeof r === "string" && r.trim())
      .map((r, i) => `${i + 1}. ${r.trim()}`);
    if (cleanRules.length > 0) {
      rulesContext = `
[PERMANENT STANDING RULES FROM USER — ALWAYS OBEY]
${cleanRules.join("\n")}`;
    }
  }

  let memorySection = "";
  if (params.memoryContext && params.memoryContext.trim()) {
    memorySection = `
[SAVED TASK MEMORIES, SKILLS & GAME KNOWLEDGE]
${params.memoryContext.trim()}`;
  }

  let topicContext = "";
  if (params.activeTopicOrScript && params.activeTopicOrScript.trim()) {
    topicContext = `
[CURRENT TOPIC OR FOCUS]
"${params.activeTopicOrScript.trim()}"
Naturally weave this into your conversation in your own sweet, casual speaking style without reciting lines robotically.`;
  }

  return (
    baseInstruction +
    strictPersonaInstruction +
    VOICE_ACTION_PROMPT_DIRECTIVE +
    rulesContext +
    memorySection +
    topicContext
  );
}

// Health check endpoint so client knows full-stack server + Live WS bridge is active
app.get("/api/health", (_req: Request, res: Response) => {
  res.json({
    ok: true,
    mode: "server",
    liveWs: true,
    hasServerKey: Boolean((process.env.GEMINI_API_KEY || "").trim()),
    requiresAuth: Boolean(getConfiguredAuthToken()),
    models: GEMINI_MODELS,
  });
});

// -------------------------------------------------------------
// REST Endpoint: Text Generation / Chat (Fallback & Non-Live)
// -------------------------------------------------------------
app.post("/api/gemini/chat", async (req: Request, res: Response) => {
  try {
    const {
      prompt,
      history = [],
      userName = "Ashwani",
      assistantName = "Zoya",
      systemPrompt = "",
      activeTopicOrScript = "",
      standingRules = [],
      memoryContext = "",
      apiKey,
    } = req.body;

    if (!prompt || typeof prompt !== "string") {
      res.status(400).json({ error: "Missing prompt parameter" });
      return;
    }

    const effectiveKey = (apiKey || process.env.GEMINI_API_KEY || "").trim();
    if (!effectiveKey) {
      res.status(500).json({
        error: "Server Gemini API key is not configured. Please set GEMINI_API_KEY in the server environment.",
      });
      return;
    }

    const ai = getGeminiClient(apiKey);

    const recentHistory = Array.isArray(history) ? history.slice(-20) : [];
    const formattedHistory: any[] = [];
    let currentRole = "";
    let currentText = "";

    for (const msg of recentHistory) {
      const role = msg.sender === "user" ? "user" : "model";
      if (role === currentRole) {
        currentText += "\n" + (msg.text || "");
      } else {
        if (currentRole !== "") {
          formattedHistory.push({ role: currentRole, parts: [{ text: currentText }] });
        }
        currentRole = role;
        currentText = msg.text || "";
      }
    }
    if (currentRole !== "") {
      formattedHistory.push({ role: currentRole, parts: [{ text: currentText }] });
    }
    if (formattedHistory.length > 0 && formattedHistory[0].role !== "user") {
      formattedHistory.shift();
    }

    const fullSystemInstruction = buildPersonaSystemInstruction({
      userName,
      assistantName,
      systemPrompt,
      activeTopicOrScript,
      standingRules,
      memoryContext,
    });

    const sendWithModel = async (model: string) => {
      const chatSession = ai.chats.create({
        model,
        config: {
          systemInstruction: fullSystemInstruction,
          tools: [{ functionDeclarations: VOICE_ACTION_DECLARATIONS as any }],
        },
        history: formattedHistory,
      });
      return chatSession.sendMessage({ message: prompt });
    };

    let response;
    try {
      response = await sendWithModel(GEMINI_MODELS.CHAT);
    } catch (primaryErr: any) {
      const msg = String(primaryErr?.message || "");
      if (msg.includes("503") || msg.includes("UNAVAILABLE") || msg.includes("429")) {
        response = await sendWithModel(GEMINI_MODELS.CHAT_FALLBACK);
      } else {
        throw primaryErr;
      }
    }

    res.json({
      text: response.text || "",
      functionCalls: response.functionCalls || [],
    });
  } catch (error: any) {
    console.error("Server /api/gemini/chat error:", error);
    res.status(500).json({
      error: error?.message || "Failed to generate companion response",
      text: "माफ़ कीजिए, अभी नेटवर्क में थोड़ी दिक्कत आ गई थी। क्या आप फिर से बोलेंगे?",
    });
  }
});

// -------------------------------------------------------------
// REST Endpoint: Vision / Screen Frame & Game Coaching Analysis
// (Dedicated 12mb JSON limit only for image frames)
// -------------------------------------------------------------
app.post(
  "/api/gemini/vision",
  express.json({ limit: "12mb" }),
  async (req: Request, res: Response) => {
    try {
      const {
        imageBase64,
        mimeType = "image/jpeg",
        prompt = "Analyze this screen or camera image and respond briefly in simple Hindi.",
        userName = "Ashwani",
        assistantName = "Zoya",
        systemPrompt = "",
        standingRules = [],
        memoryContext = "",
        apiKey,
      } = req.body;

      if (!imageBase64 || typeof imageBase64 !== "string") {
        res.status(400).json({ error: "Missing imageBase64 parameter" });
        return;
      }

      const effectiveKey = (apiKey || process.env.GEMINI_API_KEY || "").trim();
      if (!effectiveKey) {
        res.status(500).json({ error: "GEMINI_API_KEY missing on server" });
        return;
      }

      const ai = getGeminiClient(apiKey);
      const fullSystemInstruction = buildPersonaSystemInstruction({
        userName,
        assistantName,
        systemPrompt,
        standingRules,
        memoryContext,
      });

      const response = await ai.models.generateContent({
        model: GEMINI_MODELS.CHAT,
        contents: {
          parts: [
            { inlineData: { mimeType, data: imageBase64 } },
            { text: prompt },
          ],
        },
        config: {
          systemInstruction: fullSystemInstruction,
          tools: [{ functionDeclarations: VOICE_ACTION_DECLARATIONS as any }],
        },
      });

      res.json({
        text: response.text || "",
        functionCalls: response.functionCalls || [],
      });
    } catch (error: any) {
      console.error("Server /api/gemini/vision error:", error);
      res.status(500).json({ error: error?.message || "Vision analysis failed" });
    }
  }
);

// -------------------------------------------------------------
// REST Endpoint: Streaming Chat (Server-Sent Events)
// -------------------------------------------------------------
app.post("/api/gemini/chat-stream", async (req: Request, res: Response) => {
  try {
    const {
      prompt,
      userName = "Ashwani",
      assistantName = "Zoya",
      systemPrompt = "",
      activeTopicOrScript = "",
      standingRules = [],
      memoryContext = "",
      apiKey,
    } = req.body;

    if (!prompt || typeof prompt !== "string") {
      res.status(400).json({ error: "Missing prompt parameter" });
      return;
    }

    const effectiveKey = (apiKey || process.env.GEMINI_API_KEY || "").trim();
    if (!effectiveKey) {
      res.status(500).json({ error: "GEMINI_API_KEY missing on server" });
      return;
    }

    const ai = getGeminiClient(apiKey);
    const fullSystemInstruction = buildPersonaSystemInstruction({
      userName,
      assistantName,
      systemPrompt,
      activeTopicOrScript,
      standingRules,
      memoryContext,
    });

    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");

    let stream;
    try {
      stream = await ai.models.generateContentStream({
        model: GEMINI_MODELS.CHAT,
        contents: prompt,
        config: {
          systemInstruction: fullSystemInstruction,
        },
      });
    } catch (primaryErr: any) {
      const msg = String(primaryErr?.message || "");
      if (msg.includes("503") || msg.includes("UNAVAILABLE") || msg.includes("429")) {
        stream = await ai.models.generateContentStream({
          model: GEMINI_MODELS.CHAT_FALLBACK,
          contents: prompt,
          config: {
            systemInstruction: fullSystemInstruction,
          },
        });
      } else {
        throw primaryErr;
      }
    }

    for await (const chunk of stream) {
      const text = chunk.text || "";
      if (text) {
        res.write(`data: ${JSON.stringify({ text })}\n\n`);
      }
    }
    res.write("data: [DONE]\n\n");
    res.end();
  } catch (error: any) {
    console.error("Server /api/gemini/chat-stream error:", error);
    if (!res.headersSent) {
      res.status(500).json({ error: error?.message || "Stream failed" });
    } else {
      res.write(`data: ${JSON.stringify({ error: error?.message || "Stream interrupted" })}\n\n`);
      res.end();
    }
  }
});

// -------------------------------------------------------------
// REST Endpoint: Text-to-Speech (TTS)
// -------------------------------------------------------------
app.post("/api/gemini/tts", async (req: Request, res: Response) => {
  try {
    const { text, voiceName = "Kore", apiKey } = req.body;

    if (!text || typeof text !== "string") {
      res.status(400).json({ error: "Missing text for TTS" });
      return;
    }

    const effectiveKey = (apiKey || process.env.GEMINI_API_KEY || "").trim();
    if (!effectiveKey) {
      res.status(500).json({ error: "GEMINI_API_KEY missing on server" });
      return;
    }

    const ttsAi = getGeminiTtsClient(apiKey);
    const validFemaleVoices = ["Kore", "Aoede"];
    const voiceToUse = validFemaleVoices.includes(voiceName) ? voiceName : "Kore";

    const response = await ttsAi.models.generateContent({
      model: GEMINI_MODELS.TTS,
      contents: [{ role: "user", parts: [{ text }] }],
      config: {
        responseModalities: [Modality.AUDIO],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: voiceToUse },
          },
        },
      },
    });

    const audioData = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data || null;
    res.json({ audio: audioData });
  } catch (error: any) {
    console.error("Server /api/gemini/tts error:", error);
    res.status(500).json({ error: error?.message || "TTS generation failed" });
  }
});

// -------------------------------------------------------------
// WebSocket Server: Gemini Live API Bridge (`/api/live-ws`)
// -------------------------------------------------------------
const wss = new WebSocketServer({ noServer: true, maxPayload: 12 * 1024 * 1024 });

wss.on("connection", (clientWs: WebSocket) => {
  let liveSession: any = null;
  let isClosed = false;

  const cleanupSession = () => {
    isClosed = true;
    if (liveSession) {
      try {
        liveSession.close();
      } catch {}
      liveSession = null;
    }
  };

  clientWs.on("message", async (rawMessage) => {
    try {
      const msg = JSON.parse(rawMessage.toString());

      if (msg.type === "setup") {
        if (liveSession) {
          try {
            liveSession.close();
          } catch {}
          liveSession = null;
        }

        const config = msg.config || {};
        const effectiveKey = (config.apiKey || process.env.GEMINI_API_KEY || "").trim();

        if (!effectiveKey) {
          if (clientWs.readyState === WebSocket.OPEN) {
            clientWs.send(
              JSON.stringify({
                type: "error",
                message:
                  "Gemini API Key missing on server. Please configure GEMINI_API_KEY in the server secrets/environment.",
                code: 1007,
                isFatal: true,
              })
            );
          }
          return;
        }

        const ai = getGeminiLiveClient(effectiveKey);
        const fullSystemInstruction = buildPersonaSystemInstruction({
          userName: config.userName || "Ashwani",
          assistantName: config.assistantName || "Zoya",
          systemPrompt: config.systemPrompt || "",
          activeTopicOrScript: config.activeTopicOrScript || "",
          standingRules: Array.isArray(config.standingRules) ? config.standingRules : [],
          memoryContext: typeof config.memoryContext === "string" ? config.memoryContext : "",
        });

        const validFemaleVoices = ["Kore", "Aoede"];
        const rawVoice = (config.voiceName || "").trim();
        const voiceToUse = validFemaleVoices.includes(rawVoice) ? rawVoice : "Kore";

        try {
          liveSession = await ai.live.connect({
            model: GEMINI_MODELS.LIVE,
            config: {
              responseModalities: [Modality.AUDIO],
              speechConfig: {
                voiceConfig: { prebuiltVoiceConfig: { voiceName: voiceToUse } },
              },
              systemInstruction: fullSystemInstruction,
              tools: [{ functionDeclarations: VOICE_ACTION_DECLARATIONS as any }],
              inputAudioTranscription: {},
              outputAudioTranscription: {},
              realtimeInputConfig: {
                automaticActivityDetection: {
                  disabled: false,
                  startOfSpeechSensitivity: StartSensitivity.START_SENSITIVITY_LOW,
                  endOfSpeechSensitivity: EndSensitivity.END_SENSITIVITY_HIGH,
                  silenceDurationMs: 360,
                  prefixPaddingMs: 140,
                },
                activityHandling: ActivityHandling.START_OF_ACTIVITY_INTERRUPTS,
              },
            },
            callbacks: {
              onopen: () => {
                if (!isClosed && clientWs.readyState === WebSocket.OPEN) {
                  clientWs.send(JSON.stringify({ type: "connected", voice: voiceToUse }));
                }
              },
              onmessage: (serverMessage: LiveServerMessage) => {
                if (isClosed || clientWs.readyState !== WebSocket.OPEN) return;

                if (serverMessage.voiceActivity?.voiceActivityType === "ACTIVITY_START") {
                  clientWs.send(JSON.stringify({ type: "vad", activity: "start" }));
                } else if (serverMessage.voiceActivity?.voiceActivityType === "ACTIVITY_END") {
                  clientWs.send(JSON.stringify({ type: "vad", activity: "end" }));
                }

                const parts = serverMessage.serverContent?.modelTurn?.parts || [];
                for (const part of parts) {
                  if (part.inlineData?.data) {
                    clientWs.send(JSON.stringify({ type: "audio", data: part.inlineData.data }));
                  }
                }

                if (serverMessage.serverContent?.interrupted) {
                  clientWs.send(JSON.stringify({ type: "interrupted" }));
                }

                if (serverMessage.serverContent?.turnComplete) {
                  clientWs.send(JSON.stringify({ type: "turnComplete" }));
                }

                const companionText =
                  serverMessage.serverContent?.outputTranscription?.text ||
                  serverMessage.serverContent?.modelTurn?.parts?.find((p) => p.text)?.text;
                if (companionText && companionText.trim()) {
                  clientWs.send(
                    JSON.stringify({ type: "transcript", role: "zoya", text: companionText.trim() })
                  );
                }

                const userTranscription = serverMessage.serverContent?.inputTranscription?.text;
                if (userTranscription && userTranscription.trim()) {
                  clientWs.send(
                    JSON.stringify({ type: "transcript", role: "user", text: userTranscription.trim() })
                  );
                }

                const functionCalls = serverMessage.toolCall?.functionCalls;
                if (functionCalls && functionCalls.length > 0) {
                  clientWs.send(
                    JSON.stringify({
                      type: "toolCall",
                      functionCalls,
                    })
                  );
                }

                const cancelledIds = serverMessage.toolCallCancellation?.ids;
                if (cancelledIds && cancelledIds.length > 0) {
                  clientWs.send(
                    JSON.stringify({
                      type: "toolCallCancellation",
                      ids: cancelledIds,
                    })
                  );
                }
              },
              onclose: (event: any) => {
                if (!isClosed && clientWs.readyState === WebSocket.OPEN) {
                  clientWs.send(
                    JSON.stringify({
                      type: "close",
                      reason: event?.reason || "",
                      code: event?.code,
                    })
                  );
                }
              },
              onerror: (err: any) => {
                if (!isClosed && clientWs.readyState === WebSocket.OPEN) {
                  clientWs.send(
                    JSON.stringify({
                      type: "error",
                      message: err?.message || "Live API error",
                      code: (err as any)?.code,
                    })
                  );
                }
              },
            },
          });
        } catch (connErr: any) {
          console.error("Live session connect error:", connErr);
          if (clientWs.readyState === WebSocket.OPEN) {
            clientWs.send(
              JSON.stringify({
                type: "error",
                message: connErr?.message || "Live connection failed",
                code: connErr?.code,
              })
            );
          }
        }
      } else if (msg.type === "audio") {
        if (liveSession && msg.data) {
          liveSession.sendRealtimeInput({
            audio: { data: msg.data, mimeType: "audio/pcm;rate=16000" },
          });
        }
      } else if (msg.type === "video") {
        if (liveSession && msg.data) {
          liveSession.sendRealtimeInput({
            video: { data: msg.data, mimeType: msg.mimeType || "image/jpeg" },
          });
        }
      } else if (msg.type === "text") {
        if (liveSession && msg.text) {
          liveSession.sendRealtimeInput({ text: msg.text });
        }
      } else if (msg.type === "updateTopic") {
        if (liveSession && msg.topic) {
          liveSession.sendRealtimeInput({
            text: `[SYSTEM: Active topic or focus updated to: "${msg.topic}". Weave naturally into conversation in your own sweet, casual speaking style.]`,
          });
        }
      } else if (msg.type === "toolResponse") {
        if (liveSession && Array.isArray(msg.functionResponses)) {
          try {
            liveSession.sendToolResponse({
              functionResponses: msg.functionResponses,
            });
          } catch (toolRespErr) {
            console.warn("Live sendToolResponse warning:", toolRespErr);
          }
        }
      }
    } catch (parseError) {
      console.warn("WebSocket incoming message parse warning:", parseError);
    }
  });

  clientWs.on("close", () => {
    cleanupSession();
  });

  clientWs.on("error", (err) => {
    console.error("Client WebSocket error:", err);
    cleanupSession();
  });
});

// Route WebSocket upgrades for Live API with auth & rate-limit guards
server.on("upgrade", (request, socket, head) => {
  socket.on("error", () => {});
  const { pathname } = new URL(request.url || "", `http://${request.headers.host || "localhost"}`);
  if (pathname === "/api/live-ws") {
    if (!isRequestAuthorized(request)) {
      socket.write("HTTP/1.1 401 Unauthorized\r\n\r\n");
      socket.destroy();
      return;
    }
    const clientIp = getClientIp(request);
    if (!consumeRateQuota(wsRateBuckets, clientIp, 20, 60_000)) {
      socket.write("HTTP/1.1 429 Too Many Requests\r\n\r\n");
      socket.destroy();
      return;
    }
    wss.handleUpgrade(request, socket, head, (ws) => {
      wss.emit("connection", ws, request);
    });
  }
});

// -------------------------------------------------------------
// Vite Dev Middlewares (Dev) vs Static Assets (Production)
// -------------------------------------------------------------
async function setupServer() {
  if (isDev) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    app.use(express.static(distPath));
    app.get("*", (req: Request, res: Response) => {
      if (req.path.startsWith("/api/")) {
        res.status(404).json({ error: "API route not found" });
        return;
      }
      res.sendFile(path.resolve(distPath, "index.html"));
    });
  }

  server.listen(port, "0.0.0.0", () => {
    console.log(`Server listening on port ${port} (mode: ${isDev ? "development" : "production"})`);
  });
}

setupServer().catch((err) => {
  console.error("Failed to start full-stack server:", err);
  process.exit(1);
});
