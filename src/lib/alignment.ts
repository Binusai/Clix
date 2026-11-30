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
      return face.pout >= 0.10;
    case 'wink':
      return face.wink;
    case 'surprise':
      return face.jawOpen >= 0.15;
    case 'soft_gaze':
      return true;
  }
}

// Bilateral hand/finger detection (wrists 15/16, pinky 17/18, index 19/20, thumb 21/22, elbows 13/14).
export function isHandGestureSatisfied(
  observed: Landmark[] | undefined,
  face: FaceTelemetry | undefined,
  gesture: HandGesture,
): boolean {
  if (gesture === 'none') return true;
  if (!observed) return false;

  const headX = face?.centerX ?? observed[0]?.x ?? 0.5;
  const headY = face?.centerY ?? observed[0]?.y ?? 0.4;
  const lShoulderY = observed[11]?.y ?? 0.78;
  const rShoulderY = observed[12]?.y ?? 0.78;
  const shoulderY = Math.min(lShoulderY, rShoulderY);

  const leftHandIndices = [15, 17, 19, 21] as const;
  const rightHandIndices = [16, 18, 20, 22] as const;

  const checkSide = (indices: readonly number[], elbowIdx: number): boolean => {
    for (let i = 0; i < indices.length; i++) {
      const pt = observed[indices[i]];
      if (!pt || (pt.visibility ?? 0) < 0.12) continue;

      const dHead = Math.hypot(pt.x - headX, pt.y - headY);
      if (gesture === 'collar') {
        if ((pt.y < shoulderY + 0.28 || pt.y < 0.78) && dHead < 0.68) return true;
      } else if (gesture === 'wave' || gesture === 'highfive' || gesture === 'peace') {
        if ((pt.y < shoulderY + 0.22 || pt.y < 0.72) && dHead < 0.72) return true;
      } else {
        // hair, cover, cheek, chin, glasses, shade, shush, heart
        if ((pt.y < shoulderY + 0.24 || pt.y < 0.72) && dHead < 0.60) return true;
      }
    }

    const elbow = observed[elbowIdx];
    if (elbow && (elbow.visibility ?? 0) > 0.30 && (elbow.y < shoulderY + 0.22 || elbow.y < 0.78)) {
      return true;
    }
    return false;
  };

  if (gesture === 'heart') {
    return checkSide(leftHandIndices, 13) || checkSide(rightHandIndices, 14);
  }

  return checkSide(leftHandIndices, 13) || checkSide(rightHandIndices, 14);
}

// Selfie scoring: pure pose + expression matching (NO XY alignment penalty!).
export function scoreFacePoseAndExpression(
  face: FaceTelemetry | undefined,
  template: PoseTemplate,
  observedPose?: Landmark[],
): number {
  if (!face) return 0;

  // Generous casual head tilt tolerance (+/-16 degrees).
  const tiltDelta = Math.abs(
    Math.abs(face.tiltDeg) - Math.abs(template.targetTiltDeg),
  );
  const tiltScore = Math.max(
    0,
    Math.min(100, (1 - Math.max(0, tiltDelta - 16) / 24) * 100),
  );

  // Loose head yaw check for side-glance poses.
  let yawScore = 100;
  if (template.targetYawDir !== 'center') {
    yawScore = Math.abs(face.yaw) >= 0.08 ? 100 : 75;
  }

  let exprScore = 96;
  switch (template.targetExpression) {
    case 'smile':
      exprScore = Math.min(100, 50 + (face.smile / 0.18) * 50);
      break;
    case 'smirk':
      exprScore = Math.min(100, 62 + (face.smile / 0.08) * 38);
      break;
    case 'laugh':
      exprScore = Math.min(
        100,
        50 + Math.max(face.smile / 0.24, face.jawOpen / 0.18) * 50,
      );
      break;
    case 'pout':
      exprScore = Math.min(100, 55 + (face.pout / 0.12) * 45);
      break;
    case 'wink':
      exprScore = face.wink ? 100 : 45;
      break;
    case 'surprise':
      exprScore = Math.min(100, 50 + (face.jawOpen / 0.16) * 50);
      break;
    case 'soft_gaze':
      exprScore = 98;
      break;
  }

  if (template.requiresHand) {
    const handOk = isHandGestureSatisfied(observedPose, face, template.handGesture);
    const handScore = handOk ? 100 : 35;
    return Math.round(tiltScore * 0.15 + yawScore * 0.10 + exprScore * 0.30 + handScore * 0.45);
  }

  return Math.round(tiltScore * 0.25 + yawScore * 0.15 + exprScore * 0.60);
}

// Natural Back-Camera matching: checks group count, stance/gesture, and face expression when close.
export function scoreFullPoseMatch(
  observed: Landmark[] | undefined,
  face: FaceTelemetry | undefined,
  template: PoseTemplate,
  trackedCount: number,
): number {
  const required = template.people >= 6 ? 5 : template.people;
  if (trackedCount === 0) return 0;

  if (trackedCount < required) {
    return Math.min(62, Math.round((trackedCount / required) * 65));
  }

  let stanceScore = 88;
  if (template.requiresHand && observed) {
    stanceScore = isHandGestureSatisfied(observed, face, template.handGesture) ? 98 : 48;
  } else if (observed && observed[11] && observed[12]) {
    stanceScore = 92;
  }

  // Only enforce facial expression in full-body if a face is clearly resolved; far shots pass expression cleanly.
  let exprScore = 92;
  if (face) {
    exprScore = isExpressionSatisfied(face, template.targetExpression) ? 98 : 74;
  }

  return Math.round(stanceScore * 0.60 + exprScore * 0.40);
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
