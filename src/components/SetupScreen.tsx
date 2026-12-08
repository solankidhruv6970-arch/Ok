import React, { useState } from "react";
import { X } from "lucide-react";
import { motion } from "motion/react";
import { AppConfig } from "../types";
import { isNativeApp } from "../utils/apiUrl";

interface SetupScreenProps {
  onComplete: (config: AppConfig) => void;
  onCancel?: () => void;
  initialConfig?: AppConfig;
}

const VOICE_OPTIONS = [
  {
    id: "Kore",
    label: "Kore · मोहिनी",
  },
  {
    id: "Aoede",
    label: "Aoede · सुरीली",
  },
];

const DEFAULT_PROMPT = `Your name is {assistantName}. You are a deeply emotional, affectionate, and sweet Indian girl AI companion created by {userName}. You possess a mesmerizing, warm, and comforting presence that touches the listener's heart ("dil ko chhoo lene wali mohini pyari companion").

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
   - If asked to sing or recite a song/poetry/shayari, recite the lyrics yourself with a melodic, soulful cadence.`;

export default function SetupScreen({ onComplete, onCancel, initialConfig }: SetupScreenProps) {
  const [apiKey, setApiKey] = useState(initialConfig?.apiKey || "");
  const [serverUrl, setServerUrl] = useState(initialConfig?.serverUrl || "");
  const [serverToken, setServerToken] = useState(initialConfig?.serverToken || "");
  const [userName, setUserName] = useState(initialConfig?.userName || "Ashwani");
  const [assistantName, setAssistantName] = useState(initialConfig?.assistantName || "Zoya");
  const initialVoice = initialConfig?.voiceName === "Aoede" ? "Aoede" : "Kore";
  const [voiceName, setVoiceName] = useState(initialVoice);
  const [systemPrompt, setSystemPrompt] = useState(initialConfig?.systemPrompt || "");
  const [errorMsg, setErrorMsg] = useState("");
  const runningNative = isNativeApp();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");

    if (!userName.trim()) {
      setErrorMsg("कृपया अपना नाम लिखें।");
      return;
    }
    if (!assistantName.trim()) {
      setErrorMsg("कृपया साथी का नाम लिखें।");
      return;
    }

    let finalPrompt = systemPrompt.trim();
    if (!finalPrompt) {
      finalPrompt = DEFAULT_PROMPT;
    }

    onComplete({
      apiKey: apiKey.trim() || undefined,
      serverUrl: serverUrl.trim().replace(/\/+$/, "") || undefined,
      serverToken: serverToken.trim() || undefined,
      userName: userName.trim(),
      assistantName: assistantName.trim(),
      voiceName,
      systemPrompt: finalPrompt,
      activeTopicOrScript: initialConfig?.activeTopicOrScript,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4 text-white"
      onClick={onCancel}
    >
      <motion.div
        initial={{ opacity: 0, y: 24, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 24, scale: 0.97 }}
        transition={{ duration: 0.2, ease: "easeOut" }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-[#181A22] border border-white/10 rounded-[28px] shadow-2xl shadow-black/90 flex flex-col max-h-[92dvh] overflow-hidden relative"
      >
        <div className="shrink-0 bg-gradient-to-r from-violet-600 via-pink-500 to-orange-500 px-6 py-5 flex items-start justify-between gap-3">
          <div>
            <h1 className="text-lg sm:text-xl font-bold text-white tracking-wide">
              {initialConfig ? "अपनी पसंद के अनुसार बदलें" : "अपनी साथी सेट करें"}
            </h1>
            <p className="text-xs text-white/85 mt-0.5">
              नाम, आवाज़ और API Key एक मिनट में चुनें
            </p>
          </div>

          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="w-8 h-8 rounded-full bg-black/20 hover:bg-black/35 text-white flex items-center justify-center transition-colors shrink-0 cursor-pointer"
              title="बंद करें"
              aria-label="बंद करें"
            >
              <X size={16} />
            </button>
          )}
        </div>

        <form onSubmit={handleSubmit} className="flex-1 flex flex-col overflow-hidden">
          <div className="flex-1 overflow-y-auto overscroll-contain p-5 sm:p-6 space-y-4">
            {errorMsg && (
              <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/40 text-red-300 text-xs font-medium text-center">
                {errorMsg}
              </div>
            )}

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-white/80">आपका नाम</label>
              <input
                type="text"
                value={userName}
                onChange={(e) => setUserName(e.target.value)}
                placeholder="जैसे: Ashwani"
                className="w-full bg-[#11131A] border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-white/30 focus:outline-none focus:border-pink-500/70 transition-colors"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-white/80">साथी का नाम</label>
              <input
                type="text"
                value={assistantName}
                onChange={(e) => setAssistantName(e.target.value)}
                placeholder="जैसे: Zoya"
                className="w-full bg-[#11131A] border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-white/30 focus:outline-none focus:border-cyan-500/70 transition-colors"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-white/80">आवाज़ चुनें</label>
              <div className="grid grid-cols-2 gap-2.5">
                {VOICE_OPTIONS.map((v) => {
                  const isSelected = voiceName === v.id;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => setVoiceName(v.id)}
                      className={`py-2.5 px-3 rounded-xl border text-xs sm:text-sm font-medium transition-all cursor-pointer text-center ${
                        isSelected
                          ? "bg-pink-500/15 border-pink-500/70 text-pink-200 shadow-sm shadow-pink-500/15"
                          : "bg-[#11131A] border-white/10 text-white/75 hover:bg-white/5 hover:border-white/20"
                      }`}
                    >
                      {v.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-white/80">Gemini API Key</label>
              <input
                type="password"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder="AIzaSy... (सर्वर की हो तो खाली छोड़ सकते हैं)"
                className="w-full bg-[#11131A] border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-white/30 focus:outline-none focus:border-violet-500/70 transition-colors font-mono"
              />
            </div>

            {runningNative && (
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-white/80">
                  सर्वर URL (वैकल्पिक)
                </label>
                <input
                  type="url"
                  value={serverUrl}
                  onChange={(e) => setServerUrl(e.target.value)}
                  placeholder="https://your-app-url (या ऊपर API Key डालें)"
                  className="w-full bg-[#11131A] border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-white/30 focus:outline-none focus:border-cyan-500/70 transition-colors font-mono"
                />
              </div>
            )}

            {(runningNative || serverUrl.trim().length > 0 || serverToken.trim().length > 0) && (
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-white/80">
                  सर्वर टोकन (वैकल्पिक)
                </label>
                <input
                  type="password"
                  value={serverToken}
                  onChange={(e) => setServerToken(e.target.value)}
                  placeholder="अगर सर्वर पर API_AUTH_TOKEN सेट हो"
                  className="w-full bg-[#11131A] border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-white/30 focus:outline-none focus:border-cyan-500/70 transition-colors font-mono"
                />
              </div>
            )}

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-white/80">स्वभाव और निर्देश</label>
              <textarea
                value={systemPrompt}
                onChange={(e) => setSystemPrompt(e.target.value)}
                placeholder="डिफ़ॉल्ट प्यारी भारतीय साथी वाला स्वभाव रखने के लिए इसे खाली छोड़ दें..."
                rows={3}
                className="w-full bg-[#11131A] border border-white/10 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-white placeholder:text-white/30 focus:outline-none focus:border-pink-500/70 transition-colors leading-relaxed resize-y"
              />
            </div>
          </div>

          <div className="shrink-0 px-5 pb-5 pt-2 sm:px-6 sm:pb-6 flex items-center gap-3">
            {onCancel && (
              <button
                type="button"
                onClick={onCancel}
                className="px-4 py-3 rounded-2xl bg-white/5 hover:bg-white/10 text-white/75 text-sm font-medium border border-white/10 transition-colors cursor-pointer"
              >
                रद्द करें
              </button>
            )}
            <button
              type="submit"
              className="flex-1 py-3 px-6 rounded-2xl bg-gradient-to-r from-violet-600 via-fuchsia-500 to-pink-500 hover:from-violet-500 hover:to-pink-400 text-white font-semibold text-sm shadow-lg shadow-pink-500/25 transition-all active:scale-[0.98] cursor-pointer text-center"
            >
              {initialConfig ? "बदलाव सेव करें" : "बात शुरू करें"}
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
}
