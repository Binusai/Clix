import type { Landmark } from '@mediapipe/tasks-vision';
import type { FaceBbox, FaceTelemetry } from './facePipeline';
import type { ExpressionTarget, HandGesture, PoseTemplate, TemplatePoint } from './poseTemplates';

// 12 core body joints: shoulders, elbows, wrists, hips, knees, ankles.
export const CORE_JOINT_INDICES = [11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28] as const;

// 9 selfie upper-body joints: nose, ears, shoulders, elbows, wrists.
export const SELFIE_JOINT_INDICES = [0, 7, 8, 11, 12, 13, 14, 15, 16] as const;

const MAX_DISTANCE = 0.34;
const SELFIE_HEAD_MAX_DISTANCE = 0.42;

const obsNormX = new Float32Array(33);
const obsNormY = new Float32Array(33);
const obsValid = new Uint8Array(33);

const tplNormX = new Float32Array(33);
const tplNormY = new Float32Array(33);
const tplValid = new Uint8Array(33);

const scratchDistances = new Float32Array(CORE_JOINT_INDICES.length);
const scratchIndices = new Int32Array(CORE_JOINT_INDICES.length);

function normalizeLandmarks(
  points: ReadonlyArray<{ x: number; y: number } | undefined>,
  outX: Float32Array,
  outY: Float32Array,
  outValid: Uint8Array,
): boolean {
  outValid.fill(0);

  const lHip = points[23];
  const rHip = points[24];
  const lShoulder = points[11];
  const rShoulder = points[12];
  if (!lHip || !rHip || !lShoulder || !rShoulder) return false;

  const hipMidX = (lHip.x + rHip.x) * 0.5;
  const hipMidY = (lHip.y + rHip.y) * 0.5;
  const shoulderMidX = (lShoulder.x + rShoulder.x) * 0.5;
  const shoulderMidY = (lShoulder.y + rShoulder.y) * 0.5;

  const torsoScale = Math.hypot(shoulderMidX - hipMidX, shoulderMidY - hipMidY);
  if (torsoScale < 1e-4) return false;

  const invScale = 1 / torsoScale;
  for (let i = 0; i < CORE_JOINT_INDICES.length; i++) {
    const idx = CORE_JOINT_INDICES[i];
    const pt = points[idx];
    if (!pt) continue;
    outX[idx] = (pt.x - hipMidX) * invScale;
    outY[idx] = (pt.y - hipMidY) * invScale;
    outValid[idx] = 1;
  }

  return true;
}

function normalizeSelfieLandmarks(
  points: ReadonlyArray<{ x: number; y: number } | undefined>,
  outX: Float32Array,
  outY: Float32Array,
  outValid: Uint8Array,
): boolean {
  outValid.fill(0);

  const lShoulder = points[11];
  const rShoulder = points[12];
  if (!lShoulder || !rShoulder) return false;

  const midX = (lShoulder.x + rShoulder.x) * 0.5;
  const midY = (lShoulder.y + rShoulder.y) * 0.5;
  const shoulderSpan = Math.hypot(rShoulder.x - lShoulder.x, rShoulder.y - lShoulder.y);
  if (shoulderSpan < 1e-4) return false;

  const invScale = 1 / shoulderSpan;
  for (let i = 0; i < SELFIE_JOINT_INDICES.length; i++) {
    const idx = SELFIE_JOINT_INDICES[i];
    const pt = points[idx];
    if (!pt) continue;
    outX[idx] = (pt.x - midX) * invScale;
    outY[idx] = (pt.y - midY) * invScale;
    outValid[idx] = 1;
  }

  return true;
}

export function isExpressionSatisfied(
  face: FaceTelemetry | undefined,
  target: ExpressionTarget,
): boolean {
  if (!face) return true;
  switch (target) {
    case 'smile':
      return face.smile >= 0.16;
    case 'smirk':
      return face.smile >= 0.07;
    case 'laugh':
      return face.smile >= 0.22 || face.jawOpen >= 0.16;
    case 'pout':
      return face.pout >= 0.12;
    case 'wink':
      return face.wink;
    case 'soft_gaze':
      return true;
  }
}

// Bilateral hand gesture detection: EITHER left (15/13) OR right (16/14) hand near face/head counts!
export function isHandGestureSatisfied(
  observed: Landmark[] | undefined,
  face: FaceTelemetry | undefined,
  gesture: HandGesture,
): boolean {
  if (gesture === 'none') return true;
  if (!observed) return false;

  const headX = face?.centerX ?? observed[0]?.x ?? 0.5;
  const headY = face?.centerY ?? observed[0]?.y ?? 0.4;
  const lShoulderY = observed[11]?.y ?? 0.72;
  const rShoulderY = observed[12]?.y ?? 0.72;
  const shoulderY = Math.min(lShoulderY, rShoulderY);

  const checkHand = (wristIdx: number, elbowIdx: number): boolean => {
    const w = observed[wristIdx];
    const e = observed[elbowIdx];
    if (w && (w.visibility ?? 0) > 0.35) {
      const dHead = Math.hypot(w.x - headX, w.y - headY);
      if (gesture === 'wave' || gesture === 'peace') {
        return w.y < shoulderY + 0.12 && dHead < 0.55;
      }
      if (gesture === 'hair' || gesture === 'cover' || gesture === 'cheek' || gesture === 'chin') {
        return w.y < shoulderY + 0.15 && dHead < 0.45;
      }
      return w.y < shoulderY + 0.15;
    }
    // Fallback if wrist is slightly clipped or occluded behind hair/face: raised elbow suffices.
    if (e && (e.visibility ?? 0) > 0.45) {
      return e.y < shoulderY + 0.18;
    }
    return false;
  };

  if (gesture === 'heart') {
    return checkHand(15, 13) || checkHand(16, 14);
  }

  return checkHand(15, 13) || checkHand(16, 14);
}

export function scoreFacePoseAndExpression(
  face: FaceTelemetry | undefined,
  template: PoseTemplate,
  observedPose?: Landmark[],
): number {
  if (!face) return 0;

  // Casual framing: generous 0.25 leeway from target centerX.
  const dx = Math.abs(face.centerX - template.centerX);
  const posScore = Math.max(0, Math.min(100, (1 - Math.max(0, dx - 0.08) / 0.28) * 100));

  // Casual head tilt: 100 within +/-14 degrees so everyone's natural style works.
  const tiltDelta = Math.abs(
    Math.abs(face.tiltDeg) - Math.abs(template.targetTiltDeg),
  );
  const tiltScore = Math.max(
    0,
    Math.min(100, (1 - Math.max(0, tiltDelta - 14) / 22) * 100),
  );

  let exprScore = 95;
  switch (template.targetExpression) {
    case 'smile':
      exprScore = Math.min(100, 55 + (face.smile / 0.18) * 45);
      break;
    case 'smirk':
      exprScore = Math.min(100, 65 + (face.smile / 0.09) * 35);
      break;
    case 'laugh':
      exprScore = Math.min(
        100,
        55 + Math.max(face.smile / 0.24, face.jawOpen / 0.18) * 45,
      );
      break;
    case 'pout':
      exprScore = Math.min(100, 55 + (face.pout / 0.14) * 45);
      break;
    case 'wink':
      exprScore = face.wink ? 100 : 50;
      break;
    case 'soft_gaze':
      exprScore = 96;
      break;
  }

  if (template.requiresHand) {
    const handOk = isHandGestureSatisfied(observedPose, face, template.handGesture);
    const handScore = handOk ? 100 : 40;
    return Math.round(posScore * 0.25 + tiltScore * 0.15 + exprScore * 0.25 + handScore * 0.35);
  }

  return Math.round(posScore * 0.35 + tiltScore * 0.25 + exprScore * 0.40);
}

export function scorePerson(
  observed: Landmark[],
  template: Array<TemplatePoint | undefined>,
): number {
  if (
    !normalizeLandmarks(observed, obsNormX, obsNormY, obsValid) ||
    !normalizeLandmarks(template, tplNormX, tplNormY, tplValid)
  ) {
    return 0;
  }

  let totalScore = 0;
  let count = 0;

  for (let i = 0; i < CORE_JOINT_INDICES.length; i++) {
    const idx = CORE_JOINT_INDICES[i];
    if (!obsValid[idx] || !tplValid[idx]) continue;

    const d = Math.hypot(obsNormX[idx] - tplNormX[idx], obsNormY[idx] - tplNormY[idx]);
    const jointScore = Math.max(0, Math.min(100, (1 - d / MAX_DISTANCE) * 100));
    totalScore += jointScore;
    count += 1;
  }

  if (count === 0) return 0;
  return Math.round(totalScore / count);
}

export function scoreSelfiePerson(
  observed: Landmark[],
  template: Array<TemplatePoint | undefined>,
): number {
  if (
    !normalizeSelfieLandmarks(observed, obsNormX, obsNormY, obsValid) ||
    !normalizeSelfieLandmarks(template, tplNormX, tplNormY, tplValid)
  ) {
    return 0;
  }

  // Score head (0, 7, 8) + shoulders (11, 12) casually so off-screen arms never block.
  let weightedSum = 0;
  let totalWeight = 0;

  const headAndShoulders = [0, 7, 8, 11, 12] as const;
  for (let i = 0; i < headAndShoulders.length; i++) {
    const idx = headAndShoulders[i];
    if (!obsValid[idx] || !tplValid[idx]) continue;
    const w = idx <= 8 ? 3 : 1;
    const d = Math.hypot(obsNormX[idx] - tplNormX[idx], obsNormY[idx] - tplNormY[idx]);
    const jointScore = Math.max(
      0,
      Math.min(100, (1 - d / SELFIE_HEAD_MAX_DISTANCE) * 100),
    );
    weightedSum += jointScore * w;
    totalWeight += w;
  }

  if (totalWeight === 0) return 0;
  return Math.round(weightedSum / totalWeight);
}

export function scoreSelfieComposition(
  observed: Landmark[],
  faceBboxes: FaceBbox[],
  _frameWidth: number,
  _frameHeight: number,
): number {
  let cx = 0.5;
  let cy = 0.38;
  let faceH = 0.35;
  let notCropped = 100;

  if (faceBboxes.length > 0) {
    let sumX = 0;
    let sumY = 0;
    let maxH = 0;
    let minMargin = 1;
    for (let i = 0; i < faceBboxes.length; i++) {
      const b = faceBboxes[i];
      sumX += (b.minX + b.maxX) * 0.5;
      sumY += (b.minY + b.maxY) * 0.5;
      const h = b.maxY - b.minY;
      if (h > maxH) maxH = h;
      const m = Math.min(b.minX, 1 - b.maxX, b.minY, 1 - b.maxY);
      if (m < minMargin) minMargin = m;
    }
    cx = sumX / faceBboxes.length;
    cy = sumY / faceBboxes.length;
    faceH = maxH;
    if (minMargin <= 0) {
      notCropped = 0;
    } else if (minMargin < 0.05) {
      notCropped = (minMargin / 0.05) * 100;
    }
  } else if (observed[0]) {
    cx = observed[0].x;
    cy = observed[0].y;
    faceH = 0.25;
  }

  const faceX = Math.max(0, Math.min(100, (1 - Math.abs(cx - 0.5) / 0.42) * 100));

  let faceY = 100;
  if (cy < 0.38) {
    faceY = Math.max(0, Math.min(100, ((cy - 0.12) / 0.26) * 100));
  } else {
    faceY = Math.max(0, Math.min(100, ((0.78 - cy) / 0.40) * 100));
  }

  let faceSize = 100;
  if (faceH < 0.22) {
    faceSize = Math.max(0, Math.min(100, ((faceH - 0.08) / 0.14) * 100));
  } else if (faceH > 0.50) {
    faceSize = Math.max(0, Math.min(100, ((0.72 - faceH) / 0.22) * 100));
  }

  return Math.round(faceX * 0.25 + faceY * 0.25 + faceSize * 0.30 + notCropped * 0.20);
}

export function jointDistances(
  observed: Landmark[],
  template: Array<TemplatePoint | undefined>,
): Array<{ index: number; d: number }> {
  if (
    !normalizeLandmarks(observed, obsNormX, obsNormY, obsValid) ||
    !normalizeLandmarks(template, tplNormX, tplNormY, tplValid)
  ) {
    return [];
  }

  const results: Array<{ index: number; d: number }> = [];
  for (let i = 0; i < CORE_JOINT_INDICES.length; i++) {
    const idx = CORE_JOINT_INDICES[i];
    if (!obsValid[idx] || !tplValid[idx]) continue;

    const d = Math.hypot(obsNormX[idx] - tplNormX[idx], obsNormY[idx] - tplNormY[idx]);
    results.push({ index: idx, d });
  }
  return results;
}

export function fillWorstJoints(
  observed: Landmark[],
  template: Array<TemplatePoint | undefined>,
  out: number[],
): void {
  out.length = 0;
  if (
    !normalizeLandmarks(observed, obsNormX, obsNormY, obsValid) ||
    !normalizeLandmarks(template, tplNormX, tplNormY, tplValid)
  ) {
    return;
  }

  let n = 0;
  for (let i = 0; i < CORE_JOINT_INDICES.length; i++) {
    const idx = CORE_JOINT_INDICES[i];
    if (!obsValid[idx] || !tplValid[idx]) continue;

    scratchIndices[n] = idx;
    scratchDistances[n] = Math.hypot(obsNormX[idx] - tplNormX[idx], obsNormY[idx] - tplNormY[idx]);
    n += 1;
  }

  sortTopThree(n, out);
}

export function fillSelfieWorstJoints(
  observed: Landmark[],
  template: Array<TemplatePoint | undefined>,
  out: number[],
): void {
  out.length = 0;
  if (
    !normalizeSelfieLandmarks(observed, obsNormX, obsNormY, obsValid) ||
    !normalizeSelfieLandmarks(template, tplNormX, tplNormY, tplValid)
  ) {
    return;
  }

  let n = 0;
  const headAndShoulders = [0, 7, 8, 11, 12] as const;
  for (let i = 0; i < headAndShoulders.length; i++) {
    const idx = headAndShoulders[i];
    if (!obsValid[idx] || !tplValid[idx]) continue;

    scratchIndices[n] = idx;
    scratchDistances[n] = Math.hypot(obsNormX[idx] - tplNormX[idx], obsNormY[idx] - tplNormY[idx]);
    n += 1;
  }

  sortTopThree(n, out);
}

function sortTopThree(n: number, out: number[]): void {
  const limit = Math.min(3, n);
  for (let k = 0; k < limit; k++) {
    let bestPos = k;
    for (let j = k + 1; j < n; j++) {
      if (scratchDistances[j] > scratchDistances[bestPos]) {
        bestPos = j;
      }
    }
    if (bestPos !== k) {
      const tmpD = scratchDistances[k];
      scratchDistances[k] = scratchDistances[bestPos];
      scratchDistances[bestPos] = tmpD;
      const tmpI = scratchIndices[k];
      scratchIndices[k] = scratchIndices[bestPos];
      scratchIndices[bestPos] = tmpI;
    }
    out.push(scratchIndices[k]);
  }
}
