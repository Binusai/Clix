import type { Landmark } from '@mediapipe/tasks-vision';
import type { FaceBbox } from './facePipeline';

export type FramingKind = 'face' | 'half' | 'sitting' | 'full';

export function analyzeFraming(
  poses: ReadonlyArray<Landmark[]>,
  faceBboxes: ReadonlyArray<FaceBbox>,
): FramingKind {
  if (poses.length === 0) {
    return faceBboxes.length > 0 ? 'face' : 'half';
  }

  const lms = poses[0];
  const lShoulder = lms[11];
  const rShoulder = lms[12];
  const lElbow = lms[13];
  const rElbow = lms[14];
  const lHip = lms[23];
  const rHip = lms[24];
  const lKnee = lms[25];
  const rKnee = lms[26];
  const lAnkle = lms[27];
  const rAnkle = lms[28];

  const hasAnkles =
    ((lAnkle?.visibility ?? 0) > 0.5 && lAnkle.y < 0.98) ||
    ((rAnkle?.visibility ?? 0) > 0.5 && rAnkle.y < 0.98);
  const hasKnees =
    ((lKnee?.visibility ?? 0) > 0.5 && lKnee.y < 0.97) ||
    ((rKnee?.visibility ?? 0) > 0.5 && rKnee.y < 0.97);
  const hasHips =
    ((lHip?.visibility ?? 0) > 0.5 && lHip.y < 0.95) ||
    ((rHip?.visibility ?? 0) > 0.5 && rHip.y < 0.95);

  if (hasAnkles && hasKnees) {
    // Sitting if knees are close vertically to hips (bent legs).
    if (lHip && lKnee && Math.abs(lKnee.y - lHip.y) < 0.14) {
      return 'sitting';
    }
    if (rHip && rKnee && Math.abs(rKnee.y - rHip.y) < 0.14) {
      return 'sitting';
    }
    return 'full';
  }

  if (hasHips && hasKnees) {
    return 'sitting';
  }

  const hasUpperArms =
    (((lElbow?.visibility ?? 0) > 0.55 && lElbow.y < 0.93) ||
      ((rElbow?.visibility ?? 0) > 0.55 && rElbow.y < 0.93)) &&
    (lShoulder?.y ?? 1) < 0.85 &&
    (rShoulder?.y ?? 1) < 0.85;

  let maxFaceHeight = 0;
  for (let i = 0; i < faceBboxes.length; i++) {
    const h = faceBboxes[i].maxY - faceBboxes[i].minY;
    if (h > maxFaceHeight) maxFaceHeight = h;
  }

  if (!hasUpperArms || maxFaceHeight > 0.34) {
    return 'face';
  }

  return 'half';
}
