import React from "react";
import { motion } from "motion/react";
import { MicOff } from "lucide-react";
import { isNativeApp } from "../utils/apiUrl";

interface Props {
  assistantName?: string;
  onClose: () => void;
}

export default function PermissionModal({ assistantName, onClose }: Props) {
  const companionName = assistantName?.trim() || "Zoya";
  const native = isNativeApp();

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-md p-4">
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className="w-full max-w-md bg-[#111] border border-white/10 rounded-3xl p-8 shadow-2xl flex flex-col items-center text-center relative overflow-hidden"
      >
        <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-red-500 to-orange-500" />

        <div className="w-16 h-16 rounded-full bg-red-500/20 flex items-center justify-center mb-6">
          <MicOff size={32} className="text-red-400" />
        </div>

        <h2 className="text-2xl font-medium text-white mb-3">माइक की अनुमति बंद है</h2>
        <p className="text-white/60 text-sm mb-6 leading-relaxed">
          {native
            ? `इस ऐप के लिए माइक की अनुमति बंद है। जब तक आप फोन की सेटिंग में माइक चालू नहीं करते, ${companionName} आपकी आवाज़ नहीं सुन पाएगी।`
            : `आपके ब्राउज़र ने इस साइट के लिए माइक बंद कर रखा है। जब तक आप अनुमति नहीं देते, ${companionName} आपकी आवाज़ नहीं सुन पाएगी।`}
        </p>

        <div className="bg-white/5 border border-white/10 rounded-xl p-4 text-left w-full mb-8">
          <p className="text-sm text-white/80 font-medium mb-2">इसे कैसे चालू करें:</p>
          {native ? (
            <ol className="text-xs text-white/60 list-decimal pl-4 space-y-2">
              <li>
                फोन की <strong>Settings</strong> &rarr; <strong>Apps</strong> &rarr;{" "}
                <strong>Your Virtual Companion</strong> खोलें।
              </li>
              <li>
                <strong>Permissions</strong> &rarr; <strong>Microphone</strong> में जाकर{" "}
                <strong>Allow only while using the app</strong> चुनें।
              </li>
              <li>यहाँ वापस आकर नीचे वाला बटन दबाएँ।</li>
            </ol>
          ) : (
            <ol className="text-xs text-white/60 list-decimal pl-4 space-y-2">
              <li>ब्राउज़र के एड्रेस बार में ताले (🔒) या सेटिंग आइकन पर टैप करें।</li>
              <li>
                <strong>Microphone</strong> ढूँढें और उसे <strong>Allow</strong> करें।
              </li>
              <li>पेज को रीफ्रेश करें।</li>
            </ol>
          )}
        </div>

        <div className="flex flex-col w-full gap-3">
          <button
            type="button"
            onClick={() => (native ? onClose() : window.location.reload())}
            className="w-full py-3 px-4 bg-white text-black font-medium rounded-xl hover:bg-gray-200 transition-colors cursor-pointer"
          >
            {native ? "मैंने चालू कर दिया, फिर से कोशिश करें" : "मैंने चालू कर दिया, पेज रीफ्रेश करें"}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="w-full py-3 px-4 bg-white/5 text-white/70 font-medium rounded-xl hover:bg-white/10 transition-colors cursor-pointer"
          >
            बंद करें
          </button>
        </div>
      </motion.div>
    </div>
  );
}
