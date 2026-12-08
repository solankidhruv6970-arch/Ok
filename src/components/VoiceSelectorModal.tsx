import React, { useState } from "react";
import { motion } from "motion/react";
import { Volume2, X, Check, Heart, CheckCircle2, Play, Loader2 } from "lucide-react";
import { getZoyaAudio } from "../services/geminiService";
import { playPCM } from "../utils/audioUtils";

interface VoiceSelectorModalProps {
  assistantName?: string;
  currentVoice?: string;
  apiKey?: string;
  serverUrl?: string;
  serverToken?: string;
  onSelectVoice: (voiceName: string) => void;
  onClose: () => void;
}

export const FEMALE_VOICES = [
  {
    id: "Kore",
    name: "Kore",
    hindiName: "मोहिनी",
    badge: "प्यारी और नरम 🌸",
    tagline: "सबसे मीठी और दिल को छूने वाली",
    desc: "रोज़ाना की प्यारी और सहज बातचीत के लिए मुलायम और भावनात्मक आवाज़।",
    languages: "हिंदी • हिंग्लिश • अंग्रेज़ी",
  },
  {
    id: "Aoede",
    name: "Aoede",
    hindiName: "सुरीली",
    badge: "सुरीली 🎵",
    tagline: "साफ़ और सुरमयी",
    desc: "साफ़, उजली और सुरमयी आवाज़ जो हर बातचीत को जीवंत बनाती है।",
    languages: "हिंदी • हिंग्लिश • अंग्रेज़ी",
  },
];

export default function VoiceSelectorModal({
  assistantName,
  currentVoice = "Kore",
  apiKey,
  serverUrl,
  serverToken,
  onSelectVoice,
  onClose,
}: VoiceSelectorModalProps) {
  const sanitizedCurrent = currentVoice === "Aoede" ? "Aoede" : "Kore";
  const [selectedVoice, setSelectedVoice] = useState(sanitizedCurrent);
  const [isSaved, setIsSaved] = useState(false);
  const [previewState, setPreviewState] = useState<{
    voiceId: string | null;
    status: "idle" | "loading" | "playing";
  }>({
    voiceId: null,
    status: "idle",
  });

  const companionName = assistantName?.trim() || "Zoya";
  const activeVoiceObj =
    FEMALE_VOICES.find((v) => v.id === selectedVoice) || FEMALE_VOICES[0];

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
          ? `नमस्ते! मैं ${companionName} हूँ, आपसे बात करके बहुत अच्छा लग रहा है।`
          : `हाँ जी! मैं ${companionName} हूँ, आज आपसे बात करके बहुत खुशी हो रही है।`;

      const audioBase64 = await getZoyaAudio(sampleText, {
        userName: "दोस्त",
        assistantName: companionName,
        systemPrompt: "",
        voiceName: voiceId,
        apiKey,
        serverUrl,
        serverToken,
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
        <div className="w-12 h-1 bg-white/20 rounded-full mx-auto mt-2 sm:hidden shrink-0" />
        <div className="absolute top-0 right-0 w-64 h-64 bg-pink-500/10 blur-[100px] pointer-events-none rounded-full" />
        <div className="absolute bottom-0 left-0 w-64 h-64 bg-violet-500/10 blur-[100px] pointer-events-none rounded-full" />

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
                  फीमेल वॉइस लॉक
                </span>
              </div>
              <p className="text-[11px] sm:text-xs text-white/50 truncate">
                हिंदी, हिंग्लिश और अंग्रेज़ी के लिए मधुर आवाज़ चुनें
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-white/5 hover:bg-white/15 border border-white/10 text-white/80 hover:text-white flex items-center justify-center transition-all shrink-0 cursor-pointer"
            title="बंद करें"
            aria-label="बंद करें"
          >
            <X size={18} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto overscroll-contain p-3.5 sm:p-5 space-y-3 relative z-10">
          <div className="bg-gradient-to-r from-pink-500/15 to-violet-500/10 border border-pink-500/30 rounded-xl sm:rounded-2xl p-3 space-y-1 text-xs text-white/85">
            <div className="flex items-center gap-2 text-pink-300 font-medium">
              <Heart size={14} className="text-pink-400 fill-pink-400 shrink-0" />
              <span>सबसे अच्छी आवाज़ का सुझाव:</span>
            </div>
            <p className="text-white/70 leading-relaxed text-[11px] sm:text-xs pl-5">
              <strong>Kore (मोहिनी)</strong> आवाज़ प्यार भरी और सहज बातचीत के लिए खासतौर पर सेट है ताकि टोन कभी भारी या रोबोटिक न लगे।
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {FEMALE_VOICES.map((voice) => {
              const isSelected = selectedVoice === voice.id;
              const isThisLoading =
                previewState.voiceId === voice.id && previewState.status === "loading";
              const isThisPlaying =
                previewState.voiceId === voice.id && previewState.status === "playing";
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
                  className={`text-left p-4 rounded-2xl border transition-all cursor-pointer relative flex flex-col justify-between gap-3 ${
                    isSelected
                      ? "bg-pink-500/20 border-pink-500/70 shadow-lg shadow-pink-500/15 ring-1 ring-pink-500/40"
                      : "bg-black/40 border-white/10 hover:border-white/25 hover:bg-white/5"
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2 mb-1.5">
                      <div>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-base font-semibold text-white">
                            {voice.name}
                          </span>
                          <span className="text-xs text-pink-300 font-medium">
                            · {voice.hindiName}
                          </span>
                        </div>
                        <span className="text-[11px] text-white/50 block">
                          {voice.tagline}
                        </span>
                      </div>

                      {isSelected ? (
                        <div className="flex items-center gap-1 text-[11px] text-pink-200 font-medium bg-pink-500/30 px-2.5 py-1 rounded-full border border-pink-500/40 shrink-0">
                          <Check size={12} className="stroke-[3]" />
                          <span>चालू</span>
                        </div>
                      ) : (
                        <span className="text-[11px] text-white/40 shrink-0">चुनें</span>
                      )}
                    </div>

                    <p className="text-[11px] text-white/70 leading-relaxed mb-3">
                      {voice.desc}
                    </p>

                    <button
                      type="button"
                      onClick={(e) => handlePreviewVoice(e, voice.id)}
                      disabled={
                        previewState.status !== "idle" && previewState.voiceId !== voice.id
                      }
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-medium border transition-colors cursor-pointer ${
                        isThisPlaying
                          ? "bg-pink-500/30 text-pink-200 border-pink-400/50"
                          : "bg-white/5 hover:bg-white/10 text-white/80 border-white/10 disabled:opacity-40"
                      }`}
                    >
                      {isThisLoading ? (
                        <>
                          <Loader2 size={12} className="animate-spin text-pink-300" />
                          <span>तैयार हो रहा है...</span>
                        </>
                      ) : isThisPlaying ? (
                        <>
                          <Volume2 size={12} className="animate-pulse text-pink-300" />
                          <span>आवाज़ चल रही है...</span>
                        </>
                      ) : (
                        <>
                          <Play size={12} className="text-pink-300 fill-pink-300/30" />
                          <span>आवाज़ सुनकर देखें</span>
                        </>
                      )}
                    </button>
                  </div>

                  <div className="pt-2.5 border-t border-white/5 flex items-center justify-between text-[11px] text-white/40">
                    <span className="text-emerald-300/80 font-medium">
                      {voice.languages}
                    </span>
                    <span className="text-pink-300/90 font-medium">{voice.badge}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="shrink-0 bg-[#161824] border-t border-white/10 px-4 py-3 sm:px-6 sm:py-3.5 flex items-center justify-between gap-3 safe-bottom z-20">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-xs text-white/50 hidden xs:inline">चुनी गई:</span>
            <span className="text-xs sm:text-sm font-semibold text-pink-300 truncate">
              {activeVoiceObj.name} ({activeVoiceObj.hindiName})
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 sm:px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-white/70 hover:text-white text-xs sm:text-sm font-medium border border-white/10 transition-colors cursor-pointer"
            >
              बंद करें
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              className="px-4 sm:px-5 py-2 rounded-xl bg-gradient-to-r from-pink-500 to-rose-500 hover:from-pink-600 hover:to-rose-600 text-white text-xs sm:text-sm font-semibold shadow-lg shadow-pink-500/25 flex items-center gap-1.5 transition-all cursor-pointer"
            >
              {isSaved ? (
                <>
                  <CheckCircle2 size={16} className="text-white" />
                  <span>सेव हो गई!</span>
                </>
              ) : (
                <>
                  <Check size={15} className="stroke-[3]" />
                  <span>आवाज़ सेव करें</span>
                </>
              )}
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
