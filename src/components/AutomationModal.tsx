import React, { useEffect, useState } from "react";
import { motion } from "motion/react";
import {
  X,
  Zap,
  AlarmClock,
  BatteryCharging,
  ExternalLink,
  Trash2,
  Plus,
  RefreshCw,
} from "lucide-react";
import { AutomationTaskItem, NativePermissionStatus } from "../types";
import {
  addAutomationTask,
  deleteAutomationTask,
  loadAutomations,
} from "../services/memoryService";
import {
  cancelNativeAutomation,
  getNativePermissionStatus,
  openAndroidBatteryOptimizationSettings,
  openAndroidExactAlarmSettings,
  scheduleNativeAutomation,
} from "../services/nativeAgent";
import { isNativeApp } from "../utils/apiUrl";

interface AutomationModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function AutomationModal({ isOpen, onClose }: AutomationModalProps) {
  const [tasks, setTasks] = useState<AutomationTaskItem[]>([]);
  const [status, setStatus] = useState<NativePermissionStatus | null>(null);
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [targetApp, setTargetApp] = useState("WhatsApp");
  const [timeValue, setTimeValue] = useState("09:00");
  const [notice, setNotice] = useState("");
  const native = isNativeApp();

  const refreshAll = async () => {
    setTasks(loadAutomations());
    const nativeStat = await getNativePermissionStatus();
    setStatus(nativeStat);
  };

  useEffect(() => {
    if (!isOpen) return;
    refreshAll();
    const onFocus = () => refreshAll();
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);
    return () => {
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onFocus);
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const computeNextTriggerMillis = (hhmm: string): number => {
    const [hStr, mStr] = hhmm.split(":");
    const hour = Number(hStr || 9);
    const minute = Number(mStr || 0);
    const target = new Date();
    target.setHours(hour, minute, 0, 0);
    if (target.getTime() <= Date.now()) {
      target.setDate(target.getDate() + 1);
    }
    return target.getTime();
  };

  const handleAddTask = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice("");
    if (!title.trim() || !message.trim()) {
      setNotice("कृपया काम का नाम और संदेश दोनों लिखें।");
      return;
    }

    const triggerAtMillis = computeNextTriggerMillis(timeValue);
    const updated = addAutomationTask({
      title: title.trim(),
      message: message.trim(),
      targetApp,
      scheduledTimeLabel: timeValue,
      triggerAtMillis,
      status: "सक्रिय",
    });
    setTasks(updated);

    const created = updated[0];
    if (native && created) {
      const ok = await scheduleNativeAutomation({
        id: created.id,
        title: created.title,
        message: created.message,
        targetApp: created.targetApp,
        triggerAtMillis,
      });
      if (!ok) {
        setNotice("अलार्म सेट करने के लिए ऊपर 'Alarms & reminders' अनुमति ऑन करें।");
      }
    } else {
      setNotice("वेब पर यह शेड्यूल सेव हो गया है। सही समय पर बैकग्राउंड में चलाने के लिए Android APK उपयोग करें।");
    }

    setTitle("");
    setMessage("");
  };

  const handleDeleteTask = async (id: string) => {
    await cancelNativeAutomation(id);
    setTasks(deleteAutomationTask(id));
  };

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
        className="w-full max-w-2xl bg-[#181A22] border border-white/10 rounded-t-[28px] sm:rounded-3xl shadow-2xl flex flex-col max-h-[92dvh] overflow-hidden"
      >
        {/* Header */}
        <div className="shrink-0 px-5 py-4 border-b border-white/10 bg-[#141620] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center shrink-0">
              <Zap size={20} className="text-amber-400" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-semibold text-white truncate">
                Automation · तय समय के काम
              </h2>
              <p className="text-xs text-white/55 truncate">
                समय के हिसाब से मैसेज या काम शेड्यूल करें (AlarmManager)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={refreshAll}
              className="min-h-[40px] min-w-[40px] rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-white/75 flex items-center justify-center cursor-pointer"
              title="स्थिति जाँचें"
            >
              <RefreshCw size={16} />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] min-w-[40px] rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-white/75 flex items-center justify-center cursor-pointer"
              title="बंद करें"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {notice && (
            <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-200 text-xs leading-relaxed">
              {notice}
            </div>
          )}

          {/* Android Background & Alarm Readiness Cards */}
          <div className="border border-white/10 rounded-2xl bg-[#11131A] divide-y divide-white/5 overflow-hidden">
            <div className="p-4 flex items-center justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <AlarmClock size={18} className="text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <div className="text-sm font-semibold text-white">
                    Alarms &amp; Reminders अनुमति ·{" "}
                    <span className={status?.exactAlarmsAllowed ? "text-emerald-400" : "text-amber-300"}>
                      {native ? (status?.exactAlarmsAllowed ? "चालू है" : "चालू करें") : "सिर्फ़ APK में"}
                    </span>
                  </div>
                  <p className="text-xs text-white/55 mt-0.5">
                    सही समय (जैसे सुबह 3 बजे) पर ऑटोमेशन चलाने के लिए यह ज़रूरी है।
                  </p>
                </div>
              </div>
              {native && (
                <button
                  type="button"
                  onClick={() => openAndroidExactAlarmSettings()}
                  className="min-h-[40px] px-3 rounded-xl bg-[#252836] hover:bg-[#2C2F3F] border border-white/10 text-xs font-semibold text-white flex items-center gap-1.5 shrink-0 cursor-pointer"
                >
                  <span>सेटिंग खोलें</span>
                  <ExternalLink size={12} />
                </button>
              )}
            </div>

            <div className="p-4 flex items-center justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <BatteryCharging size={18} className="text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <div className="text-sm font-semibold text-white">
                    बैटरी ऑप्टिमाइज़ेशन ·{" "}
                    <span
                      className={
                        status?.batteryOptimizationIgnored ? "text-emerald-400" : "text-amber-300"
                      }
                    >
                      {native
                        ? status?.batteryOptimizationIgnored
                          ? "बंद है (सही)"
                          : "बंद करें"
                        : "सिर्फ़ APK में"}
                    </span>
                  </div>
                  <p className="text-xs text-white/55 mt-0.5">
                    बैकग्राउंड में ऐप बंद न हो इसके लिए बैटरी ऑप्टिमाइज़ेशन बंद (Unrestricted) रखें।
                  </p>
                </div>
              </div>
              {native && (
                <button
                  type="button"
                  onClick={() => openAndroidBatteryOptimizationSettings()}
                  className="min-h-[40px] px-3 rounded-xl bg-[#252836] hover:bg-[#2C2F3F] border border-white/10 text-xs font-semibold text-white flex items-center gap-1.5 shrink-0 cursor-pointer"
                >
                  <span>बैटरी सेटिंग</span>
                  <ExternalLink size={12} />
                </button>
              )}
            </div>
          </div>

          {/* Add Automation Form */}
          <form
            onSubmit={handleAddTask}
            className="border border-white/10 rounded-2xl bg-[#11131A] p-4 space-y-3"
          >
            <div className="text-sm font-semibold text-white">नया ऑटोमेशन जोड़ें</div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="काम (जैसे: दोस्त को हाय)"
                className="sm:col-span-2 bg-[#181A22] border border-white/10 rounded-xl px-3 py-2.5 text-sm text-white placeholder:text-white/35 focus:outline-none focus:border-amber-400"
              />
              <input
                type="time"
                value={timeValue}
                onChange={(e) => setTimeValue(e.target.value)}
                className="bg-[#181A22] border border-white/10 rounded-xl px-3 py-2.5 text-sm font-mono text-white focus:outline-none focus:border-amber-400"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input
                type="text"
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="संदेश (जैसे: हाय भाई!)"
                className="sm:col-span-2 bg-[#181A22] border border-white/10 rounded-xl px-3 py-2.5 text-sm text-white placeholder:text-white/35 focus:outline-none focus:border-amber-400"
              />
              <select
                value={targetApp}
                onChange={(e) => setTargetApp(e.target.value)}
                className="bg-[#181A22] border border-white/10 rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-amber-400"
              >
                <option value="WhatsApp">WhatsApp</option>
                <option value="Reminder">रिमाइंडर</option>
              </select>
            </div>

            <button
              type="submit"
              className="min-h-[44px] w-full sm:w-auto px-5 py-2.5 rounded-xl bg-[#252836] hover:bg-[#2C2F3F] border border-amber-500/40 text-amber-300 text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
            >
              <Plus size={16} />
              <span>शेड्यूल सेव करें</span>
            </button>
          </form>

          {/* Scheduled List */}
          <div className="space-y-2">
            <h3 className="text-xs font-semibold text-white/60 px-1">
              तय किए गए काम ({tasks.length})
            </h3>
            {tasks.length === 0 ? (
              <div className="p-6 text-center text-sm text-white/45 border border-white/5 rounded-2xl bg-[#11131A]">
                अभी कोई ऑटोमेशन नहीं है। आप बोलकर भी कह सकते हैं: &ldquo;सुबह 3 बजे मेरे दोस्त को हाय का मैसेज भेजना&rdquo;।
              </div>
            ) : (
              <div className="divide-y divide-white/5 border border-white/10 rounded-2xl bg-[#11131A] overflow-hidden">
                {tasks.map((t) => (
                  <div key={t.id} className="p-4 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-white truncate">{t.title}</div>
                      <p className="text-xs text-white/60 mt-0.5">
                        समय: <span className="font-mono text-amber-300">{t.scheduledTimeLabel}</span> · ऐप: {t.targetApp} · {t.status}
                      </p>
                      <p className="text-xs text-white/75 mt-1">&ldquo;{t.message}&rdquo;</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteTask(t.id)}
                      className="min-h-[40px] min-w-[40px] rounded-xl bg-red-500/10 hover:bg-red-500/20 border border-red-500/25 text-red-400 flex items-center justify-center shrink-0 cursor-pointer"
                      title="हटाएँ"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="shrink-0 px-5 py-3.5 border-t border-white/10 bg-[#141620] flex justify-end safe-bottom">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-6 rounded-xl bg-[#252836] hover:bg-[#2C2F3F] border border-white/10 text-sm font-semibold text-white cursor-pointer"
          >
            बंद करें
          </button>
        </div>
      </motion.div>
    </div>
  );
}
