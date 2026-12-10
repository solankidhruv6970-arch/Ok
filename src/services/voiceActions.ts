export interface VoiceActionEvent {
  id: string;
  toolName: string;
  title: string;
  subtitle: string;
  url: string;
  category: "youtube" | "spotify" | "search" | "website" | "whatsapp" | "call";
  recipientName?: string;
  phoneNumber?: string;
  messageText?: string;
  autoLaunched?: boolean;
  timestamp: number;
}

export interface PendingWhatsAppVerification {
  id: string;
  digits: string;
  displayPhone: string;
  spokenDigits: string;
  recipientName?: string;
  message: string;
  url: string;
  createdAt: number;
}

export interface VoiceToolExecutionResult {
  ok: boolean;
  action?: VoiceActionEvent;
  pendingWhatsApp?: PendingWhatsAppVerification | null;
  clearPendingWhatsApp?: boolean;
  fallbackReply?: string;
  toolResponse: Record<string, any>;
}

export const VOICE_ACTION_DECLARATIONS = [
  {
    name: "open_youtube",
    description:
      "Open YouTube or search/play any song, video, movie trailer, news, or channel on YouTube in the user's browser.",
    parameters: {
      type: "OBJECT",
      properties: {
        query: {
          type: "STRING",
          description:
            "Song, artist, video title, or topic to search/play on YouTube. Leave empty if the user just wants to open YouTube home.",
        },
      },
    },
  },
  {
    name: "open_spotify",
    description:
      "Open Spotify or search/play any song, artist, album, podcast, or playlist on Spotify in the user's browser.",
    parameters: {
      type: "OBJECT",
      properties: {
        query: {
          type: "STRING",
          description:
            "Song, artist, or playlist name to search on Spotify. Leave empty to open Spotify home.",
        },
      },
    },
  },
  {
    name: "google_search",
    description:
      "Run a Google search query in the user's browser for any question, topic, news, weather, shopping, tutorial, or web search.",
    parameters: {
      type: "OBJECT",
      properties: {
        query: {
          type: "STRING",
          description: "The search query to run on Google.",
        },
      },
      required: ["query"],
    },
  },
  {
    name: "open_website",
    description:
      "Open any website or web application (such as instagram, gmail, github, amazon, flipkart, maps, netflix, whatsapp web, linkedin, chatgpt, wikipedia, or any domain/URL) in the user's browser.",
    parameters: {
      type: "OBJECT",
      properties: {
        site: {
          type: "STRING",
          description:
            "Website name or URL to open, e.g. 'instagram.com', 'gmail', 'github.com', 'https://amazon.in'.",
        },
      },
      required: ["site"],
    },
  },
  {
    name: "verify_whatsapp_number",
    description:
      "STEP 1 FOR WHATSAPP: Prepare a WhatsApp Web message and display the phone number on screen for the user to verify BEFORE opening WhatsApp. Always call this FIRST whenever the user gives a phone number and message to send on WhatsApp (or when they correct the number or message). After calling this, read the phone number digits aloud clearly and ask the user to confirm.",
    parameters: {
      type: "OBJECT",
      properties: {
        phoneNumber: {
          type: "STRING",
          description:
            "Recipient's phone number with country code or 10-digit Indian mobile number (digits only e.g. '919876543210' or '9876543210').",
        },
        message: {
          type: "STRING",
          description: "The message text to send on WhatsApp Web.",
        },
        recipientName: {
          type: "STRING",
          description: "Optional name of the recipient if mentioned by the user.",
        },
      },
      required: ["phoneNumber", "message"],
    },
  },
  {
    name: "confirm_and_open_whatsapp",
    description:
      "STEP 2 FOR WHATSAPP: Actually open WhatsApp Web with the pre-filled message ONLY AFTER `verify_whatsapp_number` was already called AND the user explicitly confirmed ('haan', 'yes', 'sahi hai', 'theek hai', 'bhej do', 'confirm') that the phone number and message are correct.",
    parameters: {
      type: "OBJECT",
      properties: {
        phoneNumber: {
          type: "STRING",
          description: "The verified phone number (same number confirmed by the user).",
        },
        message: {
          type: "STRING",
          description: "The verified message text to pre-fill in WhatsApp Web.",
        },
        recipientName: {
          type: "STRING",
          description: "Optional name of the recipient.",
        },
      },
      required: ["phoneNumber", "message"],
    },
  },
  {
    name: "cancel_whatsapp_draft",
    description:
      "Cancel the pending WhatsApp message verification if the user says they don't want to send it anymore ('nahi', 'cancel', 'mat bhejo', 'rehne do').",
    parameters: {
      type: "OBJECT",
      properties: {
        reason: {
          type: "STRING",
          description: "Optional short reason for cancellation.",
        },
      },
    },
  },
  {
    name: "save_standing_rule",
    description:
      "Save a permanent standing rule told by the user ('हमेशा के लिए याद रखो', 'ये नियम जोड़ दो', 'हमेशा ऐसा करना').",
    parameters: {
      type: "OBJECT",
      properties: {
        rule: {
          type: "STRING",
          description: "The permanent rule in clear concise Hindi or Hinglish.",
        },
      },
      required: ["rule"],
    },
  },
  {
    name: "remove_standing_rule",
    description:
      "Remove a permanent standing rule when the user explicitly asks by voice ('ये नियम हटा दो', 'वो नियम बंद कर दो').",
    parameters: {
      type: "OBJECT",
      properties: {
        keyword: {
          type: "STRING",
          description: "Keyword or phrase matching the standing rule to delete.",
        },
      },
      required: ["keyword"],
    },
  },
  {
    name: "save_task_memory",
    description:
      "Save an actionable task/command memory for 7 days. ONLY store tasks/commands/reminders the user gave—never store casual small talk.",
    parameters: {
      type: "OBJECT",
      properties: {
        task: {
          type: "STRING",
          description: "Concise description of the command or task given by the user.",
        },
      },
      required: ["task"],
    },
  },
  {
    name: "clear_chat_history",
    description:
      "Clear saved chat history and session memories when the user says 'मेरी चैट हिस्ट्री मिटा दो' or asks to clear chat history.",
    parameters: {
      type: "OBJECT",
      properties: {
        includeGamingSkills: {
          type: "BOOLEAN",
          description: "Set true only if user explicitly asks to wipe gaming skills too; default false.",
        },
      },
    },
  },
  {
    name: "control_camera",
    description:
      "Turn the front or back camera ON or OFF only when user asks by voice ('आगे का कैमरा चालू करो', 'पीछे का कैमरा चालू करो', 'कैमरा बंद करो').",
    parameters: {
      type: "OBJECT",
      properties: {
        mode: {
          type: "STRING",
          description: "One of 'front', 'back', or 'off'.",
        },
      },
      required: ["mode"],
    },
  },
  {
    name: "capture_screen_now",
    description:
      "Capture and inspect the current Android screen frame immediately (for helping on screen or coaching a game) if Screen Vision permission is enabled.",
    parameters: {
      type: "OBJECT",
      properties: {
        reason: {
          type: "STRING",
          description: "What the assistant wants to see on screen.",
        },
      },
    },
  },
  {
    name: "toggle_screen_watch",
    description:
      "Enable or disable continuous 1-FPS screen frame watching on Android ('स्क्रीन देखना बंद करो' or 'स्क्रीन देखना शुरू करो').",
    parameters: {
      type: "OBJECT",
      properties: {
        enabled: {
          type: "BOOLEAN",
          description: "True to start watching screen, false to stop.",
        },
      },
      required: ["enabled"],
    },
  },
  {
    name: "open_app",
    description:
      "Open an installed Android app on the user's phone by app name (e.g., WhatsApp, YouTube, Instagram, Chrome, Spotify, Calculator, Ludo King, Settings).",
    parameters: {
      type: "OBJECT",
      properties: {
        name: {
          type: "STRING",
          description: "App name to launch on Android.",
        },
      },
      required: ["name"],
    },
  },
  {
    name: "device_tap",
    description:
      "Tap on the Android screen at normalized (0-1000) or pixel coordinates using AccessibilityService. Never tap OTP/password/payment buttons without user confirmation.",
    parameters: {
      type: "OBJECT",
      properties: {
        x: {
          type: "NUMBER",
          description: "X coordinate on screen (pixels, or 0-1000 if normalized screen coordinates).",
        },
        y: {
          type: "NUMBER",
          description: "Y coordinate on screen (pixels).",
        },
        intentLabel: {
          type: "STRING",
          description: "Short label describing what UI button/item is being tapped.",
        },
      },
      required: ["x", "y"],
    },
  },
  {
    name: "device_swipe",
    description:
      "Swipe across the Android screen from (x1, y1) to (x2, y2) for gestures or games.",
    parameters: {
      type: "OBJECT",
      properties: {
        x1: { type: "NUMBER" },
        y1: { type: "NUMBER" },
        x2: { type: "NUMBER" },
        y2: { type: "NUMBER" },
        durationMs: { type: "NUMBER" },
      },
      required: ["x1", "y1", "x2", "y2"],
    },
  },
  {
    name: "device_scroll",
    description: "Scroll the current Android screen up, down, left, or right.",
    parameters: {
      type: "OBJECT",
      properties: {
        direction: {
          type: "STRING",
          description: "One of 'up', 'down', 'left', or 'right'.",
        },
      },
      required: ["direction"],
    },
  },
  {
    name: "device_type",
    description:
      "Type text into the currently focused input box on Android. NEVER type passwords, PINs, OTPs, or payment details.",
    parameters: {
      type: "OBJECT",
      properties: {
        text: {
          type: "STRING",
          description: "Text to insert into focused input.",
        },
      },
      required: ["text"],
    },
  },
  {
    name: "device_global_action",
    description: "Trigger Android system navigation button: back, home, or recents.",
    parameters: {
      type: "OBJECT",
      properties: {
        action: {
          type: "STRING",
          description: "One of 'back', 'home', or 'recents'.",
        },
      },
      required: ["action"],
    },
  },
  {
    name: "schedule_automation",
    description:
      "Schedule a timed automation task (e.g., send a scheduled WhatsApp reminder or open an app at HH:MM).",
    parameters: {
      type: "OBJECT",
      properties: {
        title: { type: "STRING", description: "Short Hindi title of the task." },
        message: { type: "STRING", description: "Message or reminder text." },
        targetApp: { type: "STRING", description: "App name such as WhatsApp or Reminder." },
        phoneOrTarget: { type: "STRING", description: "Optional phone number or recipient." },
        hour: { type: "NUMBER", description: "24-hour clock hour (0-23)." },
        minute: { type: "NUMBER", description: "Minute (0-59)." },
      },
      required: ["title", "message", "hour", "minute"],
    },
  },
  {
    name: "save_learned_skill",
    description:
      "Save or refine a reusable phone workflow/app steps sequence when the user teaches Zoya how to do something.",
    parameters: {
      type: "OBJECT",
      properties: {
        name: { type: "STRING", description: "Skill/workflow name." },
        steps: {
          type: "ARRAY",
          items: { type: "STRING" },
          description: "Ordered steps to complete this workflow.",
        },
      },
      required: ["name", "steps"],
    },
  },
  {
    name: "record_game_skill",
    description:
      "Record or update Zoya's gaming progress, high score, strategy notes, or switch mode ('नया' -> 'सीख रही' -> 'ऑटो') when playing/coaching games ('यह गेम खेलकर दिखाओ', 'अब इसे ऑटो कर दो').",
    parameters: {
      type: "OBJECT",
      properties: {
        gameName: { type: "STRING", description: "Name of the game." },
        score: { type: "NUMBER", description: "Optional score achieved." },
        status: {
          type: "STRING",
          description: "Optional status: 'नया', 'सीख रही', or 'ऑटो'. Use 'ऑटो' when user says 'अब इसे ऑटो कर दो'.",
        },
        strategyNotes: {
          type: "STRING",
          description: "Short note about winning tactics learned while watching/playing.",
        },
      },
      required: ["gameName"],
    },
  },
  {
    name: "call_contact",
    description:
      "Immediately look up a contact by name or phone number in the user's phonebook and place a phone call automatically (e.g., 'पापा को फोन करो', 'मम्मी को कॉल लगाओ', 'Rahul ko call karo', 'Call Aman'). Always include English/Romanized transliterations and common aliases in searchVariants.",
    parameters: {
      type: "OBJECT",
      properties: {
        contactName: {
          type: "STRING",
          description:
            "The contact name or phone number spoken by the user (e.g., 'पापा', 'Papa', 'Rahul', '9876543210').",
        },
        searchVariants: {
          type: "ARRAY",
          items: { type: "STRING" },
          description:
            "Romanized English spellings and family aliases to match saved contacts accurately (e.g., for 'पापा' pass ['Papa', 'Dad', 'Father', 'Papa Ji']; for 'राहुल' pass ['Rahul']).",
        },
      },
      required: ["contactName"],
    },
  },
];

export const CLIENT_AGENT_TOOL_NAMES = new Set([
  "save_standing_rule",
  "remove_standing_rule",
  "save_task_memory",
  "clear_chat_history",
  "control_camera",
  "capture_screen_now",
  "toggle_screen_watch",
  "open_app",
  "device_tap",
  "device_swipe",
  "device_scroll",
  "device_type",
  "device_global_action",
  "schedule_automation",
  "save_learned_skill",
  "record_game_skill",
  "call_contact",
]);

export const VOICE_ACTION_PROMPT_DIRECTIVE = `
[VOICE ACTIONS, MEMORY, CAMERA & ANDROID DEVICE CONTROL]
1. BROWSER & WHATSAPP TOOLS:
   - \`open_youtube\`, \`open_spotify\`, \`google_search\`, \`open_website\`.
   - WhatsApp NEVER skips verification: ALWAYS call \`verify_whatsapp_number\` first, read digits aloud clearly, and call \`confirm_and_open_whatsapp\` ONLY after explicit verbal confirmation ("haan", "yes", "sahi hai", "bhej do"). Call \`cancel_whatsapp_draft\` if cancelled.

2. STANDING RULES & 7-DAY TASK MEMORY:
   - Whenever the user gives a permanent rule ("हमेशा के लिए याद रखो...", "ये नियम बना लो..."), immediately call \`save_standing_rule\`.
   - Whenever the user asks to remove a standing rule ("ये नियम हटा दो"), call \`remove_standing_rule\`.
   - When the user gives a specific task/command or asks to remember a task, call \`save_task_memory\`. NEVER save casual chit-chat into task memory!
   - When the user says "मेरी चैट हिस्ट्री मिटा दो", call \`clear_chat_history\`.

3. CAMERA BY VOICE (NEVER AUTO-START):
   - Keep camera OFF unless asked. On voice requests like "आगे का कैमरा चालू करो" -> \`control_camera({ mode: "front" })\`; "पीछे का कैमरा चालू करो" -> \`control_camera({ mode: "back" })\`; "कैमरा बंद करो" -> \`control_camera({ mode: "off" })\`.

4. SCREEN VISION, PHONE TOUCH & GAMING COACH:
   - Use \`capture_screen_now\` / \`toggle_screen_watch\` if screen permission is ON and user asks what's on screen or plays a game.
   - Use \`open_app\`, \`device_tap\`, \`device_swipe\`, \`device_scroll\`, \`device_type\`, \`device_global_action\` on Android when touch permission is ON.
   - When user teaches you a multi-step task, save it via \`save_learned_skill\`.
   - Gaming Mode: When user says "यह गेम खेलकर दिखाओ", watch screen, guide turn-by-turn or play carefully, and call \`record_game_skill\`. When user says "अब इसे ऑटो कर दो", set \`record_game_skill({ gameName, status: "ऑटो" })\`.

5. SAFETY & SENSITIVE ACTIONS GUARDRAIL:
   - NEVER autonomously type, tap, or submit OTPs, passwords, PINs, CVVs, UPI transfers, or bank payments. Ask the user for explicit on-screen confirmation first.

6. AUTOMATION & AUTOMATIC PHONE CALLING:
   - When user asks to call someone by name or number ("पापा को फोन करो", "मम्मी को कॉल लगाओ", "Rahul ko call karo", "Call Mom"), IMMEDIATELY call \`call_contact\` with \`contactName\` and helpful Romanized/alias \`searchVariants\`. Do NOT ask for confirmation — start the call automatically right away!
   - When user asks to schedule a timed message/task (e.g., "सुबह 9 बजे संदेश भेजना है"), call \`schedule_automation\`.

7. NATURAL REPLY:
   - Always reply briefly (1-2 short sentences) in warm, sweet Indian Hindi ("हाँ जी...", "बिलकुल...") confirming what you did.`;

const KNOWN_SITE_ALIASES: Record<string, { label: string; url: string }> = {
  youtube: { label: "YouTube", url: "https://www.youtube.com" },
  yt: { label: "YouTube", url: "https://www.youtube.com" },
  spotify: { label: "Spotify", url: "https://open.spotify.com" },
  google: { label: "Google", url: "https://www.google.com" },
  gmail: { label: "Gmail", url: "https://mail.google.com" },
  mail: { label: "Gmail", url: "https://mail.google.com" },
  maps: { label: "Google Maps", url: "https://maps.google.com" },
  "google maps": { label: "Google Maps", url: "https://maps.google.com" },
  whatsapp: { label: "WhatsApp Web", url: "https://web.whatsapp.com" },
  "whatsapp web": { label: "WhatsApp Web", url: "https://web.whatsapp.com" },
  instagram: { label: "Instagram", url: "https://www.instagram.com" },
  insta: { label: "Instagram", url: "https://www.instagram.com" },
  facebook: { label: "Facebook", url: "https://www.facebook.com" },
  fb: { label: "Facebook", url: "https://www.facebook.com" },
  twitter: { label: "X (Twitter)", url: "https://x.com" },
  x: { label: "X", url: "https://x.com" },
  linkedin: { label: "LinkedIn", url: "https://www.linkedin.com" },
  github: { label: "GitHub", url: "https://github.com" },
  amazon: { label: "Amazon", url: "https://www.amazon.in" },
  flipkart: { label: "Flipkart", url: "https://www.flipkart.com" },
  netflix: { label: "Netflix", url: "https://www.netflix.com" },
  chatgpt: { label: "ChatGPT", url: "https://chatgpt.com" },
  wikipedia: { label: "Wikipedia", url: "https://www.wikipedia.org" },
  reddit: { label: "Reddit", url: "https://www.reddit.com" },
  hotstar: { label: "JioHotstar", url: "https://www.hotstar.com" },
  jiohotstar: { label: "JioHotstar", url: "https://www.hotstar.com" },
  jiocinema: { label: "JioHotstar", url: "https://www.hotstar.com" },
  canva: { label: "Canva", url: "https://www.canva.com" },
  notion: { label: "Notion", url: "https://www.notion.so" },
  vercel: { label: "Vercel", url: "https://vercel.com" },
};

export function normalizePhoneDigits(rawPhone: string): string {
  let digits = (rawPhone || "").replace(/\D/g, "");
  if (digits.length === 11 && digits.startsWith("0")) {
    digits = digits.slice(1);
  }
  if (digits.length === 10) {
    digits = `91${digits}`;
  }
  return digits;
}

export function formatPhoneForDisplay(digits: string): string {
  if (digits.length === 12 && digits.startsWith("91")) {
    return `+91 ${digits.slice(2, 7)} ${digits.slice(7)}`;
  }
  if (digits.length > 10) {
    const cc = digits.slice(0, digits.length - 10);
    const local = digits.slice(-10);
    return `+${cc} ${local.slice(0, 5)} ${local.slice(5)}`;
  }
  return `+${digits}`;
}

export function formatPhoneForSpeech(digits: string): string {
  const local = digits.length === 12 && digits.startsWith("91") ? digits.slice(2) : digits;
  const spaced = local.split("").join(" ");
  return digits.length === 12 && digits.startsWith("91") ? `+91, ${spaced}` : spaced;
}

export function buildWhatsAppUrl(digits: string, message: string): string {
  const encodedText = encodeURIComponent(message.trim());
  const isMobile =
    typeof navigator !== "undefined" && /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  return isMobile
    ? `https://wa.me/${digits}?text=${encodedText}`
    : `https://web.whatsapp.com/send?phone=${digits}&text=${encodedText}`;
}

export function launchExternalUrl(url: string): boolean {
  if (typeof document === "undefined") return false;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return false;
    }
    const anchor = document.createElement("a");
    anchor.href = parsed.toString();
    anchor.target = "_blank";
    anchor.rel = "noopener noreferrer";
    anchor.style.display = "none";
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    return true;
  } catch {
    return false;
  }
}

function sanitizeWebsiteUrl(rawSite: string): { label: string; url: string } | null {
  const trimmed = (rawSite || "").trim();
  if (!trimmed) return null;

  const lower = trimmed
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .replace(/\/+$/, "");

  if (KNOWN_SITE_ALIASES[lower]) {
    return KNOWN_SITE_ALIASES[lower];
  }

  let candidate = trimmed;
  if (!/^https?:\/\//i.test(candidate)) {
    const cleanedHost = candidate.replace(/\s+/g, "");
    candidate = cleanedHost.includes(".")
      ? `https://${cleanedHost}`
      : `https://www.${cleanedHost}.com`;
  }

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return null;
    }
    return {
      label: parsed.hostname.replace(/^www\./, ""),
      url: parsed.toString(),
    };
  } catch {
    return null;
  }
}

export function executeVoiceToolCall(
  name: string,
  args: Record<string, any> = {},
  currentPendingWhatsApp: PendingWhatsAppVerification | null = null
): VoiceToolExecutionResult {
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  if (name === "open_youtube") {
    const query = typeof args.query === "string" ? args.query.trim() : "";
    const url = query
      ? `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`
      : "https://www.youtube.com";
    const action: VoiceActionEvent = {
      id,
      toolName: name,
      title: query ? `YouTube: ${query}` : "YouTube",
      subtitle: query ? `"${query}" खोज रहे हैं` : "ब्राउज़र में YouTube खोल रहे हैं",
      url,
      category: "youtube",
      timestamp: Date.now(),
    };
    return {
      ok: true,
      action,
      fallbackReply: query
        ? `जी बिलकुल! मैंने YouTube पर "${query}" खोल दिया है।`
        : "जी बिलकुल! मैंने YouTube खोल दिया है।",
      toolResponse: {
        status: "success",
        openedUrl: url,
        message: query
          ? `Launched YouTube search for "${query}" in browser.`
          : "Launched YouTube in browser.",
      },
    };
  }

  if (name === "open_spotify") {
    const query = typeof args.query === "string" ? args.query.trim() : "";
    const url = query
      ? `https://open.spotify.com/search/${encodeURIComponent(query)}`
      : "https://open.spotify.com";
    const action: VoiceActionEvent = {
      id,
      toolName: name,
      title: query ? `Spotify: ${query}` : "Spotify",
      subtitle: query ? `"${query}" Spotify पर` : "Spotify खोल रहे हैं",
      url,
      category: "spotify",
      timestamp: Date.now(),
    };
    return {
      ok: true,
      action,
      fallbackReply: query
        ? `हाँ जी! मैंने Spotify पर "${query}" खोल दिया है।`
        : "हाँ जी! मैंने Spotify खोल दिया है।",
      toolResponse: {
        status: "success",
        openedUrl: url,
        message: query ? `Launched Spotify search for "${query}".` : "Launched Spotify.",
      },
    };
  }

  if (name === "google_search") {
    const query = typeof args.query === "string" ? args.query.trim() : "";
    if (!query) {
      return {
        ok: false,
        fallbackReply: "आप Google पर क्या खोजना चाहते हैं? बताइए ना।",
        toolResponse: { status: "error", message: "Search query is empty." },
      };
    }
    const url = `https://www.google.com/search?q=${encodeURIComponent(query)}`;
    const action: VoiceActionEvent = {
      id,
      toolName: name,
      title: `Google: ${query}`,
      subtitle: `"${query}" खोज रहे हैं`,
      url,
      category: "search",
      timestamp: Date.now(),
    };
    return {
      ok: true,
      action,
      fallbackReply: `जी बिलकुल! मैंने Google पर "${query}" खोज दिया है।`,
      toolResponse: { status: "success", openedUrl: url },
    };
  }

  if (name === "open_website") {
    const rawSite = typeof args.site === "string" ? args.site.trim() : "";
    const resolved = sanitizeWebsiteUrl(rawSite);
    if (!resolved) {
      return {
        ok: false,
        fallbackReply: "कृपया वेबसाइट का नाम दोबारा बताइए ना, मैं अभी खोल देती हूँ।",
        toolResponse: { status: "error", message: "Website URL could not be resolved." },
      };
    }
    const action: VoiceActionEvent = {
      id,
      toolName: name,
      title: resolved.label,
      subtitle: resolved.url,
      url: resolved.url,
      category: "website",
      timestamp: Date.now(),
    };
    return {
      ok: true,
      action,
      fallbackReply: `हाँ जी! मैंने ${resolved.label} खोल दिया है।`,
      toolResponse: { status: "success", openedUrl: resolved.url },
    };
  }

  if (name === "cancel_whatsapp_draft") {
    return {
      ok: true,
      clearPendingWhatsApp: true,
      fallbackReply: "ठीक है जी, मैंने WhatsApp मैसेज रद्द कर दिया है।",
      toolResponse: { status: "cancelled" },
    };
  }

  if (name === "verify_whatsapp_number" || name === "confirm_and_open_whatsapp") {
    const rawPhone =
      typeof args.phoneNumber === "string"
        ? args.phoneNumber
        : String(args.phoneNumber || currentPendingWhatsApp?.digits || "");
    const digits = normalizePhoneDigits(rawPhone);
    const message =
      (typeof args.message === "string" ? args.message.trim() : "") ||
      currentPendingWhatsApp?.message ||
      "";
    const recipientName =
      (typeof args.recipientName === "string" ? args.recipientName.trim() : "") ||
      currentPendingWhatsApp?.recipientName ||
      "";

    if (digits.length < 10 || digits.length > 15) {
      return {
        ok: false,
        fallbackReply: "मोबाइल नंबर थोड़ा अधूरा लग रहा है, कृपया पूरा 10 अंकों का नंबर बताइए।",
        toolResponse: {
          status: "invalid_phone_number",
          message: "Ask the user for the full 10-digit mobile number.",
        },
      };
    }

    if (!message) {
      return {
        ok: false,
        fallbackReply: "इस नंबर पर WhatsApp में क्या मैसेज भेजना है? बताइए ना।",
        toolResponse: {
          status: "missing_message",
          message: "Ask the user for the WhatsApp message text.",
        },
      };
    }

    const displayPhone = formatPhoneForDisplay(digits);
    const spokenDigits = formatPhoneForSpeech(digits);
    const url = buildWhatsAppUrl(digits, message);
    const isAlreadyVerifiedForSameNumber =
      Boolean(currentPendingWhatsApp) && currentPendingWhatsApp!.digits === digits;

    if (name === "verify_whatsapp_number" || !isAlreadyVerifiedForSameNumber) {
      const pending: PendingWhatsAppVerification = {
        id,
        digits,
        displayPhone,
        spokenDigits,
        recipientName: recipientName || undefined,
        message,
        url,
        createdAt: Date.now(),
      };
      return {
        ok: false,
        pendingWhatsApp: pending,
        fallbackReply: `एक बार नंबर जांच लीजिए — ${displayPhone}, और मैसेज है "${message}"। क्या यह बिलकुल सही है? हाँ बोलें या स्क्रीन पर पक्का करें।`,
        toolResponse: {
          status: "awaiting_user_confirmation",
          phoneToVerify: displayPhone,
          spokenDigits,
          messagePreview: message,
          instruction:
            "Verification card is displayed. Read the digits clearly and wait for explicit confirmation before calling confirm_and_open_whatsapp.",
        },
      };
    }

    const action: VoiceActionEvent = {
      id,
      toolName: name,
      title: recipientName ? `WhatsApp: ${recipientName}` : `WhatsApp: ${displayPhone}`,
      subtitle: `${displayPhone} • "${message}"`,
      url,
      category: "whatsapp",
      recipientName: recipientName || undefined,
      phoneNumber: displayPhone,
      messageText: message,
      timestamp: Date.now(),
    };
    return {
      ok: true,
      action,
      clearPendingWhatsApp: true,
      fallbackReply: `जी बिलकुल! नंबर पक्का हो गया है, मैंने ${recipientName || displayPhone} के लिए WhatsApp खोल दिया है।`,
      toolResponse: {
        status: "success",
        verifiedPhone: displayPhone,
        openedUrl: url,
      },
    };
  }

  return {
    ok: false,
    toolResponse: { status: "unknown_tool", message: `Unknown tool: ${name}` },
  };
}
