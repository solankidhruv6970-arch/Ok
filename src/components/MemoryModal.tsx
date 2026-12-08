import React, { useState, useEffect } from "react";
import { motion } from "motion/react";
import {
  X,
  Brain,
  Scroll,
  Clock,
  Gamepad2,
  MessageSquare,
  Trash2,
  Mic,
  AlertTriangle,
} from "lucide-react";
import {
  ChatMessage,
  GamingSkillItem,
  SessionLogItem,
  StandingRule,
  TaskMemoryItem,
} from "../types";
import {
  clearAllMemories,
  deleteTaskMemory,
  formatDateHindi,
  formatDateTimeHindi,
  formatRemainingDaysHindi,
  loadGamingSkills,
  loadSessionLogs,
  loadStandingRules,
  loadTaskMemories,
} from "../services/memoryService";

interface MemoryModalProps {
  isOpen: boolean;
  initialTab?: "rules" | "memories" | "gaming" | "history";
  chatMessages: ChatMessage[];
  onClearChatHistory: () => void;
  onAllCleared: () => void;
  onClose: () => void;
}

export default function MemoryModal({
  isOpen,
  initialTab = "rules",
  chatMessages,
  onClearChatHistory,
  onAllCleared,
  onClose,
}: MemoryModalProps) {
  const [activeTab, setActiveTab] = useState<"rules" | "memories" | "gaming" | "history">(initialTab);
  const [rules, setRules] = useState<StandingRule[]>([]);
  const [memories, setMemories] = useState<TaskMemoryItem[]>([]);
  const [gamingSkills, setGamingSkills] = useState<GamingSkillItem[]>([]);
  const [sessionLogs, setSessionLogs] = useState<SessionLogItem[]>([]);
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [alsoDeleteGaming, setAlsoDeleteGaming] = useState(false);

  const reloadData = () => {
    setRules(loadStandingRules());
    setMemories(loadTaskMemories());
    setGamingSkills(loadGamingSkills());
    setSessionLogs(loadSessionLogs());
  };

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
      reloadData();
      setShowClearConfirm(false);
      setAlsoDeleteGaming(false);
    }
  }, [isOpen, initialTab]);

  if (!isOpen) return null;

  const handleDeleteSingleMemory = (id: string) => {
    const next = deleteTaskMemory(id);
    setMemories(next);
  };

  const handleConfirmDeleteAll = () => {
    clearAllMemories(alsoDeleteGaming);
    onClearChatHistory();
    onAllCleared();
    reloadData();
    setShowClearConfirm(false);
    setAlsoDeleteGaming(false);
  };

  const tabs = [
    { id: "rules" as const, label: "नियम", icon: <Scroll size={14} /> },
    { id: "memories" as const, label: "यादें", icon: <Clock size={14} /> },
    { id: "gaming" as const, label: "गेमिंग स्किल", icon: <Gamepad2 size={14} /> },
    { id: "history" as const, label: "चैट हिस्ट्री", icon: <MessageSquare size={14} /> },
  ];

  return (
    <div
      className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex flex-col justify-end sm:justify-center items-center p-0 sm:p-4"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, y: 30, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 30, scale: 0.98 }}
        transition={{ duration: 0.2 }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl bg-[#181A22] border border-white/10 rounded-t-[28px] sm:rounded-3xl shadow-2xl flex flex-col max-h-[92dvh] overflow-hidden relative"
      >
        {/* Top Header */}
        <div className="shrink-0 px-5 py-4 border-b border-white/10 bg-[#141620] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-blue-500/15 border border-blue-500/30 flex items-center justify-center shrink-0">
              <Brain size={20} className="text-blue-400" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-semibold text-white truncate">
                Memory · यादें, नियम और इतिहास
              </h2>
              <p className="text-xs text-white/55 truncate">
                7 दिन की काम की यादें, हमेशा के नियम, गेम स्किल और चैट हिस्ट्री
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-white/75 flex items-center justify-center cursor-pointer"
            title="बंद करें"
          >
            <X size={18} />
          </button>
        </div>

        {/* 4 Tabs */}
        <div className="shrink-0 px-4 pt-3 pb-2 border-b border-white/5 bg-[#141620] flex items-center gap-1.5 overflow-x-auto scrollbar-hide">
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? "bg-blue-500/20 text-cyan-300 border border-cyan-500/40"
                    : "bg-white/[0.03] text-white/60 border border-transparent hover:bg-white/5 hover:text-white"
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3">
          {/* TAB 1: नियम */}
          {activeTab === "rules" && (
            <div className="space-y-3">
              <div className="p-3 rounded-xl bg-black/30 border border-white/5 text-xs text-white/65 flex items-center gap-2.5">
                <Mic size={16} className="text-cyan-400 shrink-0" />
                <span>
                  नियम सिर्फ़ <strong>बोलकर</strong> जुड़ते और हटते हैं — जैसे: &ldquo;अब से मुझे बॉस कहकर बुलाना&rdquo; या &ldquo;अब बॉस मत बुलाना&rdquo;।
                </span>
              </div>

              {rules.length === 0 ? (
                <div className="p-8 text-center text-sm text-white/45 border border-white/5 rounded-2xl bg-[#11131A]">
                  अभी कोई हमेशा का नियम सेव नहीं है। ज़ोया से बोलकर नया नियम जुड़वाएँ।
                </div>
              ) : (
                <div className="divide-y divide-white/5 border border-white/10 rounded-2xl bg-[#11131A] overflow-hidden">
                  {rules.map((rule) => (
                    <div key={rule.id} className="p-4 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-white break-words">{rule.text}</p>
                        <p className="text-xs text-cyan-300/80 mt-1">
                          हमेशा लागू · बोलकर बंद होगा
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: यादें (7 दिन तक की काम की यादें) */}
          {activeTab === "memories" && (
            <div className="space-y-3">
              {memories.length === 0 ? (
                <div className="p-8 text-center text-sm text-white/45 border border-white/5 rounded-2xl bg-[#11131A]">
                  अभी कोई काम की याद नहीं है। दिए गए आदेश और टास्क 7 दिन तक यहाँ सेव रहते हैं।
                </div>
              ) : (
                <div className="divide-y divide-white/5 border border-white/10 rounded-2xl bg-[#11131A] overflow-hidden">
                  {memories.map((mem) => (
                    <div key={mem.id} className="p-4 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-white break-words">{mem.text}</p>
                        <p className="text-xs text-white/50 mt-1 tabular-nums">
                          बनी: {formatDateHindi(mem.createdAt)} ·{" "}
                          <span className="text-amber-300">{formatRemainingDaysHindi(mem.expiresAt)}</span>
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteSingleMemory(mem.id)}
                        className="min-h-[40px] min-w-[40px] rounded-xl bg-red-500/10 hover:bg-red-500/20 border border-red-500/25 text-red-400 flex items-center justify-center shrink-0 cursor-pointer"
                        title="याद डिलीट करें"
                        aria-label="याद डिलीट करें"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: गेमिंग स्किल (डिलीट का निशान नहीं) */}
          {activeTab === "gaming" && (
            <div className="space-y-3">
              <div className="p-3 rounded-xl bg-black/30 border border-white/5 text-xs text-white/70">
                हिंट: बोलकर कहें <strong>&ldquo;यह गेम खेलकर दिखाओ&rdquo;</strong> या <strong>&ldquo;अब इसे ऑटो कर दो&rdquo;</strong>। गेम की स्किल हमेशा के लिए सेव रहती है।
              </div>

              {gamingSkills.length === 0 ? (
                <div className="p-8 text-center text-sm text-white/45 border border-white/5 rounded-2xl bg-[#11131A]">
                  अभी किसी गेम की स्किल रिकॉर्ड नहीं हुई है। जब आप गेम खेलेंगे और ज़ोया देखेगी, तब यहाँ रिकॉर्ड दिखेगा।
                </div>
              ) : (
                <div className="divide-y divide-white/5 border border-white/10 rounded-2xl bg-[#11131A] overflow-hidden">
                  {gamingSkills.map((game) => (
                    <div key={game.id} className="p-4 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-white truncate">{game.gameName}</div>
                        <div className="text-xs text-white/55 mt-0.5 tabular-nums">
                          खेला: {game.playCount} बार · स्कोर: {game.bestScore} ·{" "}
                          <span
                            className={
                              game.status === "ऑटो"
                                ? "text-emerald-400 font-semibold"
                                : game.status === "सीख रही"
                                ? "text-amber-300 font-semibold"
                                : "text-cyan-300 font-semibold"
                            }
                          >
                            {game.status}
                          </span>
                        </div>
                        {game.strategyNotes && (
                          <p className="text-xs text-white/45 mt-1">{game.strategyNotes}</p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 4: चैट हिस्ट्री (एक ही हिस्ट्री + सेशन लॉग) */}
          {activeTab === "history" && (
            <div className="space-y-4">
              <div className="flex items-center gap-2.5 px-1">
                <MessageSquare size={18} className="text-cyan-400" />
                <h3 className="text-sm font-semibold text-white">चैट हिस्ट्री</h3>
              </div>

              {chatMessages.length === 0 ? (
                <div className="p-6 text-center text-sm text-white/45 border border-white/5 rounded-2xl bg-[#11131A]">
                  अभी कोई चैट हिस्ट्री नहीं है। बोलकर कहें &ldquo;चैट हिस्ट्री डिलीट करो&rdquo; तो यह साफ हो जाती है।
                </div>
              ) : (
                <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                  {chatMessages.map((msg, idx) => (
                    <div
                      key={`${msg.id}-${idx}`}
                      className={`p-3 rounded-xl border text-xs leading-relaxed ${
                        msg.sender === "user"
                          ? "bg-[#252836] border-white/10 text-white ml-6"
                          : "bg-[#11131A] border-cyan-500/20 text-white/90 mr-6"
                      }`}
                    >
                      <span className="font-semibold text-white/60 block mb-0.5">
                        {msg.sender === "user" ? "आप" : "ज़ोया"}
                      </span>
                      {msg.text}
                    </div>
                  ))}
                </div>
              )}

              {/* सेशन लॉग (कब चालू हुआ, क्या बात हुई, क्या कमांड मिला) */}
              <div className="pt-2 border-t border-white/10 space-y-2">
                <h4 className="text-xs font-semibold text-white/70">सेशन लॉग</h4>
                {sessionLogs.length === 0 ? (
                  <p className="text-xs text-white/45">अभी कोई सेशन लॉग दर्ज नहीं है।</p>
                ) : (
                  <div className="divide-y divide-white/5 border border-white/10 rounded-2xl bg-[#11131A] overflow-hidden">
                    {sessionLogs.slice(0, 10).map((log, idx) => (
                      <div key={`${log.id}-${idx}`} className="p-3 text-xs space-y-1">
                        <div className="flex items-center justify-between text-white/55 tabular-nums">
                          <span>शुरू: {formatDateTimeHindi(log.startedAt)}</span>
                          <span>{log.messageCount} संदेश</span>
                        </div>
                        <p className="text-white/85">{log.summary}</p>
                        {log.commands.length > 0 && (
                          <p className="text-cyan-300/80">
                            कमांड: {log.commands.join(" · ")}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Bottom Red Delete All Button */}
        <div className="shrink-0 px-5 py-3.5 border-t border-white/10 bg-[#141620] flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 safe-bottom">
          <button
            type="button"
            onClick={() => {
              setAlsoDeleteGaming(false);
              setShowClearConfirm(true);
            }}
            className="min-h-[44px] px-4 py-2.5 rounded-xl bg-red-500/15 hover:bg-red-500/25 border border-red-500/40 text-red-300 text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
          >
            <Trash2 size={16} />
            <span>सब याद और चैट एक साथ डिलीट करें</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#252836] hover:bg-[#2C2F3F] border border-white/10 text-sm font-semibold text-white cursor-pointer"
          >
            बंद करें
          </button>
        </div>

        {/* Confirm Dialog with Gaming Skill Checkbox */}
        {showClearConfirm && (
          <div
            className="absolute inset-0 z-30 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setShowClearConfirm(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm rounded-3xl bg-[#181A22] border border-white/15 p-6 space-y-4 shadow-2xl"
            >
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-red-500/15 border border-red-500/30 flex items-center justify-center shrink-0">
                  <AlertTriangle size={22} className="text-red-400" />
                </div>
                <div>
                  <h3 className="text-base font-semibold text-white">पक्का डिलीट करें?</h3>
                  <p className="text-xs text-white/60">
                    नियम, 7 दिन की यादें, सेशन लॉग और चैट हिस्ट्री मिट जाएगी।
                  </p>
                </div>
              </div>

              <label className="flex items-center gap-3 p-3 rounded-xl bg-[#11131A] border border-white/10 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={alsoDeleteGaming}
                  onChange={(e) => setAlsoDeleteGaming(e.target.checked)}
                  className="w-4 h-4 accent-red-500 rounded"
                />
                <span className="text-sm text-white/90">गेमिंग स्किल भी मिटाएँ</span>
              </label>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowClearConfirm(false)}
                  className="flex-1 min-h-[44px] rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-sm font-medium text-white/80 cursor-pointer"
                >
                  रद्द करें
                </button>
                <button
                  type="button"
                  onClick={handleConfirmDeleteAll}
                  className="flex-1 min-h-[44px] rounded-xl bg-red-500/25 hover:bg-red-500/35 border border-red-500/50 text-sm font-semibold text-red-200 cursor-pointer"
                >
                  हाँ, डिलीट करें
                </button>
              </div>
            </div>
          </div>
        )}
      </motion.div>
    </div>
  );
}
