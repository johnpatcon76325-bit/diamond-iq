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
  // Use pose_landmarker_full (far higher joint precision & stability than lite on real athletic video)
  cachedLandmarker = await PoseLandmarker.createFromOptions(vision, {
    baseOptions: {
      modelAssetPath:
        'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task',
      delegate: 'GPU',
    },
    runningMode: 'VIDEO',
    numPoses: 1,
    minPoseDetectionConfidence: 0.5,
    minPosePresenceConfidence: 0.5,
    minTrackingConfidence: 0.5,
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

function averageCoreVisibility(lms: Landmark3D[]): number {
  const key = [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28];
  let sum = 0;
  for (const idx of key) sum += lms[idx]?.visibility ?? 0;
  return sum / key.length;
}

/**
 * Removes wild single-frame outlier jumps (e.g., MediaPipe snapping briefly to a background fan)
 * by clamping sudden > 22% frame-width pelvis teleports back toward the tracked athlete.
 */
function suppressOutlierJumps(frames: PoseFrame[]): PoseFrame[] {
  if (frames.length <= 2) return frames;
  const out: PoseFrame[] = [frames[0]];
  for (let i = 1; i < frames.length; i++) {
    const prev = out[out.length - 1];
    const curr = frames[i];
    const prevPelvisX = ((prev.landmarks2D[23]?.x ?? 0.5) + (prev.landmarks2D[24]?.x ?? 0.5)) / 2;
    const currPelvisX = ((curr.landmarks2D[23]?.x ?? 0.5) + (curr.landmarks2D[24]?.x ?? 0.5)) / 2;
    const prevPelvisY = ((prev.landmarks2D[23]?.y ?? 0.5) + (prev.landmarks2D[24]?.y ?? 0.5)) / 2;
    const currPelvisY = ((curr.landmarks2D[23]?.y ?? 0.5) + (curr.landmarks2D[24]?.y ?? 0.5)) / 2;
    const jump = Math.hypot(currPelvisX - prevPelvisX, currPelvisY - prevPelvisY);

    if (jump > 0.22 && averageCoreVisibility(curr.landmarks2D) < 0.72) {
      // Hold previous athlete pose with updated timestamp rather than snapping to crowd
      out.push({
        timeSec: curr.timeSec,
        landmarks2D: prev.landmarks2D,
        landmarks3D: prev.landmarks3D,
      });
    } else {
      out.push(curr);
    }
  }
  return out;
}

/**
 * Extracts 33 2D + 3D landmarks from a real video element across [trimStartSec, trimEndSec]
 * using MediaPipe PoseLandmarker Full (clamped <= 10s, outlier-filtered & One-Euro smoothed).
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
  const fps = windowSec > 5 ? 16 : 24;
  const totalSteps = Math.max(10, Math.min(180, Math.round(windowSec * fps)));

  const wasPaused = videoEl.paused;
  const prevTime = videoEl.currentTime;
  videoEl.pause();

  const frames: PoseFrame[] = [];

  for (let i = 0; i < totalSteps; i++) {
    const t = safeStart + (i / Math.max(1, totalSteps - 1)) * windowSec;
    await seekVideo(videoEl, t);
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

  return smoothPoseFrames(suppressOutlierJumps(frames), 0.55);
}
