/**
 * Lightweight in-memory store for MediaPipe body-segmentation silhouette masks
 * extracted alongside 33-point pose frames during Deep Analysis.
 * Kept strictly in RAM (never serialized into Firestore documents) and capped
 * to the 6 most recently analyzed clips.
 */
export interface SilhouetteMaskFrame {
  timeSec: number;
  width: number;
  height: number;
  alpha: Uint8Array; // width * height, 0 = background, 255 = athlete body
}

const MAX_CACHED_CLIPS = 6;
const maskCache = new Map<string, SilhouetteMaskFrame[]>();

export function saveSilhouetteMasks(clipId: string, masks: SilhouetteMaskFrame[]): void {
  if (!clipId || masks.length === 0) return;
  if (maskCache.has(clipId)) {
    maskCache.delete(clipId);
  }
  maskCache.set(clipId, masks);
  while (maskCache.size > MAX_CACHED_CLIPS) {
    const oldestKey = maskCache.keys().next().value;
    if (oldestKey) maskCache.delete(oldestKey);
    else break;
  }
}

export function getSilhouetteMasks(clipId: string): SilhouetteMaskFrame[] | undefined {
  return maskCache.get(clipId);
}

export function findNearestSilhouetteMask(
  clipId: string | undefined,
  timeSec: number
): SilhouetteMaskFrame | null {
  if (!clipId) return null;
  const list = maskCache.get(clipId);
  if (!list || list.length === 0) return null;
  let best = list[0];
  let bestDiff = Math.abs(best.timeSec - timeSec);
  for (let i = 1; i < list.length; i++) {
    const diff = Math.abs(list[i].timeSec - timeSec);
    if (diff < bestDiff) {
      bestDiff = diff;
      best = list[i];
    }
  }
  return best;
}

export function clearSilhouetteMasks(): void {
  maskCache.clear();
}
