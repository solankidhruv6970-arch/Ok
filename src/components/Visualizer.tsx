import { motion } from "motion/react";

type VisualizerState = "idle" | "listening" | "processing" | "speaking" | "reconnecting";

interface VisualizerProps {
  state: VisualizerState;
}

const STATE_STYLES: Record<
  VisualizerState,
  {
    sphereGradient: string;
    glowClass: string;
    auraColor: string;
  }
> = {
  idle: {
    sphereGradient:
      "radial-gradient(circle at 32% 28%, #eff6ff 0%, #60a5fa 30%, #3b82f6 62%, #1d4ed8 100%)",
    glowClass: "shadow-[0_0_75px_rgba(59,130,246,0.55)]",
    auraColor: "bg-blue-500/25",
  },
  listening: {
    sphereGradient:
      "radial-gradient(circle at 32% 28%, #ecfdf5 0%, #6ee7b7 30%, #10b981 62%, #047857 100%)",
    glowClass: "shadow-[0_0_90px_rgba(16,185,129,0.65)]",
    auraColor: "bg-emerald-500/30",
  },
  processing: {
    sphereGradient:
      "radial-gradient(circle at 32% 28%, #ecfeff 0%, #67e8f9 30%, #06b6d4 62%, #0e7490 100%)",
    glowClass: "shadow-[0_0_100px_rgba(6,182,212,0.75)]",
    auraColor: "bg-cyan-400/35",
  },
  speaking: {
    sphereGradient:
      "radial-gradient(circle at 32% 28%, #fdf2f8 0%, #f472b6 30%, #ec4899 62%, #9d174d 100%)",
    glowClass: "shadow-[0_0_115px_rgba(236,72,153,0.8)]",
    auraColor: "bg-pink-500/35",
  },
  reconnecting: {
    sphereGradient:
      "radial-gradient(circle at 32% 28%, #fffbeb 0%, #fcd34d 30%, #f59e0b 62%, #b45309 100%)",
    glowClass: "shadow-[0_0_90px_rgba(245,158,11,0.7)]",
    auraColor: "bg-amber-500/30",
  },
};

export default function Visualizer({ state }: VisualizerProps) {
  const getSpeed = () => {
    switch (state) {
      case "listening":
        return 2;
      case "processing":
        return 1;
      case "speaking":
        return 0.5;
      case "reconnecting":
        return 1.2;
      default:
        return 8;
    }
  };

  const corePulse = () => {
    if (state === "speaking")
      return { scale: [1, 1.16, 0.94, 1.1, 1], transition: { duration: 0.55, repeat: Infinity } };
    if (state === "processing")
      return { scale: [0.96, 1.05, 0.96], transition: { duration: 0.8, repeat: Infinity } };
    if (state === "reconnecting")
      return { scale: [0.94, 1.08, 0.94], transition: { duration: 0.7, repeat: Infinity } };
    if (state === "listening")
      return { scale: [1, 1.05, 1], transition: { duration: 1.5, repeat: Infinity } };
    return { scale: [1, 1.02, 1], transition: { duration: 4, repeat: Infinity } };
  };

  const speed = getSpeed();
  const palette = STATE_STYLES[state] || STATE_STYLES.idle;

  return (
    <div className="w-full h-full flex items-center justify-center relative [perspective:1000px]">
      {/* Outer subtle boundary circle */}
      <div className="absolute w-[280px] h-[280px] md:w-[340px] md:h-[340px] rounded-full border border-white/[0.06]" />

      {/* Soft ambient aura bloom behind sphere */}
      <div
        className={`absolute w-[180px] h-[180px] md:w-[220px] md:h-[220px] rounded-full blur-3xl transition-colors duration-500 pointer-events-none ${palette.auraColor}`}
      />

      {/* 3D Atom Container */}
      <div className="relative w-[240px] h-[240px] md:w-[290px] md:h-[290px] flex items-center justify-center [transform-style:preserve-3d]">
        {/* Ring 1 - Cyan */}
        <motion.div
          animate={{ rotateZ: 360 }}
          transition={{ duration: speed * 1.5, repeat: Infinity, ease: "linear" }}
          className="absolute w-full h-full rounded-full border-[2.5px] border-cyan-400/85 shadow-[0_0_16px_rgba(34,211,238,0.55)]"
          style={{ transform: "rotateX(75deg) rotateY(25deg)", transformStyle: "preserve-3d" }}
        />

        {/* Ring 2 - Pink */}
        <motion.div
          animate={{ rotateZ: -360 }}
          transition={{ duration: speed * 1.8, repeat: Infinity, ease: "linear" }}
          className="absolute w-full h-full rounded-full border-[2.5px] border-pink-500/85 shadow-[0_0_16px_rgba(236,72,153,0.55)]"
          style={{ transform: "rotateX(75deg) rotateY(-45deg)", transformStyle: "preserve-3d" }}
        />

        {/* Ring 3 - Emerald */}
        <motion.div
          animate={{ rotateZ: 360 }}
          transition={{ duration: speed * 2, repeat: Infinity, ease: "linear" }}
          className="absolute w-full h-full rounded-full border-[2px] border-emerald-400/75 shadow-[0_0_12px_rgba(52,211,153,0.45)]"
          style={{ transform: "rotateX(75deg) rotateY(85deg)", transformStyle: "preserve-3d" }}
        />

        {/* Ring 4 - Subtle Silver Orbit */}
        <motion.div
          animate={{ rotateZ: -360 }}
          transition={{ duration: speed * 2.5, repeat: Infinity, ease: "linear" }}
          className="absolute w-[112%] h-[112%] rounded-full border border-dashed border-white/20"
          style={{ transform: "rotateX(82deg) rotateY(0deg)", transformStyle: "preserve-3d" }}
        />

        {/* Core Sphere */}
        <motion.div
          animate={corePulse()}
          className={`absolute w-[104px] h-[104px] md:w-[124px] md:h-[124px] rounded-full z-10 transition-shadow duration-500 ease-in-out ${palette.glowClass}`}
          style={{
            background: palette.sphereGradient,
          }}
        >
          {/* Specular & rim highlight overlay */}
          <div className="absolute inset-0 rounded-full bg-gradient-to-br from-white/30 via-transparent to-black/30 pointer-events-none" />
        </motion.div>
      </div>
    </div>
  );
}
