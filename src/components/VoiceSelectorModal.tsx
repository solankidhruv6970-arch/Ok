import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Volume2, X, Check, Heart, CheckCircle2, Play, Loader2 } from 'lucide-react';
import { getZoyaAudio } from '../services/geminiService';
import { playPCM } from '../utils/audioUtils';

interface VoiceSelectorModalProps {
  assistantName?: string;
  currentVoice?: string;
  apiKey?: string;
  serverUrl?: string;
  onSelectVoice: (voiceName: string) => void;
  onClose: () => void;
}

export const FEMALE_VOICES = [
  {
    id: "Kore",
    name: "Kore",
    hindiName: "मोहिनी (Mohini)",
    badge: "Sweet & Warm 🌸",
    tagline: "Most Sweet & Heart-Touching",
    desc: "Soft, warm, and deeply affectionate tone for natural everyday conversations.",
    recommended: true,
    languages: "Hindi • Hinglish • English (India)",
    vibe: "Warm, Sweet & Emotional",
    icon: "🌸",
  },
  {
    id: "Aoede",
    name: "Aoede",
    hindiName: "सुरीली (Surili)",
    badge: "Melodic 🎵",
    tagline: "Melodic & Expressive",
    desc: "Clear, bright, and expressive melodic tone with effortless conversational flow.",
    recommended: false,
    languages: "Hindi • Hinglish • English",
    vibe: "Clear, Melodic & Bright",
    icon: "🎵",
  },
];

export default function VoiceSelectorModal({
  assistantName,
  currentVoice = "Kore",
  apiKey,
  serverUrl,
  onSelectVoice,
  onClose,
}: VoiceSelectorModalProps) {
  const sanitizedCurrent = currentVoice === "Aoede" ? "Aoede" : "Kore";
  const [selectedVoice, setSelectedVoice] = useState(sanitizedCurrent);
  const [isSaved, setIsSaved] = useState(false);
  const [previewState, setPreviewState] = useState<{ voiceId: string | null; status: "idle" | "loading" | "playing" }>({
    voiceId: null,
    status: "idle",
  });

  const companionName = assistantName?.trim() || "Zoya";
  const activeVoiceObj = FEMALE_VOICES.find(v => v.id === selectedVoice) || FEMALE_VOICES[0];

  const handleSelectCard = (voiceId: string) => {
    setSelectedVoice(voiceId);
    onSelectVoice(voiceId);
  };

  const handlePreviewVoice = async (e: React.MouseEvent, voiceId: string) => {
    e.stopPropagation();
    if (previewState.status === "loading" || previewState.status === "playing") return;

    setPreviewState({ voiceId, status: "loading" });
    try {
      const sampleText =
        voiceId === "Aoede"
          ? `Hello! I am ${companionName}, excited to chat and explore ideas with you.`
          : `Hello! I am ${companionName}, and I am so happy to talk with you today.`;

      const audioBase64 = await getZoyaAudio(sampleText, {
        userName: "Friend",
        assistantName: companionName,
        systemPrompt: "",
        voiceName: voiceId,
        apiKey,
        serverUrl,
      });

      if (audioBase64) {
        setPreviewState({ voiceId, status: "playing" });
        await playPCM(audioBase64, 1.0);
      }
    } catch (err) {
      console.warn("Voice preview error:", err);
    } finally {
      setPreviewState({ voiceId: null, status: "idle" });
    }
  };

  const handleConfirm = () => {
    onSelectVoice(selectedVoice);
    setIsSaved(true);
    setTimeout(() => {
      onClose();
    }, 350);
  };

  return (
    <div 
      className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex flex-col justify-end sm:justify-center items-center p-0 sm:p-4 md:p-6"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, y: 40, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 40, scale: 0.98 }}
        transition={{ duration: 0.2, ease: "easeOut" }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl bg-[#141620] border border-white/15 rounded-t-[28px] sm:rounded-3xl shadow-2xl shadow-black/95 flex flex-col max-h-[92dvh] sm:max-h-[88dvh] overflow-hidden relative"
      >
        {/* Mobile drag bar */}
        <div className="w-12 h-1 bg-white/20 rounded-full mx-auto mt-2 sm:hidden shrink-0" />

        {/* Ambient background glows */}
        <div className="absolute top-0 right-0 w-64 h-64 bg-pink-500/10 blur-[100px] pointer-events-none rounded-full" />
        <div className="absolute bottom-0 left-0 w-64 h-64 bg-violet-500/10 blur-[100px] pointer-events-none rounded-full" />

        {/* 1. FIXED TOP HEADER */}
        <div className="shrink-0 px-4 py-3 sm:px-6 sm:py-3.5 border-b border-white/10 bg-[#161824] flex items-center justify-between gap-3 relative z-10">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-gradient-to-tr from-pink-500 via-rose-500 to-amber-500 flex items-center justify-center shadow-lg shadow-pink-500/20 shrink-0">
              <Volume2 className="text-white" size={20} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-sm sm:text-base font-semibold text-white tracking-wide truncate">
                  Voice / आवाज़
                </h2>
                <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-pink-500/20 text-pink-300 border border-pink-500/30 shrink-0">
                  100% Female Locked
                </span>
              </div>
              <p className="text-[11px] sm:text-xs text-white/50 truncate">
                Warm, expressive female voices for Hindi, Hinglish &amp; English
              </p>
            </div>
          </div>

          {/* Touch-Friendly Close Button */}
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-white/5 hover:bg-white/15 active:bg-white/25 border border-white/10 text-white/80 hover:text-white flex items-center justify-center transition-all shrink-0 cursor-pointer shadow-sm hover:scale-105 active:scale-95"
            title="Close"
            aria-label="Close"
          >
            <X size={18} className="text-white" />
          </button>
        </div>

        {/* 2. SCROLLABLE MIDDLE BODY */}
        <div className="flex-1 overflow-y-auto overscroll-contain p-3.5 sm:p-5 space-y-3 relative z-10">
          {/* Recommendation Banner */}
          <div className="bg-gradient-to-r from-pink-500/15 to-violet-500/10 border border-pink-500/30 rounded-xl sm:rounded-2xl p-3 space-y-1 text-xs text-white/85">
            <div className="flex items-center gap-2 text-pink-300 font-medium">
              <Heart size={14} className="text-pink-400 fill-pink-400 shrink-0" />
              <span>Recommended Female Voice Lock:</span>
            </div>
            <p className="text-white/70 leading-relaxed text-[11px] sm:text-xs pl-5">
              <strong>Kore (मोहिनी)</strong> is specially tuned and locked for warm, affectionate, and heartfelt conversations without drifting into a deep or robotic tone.
            </p>
          </div>

          {/* Voices Responsive Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {FEMALE_VOICES.map((voice) => {
              const isSelected = selectedVoice === voice.id;
              const isThisLoading = previewState.voiceId === voice.id && previewState.status === "loading";
              const isThisPlaying = previewState.voiceId === voice.id && previewState.status === "playing";
              return (
                <div
                  key={voice.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => handleSelectCard(voice.id)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      handleSelectCard(voice.id);
                    }
                  }}
                  className={`text-left p-4 rounded-2xl border transition-all cursor-pointer relative flex flex-col justify-between gap-3 active:scale-[0.99] ${
                    isSelected
                      ? "bg-pink-500/20 border-pink-500/70 shadow-lg shadow-pink-500/15 ring-1 ring-pink-500/40"
                      : "bg-black/40 border-white/10 hover:border-white/25 hover:bg-white/5"
                  }`}
                >
                  <div>
                    {/* Top Row: Name + Badges */}
                    <div className="flex items-start justify-between gap-2 mb-1.5">
                      <div>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-base font-semibold text-white">
                            {voice.name}
                          </span>
                          <span className="text-xs text-pink-300 font-medium">
                            • {voice.hindiName}
                          </span>
                        </div>
                        <span className="text-[11px] text-white/50 block">
                          {voice.tagline}
                        </span>
                      </div>

                      {isSelected ? (
                        <div className="flex items-center gap-1 text-[11px] text-pink-200 font-medium bg-pink-500/30 px-2.5 py-1 rounded-full border border-pink-500/40 shrink-0">
                          <Check size={12} className="stroke-[3]" />
                          <span>Active</span>
                        </div>
                      ) : (
                        <span className="text-[11px] text-white/40 hover:text-white/80 transition-colors shrink-0">
                          Tap to select
                        </span>
                      )}
                    </div>

                    {/* Description */}
                    <p className="text-[11px] text-white/70 leading-relaxed mb-3">
                      {voice.desc}
                    </p>

                    {/* Live TTS Audio Preview Button */}
                    <button
                      type="button"
                      onClick={(e) => handlePreviewVoice(e, voice.id)}
                      disabled={previewState.status !== "idle" && previewState.voiceId !== voice.id}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-medium border transition-colors cursor-pointer ${
                        isThisPlaying
                          ? "bg-pink-500/30 text-pink-200 border-pink-400/50"
                          : "bg-white/5 hover:bg-white/10 text-white/80 border-white/10 disabled:opacity-40"
                      }`}
                    >
                      {isThisLoading ? (
                        <>
                          <Loader2 size={12} className="animate-spin text-pink-300" />
                          <span>Loading...</span>
                        </>
                      ) : isThisPlaying ? (
                        <>
                          <Volume2 size={12} className="animate-pulse text-pink-300" />
                          <span>Playing...</span>
                        </>
                      ) : (
                        <>
                          <Play size={12} className="text-pink-300 fill-pink-300/30" />
                          <span>Preview Voice</span>
                        </>
                      )}
                    </button>
                  </div>

                  {/* Bottom Row: Language Support + Badge */}
                  <div className="pt-2.5 border-t border-white/5 flex items-center justify-between text-[11px] text-white/40">
                    <span className="text-emerald-300/80 font-medium">
                      {voice.languages}
                    </span>
                    <span className="text-pink-300/90 font-medium">
                      {voice.badge}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* 3. ALWAYS VISIBLE STICKY FOOTER */}
        <div className="shrink-0 bg-[#161824] border-t border-white/10 px-4 py-3 sm:px-6 sm:py-3.5 flex items-center justify-between gap-3 safe-bottom z-20">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-xs text-white/50 hidden xs:inline">Selected:</span>
            <span className="text-xs sm:text-sm font-semibold text-pink-300 truncate">
              {activeVoiceObj.name} ({activeVoiceObj.hindiName})
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 sm:px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 active:bg-white/15 text-white/70 hover:text-white text-xs sm:text-sm font-medium border border-white/10 transition-colors cursor-pointer"
            >
              Close
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              className="px-4 sm:px-5 py-2 rounded-xl bg-gradient-to-r from-pink-500 to-rose-500 hover:from-pink-600 hover:to-rose-600 text-white text-xs sm:text-sm font-semibold shadow-lg shadow-pink-500/25 flex items-center gap-1.5 transition-all cursor-pointer active:scale-95"
            >
              {isSaved ? (
                <>
                  <CheckCircle2 size={16} className="text-white" />
                  <span>Saved!</span>
                </>
              ) : (
                <>
                  <Check size={15} className="stroke-[3]" />
                  <span>Save Voice</span>
                </>
              )}
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
