import { describe, expect, it } from 'vitest';
import { clampTrimWindow, encodePcmToWavBlob, selectBestVideoMimeType } from '../audioEncoder';

describe('Cross-Device Audio/Video Encoding & Trim Clamping', () => {
  it('encodes valid universal RIFF/WAVE 16kHz mono PCM blob playable on Safari & Chrome', async () => {
    const sampleCount = 1600;
    const samples = new Float32Array(sampleCount);
    for (let i = 0; i < sampleCount; i++) {
      samples[i] = Math.sin((2 * Math.PI * 440 * i) / 16000) * 0.5;
    }

    const blob = encodePcmToWavBlob(samples, 16000);
    expect(blob.type).toBe('audio/wav');
    expect(blob.size).toBe(44 + sampleCount * 2);

    const buf = await new Promise<ArrayBuffer>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as ArrayBuffer);
      reader.onerror = () => reject(reader.error);
      reader.readAsArrayBuffer(blob);
    });
    const view = new Uint8Array(buf);
    const ascii = (start: number, len: number) =>
      String.fromCharCode(...view.slice(start, start + len));

    expect(ascii(0, 4)).toBe('RIFF');
    expect(ascii(8, 4)).toBe('WAVE');
    expect(ascii(12, 4)).toBe('fmt ');
    expect(ascii(36, 4)).toBe('data');
  });

  it('prefers H.264 MP4 over WebM for cross-device Samsung Chrome to iPhone Safari playback', () => {
    const bothSupported = (mime: string) =>
      mime === 'video/mp4;codecs=avc1' || mime === 'video/webm;codecs=vp9';
    expect(selectBestVideoMimeType(bothSupported)).toBe('video/mp4;codecs=avc1');

    const webmOnly = (mime: string) => mime === 'video/webm;codecs=vp8';
    expect(selectBestVideoMimeType(webmOnly)).toBe('video/webm;codecs=vp8');
  });

  it('clamps multi-rep clip analysis trim window to 10 seconds maximum', () => {
    const clamped = clampTrimWindow(5, 45, 60, 10);
    expect(clamped.trimStartSec).toBe(5);
    expect(clamped.trimEndSec).toBe(15);

    const inverted = clampTrimWindow(12, 8, 20, 10);
    expect(inverted.trimStartSec).toBe(12);
    expect(inverted.trimEndSec).toBeGreaterThan(12);
    expect(inverted.trimEndSec - inverted.trimStartSec).toBeLessThanOrEqual(10);

    const nonFinite = clampTrimWindow(Number.NaN, Number.POSITIVE_INFINITY, 30, 10);
    expect(Number.isFinite(nonFinite.trimStartSec)).toBe(true);
    expect(Number.isFinite(nonFinite.trimEndSec)).toBe(true);
    expect(nonFinite.trimStartSec).toBe(0);
    expect(nonFinite.trimEndSec).toBe(10);
  });
});
