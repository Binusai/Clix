import type { Scorecard, ShotType } from '../store/useAppStore';
import { scoreSelfieComposition } from './alignment';
import type { FaceBbox } from './facePipeline';
import type { SmoothedPose } from './poseLandmarker';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function computeEdgePenalty(poses: SmoothedPose[]): number {
  if (poses.length === 0) return 0.7;

  let minMargin = 1;
  for (let p = 0; p < poses.length; p++) {
    const lms = poses[p].landmarks;
    let minX = 1;
    let maxX = 0;
    let minY = 1;
    let maxY = 0;
    for (let i = 0; i < lms.length; i++) {
      const lm = lms[i];
      if (lm.x < minX) minX = lm.x;
      if (lm.x > maxX) maxX = lm.x;
      if (lm.y < minY) minY = lm.y;
      if (lm.y > maxY) maxY = lm.y;
    }
    const margin = Math.min(minX, 1 - maxX, minY, 1 - maxY);
    if (margin < minMargin) minMargin = margin;
  }

  if (minMargin >= 0.1) return 1.0;
  const clamped = Math.max(0, minMargin);
  return 0.5 + (clamped / 0.1) * 0.5;
}

export interface ScorecardInput {
  shot: ShotType;
  frameWidth: number;
  frameHeight: number;
  poses: SmoothedPose[];
  perPersonScores: number[];
  faceBboxes: FaceBbox[];
  eyesOpen: boolean[];
  maxSmile: number;
  faceLuminance: number;
}

export function computeScorecard({
  shot,
  frameWidth,
  frameHeight,
  poses,
  perPersonScores,
  faceBboxes,
  eyesOpen,
  maxSmile,
  faceLuminance,
}: ScorecardInput): Scorecard {
  const meanScore =
    perPersonScores.length > 0
      ? perPersonScores.reduce((a, b) => a + b, 0) / perPersonScores.length
      : 75;

  const framing =
    shot === 'selfie'
      ? Math.round(clamp(meanScore, 0, 100))
      : Math.round(clamp(meanScore * computeEdgePenalty(poses), 0, 100));

  // Face luminance ideal window is 40% - 65% of 255.
  const lumPct = (faceLuminance / 255) * 100;
  let lighting = 100;
  if (lumPct < 40) {
    lighting = Math.round(clamp(100 - (40 - lumPct) * 2, 0, 100));
  } else if (lumPct > 65) {
    lighting = Math.round(clamp(100 - (lumPct - 65) * 2, 0, 100));
  }

  const allEyesOpen =
    eyesOpen.length === 0 || eyesOpen.every((open) => open !== false);
  let expression = 75;
  if (!allEyesOpen) {
    expression = 34;
  } else if (maxSmile > 0.3) {
    expression = Math.round(clamp(90 + maxSmile * 10, 90, 99));
  }

  const matchThreshold = shot === 'selfie' ? 80 : 85;
  const allMatched =
    perPersonScores.length > 0 &&
    perPersonScores.every((s) => s >= matchThreshold);

  const composition =
    shot === 'selfie'
      ? scoreSelfieComposition(
          poses[0]?.landmarks ?? [],
          faceBboxes,
          frameWidth,
          frameHeight,
        )
      : Math.round(clamp((allMatched ? 40 : 15) + meanScore * 0.6, 0, 100));

  return { framing, lighting, expression, composition };
}
