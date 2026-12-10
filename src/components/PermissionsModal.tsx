import React, { useEffect, useState } from "react";
import { motion } from "motion/react";
import {
  X,
  ShieldCheck,
  Monitor,
  Hand,
  Mic,
  Camera,
  SwitchCamera,
  ExternalLink,
  RefreshCw,
  PhoneCall,
  AudioWaveform,
} from "lucide-react";
import { NativePermissionStatus, PermissionSettings } from "../types";
import {
  getNativePermissionStatus,
  openAndroidAccessibilitySettings,
  requestAndroidCallPermissions,
  requestAndroidScreenCapture,
  stopAndroidScreenCapture,
} from "../services/nativeAgent";
import { isNativeApp } from "../utils/apiUrl";

interface PermissionsModalProps {
  isOpen: boolean;
  permissions: PermissionSettings;
  onChangePermissions: (next: PermissionSettings) => void;
  onClose: () => void;
}

export default function PermissionsModal({
  isOpen,
  permissions,
  onChangePermissions,
  onClose,
}: PermissionsModalProps) {
  const [nativeStatus, setNativeStatus] = useState<NativePermissionStatus | null>(null);
  const [notice, setNotice] = useState<string>("");
  const [refreshing, setRefreshing] = useState(false);
  const native = isNativeApp();

  const refreshStatus = async () => {
    setRefreshing(true);
    try {
      const status = await getNativePermissionStatus();
      setNativeStatus(status);
      if (native) {
        onChangePermissions({
          ...permissions,
          screenVision: status.screenCaptureActive,
          touchControl: status.accessibilityEnabled,
          mic: status.micGranted || permissions.mic,
        });
      }
    } finally {
      setRefreshing(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    refreshStatus();

    const handleReturn = () => {
      refreshStatus();
    };
    window.addEventListener("focus", handleReturn);
    document.addEventListener("visibilitychange", handleReturn);
    return () => {
      window.removeEventListener("focus", handleReturn);
      document.removeEventListener("visibilitychange", handleReturn);
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const handleToggleScreenVision = async () => {
    setNotice("");
    if (!native) {
      setNotice("स्क्रीन देखना और दूसरे ऐप पढ़ना केवल Android APK में चलता है, वेब ब्राउज़र में नहीं।");
      return;
    }
    if (permissions.screenVision && nativeStatus?.screenCaptureActive) {
      await stopAndroidScreenCapture();
      onChangePermissions({ ...permissions, screenVision: false });
      await refreshStatus();
      return;
    }
    const granted = await requestAndroidScreenCapture();
    onChangePermissions({ ...permissions, screenVision: granted });
    if (!granted) {
      setNotice("स्क्रीन-कैप्चर की अनुमति नहीं मिली। फिर से दबाकर 'Start now' चुनें।");
    }
    await refreshStatus();
  };

  const handleToggleTouchControl = async () => {
    setNotice("");
    if (!native) {
      setNotice("टच करना (Accessibility Service) केवल Android APK में उपलब्ध है।");
      return;
    }
    setNotice("Android Accessibility सेटिंग खुल रही है — वहाँ 'Your Virtual Companion' (Zoya) ऑन करें और वापस आएँ।");
    await openAndroidAccessibilitySettings();
  };

  const handleToggleMic = async () => {
    setNotice("");
    if (permissions.mic) {
      onChangePermissions({ ...permissions, mic: false });
      return;
    }
    try {
      const stream = await navigator.mediaDevices?.getUserMedia({ audio: true });
      stream?.getTracks().forEach((t) => t.stop());
      onChangePermissions({ ...permissions, mic: true });
      await refreshStatus();
    } catch {
      setNotice("माइक की अनुमति ब्लॉक है। कृपया फ़ोन या ब्राउज़र Settings में Microphone चालू करें।");
    }
  };

  const handleToggleCamera = async (which: "frontCamera" | "backCamera") => {
    setNotice("");
    const currentlyOn = permissions[which];
    if (currentlyOn) {
      onChangePermissions({ ...permissions, [which]: false });
      return;
    }
    try {
      const facingMode = which === "frontCamera" ? "user" : "environment";
      const stream = await navigator.mediaDevices?.getUserMedia({ video: { facingMode } });
      stream?.getTracks().forEach((t) => t.stop());
      onChangePermissions({
        ...permissions,
        frontCamera: which === "frontCamera" ? true : false,
        backCamera: which === "backCamera" ? true : false,
      });
      await refreshStatus();
    } catch {
      setNotice("कैमरा अनुमति नहीं मिली। कृपया फ़ोन या ब्राउज़र की Camera सेटिंग जाँचें।");
    }
  };

  const handleToggleVoicePurification = () => {
    setNotice("");
    const current = permissions.voicePurification !== false;
    onChangePermissions({ ...permissions, voicePurification: !current });
  };

  const handleToggleCallPermissions = async () => {
    setNotice("");
    if (!native) {
      setNotice("कॉन्टैक्ट नाम से ऑटो-कॉल करने की अनुमति केवल Android APK में चलती है।");
      return;
    }
    const res = await requestAndroidCallPermissions();
    if (!res.contactsGranted || !res.callPhoneGranted) {
      setNotice("कृपया Android सिस्टम प्रॉम्प्ट में Contacts और Phone दोनों की अनुमति Allow करें।");
    }
    await refreshStatus();
  };

  const screenOn = native ? Boolean(nativeStatus?.screenCaptureActive ?? permissions.screenVision) : false;
  const touchOn = native ? Boolean(nativeStatus?.accessibilityEnabled ?? permissions.touchControl) : false;
  const voicePurifyOn = permissions.voicePurification !== false;
  const callGranted = native
    ? Boolean(nativeStatus?.contactsGranted && nativeStatus?.callPhoneGranted)
    : false;

  const rows = [
    {
      id: "voicePurification",
      title: "वॉयस प्यूरिफिकेशन",
      desc: "आसपास की नॉइज़, हवा/पंखे की आवाज़ और फ़ोन के स्पीकर की गूँज हटाकर केवल आपकी आवाज़ सुनना",
      icon: <AudioWaveform size={18} className="text-cyan-400" />,
      checked: voicePurifyOn,
      requiresSystem: false,
      disabled: false,
      onClick: handleToggleVoicePurification,
    },
    {
      id: "callContacts",
      title: "कॉल और कॉन्टैक्ट्स",
      desc: native
        ? "नाम बोलकर सीधे फ़ोन कॉल लगाने की अनुमति (READ_CONTACTS + CALL_PHONE)"
        : "केवल Android APK में उपलब्ध (वेब पर उपलब्ध नहीं)",
      icon: <PhoneCall size={18} className="text-emerald-400" />,
      checked: callGranted,
      requiresSystem: native,
      disabled: !native,
      onClick: handleToggleCallPermissions,
    },
    {
      id: "screenVision",
      title: "स्क्रीन देखना",
      desc: native
        ? "MediaProjection से स्क्रीन पढ़ना (Android सिस्टम से ऑन होगा)"
        : "केवल Android APK में उपलब्ध (वेब पर उपलब्ध नहीं)",
      icon: <Monitor size={18} className="text-cyan-400" />,
      checked: screenOn,
      requiresSystem: native,
      disabled: !native,
      onClick: handleToggleScreenVision,
    },
    {
      id: "touchControl",
      title: "टच करना",
      desc: native
        ? "Accessibility से टैप, स्वाइप, टाइप और ऐप खोलना (Android Settings से ऑन होगा)"
        : "केवल Android APK में उपलब्ध (वेब पर उपलब्ध नहीं)",
      icon: <Hand size={18} className="text-emerald-400" />,
      checked: touchOn,
      requiresSystem: native,
      disabled: !native,
      onClick: handleToggleTouchControl,
    },
    {
      id: "mic",
      title: "माइक",
      desc: "ज़ोया को आपकी आवाज़ सुनने और बात करने के लिए",
      icon: <Mic size={18} className="text-pink-400" />,
      checked: permissions.mic,
      requiresSystem: false,
      disabled: false,
      onClick: handleToggleMic,
    },
    {
      id: "frontCamera",
      title: "आगे का कैमरा",
      desc: "बोलने पर सेल्फ़ी/आगे का कैमरा चालू करने की अनुमति",
      icon: <Camera size={18} className="text-violet-400" />,
      checked: permissions.frontCamera,
      requiresSystem: false,
      disabled: false,
      onClick: () => handleToggleCamera("frontCamera"),
    },
    {
      id: "backCamera",
      title: "पीछे का कैमरा",
      desc: "बोलने पर बाहर या सामने की चीज़ दिखाने के लिए",
      icon: <SwitchCamera size={18} className="text-amber-400" />,
      checked: permissions.backCamera,
      requiresSystem: false,
      disabled: false,
      onClick: () => handleToggleCamera("backCamera"),
    },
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
        className="w-full max-w-xl bg-[#181A22] border border-white/10 rounded-t-[28px] sm:rounded-3xl shadow-2xl flex flex-col max-h-[90dvh] overflow-hidden"
      >
        <div className="shrink-0 px-5 py-4 border-b border-white/10 bg-[#141620] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0">
              <ShieldCheck size={20} className="text-emerald-400" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-semibold text-white truncate">
                Permissions · अनुमतियाँ
              </h2>
              <p className="text-xs text-white/55 truncate">
                हर अनुमति को अपनी मर्ज़ी से ऑन या ऑफ रखें
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={refreshStatus}
              className="min-h-[40px] min-w-[40px] rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-white/75 flex items-center justify-center transition-colors cursor-pointer"
              title="स्थिति जाँचें"
            >
              <RefreshCw size={16} className={refreshing ? "animate-spin text-cyan-400" : ""} />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] min-w-[40px] rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-white/75 flex items-center justify-center transition-colors cursor-pointer"
              title="बंद करें"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3">
          {notice && (
            <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-200 text-xs leading-relaxed">
              {notice}
            </div>
          )}

          <div className="divide-y divide-white/5 border border-white/10 rounded-2xl bg-[#11131A] overflow-hidden">
            {rows.map((row) => (
              <div
                key={row.id}
                className="p-4 flex items-center justify-between gap-4 hover:bg-white/[0.02] transition-colors"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-[#181A22] border border-white/10 flex items-center justify-center shrink-0 mt-0.5">
                    {row.icon}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-semibold text-white">{row.title}</span>
                      <span className="text-xs text-white/45">·</span>
                      <span
                        className={`text-xs font-medium ${
                          row.checked ? "text-emerald-400" : "text-white/45"
                        }`}
                      >
                        {row.checked ? "ऑन" : "ऑफ"}
                      </span>
                    </div>
                    <p className="text-xs text-white/55 mt-0.5 leading-relaxed">{row.desc}</p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={row.onClick}
                  aria-pressed={row.checked}
                  className={`min-h-[44px] px-3.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer whitespace-nowrap ${
                    row.checked
                      ? "bg-emerald-500/20 border-emerald-500/50 text-emerald-300 hover:bg-emerald-500/30"
                      : row.disabled
                      ? "bg-white/5 border-white/10 text-white/40 hover:bg-white/10"
                      : "bg-[#252836] border-white/10 text-white/80 hover:bg-[#2C2F3F]"
                  }`}
                >
                  <span>{row.checked ? "ऑन है" : row.requiresSystem ? "सेटिंग खोलें" : "ऑफ है"}</span>
                  {row.requiresSystem && !row.checked && <ExternalLink size={13} />}
                </button>
              </div>
            ))}
          </div>

          <p className="text-xs text-white/45 leading-relaxed px-1">
            नोट: Android सुरक्षा कारणों से स्क्रीन देखने और टच करने की अनुमतियाँ ऐप के अंदर से सीधे ऑन नहीं होने देता।
            इनके बटन दबाने पर Android की सही सेटिंग खुलती है; वहाँ ऑन करके लौटने पर स्थिति अपने आप अपडेट हो जाएगी।
          </p>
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
