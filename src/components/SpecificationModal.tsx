import React, { useState, useEffect } from "react";
import {
  Cpu,
  Sparkles,
  Calendar,
  Clock,
  X,
  History,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  Radio,
  Terminal,
  RefreshCw,
  ArrowRight,
  RotateCw,
  AlertTriangle,
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { APP_VERSION_INFO } from "../version";
import { checkServerForUpdates, reloadAndApplyUpdate } from "../services/updateService";

interface SpecificationModalProps {
  isOpen: boolean;
  onClose: () => void;
  isUpdateAvailable?: boolean;
  latestVersion?: string | null;
  serverUrl?: string;
}

const KNOWN_LIMITATIONS = [
  {
    title: "1. स्क्रीन देखना और टच केवल Android APK में",
    desc: "ब्राउज़र (Chrome/Safari) के सुरक्षा नियमों की वजह से दूसरे ऐप्स की स्क्रीन देखना, ऑटो-टच, स्क्रॉल और टाइप केवल Android APK में चलते हैं।",
  },
  {
    title: "2. स्क्रीन शेयर और टच के लिए एक बार मैन्युअल अनुमति",
    desc: "Android सुरक्षा के कारण स्क्रीन रिकॉर्डिंग (MediaProjection) और एक्सेसिबिलिटी टच सेवा को पहली बार आपको खुद Permissions में ऑन करना होता है।",
  },
  {
    title: "3. तेज़ एक्शन गेम्स के बजाय टर्न-बेस्ड गेम्स में बेहतर",
    desc: "स्क्रीन फ्रेम लगभग 1 फ्रेम प्रति सेकंड जाता है, इसलिए लूडो, चेस, 2048, क्विज़ या कार्ड गेम्स में ऑटो-प्ले बहुत सही चलता है; तेज़ रिफ्लेक्स एक्शन गेम्स में रफ़्तार धीमी रहती है।",
  },
  {
    title: "4. लॉक स्क्रीन और बैकग्राउंड सावधानी",
    desc: "बैकग्राउंड ऑटोमेशन के समय तय काम चलने के लिए 'Alarms & reminders' और बैटरी छूट चालू रखना ज़रूरी है; फोन लॉक होने पर WhatsApp संदेश अपने आप नहीं भेजा जाता।",
  },
];

export default function SpecificationModal({
  isOpen,
  onClose,
  isUpdateAvailable = false,
  serverUrl,
}: SpecificationModalProps) {
  const [activeTab, setActiveTab] = useState<"version" | "specs" | "history">("version");
  const [expandedHistory, setExpandedHistory] = useState<string | null>(APP_VERSION_INFO.version);
  const [isCheckingUpdate, setIsCheckingUpdate] = useState(false);
  const [checkStatus, setCheckStatus] = useState<
    "idle" | "checking" | "up-to-date" | "update-available"
  >(isUpdateAvailable ? "update-available" : "idle");
  const [lastCheckedTime, setLastCheckedTime] = useState<string>("");

  useEffect(() => {
    if (isUpdateAvailable) {
      setCheckStatus("update-available");
    }
  }, [isUpdateAvailable]);

  useEffect(() => {
    if (isOpen) {
      if (isUpdateAvailable) {
        setCheckStatus("update-available");
      } else {
        handleCheckForUpdates();
      }
    }
  }, [isOpen, isUpdateAvailable]);

  const handleCheckForUpdates = async () => {
    setIsCheckingUpdate(true);
    setCheckStatus("checking");

    const startTime = Date.now();
    try {
      const res = await checkServerForUpdates(serverUrl);
      const elapsed = Date.now() - startTime;
      if (elapsed < 700) {
        await new Promise((r) => setTimeout(r, 700 - elapsed));
      }

      setLastCheckedTime(
        res.checkedAt ||
          new Date().toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
          })
      );

      if (res.status === "update-available") {
        setCheckStatus("update-available");
      } else {
        setCheckStatus("up-to-date");
      }
    } catch {
      setCheckStatus("up-to-date");
      setLastCheckedTime(
        new Date().toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        })
      );
    } finally {
      setIsCheckingUpdate(false);
    }
  };

  if (!isOpen) return null;

  const isUpdateReady = checkStatus === "update-available";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-md"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 15 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 15 }}
        transition={{ duration: 0.2 }}
        className="w-full max-w-2xl max-h-[92vh] flex flex-col bg-[#12141F] border border-cyan-500/25 rounded-2xl sm:rounded-3xl shadow-2xl overflow-hidden relative"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="absolute top-0 right-1/4 w-72 h-32 bg-cyan-500/15 blur-3xl pointer-events-none rounded-full" />
        <div className="absolute top-0 left-1/4 w-72 h-32 bg-violet-500/10 blur-3xl pointer-events-none rounded-full" />

        {/* हेडर */}
        <div className="shrink-0 px-5 py-4 border-b border-white/10 flex items-center justify-between relative z-10 bg-[#161826]/80 backdrop-blur-md">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-cyan-500/20 to-blue-600/30 border border-cyan-500/30 flex items-center justify-center text-cyan-300 shadow-md">
              <Cpu size={20} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base sm:text-lg font-bold text-white tracking-wide">
                  सिस्टम और वर्ज़न जानकारी
                </h2>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 font-semibold">
                  {APP_VERSION_INFO.version}
                </span>
              </div>
              <p className="text-[11px] text-white/50">
                तकनीकी विवरण, लाइव अपडेट और ऐप की सीमाएँ
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-white/60 hover:text-white transition-colors cursor-pointer"
            title="बंद करें"
          >
            <X size={18} />
          </button>
        </div>

        {/* टैब */}
        <div className="shrink-0 px-5 pt-3 pb-2 border-b border-white/5 flex gap-2 bg-[#141624] overflow-x-auto">
          <button
            type="button"
            onClick={() => setActiveTab("version")}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-medium transition-all flex items-center gap-2 cursor-pointer shrink-0 ${
              activeTab === "version"
                ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 shadow-sm"
                : "text-white/60 hover:text-white hover:bg-white/5 border border-transparent"
            }`}
          >
            <Sparkles size={14} />
            <span>वर्ज़न और नया क्या है</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("specs")}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-medium transition-all flex items-center gap-2 cursor-pointer shrink-0 ${
              activeTab === "specs"
                ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 shadow-sm"
                : "text-white/60 hover:text-white hover:bg-white/5 border border-transparent"
            }`}
          >
            <Terminal size={14} />
            <span>सिस्टम और सीमाएँ</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("history")}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-medium transition-all flex items-center gap-2 cursor-pointer shrink-0 ${
              activeTab === "history"
                ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 shadow-sm"
                : "text-white/60 hover:text-white hover:bg-white/5 border border-transparent"
            }`}
          >
            <History size={14} />
            <span>पुराने वर्ज़न ({APP_VERSION_INFO.versionHistory.length})</span>
          </button>
        </div>

        {/* सामग्री */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 text-white/90">
          {activeTab === "version" && (
            <div className="space-y-4">
              {/* लाइव अपडेट कार्ड */}
              <div
                className={`border rounded-2xl p-4 shadow-xl transition-all relative overflow-hidden ${
                  isUpdateReady
                    ? "bg-gradient-to-r from-emerald-950/70 via-[#18261E] to-[#121A15] border-emerald-500/50 shadow-emerald-500/10"
                    : checkStatus === "up-to-date"
                    ? "bg-[#141A24] border-emerald-500/30"
                    : "bg-[#181C2B] border-white/10"
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border ${
                        isUpdateReady
                          ? "bg-emerald-500/20 border-emerald-500/40 text-emerald-300"
                          : checkStatus === "up-to-date"
                          ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-400"
                          : "bg-cyan-500/10 border-cyan-500/20 text-cyan-400"
                      }`}
                    >
                      {isCheckingUpdate ? (
                        <RefreshCw size={18} className="animate-spin text-cyan-300" />
                      ) : isUpdateReady ? (
                        <Sparkles size={18} className="text-emerald-300" />
                      ) : checkStatus === "up-to-date" ? (
                        <CheckCircle2 size={18} className="text-emerald-400" />
                      ) : (
                        <Radio size={18} className="text-cyan-400" />
                      )}
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-bold text-white">
                          {isCheckingUpdate
                            ? "सर्वर से नया अपडेट जांचा जा रहा है..."
                            : isUpdateReady
                            ? "नया लाइव अपडेट उपलब्ध है!"
                            : checkStatus === "up-to-date"
                            ? "आपका ऐप बिल्कुल अपडेटेड है"
                            : "लाइव अपडेट जांच"}
                        </span>
                      </div>

                      <p className="text-xs text-white/70 leading-relaxed">
                        {isCheckingUpdate ? (
                          "नए वर्ज़न की जांच हो रही है..."
                        ) : isUpdateReady ? (
                          <span>
                            सर्वर पर नया अपडेट तैयार है। तुरंत लागू करने के लिए{" "}
                            <strong>रीलोड और अपडेट करें</strong> दबाएँ।
                          </span>
                        ) : (
                          <span>
                            सर्वर से जांच पूरी • बिल्ड{" "}
                            <span className="font-mono text-cyan-300 font-semibold">
                              {APP_VERSION_INFO.buildNumber}
                            </span>
                          </span>
                        )}
                      </p>

                      {lastCheckedTime && !isCheckingUpdate && (
                        <div className="text-[10px] text-white/40 flex items-center gap-1.5 pt-0.5">
                          <Clock size={11} className="text-white/30" />
                          <span>आखिरी जांच: {lastCheckedTime}</span>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 self-start sm:self-center shrink-0">
                    {isUpdateReady ? (
                      <button
                        type="button"
                        onClick={reloadAndApplyUpdate}
                        className="px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-white text-xs font-bold flex items-center gap-2 transition-all cursor-pointer shadow-lg"
                      >
                        <RotateCw size={14} />
                        <span>रीलोड और अपडेट करें</span>
                        <ArrowRight size={14} />
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={handleCheckForUpdates}
                        disabled={isCheckingUpdate}
                        className="px-4 py-2 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 border border-cyan-500/30 text-xs font-semibold flex items-center gap-2 transition-all cursor-pointer disabled:opacity-50"
                      >
                        <RefreshCw
                          size={13}
                          className={isCheckingUpdate ? "animate-spin text-cyan-300" : ""}
                        />
                        <span>{isCheckingUpdate ? "जांच हो रही है..." : "अपडेट जांचें"}</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* मुख्य वर्ज़न कार्ड */}
              <div className="bg-gradient-to-br from-[#191D2E] via-[#141724] to-[#0F111B] border border-cyan-500/30 rounded-2xl p-4 sm:p-5 shadow-xl">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-white/10">
                  <div>
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <span className="text-xl sm:text-2xl font-black text-white">
                        {APP_VERSION_INFO.version}
                      </span>
                      <span className="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                        {APP_VERSION_INFO.badge}
                      </span>
                    </div>
                    <div className="text-xs text-white/70 mt-1">
                      {APP_VERSION_INFO.releaseTitle}
                    </div>
                  </div>

                  <div className="self-start sm:self-auto bg-black/40 border border-white/5 px-3 py-2 rounded-xl text-right">
                    <div className="text-[10px] text-white/40 font-semibold">बिल्ड आईडी</div>
                    <div className="font-mono text-xs text-cyan-300">
                      {APP_VERSION_INFO.buildNumber}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3">
                  <div className="flex items-center gap-3 bg-black/40 border border-white/5 p-3 rounded-xl">
                    <div className="w-8 h-8 rounded-lg bg-pink-500/15 border border-pink-500/30 flex items-center justify-center text-pink-400 shrink-0">
                      <Calendar size={16} />
                    </div>
                    <div>
                      <div className="text-[10px] text-white/40 mb-0.5">आखिरी अपडेट तारीख</div>
                      <div className="text-xs sm:text-sm font-semibold text-white">
                        {APP_VERSION_INFO.lastUpdatedDate}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 bg-black/40 border border-white/5 p-3 rounded-xl">
                    <div className="w-8 h-8 rounded-lg bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0">
                      <Clock size={16} />
                    </div>
                    <div>
                      <div className="text-[10px] text-white/40 mb-0.5">आखिरी अपडेट समय</div>
                      <div className="text-xs sm:text-sm font-semibold text-white font-mono">
                        {APP_VERSION_INFO.lastUpdatedTime}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* नया क्या है */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-xs font-semibold text-cyan-300">
                  <div className="flex items-center gap-2">
                    <Sparkles size={14} className="text-cyan-400" />
                    <span>इस वर्ज़न में खास सुविधाएँ:</span>
                  </div>
                </div>

                <div className="space-y-2">
                  {APP_VERSION_INFO.whatsNew.map((item, idx) => (
                    <div
                      key={idx}
                      className="bg-black/30 border border-white/5 p-3 rounded-xl space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-white">
                          <span className="text-base shrink-0">{item.icon || "✨"}</span>
                          <span>{item.title}</span>
                        </div>
                        {item.tag && (
                          <span className="text-[9px] font-semibold px-2 py-0.5 rounded-full bg-white/5 text-white/60 border border-white/10 shrink-0">
                            {item.tag}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-white/70 leading-relaxed pl-6">
                        {item.description}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === "specs" && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {APP_VERSION_INFO.specifications.map((spec, idx) => (
                  <div
                    key={idx}
                    className="bg-gradient-to-br from-[#161826] to-[#12131F] border border-white/5 p-3.5 rounded-xl space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] text-white/50 font-medium">
                        {spec.label}
                      </span>
                      {spec.badge && (
                        <span className="text-[9px] font-mono px-2 py-0.5 rounded-full bg-cyan-500/15 text-cyan-300 border border-cyan-500/25">
                          {spec.badge}
                        </span>
                      )}
                    </div>
                    <div className="text-xs sm:text-sm font-bold text-white">{spec.value}</div>
                    <div className="text-[11px] text-white/60 leading-relaxed">{spec.detail}</div>
                  </div>
                ))}
              </div>

              {/* Phase 5: साफ "सीमाएँ" सेक्शन */}
              <div className="bg-amber-500/10 border border-amber-500/30 rounded-2xl p-4 space-y-3">
                <div className="flex items-center gap-2 text-amber-300 text-xs sm:text-sm font-semibold">
                  <AlertTriangle size={16} className="shrink-0" />
                  <span>सीमाएँ (जरूरी जानकारी)</span>
                </div>
                <div className="space-y-2.5">
                  {KNOWN_LIMITATIONS.map((lim, idx) => (
                    <div
                      key={idx}
                      className="bg-black/35 border border-white/5 rounded-xl p-3 space-y-1"
                    >
                      <div className="text-xs font-semibold text-white">{lim.title}</div>
                      <p className="text-[11px] text-white/65 leading-relaxed">{lim.desc}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === "history" && (
            <div className="space-y-2.5">
              {APP_VERSION_INFO.versionHistory.map((hist) => {
                const isCurrent = hist.version === APP_VERSION_INFO.version;
                const isExpanded = expandedHistory === hist.version;

                return (
                  <div
                    key={hist.version}
                    className={`border rounded-xl overflow-hidden ${
                      isCurrent
                        ? "bg-[#181B2C] border-cyan-500/40 shadow-lg"
                        : "bg-black/30 border-white/5"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setExpandedHistory(isExpanded ? null : hist.version)}
                      className="w-full p-3.5 text-left flex items-center justify-between gap-3 hover:bg-white/5 transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5 flex-wrap">
                        <span className="text-sm font-bold text-white font-mono">
                          {hist.version}
                        </span>
                        {isCurrent && (
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-500/40">
                            अभी चालू
                          </span>
                        )}
                        <span className="text-xs text-white/80 font-medium">{hist.title}</span>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className="text-[11px] text-white/40 hidden sm:inline">
                          {hist.date}
                        </span>
                        {isExpanded ? (
                          <ChevronUp size={16} className="text-white/60" />
                        ) : (
                          <ChevronDown size={16} className="text-white/60" />
                        )}
                      </div>
                    </button>

                    <AnimatePresence>
                      {isExpanded && (
                        <motion.div
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: "auto" }}
                          exit={{ opacity: 0, height: 0 }}
                          className="px-3.5 pb-3.5 pt-1 border-t border-white/5 space-y-2 bg-black/20"
                        >
                          <div className="flex items-center justify-between text-[10px] text-white/40 pt-1">
                            <span>
                              बिल्ड: <span className="font-mono text-cyan-300">{hist.build}</span>
                            </span>
                            <span>
                              {hist.date} · {hist.time}
                            </span>
                          </div>
                          <ul className="space-y-1.5 pt-1">
                            {hist.changes.map((ch, idx) => (
                              <li key={idx} className="flex items-start gap-2 text-xs text-white/70">
                                <CheckCircle2
                                  size={13}
                                  className="text-cyan-400 mt-0.5 shrink-0"
                                />
                                <span>{ch}</span>
                              </li>
                            ))}
                          </ul>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* फुटर */}
        <div className="shrink-0 bg-[#161826] border-t border-white/10 px-5 py-3 flex items-center justify-between text-xs text-white/50">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-400" />
            <span>ज़ोया लाइव इंजन सक्रिय</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white font-medium text-xs transition-colors cursor-pointer"
          >
            बंद करें
          </button>
        </div>
      </motion.div>
    </div>
  );
}
