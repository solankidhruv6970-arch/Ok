export async function playPCM(base64Data: string, volume: number = 1.0): Promise<void> {
  try {
    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioContextClass) {
      console.warn("AudioContext not supported");
      return;
    }

    const binaryString = atob(base64Data);
    const len = binaryString.length;
    if (len === 0) return;

    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
      bytes[i] = binaryString.charCodeAt(i);
    }

    const isWav =
      len >= 44 &&
      bytes[0] === 0x52 && // R
      bytes[1] === 0x49 && // I
      bytes[2] === 0x46 && // F
      bytes[3] === 0x46 && // F
      bytes[8] === 0x57 && // W
      bytes[9] === 0x41 && // A
      bytes[10] === 0x56 && // V
      bytes[11] === 0x45; // E

    const audioCtx = new AudioContextClass({ sampleRate: 24000 });
    if (audioCtx.state === "suspended") {
      await audioCtx.resume().catch(() => {});
    }

    let audioBuffer: AudioBuffer;
    if (isWav) {
      try {
        const wavCopy = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
        audioBuffer = await audioCtx.decodeAudioData(wavCopy);
      } catch {
        // Fallback: skip standard 44-byte WAV header and decode 16-bit LE PCM
        const pcmBytes = bytes.subarray(44);
        const numSamples = Math.floor(pcmBytes.length / 2);
        audioBuffer = audioCtx.createBuffer(1, Math.max(1, numSamples), 24000);
        const channelData = audioBuffer.getChannelData(0);
        const dataView = new DataView(pcmBytes.buffer, pcmBytes.byteOffset, numSamples * 2);
        for (let i = 0; i < numSamples; i++) {
          channelData[i] = dataView.getInt16(i * 2, true) / 32768.0;
        }
      }
    } else {
      const numSamples = Math.floor(bytes.length / 2);
      if (numSamples === 0) {
        try {
          await audioCtx.close();
        } catch {}
        return;
      }
      audioBuffer = audioCtx.createBuffer(1, numSamples, 24000);
      const channelData = audioBuffer.getChannelData(0);
      const dataView = new DataView(bytes.buffer, bytes.byteOffset, numSamples * 2);
      for (let i = 0; i < numSamples; i++) {
        channelData[i] = dataView.getInt16(i * 2, true) / 32768.0;
      }
    }

    const source = audioCtx.createBufferSource();
    source.buffer = audioBuffer;

    const gainNode = audioCtx.createGain();
    gainNode.gain.value = volume;

    source.connect(gainNode);
    gainNode.connect(audioCtx.destination);

    source.start();

    return new Promise<void>((resolve) => {
      source.onended = () => {
        try {
          audioCtx.close();
        } catch {}
        resolve();
      };
    });
  } catch (error) {
    console.error("Error playing audio:", error);
  }
}
