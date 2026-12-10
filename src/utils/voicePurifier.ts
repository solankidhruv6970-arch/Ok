/**
 * Studio / Cloud-AI Grade Client Voice Purification Engine
 *
 * Isolates the user's close-range voice and eliminates:
 *  1. Ambient background noise (fans, traffic, AC, room chatter, wind)
 *  2. Phone-internal noise & speaker echo bleed (Zoya's own playback / notifications)
 *  3. High-frequency hiss & sub-bass vibration rumble
 */

export async function acquirePurifiedMicStream(enablePurification: boolean = true): Promise<MediaStream> {
  if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== "function") {
    throw new Error("Microphone capture is unavailable in this Android WebView or browser.");
  }

  const advancedConstraints: any = {
    channelCount: 1,
    sampleRate: { ideal: 16000 },
    echoCancellation: true,
    noiseSuppression: true,
    autoGainControl: true,
  };

  if (enablePurification) {
    advancedConstraints.voiceIsolation = true;
    advancedConstraints.googEchoCancellation = true;
    advancedConstraints.googEchoCancellation2 = true;
    advancedConstraints.googNoiseSuppression = true;
    advancedConstraints.googNoiseSuppression2 = true;
    advancedConstraints.googAutoGainControl = true;
    advancedConstraints.googAutoGainControl2 = true;
    advancedConstraints.googHighpassFilter = true;
    advancedConstraints.googTypingNoiseDetection = true;
  }

  try {
    return await navigator.mediaDevices.getUserMedia({ audio: advancedConstraints });
  } catch {
    // Graceful fallback if WebView rejects vendor-prefixed/voiceIsolation constraints
    return await navigator.mediaDevices.getUserMedia({
      audio: {
        channelCount: 1,
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    });
  }
}

export interface VoicePurificationChain {
  inputNode: AudioNode;
  outputNode: AudioNode;
  disconnect: () => void;
}

/**
 * Multi-stage Web Audio vocal-band isolation DSP graph:
 *  High-pass 95Hz -> High-pass 135Hz (24dB/oct sub-bass & wind/fan cut)
 *  -> Presence peaking (+2.5dB @ 1.85kHz for speech intelligibility)
 *  -> Low-pass 4.5kHz (electronic hiss & speaker screech cut)
 *  -> Gentle speech compressor (evens out soft spoken words)
 */
export function createVoicePurificationChain(
  audioContext: AudioContext,
  sourceNode: MediaStreamAudioSourceNode
): VoicePurificationChain {
  const hp1 = audioContext.createBiquadFilter();
  hp1.type = "highpass";
  hp1.frequency.value = 95;
  hp1.Q.value = 0.707;

  const hp2 = audioContext.createBiquadFilter();
  hp2.type = "highpass";
  hp2.frequency.value = 135;
  hp2.Q.value = 0.707;

  const presence = audioContext.createBiquadFilter();
  presence.type = "peaking";
  presence.frequency.value = 1850;
  presence.Q.value = 0.95;
  presence.gain.value = 2.5;

  const lp = audioContext.createBiquadFilter();
  lp.type = "lowpass";
  lp.frequency.value = 4500;
  lp.Q.value = 0.707;

  const compressor = audioContext.createDynamicsCompressor();
  compressor.threshold.value = -24;
  compressor.knee.value = 12;
  compressor.ratio.value = 3;
  compressor.attack.value = 0.004;
  compressor.release.value = 0.14;

  sourceNode.connect(hp1);
  hp1.connect(hp2);
  hp2.connect(presence);
  presence.connect(lp);
  lp.connect(compressor);

  return {
    inputNode: sourceNode,
    outputNode: compressor,
    disconnect: () => {
      try {
        sourceNode.disconnect();
        hp1.disconnect();
        hp2.disconnect();
        presence.disconnect();
        lp.disconnect();
        compressor.disconnect();
      } catch {
        // ignore cleanup errors
      }
    },
  };
}

export interface PurifiedFrameResult {
  samples: Float32Array;
  rms: number;
  isSpeech: boolean;
  sendAudio: boolean;
  bargeInTriggered: boolean;
}

/**
 * Adaptive frame-level spectral/SNR noise gate + speaker-echo shield.
 * Attenuates ambient room/fan noise to digital silence between spoken words
 * and blocks phone-internal speaker playback bleed during AI output + echo tail.
 */
export class AdaptiveVoicePurifier {
  private noiseFloorRms = 0.0045;
  private gateGain = 0;
  private hangoverUntilMs = 0;
  private echoTailUntilMs = 0;
  private bargeInStreak = 0;
  private wasPlaying = false;
  private cleanScratch = new Float32Array(2048);

  public reset(): void {
    this.noiseFloorRms = 0.0045;
    this.gateGain = 0;
    this.hangoverUntilMs = 0;
    this.echoTailUntilMs = 0;
    this.bargeInStreak = 0;
    this.wasPlaying = false;
  }

  public notifyPlaybackStopped(): void {
    this.echoTailUntilMs = Date.now() + 340;
    this.bargeInStreak = 0;
  }

  public processFrame(
    inputData: Float32Array,
    isPlaying: boolean,
    purificationEnabled: boolean = true
  ): PurifiedFrameResult {
    const now = Date.now();
    const len = inputData.length;

    if (this.wasPlaying && !isPlaying) {
      // Speaker reverb/echo continues briefly right after audio stops
      this.echoTailUntilMs = now + 340;
      this.bargeInStreak = 0;
    }
    this.wasPlaying = isPlaying;

    if (this.cleanScratch.length !== len) {
      this.cleanScratch = new Float32Array(len);
    }

    // 1. Remove DC offset and measure frame RMS + Zero-Crossing Rate (ZCR)
    let mean = 0;
    for (let i = 0; i < len; i++) {
      mean += inputData[i];
    }
    mean /= Math.max(1, len);

    let sumSquares = 0;
    let zeroCrossings = 0;
    let prev = inputData[0] - mean;
    for (let i = 0; i < len; i++) {
      const centered = inputData[i] - mean;
      sumSquares += centered * centered;
      if ((centered >= 0 && prev < 0) || (centered < 0 && prev >= 0)) {
        zeroCrossings++;
      }
      prev = centered;
    }

    const rms = Math.sqrt(sumSquares / Math.max(1, len));
    const zcr = zeroCrossings / Math.max(1, len);

    // Human voice typically exhibits ZCR within ~0.012..0.33 after vocal bandpass
    const isVoiceBandZcr = zcr >= 0.012 && zcr <= 0.34;

    if (!purificationEnabled) {
      if (isPlaying) {
        if (rms > 0.055) {
          return { samples: inputData, rms, isSpeech: true, sendAudio: true, bargeInTriggered: true };
        }
        return { samples: inputData, rms, isSpeech: false, sendAudio: false, bargeInTriggered: false };
      }
      return {
        samples: inputData,
        rms,
        isSpeech: rms > 0.015,
        sendAudio: true,
        bargeInTriggered: false,
      };
    }

    // 2. While Zoya is speaking or during 340ms speaker echo tail:
    // Block phone speaker audio & echo bleed unless user intentionally interrupts loudly
    const inEchoShield = isPlaying || now < this.echoTailUntilMs;
    if (inEchoShield) {
      const bargeInThreshold = Math.max(0.09, this.noiseFloorRms * 5.0);
      if (rms > bargeInThreshold && isVoiceBandZcr) {
        this.bargeInStreak++;
      } else {
        this.bargeInStreak = 0;
      }

      if (isPlaying && this.bargeInStreak >= 2) {
        this.bargeInStreak = 0;
        this.hangoverUntilMs = now + 260;
        this.gateGain = 1;
        this.echoTailUntilMs = 0;
        for (let i = 0; i < len; i++) {
          this.cleanScratch[i] = inputData[i] - mean;
        }
        return {
          samples: this.cleanScratch,
          rms,
          isSpeech: true,
          sendAudio: true,
          bargeInTriggered: true,
        };
      }

      return {
        samples: this.cleanScratch,
        rms,
        isSpeech: false,
        sendAudio: false,
        bargeInTriggered: false,
      };
    }

    this.bargeInStreak = 0;

    // 3. Adaptive noise floor tracking (only adapt upward slowly when not speaking)
    const speechThreshold = Math.max(0.012, this.noiseFloorRms * 2.55);
    const activeVoiceDetected = rms > speechThreshold && isVoiceBandZcr;

    if (!activeVoiceDetected) {
      // Adapt quickly downward in quiet rooms, slowly upward in steady ambient noise
      if (rms < this.noiseFloorRms) {
        this.noiseFloorRms = this.noiseFloorRms * 0.94 + rms * 0.06;
      } else {
        this.noiseFloorRms = Math.min(0.032, this.noiseFloorRms * 0.994 + rms * 0.006);
      }
    }

    if (activeVoiceDetected) {
      this.hangoverUntilMs = now + 240;
    }

    const gateOpen = activeVoiceDetected || now < this.hangoverUntilMs;
    const targetGain = gateOpen ? 1.0 : 0.0;
    // Fast attack so first syllable isn't clipped, smooth release for natural tails
    this.gateGain =
      targetGain > this.gateGain
        ? Math.min(1.0, this.gateGain + 0.65)
        : Math.max(0.0, this.gateGain * 0.55);

    if (this.gateGain <= 0.015) {
      // Pure digital silence instead of ambient room noise
      this.cleanScratch.fill(0);
    } else {
      for (let i = 0; i < len; i++) {
        this.cleanScratch[i] = (inputData[i] - mean) * this.gateGain;
      }
    }

    return {
      samples: this.cleanScratch,
      rms,
      isSpeech: activeVoiceDetected,
      sendAudio: true,
      bargeInTriggered: false,
    };
  }
}
