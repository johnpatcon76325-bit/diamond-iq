import { FilesetResolver, PoseLandmarker } from '@mediapipe/tasks-vision';
import type { Landmark3D, PoseFrame } from '../types/domain';
import { smoothPoseFrames } from './scoring';

let cachedLandmarker: PoseLandmarker | null = null;
// Monotonically increasing timestamp across ALL MediaPipe VIDEO calls in the browser session
let globalLastTimestampMs = 0;

async function getPoseLandmarker(): Promise<PoseLandmarker> {
  if (cachedLandmarker) return cachedLandmarker;
  const vision = await FilesetResolver.forVisionTasks(
    'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.22-rc.20250304/wasm'
  );
  cachedLandmarker = await PoseLandmarker.createFromOptions(vision, {
    baseOptions: {
      modelAssetPath:
        'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task',
      delegate: 'GPU',
    },
    runningMode: 'VIDEO',
    numPoses: 1,
    minPoseDetectionConfidence: 0.4,
    minPosePresenceConfidence: 0.4,
    minTrackingConfidence: 0.4,
  });
  return cachedLandmarker;
}

function seekVideo(videoEl: HTMLVideoElement, timeSec: number): Promise<void> {
  if (Math.abs(videoEl.currentTime - timeSec) < 0.002 && videoEl.readyState >= 2) {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      videoEl.removeEventListener('seeked', finish);
      videoEl.removeEventListener('error', finish);
      resolve();
    };
    const timer = setTimeout(finish, 2500);
    videoEl.addEventListener('seeked', finish, { once: true });
    videoEl.addEventListener('error', finish, { once: true });
    videoEl.currentTime = timeSec;
  });
}

/**
 * Extracts 33 2D + 3D landmarks from a real video element across [trimStartSec, trimEndSec]
 * (strictly clamped to <= 10 seconds to keep mobile extraction smooth).
 */
export async function extractPoseFromVideo(
  videoEl: HTMLVideoElement,
  trimStartSec: number,
  trimEndSec: number,
  onProgress?: (pct: number) => void
): Promise<PoseFrame[]> {
  const landmarker = await getPoseLandmarker();
  const safeStart = Math.max(0, Number.isFinite(trimStartSec) ? trimStartSec : 0);
  const rawDur = Number.isFinite(videoEl.duration) && videoEl.duration > 0 ? videoEl.duration : trimEndSec;
  const safeEnd = Math.min(rawDur, safeStart + 10, Math.max(safeStart + 0.2, trimEndSec));
  const windowSec = Math.max(0.2, safeEnd - safeStart);
  const fps = windowSec > 5 ? 15 : 24;
  const totalSteps = Math.max(8, Math.min(180, Math.round(windowSec * fps)));

  const wasPaused = videoEl.paused;
  const prevTime = videoEl.currentTime;
  videoEl.pause();

  const frames: PoseFrame[] = [];

  for (let i = 0; i < totalSteps; i++) {
    const t = safeStart + (i / Math.max(1, totalSteps - 1)) * windowSec;
    await seekVideo(videoEl, t);
    // Guarantee strictly monotonic timestamp across multiple videos in one session
    globalLastTimestampMs = Math.max(globalLastTimestampMs + 33, Math.round(performance.now()));

    const result = landmarker.detectForVideo(videoEl, globalLastTimestampMs);
    const lms2D: Landmark3D[] = (result.landmarks?.[0] ?? []).map((p) => ({
      x: p.x,
      y: p.y,
      z: p.z,
      visibility: p.visibility ?? 0.85,
    }));
    const lms3D: Landmark3D[] = (result.worldLandmarks?.[0] ?? lms2D).map((p) => ({
      x: p.x,
      y: p.y,
      z: p.z,
      visibility: p.visibility ?? 0.85,
    }));

    if (lms2D.length === 33) {
      frames.push({
        timeSec: Number(t.toFixed(3)),
        landmarks2D: lms2D,
        landmarks3D: lms3D,
      });
    }
    onProgress?.(Math.round(((i + 1) / totalSteps) * 100));
  }

  videoEl.currentTime = prevTime;
  if (!wasPaused) {
    videoEl.play().catch(() => undefined);
  }

  return smoothPoseFrames(frames);
}
