import {
  executeVoiceToolCall,
  PendingWhatsAppVerification,
  VoiceToolExecutionResult,
} from "./voiceActions";

export interface ProcessedTextCommand {
  matched: boolean;
  result?: VoiceToolExecutionResult;
  customToolCall?: {
    name: string;
    args: Record<string, any>;
  };
}

export function processCommand(
  command: string,
  pendingWhatsApp: PendingWhatsAppVerification | null = null
): ProcessedTextCommand {
  const raw = command.trim();
  const lowerCmd = raw.toLowerCase();

  // Pending WhatsApp verification confirmation / cancellation
  if (pendingWhatsApp) {
    if (/^(haan|han|हाँ|yes|yep|yeah|sahi hai|theek hai|thik hai|confirm|bhej do|send|ok|okay)\b/i.test(lowerCmd)) {
      return {
        matched: true,
        result: executeVoiceToolCall(
          "confirm_and_open_whatsapp",
          {
            phoneNumber: pendingWhatsApp.digits,
            message: pendingWhatsApp.message,
            recipientName: pendingWhatsApp.recipientName,
          },
          pendingWhatsApp
        ),
      };
    }
    if (/^(nahi|नहीं|no|cancel|mat bhejo|rehne do|stop)\b/i.test(lowerCmd)) {
      return {
        matched: true,
        result: executeVoiceToolCall("cancel_whatsapp_draft", {}, pendingWhatsApp),
      };
    }
  }

  // Camera voice/text commands
  if (/आगे का कैमरा|front camera.*(on|chalu|kholo|start)/i.test(raw)) {
    return {
      matched: true,
      customToolCall: { name: "control_camera", args: { mode: "front" } },
    };
  }
  if (/पीछे का कैमरा|back camera.*(on|chalu|kholo|start)/i.test(raw)) {
    return {
      matched: true,
      customToolCall: { name: "control_camera", args: { mode: "back" } },
    };
  }
  if (/कैमरा बंद|camera.*(off|band|close|stop)/i.test(raw)) {
    return {
      matched: true,
      customToolCall: { name: "control_camera", args: { mode: "off" } },
    };
  }

  // Clear chat history direct command
  if (/मेरी चैट हिस्ट्री मिटा दो|clear chat history/i.test(raw)) {
    return {
      matched: true,
      customToolCall: { name: "clear_chat_history", args: { includeGamingSkills: false } },
    };
  }

  // Automatic phone call by contact name or number
  const callMatch =
    raw.match(/^(.+?)\s+(?:को|के\s+पास)\s+(?:फोन|फ़ोन|कॉल|call|phone)\s*(?:करो|लगाओ|लगा\s*दो|कर\s*दो|लगाइये|कीजिए)?$/i) ||
    raw.match(/^(.+?)\s+(?:ko)\s+(?:call|phone)\s*(?:karo|lagao|kar\s*do|laga\s*do)?$/i) ||
    raw.match(/^(?:call|phone|dial)\s+(?:to\s+)?(.+?)$/i) ||
    raw.match(/^(?:फोन|फ़ोन|कॉल)\s+(?:करो|लगाओ|लगा\s*दो|कर\s*दो)\s+(.+?)$/i);
  if (callMatch && callMatch[1]) {
    const targetName = callMatch[1].trim().replace(/^(?:please|zoya|ज़ोया|ज़रा|ek\s+bar)\s+/i, "").trim();
    if (targetName && !/^(whatsapp|youtube|spotify|google)$/i.test(targetName)) {
      return {
        matched: true,
        customToolCall: {
          name: "call_contact",
          args: { contactName: targetName },
        },
      };
    }
  }

  // WhatsApp: always stage verification first
  const waMatch =
    raw.match(
      /(?:send\s+(?:a\s+)?)?whatsapp\s+(?:message\s+)?to\s+([\d+\-\s]{10,18})\s+(?:saying|message|that|:)\s+(.+)$/i
    ) ||
    raw.match(
      /whatsapp\s+(?:pe|par)\s+([\d+\-\s]{10,18})\s+(?:ko)\s+(.+?)\s+(?:message\s+)?(?:bhejo|send\s*karo)$/i
    );
  if (waMatch) {
    return {
      matched: true,
      result: executeVoiceToolCall(
        "verify_whatsapp_number",
        {
          phoneNumber: waMatch[1].trim(),
          message: waMatch[2].trim(),
        },
        pendingWhatsApp
      ),
    };
  }

  // YouTube
  const ytMatch =
    raw.match(/^(?:play|search|chalao|suno)\s+(.+?)\s+(?:on|pe|par)\s+(?:youtube|yt)$/i) ||
    raw.match(/^(?:youtube|yt)\s+(?:pe|par)\s+(.+?)\s+(?:chalao|play|search|kholo)$/i) ||
    raw.match(/^(?:open|kholo)\s+(?:youtube|yt)$/i);
  if (ytMatch) {
    return {
      matched: true,
      result: executeVoiceToolCall(
        "open_youtube",
        { query: (ytMatch[1] || "").trim() },
        pendingWhatsApp
      ),
    };
  }

  // Spotify
  const spotifyMatch =
    raw.match(/^(?:play|search|chalao|suno)\s+(.+?)\s+(?:on|pe|par)\s+spotify$/i) ||
    raw.match(/^spotify\s+(?:pe|par)\s+(.+?)\s+(?:chalao|play|search|kholo)$/i) ||
    raw.match(/^(?:open|kholo)\s+spotify$/i);
  if (spotifyMatch) {
    return {
      matched: true,
      result: executeVoiceToolCall(
        "open_spotify",
        { query: (spotifyMatch[1] || "").trim() },
        pendingWhatsApp
      ),
    };
  }

  // Google Search
  const googleMatch =
    raw.match(/^(?:google|search)\s+(?:for\s+)?(.+?)(?:\s+on\s+google)?$/i) ||
    raw.match(/^google\s+(?:pe|par)\s+(.+?)\s+(?:search|dhundo|kholo)$/i);
  if (googleMatch && googleMatch[1]) {
    return {
      matched: true,
      result: executeVoiceToolCall(
        "google_search",
        { query: googleMatch[1].trim() },
        pendingWhatsApp
      ),
    };
  }

  // General website
  const openMatch = raw.match(/^(?:open|kholo)\s+([a-zA-Z0-9._\-\s]+)$/i);
  if (openMatch && openMatch[1]) {
    return {
      matched: true,
      result: executeVoiceToolCall(
        "open_website",
        { site: openMatch[1].trim() },
        pendingWhatsApp
      ),
    };
  }

  return { matched: false };
}
