import type { Landmark } from '@mediapipe/tasks-vision';
import type { ShotType } from '../store/useAppStore';
import type { FaceBbox } from './facePipeline';

const LOWER_BODY_INDICES = [25, 26, 27, 28] as const;

export function detectShot(
  poseLandmarks: Landmark[][],
  faceBboxes: FaceBbox[],
  _frameWidth: number,
  frameHeight: number,
): ShotType | null {
  if (poseLandmarks.length === 0 || frameHeight <= 0) return null;

  let maxLowerVisible = 0;
  for (let p = 0; p < poseLandmarks.length; p++) {
    const lms = poseLandmarks[p];
    let visible = 0;
    for (let i = 0; i < LOWER_BODY_INDICES.length; i++) {
      const lm = lms[LOWER_BODY_INDICES[i]];
      if (lm && (lm.visibility ?? 0) > 0.5) {
        visible += 1;
      }
    }
    if (visible > maxLowerVisible) {
      maxLowerVisible = visible;
    }
  }

  let maxFaceRatio = 0;
  for (let i = 0; i < faceBboxes.length; i++) {
    const box = faceBboxes[i];
    const ratio = box.maxY - box.minY;
    if (ratio > maxFaceRatio) {
      maxFaceRatio = ratio;
    }
  }

  if (maxLowerVisible < 2 && maxFaceRatio > 0.15) {
    return 'selfie';
  }
  if (maxLowerVisible >= 3 && maxFaceRatio < 0.2) {
    return 'full';
  }
  return null;
}
