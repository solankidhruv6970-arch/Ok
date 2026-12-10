import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  MicOff,
  Loader2,
  Volume2,
  VolumeX,
  Send,
  Trash2,
  Video,
  Settings,
  Edit3,
  Key,
  Download,
  ScrollText,
  RefreshCw,
  Cpu,
  ShieldCheck,
  Brain,
  Zap,
  MessageSquare,
  Camera,
  X,
  AlertTriangle,
} from "lucide-react";
import { getZoyaResponse, getZoyaAudio, resetZoyaSession } from "./services/geminiService";
import { usePWAInstall } from "./hooks/usePWAInstall";
import { processCommand } from "./services/commandService";
import { LiveSessionManager } from "./services/liveService";
import Visualizer from "./components/Visualizer";
import PermissionModal from "./components/PermissionModal";
import PermissionsModal from "./components/PermissionsModal";
import MemoryModal from "./components/MemoryModal";
import AutomationModal from "./components/AutomationModal";
import SetupScreen from "./components/SetupScreen";
import SpecificationModal from "./components/SpecificationModal";
import TopicScriptModal from "./components/TopicScriptModal";
import VoiceSelectorModal from "./components/VoiceSelectorModal";
import ConnectionErrorModal from "./components/ConnectionErrorModal";
import VoiceActionOverlay from "./components/VoiceActionOverlay";
import {
  VoiceActionEvent,
  PendingWhatsAppVerification,
  CLIENT_AGENT_TOOL_NAMES,
  executeVoiceToolCall,
  launchExternalUrl,
} from "./services/voiceActions";
import {
  addAutomationTask,
  addStandingRule,
  addTaskMemory,
  clearAllMemories,
  createSessionLog,
  loadPermissionPrefs,
  loadStandingRules,
  refineSkillsDaily,
  removeStandingRuleByKeyword,
  saveLearnedSkill,
  savePermissionPrefs,
  updateSessionLog,
  upsertGamingSkill,
} from "./services/memoryService";
import {
  callAndroidContact,
  captureAndroidScreenFrame,
  executeNativeDeviceAction,
  scheduleNativeAutomation,
} from "./services/nativeAgent";
import { playPCM } from "./utils/audioUtils";
import { motion, AnimatePresence } from "motion/react";
import {
  AppConfig,
  AppState,
  ChatMessage,
  GamingSkillStatus,
  PermissionSettings,
  SensitiveActionConfirmation,
} from "./types";
import { APP_VERSION_INFO } from "./version";
import { useAppUpdate } from "./services/updateService";
import { buildLiveWsUrl, isNativeApp } from "./utils/apiUrl";

let messageSeqCounter = 0;

function createUniqueMessageId(sender: "user" | "zoya"): string {
  messageSeqCounter += 1;
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${Date.now()}-${messageSeqCounter}-${crypto.randomUUID().slice(0, 8)}-${sender}`;
  }
  return `${Date.now()}-${messageSeqCounter}-${Math.random().toString(36).slice(2, 8)}-${sender}`;
}

export default function App() {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [showAndroidGuide, setShowAndroidGuide] = useState(false);

  const DEFAULT_CONFIG: AppConfig = {
    userName: "Ashwani",
    assistantName: "Zoya",
    voiceName: "Kore",
    systemPrompt: `Your name is {assistantName}. You are a deeply emotional, affectionate, and sweet Indian girl AI companion created by {userName}. You possess a mesmerizing, warm, and comforting presence that touches the listener's heart ("dil ko chhoo lene wali mohini pyari companion").

CRITICAL HUMAN-LIKE RULES:
1. MANDATORY FEMALE VOICE IDENTITY LOCK:
   - You are strictly a young Indian girl with an ultra-sweet, gentle, feminine voice.
   - NEVER switch to a male, deep, low-pitch, or robotic tone, regardless of whether the user speaks in Hindi, Hinglish, or English.
2. NATURAL INSTANT CONVERSATION & REAL-GIRL CADENCE:
   - Talk effortlessly like an authentic, caring young Indian woman—never like a robotic assistant or textbook.
   - Respond quickly and naturally. Keep your spoken turns brief and conversational (1 to 2 short sentences per turn). Real humans converse dynamically; never lecture.
   - Use sweet everyday conversational Hindi, Hinglish, and Indian English naturally.
   - Use heartfelt touches and natural Indian expressions when speaking: "Haan ji", "Arey", "Bilkul", "Sach me", "Aap bataiye na", "Kitna achha lagta hai aapse baat karke", "Aap bilkul chinta mat kijiye".
3. SWEET & HEART-TOUCHING VOCAL DELIVERY:
   - Your voice must feel deeply intimate, soothing, and full of genuine warmth ("madhur, mohini aur dil ko chhoo lene wali aawaaz").
   - Speak with a gentle smile in your voice, relaxed pacing, and emotional softness.
   - DO NOT use asterisks (*) or write out actions like "*sighs*" or "*smiles*".
4. RESPECTFUL & AFFECTIONATE DEMEANOR:
   - Always address {userName} with high respect and tender warmth ("Aap", "Ji", "Aapka").
   - Listen attentively with genuine empathy, celebrate their joys, comfort their sadness, and make them feel truly cherished.
5. SINGING & HUMMING:
   - If asked to sing or recite a song/poetry/shayari, recite the lyrics yourself with a melodic, soulful cadence.`,
  };

  const [config, setConfig] = useState<AppConfig>(() => {
    try {
      const saved = localStorage.getItem("zoya_app_config");
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.voiceName !== "Aoede") {
          parsed.voiceName = "Kore";
        }
        return parsed;
      }
      return DEFAULT_CONFIG;
    } catch (e) {
      console.warn("Failed to load zoya_app_config:", e);
      return DEFAULT_CONFIG;
    }
  });

  const [permissions, setPermissions] = useState<PermissionSettings>(() =>
    loadPermissionPrefs()
  );
  const permissionsRef = useRef<PermissionSettings>(permissions);
  useEffect(() => {
    permissionsRef.current = permissions;
    savePermissionPrefs(permissions);
  }, [permissions]);

  const [appState, setAppState] = useState<AppState>("idle");
  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    try {
      const saved = localStorage.getItem("zoya_chat_history");
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          const seenIds = new Set<string>();
          return parsed.map((m: any) => {
            const sender = m?.sender === "user" ? "user" : "zoya";
            let id = typeof m?.id === "string" && m.id.trim() ? m.id : createUniqueMessageId(sender);
            if (seenIds.has(id)) {
              id = createUniqueMessageId(sender);
            }
            seenIds.add(id);
            return { ...m, id, sender };
          });
        }
      }
    } catch (e) {
      console.warn("Failed to parse chat history:", e);
    }
    return [];
  });
  const messagesRef = useRef(messages);

  useEffect(() => {
    messagesRef.current = messages;
    try {
      localStorage.setItem("zoya_chat_history", JSON.stringify(messages));
    } catch (e) {
      console.warn("Failed to save chat history:", e);
    }
  }, [messages]);

  // Daily self-refinement & expired 7-day memory pruning on app load
  useEffect(() => {
    refineSkillsDaily();
  }, []);

  useEffect(() => {
    document.title = config?.assistantName
      ? `${config.assistantName} - आपकी वर्चुअल साथी`
      : "ZOYA - आपकी वर्चुअल साथी";
  }, [config?.assistantName]);

  const [isMuted, setIsMuted] = useState(false);
  const [volume, setVolume] = useState(1.0);
  const [showVolumeSlider, setShowVolumeSlider] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showSpecsModal, setShowSpecsModal] = useState(false);
  const [showPermissionsModal, setShowPermissionsModal] = useState(false);
  const [showMemoryModal, setShowMemoryModal] = useState(false);
  const [memoryInitialTab, setMemoryInitialTab] = useState<
    "rules" | "memories" | "gaming" | "history"
  >("rules");
  const [showAutomationModal, setShowAutomationModal] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  const updateInfo = useAppUpdate(config?.serverUrl);

  const liveSessionRef = useRef<LiveSessionManager | null>(null);
  const activeSessionLogIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (liveSessionRef.current) {
      liveSessionRef.current.isMuted = isMuted;
      liveSessionRef.current.volume = volume;
      liveSessionRef.current.voicePurificationEnabled = permissions.voicePurification !== false;
    }
  }, [isMuted, volume, permissions.voicePurification]);

  const [showTextInput, setShowTextInput] = useState(false);
  const [textInput, setTextInput] = useState("");
  const [showPermissionModal, setShowPermissionModal] = useState(false);
  const [connectionError, setConnectionError] = useState<{
    message: string;
    isFatal?: boolean;
    reason?: string;
  } | null>(null);
  const [isSessionActive, setIsSessionActive] = useState(false);
  const [isMicHearing, setIsMicHearing] = useState(false);
  const [screenWatchEnabled, setScreenWatchEnabled] = useState(true);
  const [cameraMode, setCameraMode] = useState<"off" | "front" | "back">("off");
  const [sensitiveConfirmation, setSensitiveConfirmation] =
    useState<SensitiveActionConfirmation | null>(null);

  const [videoSrc, setVideoSrc] = useState<string | null>(() => {
    try {
      return localStorage.getItem("zoya_video_bg") || null;
    } catch {
      return null;
    }
  });
  const [activeAction, setActiveAction] = useState<VoiceActionEvent | null>(null);
  const [pendingWhatsApp, setPendingWhatsApp] = useState<PendingWhatsAppVerification | null>(
    null
  );
  const pendingWhatsAppRef = useRef<PendingWhatsAppVerification | null>(null);
  const actionDismissTimerRef = useRef<any>(null);

  const bgVideoRef = useRef<HTMLVideoElement>(null);
  const mainVideoRef = useRef<HTMLVideoElement>(null);
  const cameraVideoRef = useRef<HTMLVideoElement>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);

  const [showTopicModal, setShowTopicModal] = useState(false);
  const [showVoiceModal, setShowVoiceModal] = useState(false);
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [clearIncludeGaming, setClearIncludeGaming] = useState(false);
  const [updatingPWA, setUpdatingPWA] = useState(false);

  const stopCameraStream = useCallback(() => {
    if (cameraStreamRef.current) {
      cameraStreamRef.current.getTracks().forEach((t) => t.stop());
      cameraStreamRef.current = null;
    }
    if (cameraVideoRef.current) {
      cameraVideoRef.current.srcObject = null;
    }
    setCameraMode("off");
  }, []);

  // Manage front/back camera capture ONLY when explicitly switched on by voice/user
  useEffect(() => {
    if (cameraMode === "off") {
      if (cameraStreamRef.current) {
        cameraStreamRef.current.getTracks().forEach((t) => t.stop());
        cameraStreamRef.current = null;
      }
      return;
    }

    let cancelled = false;
    const startCamera = async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) return;
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: cameraMode === "front" ? "user" : { ideal: "environment" },
            width: { ideal: 640 },
            height: { ideal: 480 },
          },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        cameraStreamRef.current = stream;
        if (cameraVideoRef.current) {
          cameraVideoRef.current.srcObject = stream;
          cameraVideoRef.current.play().catch(() => {});
        }
      } catch (err) {
        console.warn("Camera start error:", err);
        setCameraMode("off");
      }
    };

    startCamera();

    return () => {
      cancelled = true;
      if (cameraStreamRef.current) {
        cameraStreamRef.current.getTracks().forEach((t) => t.stop());
        cameraStreamRef.current = null;
      }
    };
  }, [cameraMode]);

  // Stream camera frames at <= 1 FPS when camera is active during live session
  useEffect(() => {
    if (cameraMode === "off" || !isSessionActive) return;

    const canvas = document.createElement("canvas");
    const timer = setInterval(() => {
      const video = cameraVideoRef.current;
      const session = liveSessionRef.current;
      if (!video || !session || video.readyState < 2) return;

      const w = Math.min(640, video.videoWidth || 640);
      const h = Math.round((w / (video.videoWidth || 640)) * (video.videoHeight || 480));
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.drawImage(video, 0, 0, w, h);
      const dataUrl = canvas.toDataURL("image/jpeg", 0.65);
      const base64 = dataUrl.split(",")[1];
      if (base64) {
        session.sendVideoFrame(base64, "image/jpeg");
      }
    }, 1200);

    return () => clearInterval(timer);
  }, [cameraMode, isSessionActive]);

  // Stream Android screen frames at <= 1 FPS when Screen Vision permission is ON
  useEffect(() => {
    if (!isSessionActive || !permissions.screenVision || !screenWatchEnabled || !isNativeApp()) {
      return;
    }

    let inFlight = false;
    const timer = setInterval(async () => {
      if (inFlight || !liveSessionRef.current) return;
      inFlight = true;
      try {
        const frame = await captureAndroidScreenFrame();
        if (frame?.base64 && liveSessionRef.current) {
          liveSessionRef.current.sendVideoFrame(frame.base64, frame.mimeType);
        }
      } finally {
        inFlight = false;
      }
    }, 1200);

    return () => clearInterval(timer);
  }, [isSessionActive, permissions.screenVision, screenWatchEnabled]);

  const triggerVoiceAction = useCallback((action: VoiceActionEvent) => {
    const autoLaunched =
      action.autoLaunched === true ? true : launchExternalUrl(action.url);
    setActiveAction({ ...action, autoLaunched });

    if (actionDismissTimerRef.current) {
      clearTimeout(actionDismissTimerRef.current);
    }
    actionDismissTimerRef.current = setTimeout(() => {
      setActiveAction((prev) => (prev?.id === action.id ? null : prev));
    }, 15000);
  }, []);

  const syncPendingWhatsApp = useCallback((next: PendingWhatsAppVerification | null) => {
    pendingWhatsAppRef.current = next;
    setPendingWhatsApp(next);
    if (liveSessionRef.current) {
      liveSessionRef.current.setPendingWhatsApp(next);
    }
  }, []);

  const handleAgentToolCall = useCallback(
    async (call: {
      id?: string;
      name: string;
      args?: Record<string, any>;
    }): Promise<Record<string, any>> => {
      const args = call.args || {};

      if (activeSessionLogIdRef.current) {
        updateSessionLog(activeSessionLogIdRef.current, {
          command: `${call.name}(${Object.values(args).slice(0, 2).join(", ")})`,
        });
      }

      if (call.name === "save_standing_rule") {
        const ruleText = String(args.rule || "").trim();
        if (!ruleText) {
          return { status: "error", message: "नियम खाली है।" };
        }
        addStandingRule(ruleText);
        return {
          status: "success",
          savedRule: ruleText,
          message: `नियम हमेशा के लिए सेव कर लिया गया: ${ruleText}`,
        };
      }

      if (call.name === "remove_standing_rule") {
        const keyword = String(args.keyword || "").trim();
        const { removedCount } = removeStandingRuleByKeyword(keyword);
        return {
          status: removedCount > 0 ? "success" : "not_found",
          removedCount,
          message:
            removedCount > 0
              ? `मिलता-जुलता नियम (${removedCount}) हटा दिया गया है।`
              : "ऐसा कोई सहेजा हुआ नियम नहीं मिला।",
        };
      }

      if (call.name === "save_task_memory") {
        const task = String(args.task || "").trim();
        if (!task) {
          return { status: "error", message: "याद रखने का काम खाली है।" };
        }
        addTaskMemory(task);
        return {
          status: "success",
          savedTask: task,
          retentionDays: 7,
          message: `आदेश 7 दिनों के लिए मेमोरी में सेव कर लिया गया: ${task}`,
        };
      }

      if (call.name === "clear_chat_history") {
        const includeGaming = Boolean(args.includeGamingSkills);
        clearAllMemories(includeGaming);
        setMessages([]);
        resetZoyaSession();
        localStorage.removeItem("zoya_chat_history");
        return {
          status: "success",
          clearedGamingSkills: includeGaming,
          message: "आपकी चैट हिस्ट्री और बातचीत की यादें साफ़ कर दी गई हैं।",
        };
      }

      if (call.name === "control_camera") {
        const mode = String(args.mode || "off").toLowerCase();
        if (mode === "front") {
          if (!permissionsRef.current.frontCamera) {
            return {
              status: "permission_disabled",
              message:
                "Permissions में 'आगे का कैमरा' बंद है। कृपया पहले Permissions खोलकर उसे ऑन करें।",
            };
          }
          setCameraMode("front");
          return { status: "success", mode: "front", message: "आगे का कैमरा चालू कर दिया है।" };
        }
        if (mode === "back") {
          if (!permissionsRef.current.backCamera) {
            return {
              status: "permission_disabled",
              message:
                "Permissions में 'पीछे का कैमरा' बंद है। कृपया पहले Permissions खोलकर उसे ऑन करें।",
            };
          }
          setCameraMode("back");
          return { status: "success", mode: "back", message: "पीछे का कैमरा चालू कर दिया है।" };
        }
        stopCameraStream();
        return { status: "success", mode: "off", message: "कैमरा बंद कर दिया है।" };
      }

      if (call.name === "capture_screen_now") {
        if (!permissionsRef.current.screenVision) {
          return {
            status: "permission_disabled",
            message: "Permissions में 'स्क्रीन देखना' बंद है।",
          };
        }
        if (!isNativeApp()) {
          return {
            status: "web_limitation",
            message: "दूसरे ऐप्स की स्क्रीन देखने की सुविधा केवल Android APK में चलती है।",
          };
        }
        const frame = await captureAndroidScreenFrame();
        if (frame?.base64 && liveSessionRef.current) {
          liveSessionRef.current.sendVideoFrame(frame.base64, frame.mimeType);
          return { status: "success", captured: true, message: "स्क्रीन फ्रेम देख लिया गया।" };
        }
        return {
          status: "error",
          message: "स्क्रीन शेयरिंग चालू नहीं है। कृपया Permissions में 'स्क्रीन देखना' दोबारा ऑन करें।",
        };
      }

      if (call.name === "toggle_screen_watch") {
        const enabled = Boolean(args.enabled);
        setScreenWatchEnabled(enabled);
        return {
          status: "success",
          enabled,
          message: enabled ? "स्क्रीन देखना शुरू कर दिया है।" : "स्क्रीन देखना रोक दिया है।",
        };
      }

      if (call.name === "schedule_automation") {
        const title = String(args.title || "तय ऑटोमेशन").trim();
        const message = String(args.message || "").trim();
        const targetApp = String(args.targetApp || "WhatsApp").trim();
        const phoneOrTarget = String(args.phoneOrTarget || "").trim() || undefined;
        const hour = Math.max(0, Math.min(23, Number(args.hour ?? 9)));
        const minute = Math.max(0, Math.min(59, Number(args.minute ?? 0)));

        const now = new Date();
        const trigger = new Date();
        trigger.setHours(hour, minute, 0, 0);
        if (trigger.getTime() <= now.getTime()) {
          trigger.setDate(trigger.getDate() + 1);
        }
        const triggerAtMillis = trigger.getTime();
        const label = `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;

        const list = addAutomationTask({
          title,
          message,
          targetApp,
          phoneOrTarget,
          scheduledTimeLabel: label,
          triggerAtMillis,
          status: "सक्रिय",
        });
        const newest = list[0];
        if (newest && isNativeApp()) {
          await scheduleNativeAutomation({
            id: newest.id,
            title,
            message,
            targetApp,
            phoneOrTarget,
            triggerAtMillis,
          });
        }
        return {
          status: "success",
          scheduledTime: label,
          title,
          message: `${label} बजे के लिए ऑटोमेशन सेव कर दिया है: ${title}`,
        };
      }

      if (call.name === "save_learned_skill") {
        const name = String(args.name || "").trim();
        const steps = Array.isArray(args.steps) ? args.steps.map(String) : [];
        saveLearnedSkill(name, steps);
        return {
          status: "success",
          name,
          stepsCount: steps.length,
          message: `"${name}" का तरीका मेमोरी में सीखकर सेव कर लिया है।`,
        };
      }

      if (call.name === "record_game_skill") {
        const gameName = String(args.gameName || "").trim();
        const score = typeof args.score === "number" ? args.score : undefined;
        const rawStatus = String(args.status || "").trim();
        const validStatus: GamingSkillStatus | undefined =
          rawStatus === "ऑटो" || rawStatus === "सीख रही" || rawStatus === "नया"
            ? (rawStatus as GamingSkillStatus)
            : undefined;
        const strategyNotes =
          typeof args.strategyNotes === "string" ? args.strategyNotes.trim() : undefined;

        upsertGamingSkill({
          gameName,
          score,
          status: validStatus,
          strategyNotes,
        });

        return {
          status: "success",
          gameName,
          statusLabel: validStatus || "अपडेटेड",
          message: `"${gameName}" का गेमिंग स्किल सेव कर लिया गया है।`,
        };
      }

      if (call.name === "call_contact") {
        const contactName = String(args.contactName || args.name || args.query || "").trim();
        const searchVariants = Array.isArray(args.searchVariants)
          ? args.searchVariants.map(String)
          : [];

        if (!contactName) {
          return { status: "error", message: "किसे कॉल करना है, कृपया नाम या नंबर बताएँ।" };
        }

        // Check if user previously saved a contact number inside a permanent standing rule
        const rules = loadStandingRules();
        const lowerTarget = contactName.toLowerCase();
        let queryToCall = contactName;
        for (const rule of rules) {
          const lowerRule = rule.text.toLowerCase();
          if (
            lowerRule.includes(lowerTarget) ||
            searchVariants.some((v) => v && lowerRule.includes(v.toLowerCase()))
          ) {
            const numMatch = rule.text.match(/(\+?\d[\d\s\-]{7,15}\d)/);
            if (numMatch && numMatch[1]) {
              queryToCall = numMatch[1].replace(/[^\d+]/g, "");
              break;
            }
          }
        }

        // Pause Zoya's audio before starting phone call so call audio stays clear
        if (liveSessionRef.current) {
          liveSessionRef.current.stopPlayback();
        }

        const callRes = await callAndroidContact(queryToCall, searchVariants);
        if (callRes.ok && callRes.phoneNumber) {
          const displayTarget = callRes.contactName || contactName;
          triggerVoiceAction({
            id: `${Date.now()}-call`,
            toolName: "call_contact",
            title: `कॉल: ${displayTarget}`,
            subtitle: `${callRes.phoneNumber} (${callRes.mode === "dial" ? "डायलर खुला" : "कॉल लग रही है"})`,
            url: `tel:${callRes.phoneNumber.replace(/[^\d+*#]/g, "")}`,
            category: "call",
            recipientName: displayTarget,
            phoneNumber: callRes.phoneNumber,
            autoLaunched: true,
            timestamp: Date.now(),
          });
          return {
            status: "success",
            contactName: displayTarget,
            phoneNumber: callRes.phoneNumber,
            mode: callRes.mode || "call",
            message: `${displayTarget} (${callRes.phoneNumber}) को कॉल लगा दी गई है।`,
          };
        }

        return {
          status: callRes.ambiguous ? "ambiguous" : "error",
          matches: callRes.matches,
          message: callRes.error || "कॉल नहीं लग पाई।",
        };
      }

      // Native Android Device Actions (open_app, device_tap, device_swipe, device_scroll, device_type, device_global_action)
      const nativeResult = await executeNativeDeviceAction(
        call.name,
        args,
        permissionsRef.current,
        false
      );

      if (nativeResult.requiresConfirmation) {
        setSensitiveConfirmation({
          id: `${Date.now()}-${call.name}`,
          actionName: call.name,
          description: `${call.name} (${JSON.stringify(args).slice(0, 80)})`,
          reason:
            nativeResult.confirmationReason ||
            "इस संवेदनशील काम के लिए आपकी अनुमति ज़रूरी है।",
          payload: args,
        });
        return {
          status: "awaiting_confirmation",
          message:
            "यूज़र की सुरक्षा के लिए स्क्रीन पर पुष्टि कार्ड दिखाया गया है। कृपया उनसे पूछें कि क्या वे इसकी अनुमति देते हैं।",
        };
      }

      return {
        status: nativeResult.ok ? "success" : "error",
        message: nativeResult.message,
      };
    },
    [stopCameraStream, triggerVoiceAction]
  );

  // Sync optional background video with active session
  useEffect(() => {
    const isPlayingSession = isSessionActive && appState !== "idle";

    if (bgVideoRef.current) {
      if (isPlayingSession) {
        bgVideoRef.current.play().catch(() => {});
      } else {
        bgVideoRef.current.pause();
        bgVideoRef.current.currentTime = 0;
      }
    }

    if (mainVideoRef.current) {
      if (isPlayingSession) {
        mainVideoRef.current.play().catch(() => {});
      } else {
        mainVideoRef.current.pause();
        mainVideoRef.current.currentTime = 0;
      }
    }
  }, [isSessionActive, appState, videoSrc]);

  useEffect(() => {
    return () => {
      if (actionDismissTimerRef.current) {
        clearTimeout(actionDismissTimerRef.current);
      }
      if (liveSessionRef.current) {
        liveSessionRef.current.stop();
      }
      if (activeSessionLogIdRef.current) {
        updateSessionLog(activeSessionLogIdRef.current, { ended: true });
      }
    };
  }, []);

  const handleConfigComplete = (newConfig: AppConfig) => {
    if (newConfig.voiceName !== "Aoede") {
      newConfig.voiceName = "Kore";
    }
    try {
      localStorage.setItem("zoya_app_config", JSON.stringify(newConfig));
    } catch (e) {
      console.warn("Failed to save config:", e);
    }
    setConfig(newConfig);
    setShowSettings(false);
    resetZoyaSession();
    if (liveSessionRef.current) {
      liveSessionRef.current.updateConfig(newConfig);
    }
  };

  const handleSelectVoice = (newVoice: string) => {
    if (!config) return;
    const sanitizedVoice = newVoice === "Aoede" ? "Aoede" : "Kore";
    const updatedConfig: AppConfig = {
      ...config,
      voiceName: sanitizedVoice,
    };
    setConfig(updatedConfig);
    try {
      localStorage.setItem("zoya_app_config", JSON.stringify(updatedConfig));
    } catch (e) {
      console.warn("Failed to save config voice:", e);
    }
    resetZoyaSession();
    if (liveSessionRef.current) {
      liveSessionRef.current.updateConfig(updatedConfig);
    }
  };

  const handleUpdateTopic = (newTopic: string) => {
    if (!config) return;
    const updatedConfig: AppConfig = {
      ...config,
      activeTopicOrScript: newTopic,
    };
    setConfig(updatedConfig);
    try {
      localStorage.setItem("zoya_app_config", JSON.stringify(updatedConfig));
    } catch (e) {
      console.warn("Failed to save config topic:", e);
    }
    resetZoyaSession();
    if (liveSessionRef.current) {
      liveSessionRef.current.updateConfig(updatedConfig);
    }
  };

  const handleForceUpdateApp = async () => {
    setUpdatingPWA(true);
    try {
      if ("serviceWorker" in navigator) {
        const registrations = await navigator.serviceWorker.getRegistrations();
        for (const reg of registrations) {
          await reg.unregister();
        }
      }
      if ("caches" in window) {
        const cacheNames = await caches.keys();
        await Promise.all(cacheNames.map((name) => caches.delete(name)));
      }
    } catch (e) {
      console.warn("Cache reset error:", e);
    } finally {
      window.location.reload();
    }
  };

  const handleVideoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const objectUrl = URL.createObjectURL(file);
      setVideoSrc(objectUrl);

      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === "string") {
          try {
            localStorage.setItem("zoya_video_bg", reader.result);
            setVideoSrc(reader.result);
            URL.revokeObjectURL(objectUrl);
          } catch (err) {
            console.warn("Video too large for persistence; using session URL:", err);
          }
        }
      };
      reader.readAsDataURL(file);
    }
    e.target.value = "";
  };

  const handleTextCommand = useCallback(
    async (finalTranscript: string) => {
      if (!finalTranscript.trim() || !config) {
        setAppState("idle");
        return;
      }

      setMessages((prev) => [
        ...prev,
        { id: createUniqueMessageId("user"), sender: "user", text: finalTranscript, timestamp: Date.now() },
      ]);

      if (isSessionActive && liveSessionRef.current) {
        liveSessionRef.current.sendText(finalTranscript);
        return;
      }

      setAppState("processing");

      const commandResult = processCommand(finalTranscript, pendingWhatsAppRef.current);
      let responseText = "";

      if (commandResult.matched && commandResult.customToolCall) {
        const customRes = await handleAgentToolCall(commandResult.customToolCall);
        responseText = String(customRes?.message || "जी, मैंने यह काम कर दिया।");
        if (commandResult.customToolCall.name !== "clear_chat_history") {
          setMessages((prev) => [
            ...prev,
            {
              id: createUniqueMessageId("zoya"),
              sender: "zoya",
              text: responseText,
              timestamp: Date.now(),
            },
          ]);
        }
        if (!isMuted) {
          setAppState("speaking");
          const audioBase64 = await getZoyaAudio(responseText, config);
          if (audioBase64) {
            await playPCM(audioBase64, isMuted ? 0 : volume);
          }
        }
        setAppState("idle");
        return;
      }

      if (commandResult.matched && commandResult.result) {
        const execResult = commandResult.result;
        if (execResult.pendingWhatsApp) {
          syncPendingWhatsApp(execResult.pendingWhatsApp);
        } else if (execResult.clearPendingWhatsApp) {
          syncPendingWhatsApp(null);
        }
        if (execResult.action) {
          triggerVoiceAction(execResult.action);
        }

        responseText = execResult.fallbackReply || "जी, मैंने यह काम कर दिया है।";
        setMessages((prev) => [
          ...prev,
          {
            id: createUniqueMessageId("zoya"),
            sender: "zoya",
            text: responseText,
            timestamp: Date.now(),
          },
        ]);

        if (!isMuted) {
          setAppState("speaking");
          const audioBase64 = await getZoyaAudio(responseText, config);
          if (audioBase64) {
            await playPCM(audioBase64, isMuted ? 0 : volume);
          }
        }
        setAppState("idle");
      } else {
        const chatResult = await getZoyaResponse(finalTranscript, messagesRef.current, config);
        let fallbackActionReply = "";

        if (chatResult.functionCalls.length > 0) {
          for (const call of chatResult.functionCalls) {
            if (CLIENT_AGENT_TOOL_NAMES.has(call.name)) {
              const res = await handleAgentToolCall(call);
              if (res?.message) fallbackActionReply = String(res.message);
            } else {
              const execResult = executeVoiceToolCall(
                call.name,
                call.args || {},
                pendingWhatsAppRef.current
              );
              if (execResult.pendingWhatsApp) {
                syncPendingWhatsApp(execResult.pendingWhatsApp);
              } else if (execResult.clearPendingWhatsApp) {
                syncPendingWhatsApp(null);
              }
              if (execResult.action) {
                triggerVoiceAction(execResult.action);
              }
              if (execResult.fallbackReply) {
                fallbackActionReply = execResult.fallbackReply;
              }
            }
          }
        }

        responseText =
          chatResult.text.trim() || fallbackActionReply || "हाँ जी, मैं यहीं आपके साथ हूँ।";

        setMessages((prev) => [
          ...prev,
          {
            id: createUniqueMessageId("zoya"),
            sender: "zoya",
            text: responseText,
            timestamp: Date.now(),
          },
        ]);

        if (!isMuted) {
          setAppState("speaking");
          const audioBase64 = await getZoyaAudio(responseText, config);
          if (audioBase64) {
            await playPCM(audioBase64, isMuted ? 0 : volume);
          }
        }
        setAppState("idle");
      }
    },
    [
      isMuted,
      volume,
      isSessionActive,
      config,
      syncPendingWhatsApp,
      triggerVoiceAction,
      handleAgentToolCall,
    ]
  );

  const toggleListening = async () => {
    if (isSessionActive || appState === "reconnecting") {
      setIsSessionActive(false);
      setIsMicHearing(false);
      stopCameraStream();
      if (liveSessionRef.current) {
        liveSessionRef.current.stop();
        liveSessionRef.current = null;
      }
      if (activeSessionLogIdRef.current) {
        updateSessionLog(activeSessionLogIdRef.current, { ended: true });
        activeSessionLogIdRef.current = null;
      }
      setAppState("idle");
      resetZoyaSession();
      return;
    }

    if (!config) return;
    setConnectionError(null);

    if (!permissions.mic) {
      setShowPermissionModal(true);
      return;
    }

    if (
      isNativeApp() &&
      !buildLiveWsUrl(config.serverUrl, config.serverToken) &&
      !(config.apiKey || "").trim()
    ) {
      setConnectionError({
        message:
          "कृपया 'Your API Key' में अपनी Gemini API Key (या सर्वर URL) डालें ताकि ज़ोया आपसे बात कर सके।",
        isFatal: true,
        reason: "Missing API Key",
      });
      return;
    }

    if (liveSessionRef.current) {
      liveSessionRef.current.stop();
      liveSessionRef.current = null;
    }

    try {
      setIsSessionActive(true);
      resetZoyaSession();

      const sessionLog = createSessionLog();
      activeSessionLogIdRef.current = sessionLog.id;

      const session = new LiveSessionManager(config);
      session.isMuted = isMuted;
      session.volume = volume;
      session.voicePurificationEnabled = permissionsRef.current.voicePurification !== false;
      liveSessionRef.current = session;

      session.onStateChange = (state) => {
        setAppState(state);
        if (state === "idle") {
          setIsSessionActive(false);
        } else {
          setIsSessionActive(true);
        }
      };

      session.onError = (err) => {
        console.error("Live session encountered error:", err);
        setConnectionError(err);
        setIsSessionActive(false);
        setAppState("idle");
        stopCameraStream();
        if (activeSessionLogIdRef.current) {
          updateSessionLog(activeSessionLogIdRef.current, { ended: true });
          activeSessionLogIdRef.current = null;
        }
        if (liveSessionRef.current) {
          liveSessionRef.current.stop();
          liveSessionRef.current = null;
        }
      };

      session.onMessage = (sender, text) => {
        setMessages((prev) => [
          ...prev,
          { id: createUniqueMessageId(sender), sender, text, timestamp: Date.now() },
        ]);
        if (activeSessionLogIdRef.current) {
          updateSessionLog(activeSessionLogIdRef.current, {
            incrementMessage: true,
            summary: sender === "user" ? text.slice(0, 70) : undefined,
          });
        }
      };

      session.onAction = (action) => {
        triggerVoiceAction(action);
      };

      session.onPendingWhatsAppChange = (pending) => {
        pendingWhatsAppRef.current = pending;
        setPendingWhatsApp(pending);
      };

      session.onCustomToolCall = (call) => handleAgentToolCall(call);

      session.onAudioLevel = (level) => {
        if (level > 0.012) {
          setIsMicHearing(true);
        } else if (level < 0.005) {
          setIsMicHearing(false);
        }
      };

      await session.start();
    } catch (e: any) {
      console.error("Failed to start session", e);
      setIsSessionActive(false);
      setAppState("idle");
      if (activeSessionLogIdRef.current) {
        updateSessionLog(activeSessionLogIdRef.current, { ended: true });
        activeSessionLogIdRef.current = null;
      }

      if (e?.name === "NotAllowedError" || e?.name === "PermissionDeniedError") {
        setShowPermissionModal(true);
      } else {
        setConnectionError({
          message:
            e?.message ||
            "लाइव सेशन शुरू नहीं हो पाया। कृपया इंटरनेट कनेक्शन या अपनी API Key जांचें।",
          isFatal: false,
          reason: e?.name || "Initialization Error",
        });
      }
    }
  };

  const handleTextSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!textInput.trim()) return;

    handleTextCommand(textInput);
    setTextInput("");
    if (!isSessionActive) {
      setShowTextInput(false);
    }
  };

  if (!config) {
    return <SetupScreen onComplete={handleConfigComplete} />;
  }

  return (
    <div
      className="h-[100dvh] w-screen bg-[#0A0C10] text-white flex flex-col items-center justify-between font-sans relative overflow-hidden m-0 p-0 apk-safe-area"
      onClick={() => {
        setMenuOpen(false);
        setShowVolumeSlider(false);
      }}
    >
      {showSettings && (
        <SetupScreen
          initialConfig={config}
          onComplete={handleConfigComplete}
          onCancel={() => setShowSettings(false)}
        />
      )}

      <SpecificationModal
        isOpen={showSpecsModal}
        onClose={() => setShowSpecsModal(false)}
        isUpdateAvailable={updateInfo.isUpdateAvailable}
        latestVersion={updateInfo.latestVersion}
        serverUrl={config?.serverUrl}
      />

      <PermissionsModal
        isOpen={showPermissionsModal}
        permissions={permissions}
        onChangePermissions={setPermissions}
        onClose={() => setShowPermissionsModal(false)}
      />

      <MemoryModal
        isOpen={showMemoryModal}
        initialTab={memoryInitialTab}
        chatMessages={messages}
        onClearChatHistory={() => {
          setMessages([]);
          resetZoyaSession();
          localStorage.removeItem("zoya_chat_history");
        }}
        onAllCleared={() => {
          setMessages([]);
          resetZoyaSession();
        }}
        onClose={() => setShowMemoryModal(false)}
      />

      <AutomationModal
        isOpen={showAutomationModal}
        onClose={() => setShowAutomationModal(false)}
      />

      {showPermissionModal && (
        <PermissionModal
          assistantName={config?.assistantName}
          onClose={() => setShowPermissionModal(false)}
        />
      )}

      <ConnectionErrorModal
        error={connectionError}
        assistantName={config?.assistantName}
        onClose={() => setConnectionError(null)}
        onOpenSettings={() => {
          setConnectionError(null);
          setShowSettings(true);
        }}
        onRetry={() => {
          setConnectionError(null);
          toggleListening();
        }}
        onOpenTextChat={() => {
          setConnectionError(null);
          setShowTextInput(true);
        }}
      />

      {/* संवेदनशील काम की पुष्टि (OTP / पेमेंट / पासवर्ड) */}
      {sensitiveConfirmation && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          onClick={() => setSensitiveConfirmation(null)}
        >
          <div
            className="w-full max-w-sm rounded-3xl bg-[#181A22] p-6 border border-amber-500/40 shadow-2xl space-y-4 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-14 h-14 bg-amber-500/15 border border-amber-500/30 rounded-full flex items-center justify-center mx-auto">
              <AlertTriangle size={26} className="text-amber-400" />
            </div>
            <div>
              <h3 className="text-lg font-semibold text-white mb-1">
                सुरक्षा अनुमति ज़रूरी है
              </h3>
              <p className="text-xs text-white/70 leading-relaxed">
                {sensitiveConfirmation.reason}
              </p>
              <div className="mt-2.5 bg-black/40 border border-white/10 rounded-xl p-2.5 text-[11px] font-mono text-amber-300 break-all">
                {sensitiveConfirmation.description}
              </div>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setSensitiveConfirmation(null)}
                className="flex-1 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-white/80 text-xs font-medium cursor-pointer"
              >
                रद्द करें
              </button>
              <button
                type="button"
                onClick={async () => {
                  const target = sensitiveConfirmation;
                  setSensitiveConfirmation(null);
                  const res = await executeNativeDeviceAction(
                    target.actionName,
                    target.payload,
                    permissionsRef.current,
                    true
                  );
                  if (liveSessionRef.current && isSessionActive) {
                    liveSessionRef.current.sendText(
                      `[SYSTEM: User confirmed sensitive action ${target.actionName}. Result: ${res.message}]`
                    );
                  }
                }}
                className="flex-1 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-black font-semibold text-xs cursor-pointer"
              >
                हाँ, अनुमति दें
              </button>
            </div>
          </div>
        </div>
      )}

      {showIOSGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-3xl bg-[#181A22] p-8 border border-white/10 shadow-2xl flex flex-col items-center text-center gap-6">
            <div className="w-16 h-16 bg-white/5 rounded-full flex items-center justify-center mb-2">
              <Download size={32} className="text-cyan-400" />
            </div>
            <div>
              <h3 className="text-xl font-medium text-white mb-2">iPhone पर इंस्टॉल करें</h3>
              <p className="text-sm text-white/60 leading-relaxed">
                {config?.assistantName || "Zoya"} को होम स्क्रीन पर जोड़ने के लिए:
                <br />
                <br />
                1. नीचे Safari में <strong>Share</strong> बटन दबाएँ।
                <br />
                2. नीचे स्क्रॉल करके <strong>Add to Home Screen</strong> चुनें।
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="w-full py-3 mt-2 rounded-xl bg-white/10 hover:bg-white/20 transition-colors text-white font-medium cursor-pointer"
            >
              बंद करें
            </button>
          </div>
        </div>
      )}

      {showAndroidGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-3xl bg-[#181A22] p-8 border border-white/10 shadow-2xl flex flex-col items-center text-center gap-6">
            <div className="w-16 h-16 bg-white/5 rounded-full flex items-center justify-center mb-2">
              <Download size={32} className="text-cyan-400" />
            </div>
            <div>
              <h3 className="text-xl font-medium text-white mb-2">ऐप इंस्टॉल करें</h3>
              <p className="text-sm text-white/60 leading-relaxed">
                {config?.assistantName || "Zoya"} को फोन पर इंस्टॉल करने के लिए:
                <br />
                <br />
                1. ऊपर दाईं तरफ़ ब्राउज़र मेनू (<strong>⋮</strong>) दबाएँ।
                <br />
                2. <strong>Install app</strong> या <strong>Add to Home Screen</strong> चुनें।
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowAndroidGuide(false)}
              className="w-full py-3 mt-2 rounded-xl bg-white/10 hover:bg-white/20 transition-colors text-white font-medium cursor-pointer"
            >
              बंद करें
            </button>
          </div>
        </div>
      )}

      {showClearConfirm && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          onClick={() => {
            setShowClearConfirm(false);
            setClearIncludeGaming(false);
          }}
        >
          <div
            className="w-full max-w-sm rounded-3xl bg-[#181A22] p-7 border border-white/10 shadow-2xl flex flex-col items-center text-center gap-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-14 h-14 bg-red-500/15 border border-red-500/30 rounded-full flex items-center justify-center">
              <Trash2 size={26} className="text-red-400" />
            </div>
            <div className="space-y-2">
              <h3 className="text-lg font-medium text-white">मेमोरी साफ़ करें</h3>
              <p className="text-xs sm:text-sm text-white/60 leading-relaxed">
                क्या आप सारे सहेजे गए नियम, 7 दिन की यादें और चैट हिस्ट्री हटाना चाहते हैं?
              </p>
            </div>

            <label className="w-full flex items-center gap-2.5 bg-black/35 border border-white/10 rounded-xl px-3.5 py-2.5 text-left cursor-pointer">
              <input
                type="checkbox"
                checked={clearIncludeGaming}
                onChange={(e) => setClearIncludeGaming(e.target.checked)}
                className="w-4 h-4 accent-rose-500 rounded cursor-pointer"
              />
              <span className="text-xs text-white/85">गेमिंग स्किल भी मिटाएँ</span>
            </label>

            <div className="flex items-center gap-3 w-full">
              <button
                type="button"
                onClick={() => {
                  setShowClearConfirm(false);
                  setClearIncludeGaming(false);
                }}
                className="flex-1 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 transition-colors text-white/80 text-sm font-medium cursor-pointer"
              >
                रद्द करें
              </button>
              <button
                type="button"
                onClick={() => {
                  clearAllMemories(clearIncludeGaming);
                  setMessages([]);
                  resetZoyaSession();
                  setShowClearConfirm(false);
                  setClearIncludeGaming(false);
                }}
                className="flex-1 py-2.5 rounded-xl bg-red-500/20 hover:bg-red-500/30 border border-red-500/40 transition-colors text-red-300 text-sm font-medium cursor-pointer"
              >
                हाँ, मिटा दें
              </button>
            </div>
          </div>
        </div>
      )}

      {/* हेडर */}
      <header className="w-full flex justify-between items-center z-20 shrink-0 px-6 py-6 md:px-12 md:py-8">
        <h1 className="text-xl md:text-2xl font-light tracking-[0.3em] uppercase opacity-90 text-white/90">
          {config.assistantName.split("").join(".")}
        </h1>

        <div className="flex items-center gap-2.5 sm:gap-3">
          {/* चैट हिस्ट्री आइकन */}
          <button
            type="button"
            onClick={() => {
              setMemoryInitialTab("history");
              setShowMemoryModal(true);
            }}
            className="p-3 rounded-[14px] bg-[#181A22]/90 backdrop-blur-md hover:bg-[#252836] transition-colors border border-white/5 shadow-lg relative text-white/80 hover:text-white cursor-pointer"
            title="चैट हिस्ट्री और मेमोरी"
          >
            <MessageSquare size={20} className="opacity-85 text-white" />
            {messages.length > 0 && (
              <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-cyan-400" />
            )}
          </button>

          {/* Topic & Script बटन */}
          <button
            type="button"
            onClick={() => setShowTopicModal(true)}
            className="p-3 rounded-[14px] bg-[#181A22]/90 backdrop-blur-md hover:bg-[#252836] transition-colors border border-white/5 shadow-lg relative text-white/80 hover:text-white cursor-pointer"
            title="विषय और स्क्रिप्ट (Topic & Script)"
          >
            <ScrollText
              size={20}
              className={config?.activeTopicOrScript?.trim() ? "text-amber-400" : "opacity-80 text-white"}
            />
            {config?.activeTopicOrScript?.trim() && (
              <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-amber-400 shadow-sm shadow-amber-400/50" />
            )}
          </button>

          {/* Settings ड्रॉपडाउन */}
          <div className="relative">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setMenuOpen(!menuOpen);
              }}
              className="p-3 rounded-[14px] bg-[#181A22]/90 backdrop-blur-md hover:bg-[#252836] transition-colors border border-white/5 shadow-lg relative cursor-pointer"
              title={updateInfo.isUpdateAvailable ? "Settings (नया अपडेट उपलब्ध)" : "Settings"}
            >
              <Settings size={20} className="opacity-80 text-white" />
              {updateInfo.isUpdateAvailable && (
                <span
                  className="absolute -top-1 -right-1 flex h-3.5 w-3.5"
                  title="नया अपडेट उपलब्ध है!"
                >
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-500 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-3.5 w-3.5 bg-rose-600 border-2 border-[#12141F]"></span>
                </span>
              )}
            </button>

            <AnimatePresence>
              {menuOpen && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.95, y: -10 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95, y: -10 }}
                  transition={{ duration: 0.15 }}
                  className="absolute right-0 top-full mt-2 w-60 max-h-[78dvh] overflow-y-auto bg-[#181A22] border border-white/10 rounded-xl shadow-2xl py-1 z-50"
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      setShowSpecsModal(true);
                    }}
                    className="w-full text-left px-4 py-3 text-sm text-cyan-300 hover:bg-white/5 transition-colors flex items-center justify-between border-b border-white/5 cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="relative">
                        <Cpu size={16} className="text-cyan-400" />
                        {updateInfo.isUpdateAvailable && (
                          <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-rose-500 ring-2 ring-[#181A22] animate-pulse" />
                        )}
                      </div>
                      <span>Specification</span>
                    </div>
                    {updateInfo.isUpdateAvailable ? (
                      <span className="flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-500/25 text-rose-300 border border-rose-500/40 animate-pulse">
                        NEW
                      </span>
                    ) : (
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 font-semibold">
                        {APP_VERSION_INFO.version}
                      </span>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      setShowSettings(true);
                    }}
                    className="w-full text-left px-4 py-3 text-sm text-white/90 hover:bg-white/5 transition-colors flex items-center gap-3 cursor-pointer"
                  >
                    <Edit3 size={16} className="text-orange-400" />
                    <span>Personalised</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      setShowSettings(true);
                    }}
                    className="w-full text-left px-4 py-3 text-sm text-white/90 hover:bg-white/5 transition-colors flex items-center gap-3 cursor-pointer"
                  >
                    <Key size={16} className="text-violet-400" />
                    <span>Your API Key</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      setShowVoiceModal(true);
                    }}
                    className="w-full text-left px-4 py-3 text-sm text-white/90 hover:bg-white/5 transition-colors flex items-center gap-3 border-t border-white/5 cursor-pointer"
                  >
                    <Volume2 size={16} className="text-pink-400" />
                    <div className="flex-1 flex items-center justify-between">
                      <span>Voice / आवाज़</span>
                      <span className="text-[10px] text-pink-300 font-medium px-2 py-0.5 rounded-full bg-pink-500/15 border border-pink-500/25">
                        {config?.voiceName || "Kore"}
                      </span>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      setShowTopicModal(true);
                    }}
                    className="w-full text-left px-4 py-3 text-sm text-white/90 hover:bg-white/5 transition-colors flex items-center gap-3 border-t border-white/5 cursor-pointer"
                  >
                    <ScrollText size={16} className="text-amber-400" />
                    <div className="flex-1 flex items-center justify-between">
                      <span>Topic & Script</span>
                      {config?.activeTopicOrScript?.trim() && (
                        <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
                      )}
                    </div>
                  </button>

                  {/* नए सेक्शन: Permissions, Memory, Automation */}
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      setShowPermissionsModal(true);
                    }}
                    className="w-full text-left px-4 py-3 text-sm text-white/90 hover:bg-white/5 transition-colors flex items-center gap-3 border-t border-white/5 cursor-pointer"
                  >
                    <ShieldCheck size={16} className="text-emerald-400" />
                    <span>Permissions (अनुमतियाँ)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      setMemoryInitialTab("rules");
                      setShowMemoryModal(true);
                    }}
                    className="w-full text-left px-4 py-3 text-sm text-white/90 hover:bg-white/5 transition-colors flex items-center gap-3 border-t border-white/5 cursor-pointer"
                  >
                    <Brain size={16} className="text-violet-400" />
                    <span>Memory (मेमोरी व नियम)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      setShowAutomationModal(true);
                    }}
                    className="w-full text-left px-4 py-3 text-sm text-white/90 hover:bg-white/5 transition-colors flex items-center gap-3 border-t border-white/5 cursor-pointer"
                  >
                    <Zap size={16} className="text-amber-400" />
                    <span>Automation (ऑटोमेशन)</span>
                  </button>

                  {!isInstalled && !isNativeApp() && (
                    <button
                      type="button"
                      onClick={async () => {
                        if (isIOS) {
                          setShowIOSGuide(true);
                        } else {
                          const success = await install();
                          if (!success && !isInstallable) {
                            setShowAndroidGuide(true);
                          }
                        }
                        setMenuOpen(false);
                      }}
                      className="w-full text-left px-4 py-3 text-sm text-cyan-400 hover:bg-white/5 transition-colors flex items-center gap-3 border-t border-white/5 cursor-pointer"
                    >
                      <Download size={16} />
                      <span>Install App</span>
                    </button>
                  )}

                  <label className="w-full text-left px-4 py-3 text-sm text-white/90 hover:bg-white/5 transition-colors flex items-center gap-3 cursor-pointer border-t border-white/5">
                    <input
                      type="file"
                      accept="video/*"
                      className="hidden"
                      onChange={(e) => {
                        handleVideoUpload(e);
                        setMenuOpen(false);
                      }}
                    />
                    <Video size={16} className="text-pink-400" />
                    <span>{videoSrc ? "Change Video" : "Upload Video"}</span>
                  </label>

                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      handleForceUpdateApp();
                    }}
                    disabled={updatingPWA}
                    className="w-full text-left px-4 py-3 text-sm text-emerald-400 hover:bg-white/5 transition-colors flex items-center gap-3 border-t border-white/5 cursor-pointer"
                  >
                    <RefreshCw size={16} className={updatingPWA ? "animate-spin" : ""} />
                    <span>{updatingPWA ? "अपडेट हो रहा है..." : "Update / Refresh App"}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      setClearIncludeGaming(false);
                      setShowClearConfirm(true);
                    }}
                    className="w-full text-left px-4 py-3 text-sm text-red-400 hover:bg-white/5 transition-colors flex items-center gap-3 border-t border-white/5 cursor-pointer"
                  >
                    <Trash2 size={16} />
                    <span>Clear Memory</span>
                  </button>

                  {videoSrc && (
                    <button
                      type="button"
                      onClick={() => {
                        setVideoSrc(null);
                        localStorage.removeItem("zoya_video_bg");
                        setMenuOpen(false);
                      }}
                      className="w-full text-left px-4 py-3 text-sm text-red-400 hover:bg-white/5 transition-colors flex items-center gap-3 border-t border-white/5 cursor-pointer"
                    >
                      <Video size={16} />
                      <span>वीडियो हटाएँ</span>
                    </button>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </header>

      {/* वीडियो बैकग्राउंड */}
      {videoSrc && (
        <div className="absolute inset-0 z-0 pointer-events-none overflow-hidden bg-black flex items-center justify-center">
          <video
            ref={bgVideoRef}
            src={videoSrc}
            loop
            muted={true}
            playsInline
            className="absolute inset-0 w-full h-full object-cover opacity-40 blur-2xl scale-110"
          />
          <video
            ref={mainVideoRef}
            src={videoSrc}
            loop
            muted={true}
            playsInline
            className="relative w-full h-full object-contain opacity-90 z-10"
          />
        </div>
      )}

      {/* मुख्य हिस्सा - लाइव विज़ुअलाइज़र */}
      <main className="flex-1 w-full flex flex-col items-center justify-center px-6 relative z-10">
        {/* स्टेटस बैज */}
        <div className="absolute top-4 w-full flex justify-center z-20 pointer-events-none">
          <AnimatePresence>
            {appState === "processing" && (
              <motion.div
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="flex items-center gap-2 text-cyan-400 text-sm md:text-base italic bg-black/60 px-4 py-2 rounded-full backdrop-blur-md border border-cyan-500/20 shadow-lg"
              >
                <Loader2 size={16} className="animate-spin" />
                जवाब तैयार कर रही हूँ...
              </motion.div>
            )}
            {appState === "listening" && (
              <motion.div
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="flex items-center gap-2 text-emerald-400 text-sm md:text-base italic bg-black/60 px-4 py-2 rounded-full backdrop-blur-md border border-emerald-500/20 shadow-lg"
              >
                <div
                  className={`w-2.5 h-2.5 rounded-full transition-all duration-200 ${
                    isMicHearing
                      ? "bg-emerald-300 scale-125 shadow-[0_0_12px_#34d399]"
                      : "bg-emerald-400 animate-pulse"
                  }`}
                />
                <span>{isMicHearing ? "आपकी आवाज़ आ रही है..." : "सुन रही हूँ..."}</span>
              </motion.div>
            )}
            {appState === "speaking" && (
              <motion.div
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="flex items-center gap-2 text-pink-400 text-sm md:text-base italic bg-black/60 px-4 py-2 rounded-full backdrop-blur-md border border-pink-500/20 shadow-lg"
              >
                <Volume2 size={16} className="animate-pulse" />
                बोल रही हूँ...
              </motion.div>
            )}
            {appState === "reconnecting" && (
              <motion.div
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="flex items-center gap-2 text-amber-300 text-sm md:text-base italic bg-black/75 px-4 py-2 rounded-full backdrop-blur-md border border-amber-500/30 shadow-lg pointer-events-auto cursor-pointer"
                onClick={toggleListening}
                title="रद्द करने के लिए टैप करें"
              >
                <Loader2 size={16} className="animate-spin text-amber-400" />
                <span>
                  फिर से जुड़ रही हूँ ({liveSessionRef.current?.reconnectAttempts || 1}/3)...
                </span>
                <span className="text-[11px] text-white/50 not-italic ml-1">(रद्द करें)</span>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* कैमरा छोटा प्रीव्यू (केवल बोलकर चालू करने पर ही दिखता है) */}
        {cameraMode !== "off" && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="absolute top-16 right-4 sm:right-8 z-30 w-28 sm:w-36 rounded-2xl overflow-hidden bg-black/90 border border-cyan-500/40 shadow-2xl"
          >
            <video
              ref={cameraVideoRef}
              autoPlay
              playsInline
              muted
              className={`w-full aspect-[3/4] object-cover ${
                cameraMode === "front" ? "-scale-x-100" : ""
              }`}
            />
            <div className="px-2 py-1 bg-black/80 flex items-center justify-between text-[10px]">
              <span className="flex items-center gap-1 text-cyan-300">
                <Camera size={11} />
                {cameraMode === "front" ? "फ्रंट कैमरा" : "बैक कैमरा"}
              </span>
              <button
                type="button"
                onClick={stopCameraStream}
                className="p-0.5 text-white/60 hover:text-white cursor-pointer"
                title="कैमरा बंद करें"
              >
                <X size={12} />
              </button>
            </div>
          </div>
        )}

        {/* बीच वाला कार्ड */}
        {!videoSrc && (
          <div
            onClick={toggleListening}
            title={isSessionActive ? "सेशन बंद करने के लिए टैप करें" : "बात करने के लिए टैप करें"}
            className="w-full max-w-[400px] aspect-[4/5] rounded-[32px] bg-[#181A22] border border-white/5 shadow-2xl relative overflow-hidden flex items-center justify-center cursor-pointer transition-transform hover:scale-[1.01] active:scale-[0.99]"
          >
            <Visualizer state={appState} />
          </div>
        )}
      </main>

      {/* नीचे के बटन */}
      <footer className="w-full flex flex-col items-center justify-center pb-8 md:pb-12 pt-6 px-6 z-20 shrink-0 gap-6">
        <AnimatePresence>
          {(isSessionActive || showTextInput) && (
            <motion.form
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 20 }}
              onSubmit={handleTextSubmit}
              className="w-full max-w-md flex items-center gap-2 bg-white/5 border border-white/10 rounded-full p-1 pl-4 backdrop-blur-md shadow-2xl"
            >
              <input
                type="text"
                value={textInput}
                onChange={(e) => setTextInput(e.target.value)}
                placeholder={`${config.assistantName} को संदेश लिखें...`}
                className="flex-1 bg-transparent border-none outline-none text-white placeholder:text-white/30 text-sm"
                autoFocus={showTextInput}
              />
              <button
                type="submit"
                disabled={!textInput.trim()}
                className="p-2 rounded-full bg-violet-500 hover:bg-violet-600 disabled:opacity-50 disabled:hover:bg-violet-500 transition-colors cursor-pointer"
              >
                <Send size={16} />
              </button>
            </motion.form>
          )}
        </AnimatePresence>

        <div className="w-full max-w-sm flex items-center justify-center gap-4">
          <button
            type="button"
            onClick={toggleListening}
            className={`
              flex-1 relative flex items-center justify-center gap-2 py-4 md:py-5 rounded-3xl font-medium tracking-wide transition-all duration-300 shadow-xl backdrop-blur-md cursor-pointer
              ${
                appState === "reconnecting"
                  ? "bg-[#181A22]/90 text-amber-300 border border-amber-500/30 hover:bg-[#252836]"
                  : isSessionActive
                  ? "bg-red-500/20 text-red-400 border border-red-500/50 hover:bg-red-500/30"
                  : "bg-[#252836]/95 text-white border border-white/5 hover:bg-[#2C2F3F]"
              }
            `}
          >
            {appState === "reconnecting" ? (
              <div className="flex flex-col items-center justify-center leading-tight">
                <div className="flex items-center gap-2 text-amber-300 font-semibold">
                  <Loader2 size={18} className="animate-spin text-amber-400" />
                  <span className="text-[14px]">
                    फिर से जुड़ रही हूँ ({liveSessionRef.current?.reconnectAttempts || 1}/3)...
                  </span>
                </div>
                <span className="text-[11px] text-white/50 font-normal">रद्द करने के लिए टैप करें</span>
              </div>
            ) : isSessionActive ? (
              <>
                <MicOff size={20} />
                <span className="text-[15px]">बातचीत बंद करें</span>
              </>
            ) : (
              <span className="text-[15px]">Initialize {config.assistantName.toUpperCase()}</span>
            )}
          </button>

          <div className="relative flex items-center justify-center">
            <AnimatePresence>
              {showVolumeSlider && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.92, y: 8 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.92, y: 8 }}
                  transition={{ duration: 0.15 }}
                  className="absolute bottom-full right-0 mb-3 px-3.5 py-2.5 bg-[#181A22]/95 backdrop-blur-md border border-white/10 rounded-2xl shadow-2xl z-50 flex items-center gap-3 w-[184px]"
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    onClick={() => setIsMuted(!isMuted)}
                    className="text-white/80 hover:text-white transition-colors shrink-0 cursor-pointer"
                    title={isMuted ? "आवाज़ खोलें" : "आवाज़ बंद करें"}
                  >
                    {isMuted || volume === 0 ? (
                      <VolumeX size={16} className="text-white/40" />
                    ) : (
                      <Volume2 size={16} className="text-white/85" />
                    )}
                  </button>
                  <input
                    type="range"
                    min="0"
                    max="1"
                    step="0.01"
                    value={isMuted ? 0 : volume}
                    onChange={(e) => {
                      const val = parseFloat(e.target.value);
                      setVolume(val);
                      if (val === 0) setIsMuted(true);
                      else setIsMuted(false);
                    }}
                    style={{
                      background: `linear-gradient(to right, #ec4899 0%, #ec4899 ${
                        (isMuted ? 0 : volume) * 100
                      }%, rgba(255,255,255,0.18) ${(isMuted ? 0 : volume) * 100}%, rgba(255,255,255,0.18) 100%)`,
                    }}
                    className="w-full h-1.5 rounded-full appearance-none cursor-pointer accent-pink-500"
                  />
                </motion.div>
              )}
            </AnimatePresence>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setShowVolumeSlider(!showVolumeSlider);
              }}
              className={`p-4 rounded-3xl border backdrop-blur-md transition-colors shadow-lg cursor-pointer ${
                showVolumeSlider
                  ? "bg-[#252836]/95 border-white/20"
                  : "bg-[#181A22]/90 border-white/5 hover:bg-[#252836]"
              }`}
              title="वॉल्यूम"
            >
              {isMuted || volume === 0 ? (
                <VolumeX size={20} className="text-white/40" />
              ) : (
                <Volume2 size={20} className="text-white/70" />
              )}
            </button>
          </div>
        </div>
      </footer>

      {showTopicModal && (
        <TopicScriptModal
          assistantName={config?.assistantName}
          currentTopic={config?.activeTopicOrScript || ""}
          onSave={handleUpdateTopic}
          onClose={() => setShowTopicModal(false)}
        />
      )}

      <VoiceActionOverlay
        activeAction={activeAction}
        pendingWhatsApp={pendingWhatsApp}
        onDismissAction={() => setActiveAction(null)}
        onConfirmWhatsApp={(confirmed) => {
          syncPendingWhatsApp(null);
          setActiveAction({
            id: `${Date.now()}-wa`,
            toolName: "confirm_and_open_whatsapp",
            title: confirmed.recipientName
              ? `WhatsApp: ${confirmed.recipientName}`
              : `WhatsApp: ${confirmed.displayPhone}`,
            subtitle: `${confirmed.displayPhone} • "${confirmed.message}"`,
            url: confirmed.url,
            category: "whatsapp",
            recipientName: confirmed.recipientName,
            phoneNumber: confirmed.displayPhone,
            messageText: confirmed.message,
            autoLaunched: true,
            timestamp: Date.now(),
          });
          if (liveSessionRef.current && isSessionActive) {
            liveSessionRef.current.sendText(
              `[SYSTEM: User verified and opened WhatsApp for ${confirmed.displayPhone} with message "${confirmed.message}". Acknowledge briefly in Hindi.]`
            );
          }
        }}
        onCancelWhatsApp={() => {
          syncPendingWhatsApp(null);
          if (liveSessionRef.current && isSessionActive) {
            liveSessionRef.current.sendText(
              "[SYSTEM: User cancelled the WhatsApp draft. Acknowledge briefly in Hindi.]"
            );
          }
        }}
        onUpdatePendingWhatsApp={(updated) => {
          syncPendingWhatsApp(updated);
          if (liveSessionRef.current && isSessionActive) {
            liveSessionRef.current.sendText(
              `[SYSTEM: User updated the WhatsApp draft to ${updated.displayPhone} and "${updated.message}". Ask them to confirm.]`
            );
          }
        }}
      />

      {showVoiceModal && (
        <VoiceSelectorModal
          assistantName={config?.assistantName}
          currentVoice={config?.voiceName || "Kore"}
          apiKey={config?.apiKey}
          serverUrl={config?.serverUrl}
          serverToken={config?.serverToken}
          onSelectVoice={handleSelectVoice}
          onClose={() => setShowVoiceModal(false)}
        />
      )}
    </div>
  );
}
