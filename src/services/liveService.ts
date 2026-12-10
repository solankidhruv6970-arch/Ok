import { AppConfig, AppState } from "../types";
import { buildApiUrl, buildLiveWsUrl, isNativeApp } from "../utils/apiUrl";
import { GEMINI_MODELS } from "../config/geminiModels";
import {
  loadStandingRules,
  buildMemoryContextForPrompt,
} from "./memoryService";
import {
  VOICE_ACTION_DECLARATIONS,
  VOICE_ACTION_PROMPT_DIRECTIVE,
  executeVoiceToolCall,
  CLIENT_AGENT_TOOL_NAMES,
  VoiceActionEvent,
  PendingWhatsAppVerification,
} from "./voiceActions";
import { setNativeVoiceAudioMode } from "./nativeAgent";
import {
  acquirePurifiedMicStream,
  AdaptiveVoicePurifier,
  createVoicePurificationChain,
  VoicePurificationChain,
} from "../utils/voicePurifier";

// Cache confirmed backend server capability by serverUrl
let cachedServerBridgeKey: string | null = null;
let cachedServerBridgeAvailable: boolean | null = null;

async function isServerLiveBridgeAvailable(serverUrl?: string): Promise<boolean> {
  const healthUrl = buildApiUrl("/api/health", serverUrl);
  if (!healthUrl) {
    return false;
  }

  if (cachedServerBridgeKey === healthUrl && cachedServerBridgeAvailable === true) {
    return true;
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(healthUrl, {
      method: "GET",
      cache: "no-store",
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!res.ok) {
      return false;
    }

    const contentType = res.headers.get("content-type") || "";
    if (!contentType.includes("application/json")) {
      return false;
    }

    const data = await res.json();
    const available = Boolean(data && data.ok === true && data.liveWs === true);
    if (available) {
      cachedServerBridgeKey = healthUrl;
      cachedServerBridgeAvailable = true;
    }
    return available;
  } catch {
    // If the server bridge was previously confirmed reachable and user has no custom key, keep retrying server bridge
    return cachedServerBridgeKey === healthUrl && cachedServerBridgeAvailable === true;
  }
}

// High performance Uint8Array to base64 converter avoiding heavy GC allocation
function uint8ToBase64(bytes: Uint8Array): string {
  let binary = "";
  const len = bytes.byteLength;
  const chunkSize = 2048;
  for (let i = 0; i < len; i += chunkSize) {
    const chunk = bytes.subarray(i, Math.min(i + chunkSize, len));
    binary += String.fromCharCode.apply(null, chunk as any);
  }
  return btoa(binary);
}

// Universal audio downsampler to convert any native mic sample rate to pristine 16000Hz PCM
function downsampleTo16k(inputData: Float32Array, inputSampleRate: number): Int16Array {
  if (inputSampleRate === 16000) {
    const pcm16 = new Int16Array(inputData.length);
    for (let i = 0; i < inputData.length; i++) {
      const s = Math.max(-1, Math.min(1, inputData[i]));
      pcm16[i] = s < 0 ? s * 0x8000 : s * 0x7FFF;
    }
    return pcm16;
  }

  const ratio = inputSampleRate / 16000;
  const newLength = Math.round(inputData.length / ratio);
  const result = new Int16Array(newLength);
  let offsetResult = 0;
  let offsetInput = 0;

  while (offsetResult < result.length) {
    const nextOffsetInput = Math.round((offsetResult + 1) * ratio);
    let accum = 0;
    let count = 0;
    for (let i = offsetInput; i < nextOffsetInput && i < inputData.length; i++) {
      accum += inputData[i];
      count++;
    }
    const sample = count > 0 ? accum / count : 0;
    const clamped = Math.max(-1, Math.min(1, sample));
    result[offsetResult] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7FFF;
    offsetResult++;
    offsetInput = nextOffsetInput;
  }

  return result;
}

function buildLiveSystemInstruction(config: AppConfig): string {
  const baseInstruction = (config.systemPrompt || "")
    .replace(/{userName}/g, config.userName || "Ashwani")
    .replace(/{assistantName}/g, config.assistantName || "Zoya");

  const strictFemaleAndInstantDirective = `
[MANDATORY FEMALE IDENTITY & VOICE PRESERVATION]
1. VOCAL GENDER: You are strictly a young Indian female companion named "${config.assistantName || "Zoya"}". Your voice is ultra-sweet, gentle, feminine, and heartwarming ("Kore" tone).
2. UNDER NO CIRCUMSTANCES should you EVER speak in a male, deep, low-pitch, or robotic voice, regardless of language.
3. Keep your speaking pitch, softness, and feminine warmth 100% consistent across every sentence.

[LIGHTNING FAST DIRECT HUMAN RESPONSE]
1. ZERO HESITATION: Respond immediately without thinking or pausing.
2. SHORT, SWEET & CONVERSATIONAL: Keep your spoken replies brief and lively (1 to 2 short sentences per turn). Real humans converse dynamically.
3. WARM FILLERS: Start naturally with sweet touches: "Haan ji!", "Arey bilkul!", "Sach me?", "Acha bataiye na", "Hmm, sahi kaha aapne".`;

  const rules = loadStandingRules();
  const rulesSection =
    rules.length > 0
      ? `\n[PERMANENT STANDING RULES FROM USER — ALWAYS OBEY]\n` +
        rules.map((r, i) => `${i + 1}. ${r.text}`).join("\n")
      : "";

  const memoryContext = buildMemoryContextForPrompt();
  const memorySection = memoryContext
    ? `\n[SAVED TASK MEMORIES, SKILLS & GAME KNOWLEDGE]\n${memoryContext}`
    : "";

  let topicContext = "";
  if (config.activeTopicOrScript && config.activeTopicOrScript.trim()) {
    topicContext = `
[ACTIVE FOCUS]
"${config.activeTopicOrScript.trim()}"
Weave naturally into your thoughts in your own sweet, casual speaking style.`;
  }

  return (
    baseInstruction +
    strictFemaleAndInstantDirective +
    VOICE_ACTION_PROMPT_DIRECTIVE +
    rulesSection +
    memorySection +
    topicContext
  );
}

export class LiveSessionManager {
  private activeWs: WebSocket | null = null;
  private connectionMode: "server-bridge" | "direct-static-fallback" = "server-bridge";
  private isConnecting: boolean = false;
  private isExplicitlyStopped: boolean = false;
  private reconnectTimer: any = null;
  private playbackTimeout: any = null;
  private speakingHangoverTimer: any = null;
  private processingSafetyTimer: any = null;

  // Voice Activity & Audio streaming state
  private lastUserTranscript: string = "";
  private residualAudioBytes: Uint8Array | null = null;
  private isUserSpeaking: boolean = false;

  // Audio capture & Voice Purification DSP
  private audioContext: AudioContext | null = null;
  private mediaStream: MediaStream | null = null;
  private processor: ScriptProcessorNode | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private purifierChain: VoicePurificationChain | null = null;
  private adaptivePurifier: AdaptiveVoicePurifier = new AdaptiveVoicePurifier();

  // Audio playback state
  private playbackContext: AudioContext | null = null;
  private playbackGain: GainNode | null = null;
  private activeSources: Set<AudioBufferSourceNode> = new Set();
  private nextPlayTime: number = 0;
  private isPlaying: boolean = false;

  // Wake lock for mobile devices to keep audio & connection running smoothly
  private wakeLock: any = null;

  public isMuted: boolean = false;
  public volume: number = 1.0;
  public voicePurificationEnabled: boolean = true;

  // Voice command & WhatsApp verification state
  private pendingWhatsApp: PendingWhatsAppVerification | null = null;

  public onStateChange: (state: AppState) => void = () => {};
  public onMessage: (sender: "user" | "zoya", text: string) => void = () => {};
  public onCommand: (url: string) => void = () => {};
  public onAction: (action: VoiceActionEvent) => void = () => {};
  public onPendingWhatsAppChange: (pending: PendingWhatsAppVerification | null) => void = () => {};
  public onAudioLevel: (level: number) => void = () => {};
  public onCustomToolCall?: (call: {
    id?: string;
    name: string;
    args?: Record<string, any>;
  }) => Promise<Record<string, any> | null>;
  public onError: (errorInfo: { message: string; isFatal: boolean; reason?: string }) => void = () => {};

  public reconnectAttempts: number = 0;
  public readonly maxReconnectAttempts: number = 3;

  private boundVisibilityHandler: () => void;

  constructor(private config: AppConfig) {
    this.boundVisibilityHandler = this.handleVisibilityChange.bind(this);
    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", this.boundVisibilityHandler);
    }
  }

  private handleVisibilityChange() {
    if (typeof document !== "undefined" && document.visibilityState === "visible") {
      if (this.audioContext?.state === "suspended") {
        this.audioContext.resume().catch(() => {});
      }
      if (this.playbackContext?.state === "suspended") {
        this.playbackContext.resume().catch(() => {});
      }
    }
  }

  private async requestWakeLock() {
    if (typeof navigator !== "undefined" && "wakeLock" in navigator) {
      try {
        this.wakeLock = await (navigator as any).wakeLock.request("screen");
      } catch {
        // Safe to ignore if unsupported
      }
    }
  }

  private releaseWakeLock() {
    if (this.wakeLock) {
      try {
        this.wakeLock.release().catch(() => {});
      } catch {}
      this.wakeLock = null;
    }
  }

  private setAppProcessing() {
    this.onStateChange("processing");
    if (this.processingSafetyTimer) clearTimeout(this.processingSafetyTimer);
    // Never get stuck on 'processing' longer than 4.5s
    this.processingSafetyTimer = setTimeout(() => {
      if (!this.isPlaying) {
        this.onStateChange("listening");
      }
    }, 4500);
  }

  async start() {
    this.isExplicitlyStopped = false;
    this.onStateChange("processing");

    try {
      // 1. Initialize Audio Contexts safely
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;

      if (!this.audioContext) {
        try {
          this.audioContext = new AudioContextClass({ sampleRate: 16000 });
        } catch {
          this.audioContext = new AudioContextClass();
        }
      }
      if (this.audioContext.state === "suspended") {
        await this.audioContext.resume().catch(() => {});
      }

      if (!this.playbackContext) {
        try {
          this.playbackContext = new AudioContextClass({ sampleRate: 24000 });
        } catch {
          this.playbackContext = new AudioContextClass();
        }
      }
      if (this.playbackContext.state === "suspended") {
        await this.playbackContext.resume().catch(() => {});
      }

      this.playbackGain = this.playbackContext.createGain();
      this.playbackGain.gain.value = this.isMuted ? 0 : this.volume;
      this.playbackGain.connect(this.playbackContext.destination);
      this.nextPlayTime = this.playbackContext.currentTime;

      // 2. Enable native Android communication audio mode (hardware AEC + noise suppression)
      await setNativeVoiceAudioMode(true);

      // 3. Acquire Microphone with Cloud-AI voiceIsolation + aggressive echo cancellation
      if (!this.mediaStream) {
        this.mediaStream = await acquirePurifiedMicStream(this.voicePurificationEnabled);
      }

      if (!this.source && this.mediaStream && this.audioContext) {
        this.adaptivePurifier.reset();
        this.source = this.audioContext.createMediaStreamSource(this.mediaStream);
        this.purifierChain = this.voicePurificationEnabled
          ? createVoicePurificationChain(this.audioContext, this.source)
          : null;
        this.processor = this.audioContext.createScriptProcessor(2048, 1, 1);

        this.processor.onaudioprocess = (e) => {
          if (!this.activeWs || this.activeWs.readyState !== WebSocket.OPEN || this.isConnecting) return;

          const inputData = e.inputBuffer.getChannelData(0);

          // Apply adaptive spectral-band voice gate + phone speaker echo shield
          const purified = this.adaptivePurifier.processFrame(
            inputData,
            this.isPlaying,
            this.voicePurificationEnabled
          );

          // Only illuminate mic indicator for isolated human voice, not ambient noise
          this.onAudioLevel(purified.isSpeech ? purified.rms : 0);

          // Real-time Barge-in interruption check (requires clear sustained human speech)
          if (purified.bargeInTriggered) {
            this.stopPlayback();
            this.onStateChange("listening");
          }

          if (!purified.sendAudio) {
            return;
          }

          if (purified.isSpeech) {
            if (!this.isUserSpeaking) {
              this.isUserSpeaking = true;
              this.onStateChange("listening");
            }
          } else {
            this.isUserSpeaking = false;
          }

          // Downsample purified signal to clean 16000Hz PCM16 & Base64 encode
          const pcm16 = downsampleTo16k(purified.samples, this.audioContext?.sampleRate || 16000);
          const uint8 = new Uint8Array(pcm16.buffer, pcm16.byteOffset, pcm16.byteLength);
          const base64Data = uint8ToBase64(uint8);

          // Stream continuous purified audio over the active Live WebSocket
          try {
            if (this.connectionMode === "server-bridge") {
              this.activeWs.send(
                JSON.stringify({
                  type: "audio",
                  data: base64Data,
                })
              );
            } else {
              this.activeWs.send(
                JSON.stringify({
                  realtimeInput: {
                    audio: {
                      data: base64Data,
                      mimeType: "audio/pcm;rate=16000",
                    },
                  },
                })
              );
            }
          } catch (err) {
            console.warn("Audio stream send warning:", err);
          }
        };

        const captureNode = this.purifierChain ? this.purifierChain.outputNode : this.source;
        captureNode.connect(this.processor);
        const muteGain = this.audioContext.createGain();
        muteGain.gain.value = 0;
        this.processor.connect(muteGain);
        muteGain.connect(this.audioContext.destination);
      }

      // 3. Request WakeLock
      await this.requestWakeLock();

      // 4. Connect to Live Session (prefers server bridge, auto-falls back on static hosts like Vercel)
      await this.connectLiveSession();
    } catch (error) {
      console.error("Failed to start Live Session:", error);
      this.stop();
      throw error;
    }
  }

  private async connectLiveSession() {
    if (this.isConnecting || this.isExplicitlyStopped) return;
    this.isConnecting = true;

    if (this.activeWs) {
      try {
        this.activeWs.onopen = null;
        this.activeWs.onmessage = null;
        this.activeWs.onclose = null;
        this.activeWs.onerror = null;
        this.activeWs.close();
      } catch {}
      this.activeWs = null;
    }

    const hasServerBridge = await isServerLiveBridgeAvailable(this.config.serverUrl);
    if (this.isExplicitlyStopped) {
      this.isConnecting = false;
      return;
    }

    // Only fall back to static direct Gemini Live socket when server bridge isn't available AND user supplied an API key,
    // or when running without a backend bridge (e.g., native APK with no serverUrl).
    const cleanApiKey = (this.config.apiKey || "").trim();
    if (hasServerBridge) {
      this.connectionMode = "server-bridge";
      this.openServerBridgeSocket();
    } else if (!cleanApiKey && !isNativeApp() && buildLiveWsUrl(this.config.serverUrl, this.config.serverToken)) {
      // On web preview/full-stack host without a client key, still try the same-origin Live WS bridge directly
      this.connectionMode = "server-bridge";
      this.openServerBridgeSocket();
    } else {
      this.connectionMode = "direct-static-fallback";
      this.openDirectStaticSocket();
    }
  }

  private openServerBridgeSocket() {
    const wsUrl = buildLiveWsUrl(this.config.serverUrl, this.config.serverToken);
    if (!wsUrl) {
      this.connectionMode = "direct-static-fallback";
      this.openDirectStaticSocket();
      return;
    }
    let closedHandled = false;

    try {
      const ws = new WebSocket(wsUrl);
      this.activeWs = ws;

      ws.onopen = () => {
        console.log("Connected to server-side Live API bridge");
        const standingRules = loadStandingRules().map((r) => r.text);
        const memoryContext = buildMemoryContextForPrompt();
        ws.send(
          JSON.stringify({
            type: "setup",
            config: {
              userName: this.config.userName,
              assistantName: this.config.assistantName,
              voiceName: this.config.voiceName,
              systemPrompt: this.config.systemPrompt,
              activeTopicOrScript: this.config.activeTopicOrScript,
              standingRules,
              memoryContext,
              apiKey: this.config.apiKey,
            },
          })
        );
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);

          if (msg.type === "connected") {
            this.isConnecting = false;
            this.reconnectAttempts = 0;
            this.onStateChange("listening");
          } else if (msg.type === "vad") {
            if (msg.activity === "start") {
              if (this.isPlaying) {
                this.stopPlayback();
              }
              this.isUserSpeaking = true;
              this.onStateChange("listening");
            } else if (msg.activity === "end") {
              this.isUserSpeaking = false;
              this.setAppProcessing();
            }
          } else if (msg.type === "audio") {
            if (msg.data) {
              this.playAudioChunk(msg.data);
            }
          } else if (msg.type === "interrupted") {
            this.stopPlayback();
            this.onStateChange("listening");
          } else if (msg.type === "turnComplete") {
            if (this.processingSafetyTimer) {
              clearTimeout(this.processingSafetyTimer);
              this.processingSafetyTimer = null;
            }
            if (!this.isPlaying) {
              this.onStateChange("listening");
            }
          } else if (msg.type === "transcript") {
            if (msg.text) {
              if (msg.role === "user") {
                if (msg.text !== this.lastUserTranscript) {
                  this.lastUserTranscript = msg.text;
                  this.onMessage("user", msg.text);
                }
              } else {
                this.onMessage("zoya", msg.text);
              }
            }
          } else if (msg.type === "toolCall" && Array.isArray(msg.functionCalls)) {
            this.handleToolCalls(msg.functionCalls);
          } else if (msg.type === "close") {
            if (!closedHandled) {
              closedHandled = true;
              this.handleDisconnection(msg.reason || "Connection closed", msg.code);
            }
          } else if (msg.type === "error") {
            if (!closedHandled) {
              closedHandled = true;
              this.handleDisconnection(msg.message || "Live API error", msg.code);
            }
          }
        } catch (e) {
          console.warn("Live client message parse error:", e);
        }
      };

      ws.onclose = (event) => {
        console.log("Server Live bridge closed:", event);
        this.activeWs = null;
        this.isConnecting = false;
        if (!this.isExplicitlyStopped && !closedHandled) {
          closedHandled = true;
          this.handleDisconnection(event?.reason || "Bridge closed", event?.code);
        }
      };

      ws.onerror = () => {
        console.warn("Server Live bridge WebSocket error; scheduling reconnect if active.");
        this.activeWs = null;
        this.isConnecting = false;
        if (!this.isExplicitlyStopped && !closedHandled) {
          closedHandled = true;
          this.handleDisconnection("WebSocket connection interrupted", 1006);
        }
      };
    } catch (err: any) {
      console.warn("Live bridge connect attempt failed:", err);
      this.isConnecting = false;
      if (!this.isExplicitlyStopped && !closedHandled) {
        closedHandled = true;
        this.handleDisconnection(err?.message || "Connect failed", err?.code);
      }
    }
  }

  private openDirectStaticSocket() {
    const cleanApiKey = (this.config.apiKey || "").trim();
    if (!cleanApiKey) {
      this.isConnecting = false;
      this.stop();
      this.onError({
        message: isNativeApp()
          ? "कृपया Settings में जाकर अपनी Gemini API Key (या सर्वर URL) जोड़ें ताकि ज़ोया आपसे बात कर सके।"
          : "यहाँ लाइव सर्वर उपलब्ध नहीं है। कृपया Settings में जाकर अपनी Gemini API Key डालें।",
        isFatal: true,
        reason: "Missing API Key",
      });
      return;
    }

    const validFemaleVoices = ["Kore", "Aoede"];
    const rawVoice = (this.config.voiceName || "").trim();
    const voiceToUse = validFemaleVoices.includes(rawVoice) ? rawVoice : "Kore";
    const systemInstruction = buildLiveSystemInstruction(this.config);

    const wsUrl = `wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent?key=${encodeURIComponent(
      cleanApiKey
    )}`;
    let closedHandled = false;

    try {
      const ws = new WebSocket(wsUrl);
      this.activeWs = ws;

      ws.onopen = () => {
        console.log("Connected to Gemini Live WebSocket (static hosting mode)");
        ws.send(
          JSON.stringify({
            setup: {
              model: `models/${GEMINI_MODELS.LIVE}`,
              generationConfig: {
                responseModalities: ["AUDIO"],
                speechConfig: {
                  voiceConfig: {
                    prebuiltVoiceConfig: {
                      voiceName: voiceToUse,
                    },
                  },
                },
              },
              systemInstruction: {
                parts: [{ text: systemInstruction }],
              },
              tools: [{ functionDeclarations: VOICE_ACTION_DECLARATIONS }],
              inputAudioTranscription: {},
              outputAudioTranscription: {},
              realtimeInputConfig: {
                automaticActivityDetection: {
                  disabled: false,
                  startOfSpeechSensitivity: "START_SENSITIVITY_LOW",
                  endOfSpeechSensitivity: "END_SENSITIVITY_HIGH",
                  silenceDurationMs: 360,
                  prefixPaddingMs: 140,
                },
                activityHandling: "START_OF_ACTIVITY_INTERRUPTS",
              },
            },
          })
        );
      };

      ws.onmessage = async (event) => {
        try {
          let textData: string;
          if (event.data instanceof Blob) {
            textData = await event.data.text();
          } else if (typeof event.data === "string") {
            textData = event.data;
          } else {
            textData = new TextDecoder().decode(event.data);
          }

          const serverMessage = JSON.parse(textData);

          if (serverMessage.setupComplete) {
            this.isConnecting = false;
            this.reconnectAttempts = 0;
            this.onStateChange("listening");
            return;
          }

          // 1. Voice activity events
          if (serverMessage.voiceActivity?.voiceActivityType === "ACTIVITY_START") {
            if (this.isPlaying) {
              this.stopPlayback();
            }
            this.isUserSpeaking = true;
            this.onStateChange("listening");
          } else if (serverMessage.voiceActivity?.voiceActivityType === "ACTIVITY_END") {
            this.isUserSpeaking = false;
            this.setAppProcessing();
          }

          // 2. Audio chunks (strictly once per modelTurn part)
          const parts = serverMessage.serverContent?.modelTurn?.parts || [];
          for (const part of parts) {
            if (part.inlineData?.data) {
              this.playAudioChunk(part.inlineData.data);
            }
          }

          // 3. Interruption (Barge-in)
          if (serverMessage.serverContent?.interrupted) {
            this.stopPlayback();
            this.onStateChange("listening");
          }

          // 4. Turn Complete
          if (serverMessage.serverContent?.turnComplete) {
            if (this.processingSafetyTimer) {
              clearTimeout(this.processingSafetyTimer);
              this.processingSafetyTimer = null;
            }
            if (!this.isPlaying) {
              this.onStateChange("listening");
            }
          }

          // 5. Companion Transcriptions
          const companionText =
            serverMessage.serverContent?.outputTranscription?.text ||
            serverMessage.serverContent?.modelTurn?.parts?.find((p: any) => p.text)?.text;
          if (companionText && companionText.trim()) {
            this.onMessage("zoya", companionText.trim());
          }

          // 6. User Spoken Transcription
          const userTranscription = serverMessage.serverContent?.inputTranscription?.text;
          if (userTranscription && userTranscription.trim() && userTranscription.trim() !== this.lastUserTranscript) {
            this.lastUserTranscript = userTranscription.trim();
            this.onMessage("user", this.lastUserTranscript);
          }

          // 7. Function / Tool Calls (YouTube, Spotify, Google, Websites, Verified WhatsApp)
          const functionCalls = serverMessage.toolCall?.functionCalls;
          if (Array.isArray(functionCalls) && functionCalls.length > 0) {
            this.handleToolCalls(functionCalls);
          }
        } catch (e) {
          console.warn("Direct Live WebSocket message parse error:", e);
        }
      };

      ws.onclose = (event) => {
        console.log("Direct Gemini Live WebSocket closed:", event.code, event.reason);
        this.activeWs = null;
        this.isConnecting = false;
        if (!this.isExplicitlyStopped && !closedHandled) {
          closedHandled = true;
          this.handleDisconnection(event?.reason || `Connection closed (${event?.code || ""})`, event?.code);
        }
      };

      ws.onerror = (err: any) => {
        console.error("Direct Gemini Live WebSocket error:", err);
        this.activeWs = null;
        this.isConnecting = false;
        if (!this.isExplicitlyStopped && !closedHandled) {
          closedHandled = true;
          this.handleDisconnection(err?.message || "WebSocket connection failed", err?.code);
        }
      };
    } catch (err: any) {
      console.warn("Direct Live WebSocket connect failed:", err);
      this.isConnecting = false;
      if (!this.isExplicitlyStopped && !closedHandled) {
        closedHandled = true;
        this.handleDisconnection(err?.message || "Connect failed", err?.code);
      }
    }
  }

  private handleDisconnection(reason: string = "", code?: number) {
    if (this.isExplicitlyStopped) return;

    const lower = (reason || "").toLowerCase();
    const isApiKeyError =
      code === 1007 ||
      lower.includes("api key") ||
      lower.includes("api_key") ||
      lower.includes("unauthenticated") ||
      lower.includes("permission denied") ||
      lower.includes("invalid argument");

    const isQuotaError =
      code === 1008 ||
      lower.includes("quota") ||
      lower.includes("exhausted") ||
      lower.includes("rate limit") ||
      lower.includes("resource_exhausted");

    if (isApiKeyError) {
      console.error("Fatal API Key error detected from Live API:", reason, code);
      this.stop();
      this.onError({
        message: "Gemini API key is invalid or expired. Please open Settings and enter a valid Gemini API key.",
        isFatal: true,
        reason: reason || "API key not valid (Code 1007)",
      });
      return;
    }

    if (isQuotaError) {
      console.error("Fatal Quota error detected from Live API:", reason, code);
      this.stop();
      this.onError({
        message: "Gemini API quota has been exceeded or permission was denied. Please try again later or use another API key.",
        isFatal: true,
        reason: reason || "Quota Exceeded (Code 1008)",
      });
      return;
    }

    const isFatalEndpointError =
      lower.includes("404") ||
      lower.includes("not found") ||
      lower.includes("unsupported");

    if (isFatalEndpointError) {
      console.error("Fatal endpoint or model error detected from Live API:", reason, code);
      this.stop();
      this.onError({
        message: "Could not establish a connection with the Live API service. Please click Retry or switch to Text Chat.",
        isFatal: true,
        reason: reason || "Live API 404",
      });
      return;
    }

    // Check maximum reconnect attempts to prevent infinite reconnect loop
    if (this.reconnectAttempts >= this.maxReconnectAttempts) {
      console.warn(`Max reconnect attempts (${this.maxReconnectAttempts}) reached. Stopping reconnect loop.`);
      this.stop();
      this.onError({
        message:
          "Could not reconnect to the live server after 3 attempts. Please check your internet connection or API key in Settings.",
        isFatal: false,
        reason: reason || "Connection timeout after 3 retries",
      });
      return;
    }

    this.scheduleReconnect();
  }

  public setPendingWhatsApp(pending: PendingWhatsAppVerification | null) {
    this.pendingWhatsApp = pending;
  }

  private async handleToolCalls(
    functionCalls: Array<{ id?: string; name: string; args?: Record<string, any> }>
  ) {
    const functionResponses: Array<{
      id?: string;
      name: string;
      response: Record<string, any>;
    }> = [];

    for (const call of functionCalls) {
      if (!call || !call.name) continue;

      if (CLIENT_AGENT_TOOL_NAMES.has(call.name) && this.onCustomToolCall) {
        try {
          const customResp = await this.onCustomToolCall(call);
          if (customResp) {
            functionResponses.push({
              id: call.id,
              name: call.name,
              response: customResp,
            });
            continue;
          }
        } catch (err: any) {
          functionResponses.push({
            id: call.id,
            name: call.name,
            response: { status: "error", message: err?.message || "Tool execution failed" },
          });
          continue;
        }
      }

      const result = executeVoiceToolCall(call.name, call.args || {}, this.pendingWhatsApp);

      if (result.pendingWhatsApp) {
        this.pendingWhatsApp = result.pendingWhatsApp;
        this.onPendingWhatsAppChange(this.pendingWhatsApp);
      } else if (result.clearPendingWhatsApp) {
        this.pendingWhatsApp = null;
        this.onPendingWhatsAppChange(null);
      }

      if (result.action) {
        this.onAction(result.action);
      }

      functionResponses.push({
        id: call.id,
        name: call.name,
        response: result.toolResponse,
      });
    }

    if (
      functionResponses.length > 0 &&
      this.activeWs &&
      this.activeWs.readyState === WebSocket.OPEN
    ) {
      try {
        if (this.connectionMode === "server-bridge") {
          this.activeWs.send(
            JSON.stringify({
              type: "toolResponse",
              functionResponses,
            })
          );
        } else {
          this.activeWs.send(
            JSON.stringify({
              toolResponse: {
                functionResponses,
              },
            })
          );
        }
      } catch (err) {
        console.warn("Failed to send toolResponse:", err);
      }
    }
  }

  private scheduleReconnect() {
    if (this.isExplicitlyStopped) return;
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);

    this.reconnectAttempts++;
    this.onStateChange("reconnecting");

    const delay = Math.min(1200 * this.reconnectAttempts, 4000);
    console.log(`Scheduling reconnect attempt ${this.reconnectAttempts}/${this.maxReconnectAttempts} in ${delay}ms...`);

    this.reconnectTimer = setTimeout(async () => {
      if (this.isExplicitlyStopped) return;
      try {
        await this.connectLiveSession();
      } catch (e: any) {
        console.error("Reconnect attempt failed:", e);
        this.handleDisconnection(e?.message, e?.code);
      }
    }, delay);
  }

  // Robust 24kHz 16-bit PCM playback with residual byte management
  private playAudioChunk(base64Data: string) {
    if (!this.playbackContext || this.isMuted) return;

    if (this.playbackContext.state === "suspended") {
      this.playbackContext.resume().catch(() => {});
    }

    try {
      const binaryString = atob(base64Data);
      const newLen = binaryString.length;
      if (newLen === 0) return;

      // Merge with residual byte from previous chunk if available
      let rawBytes: Uint8Array;
      if (this.residualAudioBytes && this.residualAudioBytes.length > 0) {
        rawBytes = new Uint8Array(this.residualAudioBytes.length + newLen);
        rawBytes.set(this.residualAudioBytes, 0);
        for (let i = 0; i < newLen; i++) {
          rawBytes[this.residualAudioBytes.length + i] = binaryString.charCodeAt(i);
        }
        this.residualAudioBytes = null;
      } else {
        rawBytes = new Uint8Array(newLen);
        for (let i = 0; i < newLen; i++) {
          rawBytes[i] = binaryString.charCodeAt(i);
        }
      }

      // If byte count is odd, preserve the leftover byte for the next packet
      if (rawBytes.length % 2 !== 0) {
        this.residualAudioBytes = rawBytes.slice(rawBytes.length - 1);
        rawBytes = rawBytes.subarray(0, rawBytes.length - 1);
      }

      const numSamples = rawBytes.length / 2;
      if (numSamples === 0) return;

      const audioBuffer = this.playbackContext.createBuffer(1, numSamples, 24000);
      const channelData = audioBuffer.getChannelData(0);
      const dataView = new DataView(rawBytes.buffer, rawBytes.byteOffset, rawBytes.byteLength);

      // Clean 16-bit signed PCM little-endian decoding
      for (let i = 0; i < numSamples; i++) {
        channelData[i] = dataView.getInt16(i * 2, true) / 32768.0;
      }

      const source = this.playbackContext.createBufferSource();
      source.buffer = audioBuffer;

      if (this.playbackGain) {
        this.playbackGain.gain.value = this.isMuted ? 0 : this.volume;
        source.connect(this.playbackGain);
      } else {
        source.connect(this.playbackContext.destination);
      }

      const currentTime = this.playbackContext.currentTime;
      // 20ms lead cushion to prevent buffer underrun while keeping playback instant
      if (this.nextPlayTime < currentTime) {
        this.nextPlayTime = currentTime + 0.02;
      }

      source.start(this.nextPlayTime);
      this.nextPlayTime += audioBuffer.duration;
      this.isPlaying = true;

      // Cancel processing safety timer once audio is playing
      if (this.processingSafetyTimer) {
        clearTimeout(this.processingSafetyTimer);
        this.processingSafetyTimer = null;
      }

      this.onStateChange("speaking");
      this.activeSources.add(source);

      // Clear any pending state reset timers
      if (this.playbackTimeout) clearTimeout(this.playbackTimeout);
      if (this.speakingHangoverTimer) clearTimeout(this.speakingHangoverTimer);

      source.onended = () => {
        this.activeSources.delete(source);
        if (this.activeSources.size === 0) {
          // 80ms hangover to prevent UI flickering between consecutive phoneme chunks
          if (this.speakingHangoverTimer) clearTimeout(this.speakingHangoverTimer);
          this.speakingHangoverTimer = setTimeout(() => {
            if (this.activeSources.size === 0) {
              this.isPlaying = false;
              this.onStateChange("listening");
            }
          }, 80);
        }
      };

      // Safety fallback timeout
      const remainingTimeMs = Math.max(100, (this.nextPlayTime - currentTime) * 1000 + 300);
      this.playbackTimeout = setTimeout(() => {
        if (this.activeSources.size === 0 && this.isPlaying) {
          this.isPlaying = false;
          this.onStateChange("listening");
        }
      }, remainingTimeMs);
    } catch (e) {
      console.error("Error playing audio chunk", e);
    }
  }

  public stopPlayback() {
    for (const source of this.activeSources) {
      try {
        source.stop();
        source.disconnect();
      } catch {}
    }
    this.activeSources.clear();

    if (this.playbackTimeout) {
      clearTimeout(this.playbackTimeout);
      this.playbackTimeout = null;
    }
    if (this.speakingHangoverTimer) {
      clearTimeout(this.speakingHangoverTimer);
      this.speakingHangoverTimer = null;
    }
    if (this.processingSafetyTimer) {
      clearTimeout(this.processingSafetyTimer);
      this.processingSafetyTimer = null;
    }
    if (this.playbackContext) {
      this.nextPlayTime = this.playbackContext.currentTime;
    }
    this.isPlaying = false;
    this.residualAudioBytes = null;
    this.adaptivePurifier.notifyPlaybackStopped();
  }

  stop() {
    this.isExplicitlyStopped = true;
    this.reconnectAttempts = 0;
    this.pendingWhatsApp = null;
    this.onPendingWhatsAppChange(null);

    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.processingSafetyTimer) {
      clearTimeout(this.processingSafetyTimer);
      this.processingSafetyTimer = null;
    }

    if (this.processor) {
      this.processor.disconnect();
      this.processor = null;
    }
    if (this.purifierChain) {
      this.purifierChain.disconnect();
      this.purifierChain = null;
    }
    if (this.source) {
      this.source.disconnect();
      this.source = null;
    }
    this.adaptivePurifier.reset();
    if (this.mediaStream) {
      this.mediaStream.getTracks().forEach((t) => t.stop());
      this.mediaStream = null;
    }

    setNativeVoiceAudioMode(false).catch(() => {});

    this.stopPlayback();

    if (this.audioContext) {
      this.audioContext.close().catch(() => {});
      this.audioContext = null;
    }
    if (this.playbackContext) {
      this.playbackContext.close().catch(() => {});
      this.playbackContext = null;
    }

    if (this.activeWs) {
      try {
        this.activeWs.onopen = null;
        this.activeWs.onmessage = null;
        this.activeWs.onclose = null;
        this.activeWs.onerror = null;
        this.activeWs.close();
      } catch {}
      this.activeWs = null;
    }

    this.releaseWakeLock();

    if (typeof document !== "undefined") {
      document.removeEventListener("visibilitychange", this.boundVisibilityHandler);
    }

    this.onStateChange("idle");
  }

  updateConfig(newConfig: AppConfig) {
    const rawVoice = (newConfig.voiceName || "").trim();
    const validFemaleVoices = ["Kore", "Aoede"];
    const sanitizedVoice = validFemaleVoices.includes(rawVoice) ? rawVoice : "Kore";
    newConfig.voiceName = sanitizedVoice;

    const voiceChanged = this.config.voiceName !== sanitizedVoice;
    this.config = newConfig;

    if (voiceChanged && this.activeWs && !this.isExplicitlyStopped) {
      try {
        this.activeWs.onopen = null;
        this.activeWs.onmessage = null;
        this.activeWs.onclose = null;
        this.activeWs.onerror = null;
        this.activeWs.close();
      } catch {}
      this.activeWs = null;
      this.isConnecting = false;
      this.connectLiveSession().catch((e) => console.error("Error reconnecting with new voice:", e));
      return;
    }

    if (this.activeWs && this.activeWs.readyState === WebSocket.OPEN && newConfig.activeTopicOrScript?.trim()) {
      try {
        const topicText = newConfig.activeTopicOrScript.trim();
        if (this.connectionMode === "server-bridge") {
          this.activeWs.send(
            JSON.stringify({
              type: "updateTopic",
              topic: topicText,
            })
          );
        } else {
          this.activeWs.send(
            JSON.stringify({
              realtimeInput: {
                text: `[SYSTEM: Active topic or focus updated to: "${topicText}". Weave naturally into conversation in your own sweet, casual speaking style.]`,
              },
            })
          );
        }
      } catch (e) {
        console.warn("Could not notify active session of topic update:", e);
      }
    }
  }

  sendText(text: string) {
    if (this.activeWs && this.activeWs.readyState === WebSocket.OPEN) {
      try {
        if (this.connectionMode === "server-bridge") {
          this.activeWs.send(JSON.stringify({ type: "text", text }));
        } else {
          this.activeWs.send(JSON.stringify({ realtimeInput: { text } }));
        }
      } catch (err) {
        console.warn("Failed to send text input:", err);
      }
    }
  }

  sendVideoFrame(base64Data: string, mimeType: string = "image/jpeg") {
    if (
      !base64Data ||
      !this.activeWs ||
      this.activeWs.readyState !== WebSocket.OPEN ||
      this.isConnecting
    ) {
      return;
    }
    try {
      if (this.connectionMode === "server-bridge") {
        this.activeWs.send(
          JSON.stringify({
            type: "video",
            data: base64Data,
            mimeType,
          })
        );
      } else {
        this.activeWs.send(
          JSON.stringify({
            realtimeInput: {
              video: {
                data: base64Data,
                mimeType,
              },
            },
          })
        );
      }
    } catch (err) {
      console.warn("Failed to send video/screen frame:", err);
    }
  }
}
