import { registerPlugin } from "@capacitor/core";
import { NativePermissionStatus, PermissionSettings } from "../types";
import { isNativeApp } from "../utils/apiUrl";

export interface ZoyaAgentPluginInterface {
  getPermissionStatus(): Promise<NativePermissionStatus>;
  openAccessibilitySettings(): Promise<{ opened: boolean }>;
  requestScreenCapture(): Promise<{ granted: boolean }>;
  stopScreenCapture(): Promise<{ stopped: boolean }>;
  captureScreenFrame(): Promise<{ base64?: string; mimeType?: string; width?: number; height?: number; error?: string }>;
  tap(options: { x: number; y: number }): Promise<{ ok: boolean; error?: string }>;
  swipe(options: { x1: number; y1: number; x2: number; y2: number; durationMs?: number }): Promise<{ ok: boolean; error?: string }>;
  scroll(options: { direction: "up" | "down" | "left" | "right" }): Promise<{ ok: boolean; error?: string }>;
  typeText(options: { text: string }): Promise<{ ok: boolean; error?: string }>;
  openApp(options: { name: string }): Promise<{ ok: boolean; packageName?: string; error?: string }>;
  globalAction(options: { action: "back" | "home" | "recents" }): Promise<{ ok: boolean; error?: string }>;
  openExactAlarmSettings(): Promise<{ opened: boolean }>;
  openBatteryOptimizationSettings(): Promise<{ opened: boolean }>;
  scheduleAutomation(options: {
    id: string;
    title: string;
    message: string;
    targetApp: string;
    phoneOrTarget?: string;
    triggerAtMillis: number;
  }): Promise<{ ok: boolean; error?: string }>;
  cancelAutomation(options: { id: string }): Promise<{ ok: boolean }>;
  setVoiceAudioMode(options: { active: boolean }): Promise<{ ok: boolean; error?: string }>;
  requestCallPermissions(): Promise<{ contactsGranted: boolean; callPhoneGranted: boolean }>;
  callContact(options: {
    query: string;
    variants?: string[];
  }): Promise<{
    ok: boolean;
    mode?: "call" | "dial";
    contactName?: string;
    phoneNumber?: string;
    ambiguous?: boolean;
    matches?: string[];
    notFound?: boolean;
    permissionDenied?: boolean;
    error?: string;
  }>;
}

const ZoyaAgent = registerPlugin<ZoyaAgentPluginInterface>("ZoyaAgent");

const SENSITIVE_KEYWORDS = [
  "otp",
  "ओटीपी",
  "password",
  "पासवर्ड",
  "pin",
  "पिन",
  "cvv",
  "upi",
  "यूपीआई",
  "pay",
  "payment",
  "पेमेंट",
  "पैसे",
  "rupees",
  "रुपये",
  "transfer",
  "ट्रांसफर",
  "bank",
  "बैंक",
  "gpay",
  "phonepe",
  "paytm",
];

export function isSensitiveActionPayload(payload: Record<string, any>): boolean {
  const combined = JSON.stringify(payload || {}).toLowerCase();
  return SENSITIVE_KEYWORDS.some((kw) => combined.includes(kw));
}

export async function getNativePermissionStatus(): Promise<NativePermissionStatus> {
  if (!isNativeApp()) {
    let micGranted = false;
    let cameraGranted = false;
    try {
      if (navigator.permissions?.query) {
        const mic = await navigator.permissions.query({ name: "microphone" as PermissionName });
        micGranted = mic.state === "granted";
        const cam = await navigator.permissions.query({ name: "camera" as PermissionName });
        cameraGranted = cam.state === "granted";
      }
    } catch {}
    return {
      isNative: false,
      micGranted,
      cameraGranted,
      contactsGranted: false,
      callPhoneGranted: false,
      accessibilityEnabled: false,
      screenCaptureActive: false,
      exactAlarmsAllowed: false,
      batteryOptimizationIgnored: false,
    };
  }

  try {
    return await ZoyaAgent.getPermissionStatus();
  } catch (e) {
    console.warn("Native getPermissionStatus error:", e);
    return {
      isNative: true,
      micGranted: false,
      cameraGranted: false,
      contactsGranted: false,
      callPhoneGranted: false,
      accessibilityEnabled: false,
      screenCaptureActive: false,
      exactAlarmsAllowed: false,
      batteryOptimizationIgnored: false,
    };
  }
}

export async function openAndroidAccessibilitySettings(): Promise<boolean> {
  if (!isNativeApp()) return false;
  try {
    const res = await ZoyaAgent.openAccessibilitySettings();
    return Boolean(res?.opened);
  } catch {
    return false;
  }
}

export async function requestAndroidScreenCapture(): Promise<boolean> {
  if (!isNativeApp()) return false;
  try {
    const res = await ZoyaAgent.requestScreenCapture();
    return Boolean(res?.granted);
  } catch {
    return false;
  }
}

export async function stopAndroidScreenCapture(): Promise<void> {
  if (!isNativeApp()) return;
  try {
    await ZoyaAgent.stopScreenCapture();
  } catch {}
}

export async function captureAndroidScreenFrame(): Promise<{
  base64: string;
  mimeType: string;
} | null> {
  if (!isNativeApp()) return null;
  try {
    const res = await ZoyaAgent.captureScreenFrame();
    if (res?.base64) {
      return { base64: res.base64, mimeType: res.mimeType || "image/jpeg" };
    }
    return null;
  } catch {
    return null;
  }
}

export async function openAndroidExactAlarmSettings(): Promise<boolean> {
  if (!isNativeApp()) return false;
  try {
    const res = await ZoyaAgent.openExactAlarmSettings();
    return Boolean(res?.opened);
  } catch {
    return false;
  }
}

export async function openAndroidBatteryOptimizationSettings(): Promise<boolean> {
  if (!isNativeApp()) return false;
  try {
    const res = await ZoyaAgent.openBatteryOptimizationSettings();
    return Boolean(res?.opened);
  } catch {
    return false;
  }
}

export async function scheduleNativeAutomation(params: {
  id: string;
  title: string;
  message: string;
  targetApp: string;
  phoneOrTarget?: string;
  triggerAtMillis: number;
}): Promise<boolean> {
  if (!isNativeApp()) return false;
  try {
    const res = await ZoyaAgent.scheduleAutomation(params);
    return Boolean(res?.ok);
  } catch {
    return false;
  }
}

export async function cancelNativeAutomation(id: string): Promise<void> {
  if (!isNativeApp()) return;
  try {
    await ZoyaAgent.cancelAutomation({ id });
  } catch {}
}

export async function setNativeVoiceAudioMode(active: boolean): Promise<void> {
  if (!isNativeApp()) return;
  try {
    await ZoyaAgent.setVoiceAudioMode({ active });
  } catch {}
}

export async function requestAndroidCallPermissions(): Promise<{
  contactsGranted: boolean;
  callPhoneGranted: boolean;
}> {
  if (!isNativeApp()) {
    return { contactsGranted: false, callPhoneGranted: false };
  }
  try {
    return await ZoyaAgent.requestCallPermissions();
  } catch {
    return { contactsGranted: false, callPhoneGranted: false };
  }
}

export async function callAndroidContact(
  query: string,
  variants?: string[]
): Promise<{
  ok: boolean;
  mode?: "call" | "dial";
  contactName?: string;
  phoneNumber?: string;
  ambiguous?: boolean;
  matches?: string[];
  notFound?: boolean;
  permissionDenied?: boolean;
  error?: string;
}> {
  const cleanQuery = (query || "").trim();
  if (!cleanQuery) {
    return { ok: false, error: "कॉल करने के लिए नाम या नंबर बताएँ।" };
  }

  const cleanDigits = cleanQuery.replace(/[^\d+]/g, "");
  const looksLikePhoneNumber =
    /^[+\d][\d\s\-()]{5,}$/.test(cleanQuery) && cleanDigits.replace("+", "").length >= 6;

  if (!isNativeApp()) {
    if (looksLikePhoneNumber && typeof document !== "undefined") {
      const a = document.createElement("a");
      a.href = `tel:${cleanDigits}`;
      a.style.display = "none";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      return {
        ok: true,
        mode: "dial",
        contactName: cleanQuery,
        phoneNumber: cleanDigits,
      };
    }
    return {
      ok: false,
      error: "फ़ोन कॉन्टैक्ट्स से नाम के ज़रिए ऑटो-कॉल करने के लिए Android APK का उपयोग करें।",
    };
  }

  try {
    return await ZoyaAgent.callContact({
      query: cleanQuery,
      variants: Array.isArray(variants) ? variants.filter(Boolean) : [],
    });
  } catch (e: any) {
    return {
      ok: false,
      error: e?.message || "कॉल लगाने में समस्या आई।",
    };
  }
}

export async function executeNativeDeviceAction(
  actionName: string,
  args: Record<string, any>,
  permissions: PermissionSettings,
  bypassSafetyCheck = false
): Promise<{
  ok: boolean;
  requiresConfirmation?: boolean;
  confirmationReason?: string;
  message: string;
}> {
  if (!permissions.touchControl) {
    return {
      ok: false,
      message: "Permissions में 'टच करना' बंद है। कृपया पहले Permissions खोलकर इसे ऑन करें।",
    };
  }

  if (!bypassSafetyCheck && isSensitiveActionPayload(args)) {
    return {
      ok: false,
      requiresConfirmation: true,
      confirmationReason: "पैसे के लेन-देन, पासवर्ड या OTP से जुड़े काम के लिए आपकी स्पष्ट अनुमति ज़रूरी है।",
      message: "इस संवेदनशील काम के लिए स्क्रीन पर यूज़र की पुष्टि माँगी गई है।",
    };
  }

  if (!isNativeApp()) {
    return {
      ok: false,
      message: "दूसरे ऐप में टच, टाइप और स्क्रॉल केवल Android APK में चलते हैं, वेब ब्राउज़र में नहीं।",
    };
  }

  try {
    if (actionName === "device_tap") {
      const res = await ZoyaAgent.tap({ x: Number(args.x || 0), y: Number(args.y || 0) });
      return { ok: res.ok, message: res.ok ? "स्क्रीन पर टैप कर दिया।" : res.error || "टैप नहीं हो पाया।" };
    }
    if (actionName === "device_swipe") {
      const res = await ZoyaAgent.swipe({
        x1: Number(args.x1 || 0),
        y1: Number(args.y1 || 0),
        x2: Number(args.x2 || 0),
        y2: Number(args.y2 || 0),
        durationMs: Number(args.durationMs || 300),
      });
      return { ok: res.ok, message: res.ok ? "स्वाइप कर दिया।" : res.error || "स्वाइप नहीं हो पाया।" };
    }
    if (actionName === "device_scroll") {
      const dir = (args.direction || "down") as "up" | "down" | "left" | "right";
      const res = await ZoyaAgent.scroll({ direction: dir });
      return { ok: res.ok, message: res.ok ? `${dir} स्क्रॉल कर दिया।` : res.error || "स्क्रॉल नहीं हो पाया।" };
    }
    if (actionName === "device_type") {
      const res = await ZoyaAgent.typeText({ text: String(args.text || "") });
      return { ok: res.ok, message: res.ok ? "टेक्स्ट टाइप कर दिया।" : res.error || "टाइप नहीं हो पाया।" };
    }
    if (actionName === "open_app") {
      const res = await ZoyaAgent.openApp({ name: String(args.name || "") });
      return {
        ok: res.ok,
        message: res.ok ? `${args.name} ऐप खोल दिया।` : res.error || `${args.name} ऐप नहीं मिला।`,
      };
    }
    if (actionName === "device_global_action") {
      const act = (args.action || "back") as "back" | "home" | "recents";
      const res = await ZoyaAgent.globalAction({ action: act });
      return { ok: res.ok, message: res.ok ? `${act} दबाया।` : res.error || "एक्शन पूरा नहीं हुआ।" };
    }
    return { ok: false, message: "अनजान डिवाइस कमांड।" };
  } catch (e: any) {
    return { ok: false, message: e?.message || "Android नेटिव एक्शन में दिक्कत आई।" };
  }
}
