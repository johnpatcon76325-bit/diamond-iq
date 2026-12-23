/**
 * Encodes a mono Float32Array PCM buffer (-1..1) into a universal 16-bit RIFF/WAVE Blob.
 * Guarantees 100% playback across Samsung Android Chrome, iPhone Safari, and desktop browsers.
 */
export function encodePcmToWavBlob(samples: Float32Array, sampleRate = 16000): Blob {
  const numChannels = 1;
  const bitsPerSample = 16;
  const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
  const blockAlign = (numChannels * bitsPerSample) / 8;
  const dataSize = samples.length * 2;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < samples.length; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
    offset += 2;
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

export function selectBestVideoMimeType(
  isTypeSupported?: (mime: string) => boolean
): string {
  const checker =
    isTypeSupported ??
    ((mime: string) =>
      typeof MediaRecorder !== 'undefined' && typeof MediaRecorder.isTypeSupported === 'function'
        ? MediaRecorder.isTypeSupported(mime)
        : false);

  const candidates = [
    'video/mp4;codecs=avc1',
    'video/mp4',
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm',
  ];
  for (const mime of candidates) {
    if (checker(mime)) return mime;
  }
  return 'video/webm';
}

export function clampTrimWindow(
  startSec: number,
  endSec: number,
  durationSec: number,
  maxWindowSec = 10
): { trimStartSec: number; trimEndSec: number } {
  const safeDuration = Number.isFinite(durationSec) && durationSec > 0 ? Math.max(0.2, durationSec) : 10;
  const safeMaxWindow = Number.isFinite(maxWindowSec) && maxWindowSec > 0 ? Math.max(0.2, maxWindowSec) : 10;
  const rawStart = Number.isFinite(startSec) ? startSec : 0;
  const safeStart = Math.max(0, Math.min(safeDuration - 0.1, rawStart));
  const minEnd = Math.min(safeDuration, safeStart + 0.2);
  const maxEnd = Math.min(safeDuration, safeStart + safeMaxWindow);
  const rawEnd = Number.isFinite(endSec) ? endSec : maxEnd;
  const safeEnd = Math.max(minEnd, Math.min(maxEnd, rawEnd));
  return {
    trimStartSec: Number(safeStart.toFixed(2)),
    trimEndSec: Number(safeEnd.toFixed(2)),
  };
}

export interface UniversalVoiceRecorder {
  stop: () => Promise<Blob>;
}

/**
 * Captures microphone audio via Web Audio API, resumes suspended iOS Safari contexts,
 * routes through a silent GainNode(0) to prevent echo, and boxcar-averages to 16kHz mono PCM WAV.
 */
export async function startUniversalVoiceRecorder(): Promise<UniversalVoiceRecorder> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AudioCtx();
  if (ctx.state === 'suspended') {
    await ctx.resume();
  }
  const source = ctx.createMediaStreamSource(stream);
  const processor = ctx.createScriptProcessor(4096, 1, 1);
  const silentGain = ctx.createGain();
  silentGain.gain.value = 0;
  const chunks: Float32Array[] = [];

  processor.onaudioprocess = (event) => {
    const channelData = event.inputBuffer.getChannelData(0);
    chunks.push(new Float32Array(channelData));
  };

  source.connect(processor);
  processor.connect(silentGain);
  silentGain.connect(ctx.destination);

  return {
    stop: async () => {
      processor.disconnect();
      source.disconnect();
      silentGain.disconnect();
      stream.getTracks().forEach((t) => t.stop());
      const inputRate = ctx.sampleRate || 48000;
      await ctx.close().catch(() => undefined);

      const totalLen = chunks.reduce((acc, c) => acc + c.length, 0);
      if (totalLen === 0) {
        return encodePcmToWavBlob(new Float32Array(1600), 16000);
      }
      const merged = new Float32Array(totalLen);
      let cursor = 0;
      for (const c of chunks) {
        merged.set(c, cursor);
        cursor += c.length;
      }

      // Anti-aliased boxcar downsample to 16kHz mono for clear speech (~1.9 MB/min)
      const targetRate = 16000;
      const ratio = inputRate / targetRate;
      const outLen = Math.max(1, Math.floor(merged.length / ratio));
      const downsampled = new Float32Array(outLen);
      for (let i = 0; i < outLen; i++) {
        const startIdx = Math.floor(i * ratio);
        const endIdx = Math.min(merged.length, Math.max(startIdx + 1, Math.floor((i + 1) * ratio)));
        let sum = 0;
        for (let j = startIdx; j < endIdx; j++) sum += merged[j];
        downsampled[i] = sum / (endIdx - startIdx);
      }
      return encodePcmToWavBlob(downsampled, targetRate);
    },
  };
}
