import type { Landmark } from '@mediapipe/tasks-vision';
import type { FaceBbox, FaceTelemetry } from './facePipeline';
import type { ExpressionTarget, PoseTemplate, TemplatePoint } from './poseTemplates';

// 12 core body joints: shoulders, elbows, wrists, hips, knees, ankles.
export const CORE_JOINT_INDICES = [11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28] as const;

// 9 selfie upper-body joints: nose, ears, shoulders, elbows, wrists.
export const SELFIE_JOINT_INDICES = [0, 7, 8, 11, 12, 13, 14, 15, 16] as const;

const MAX_DISTANCE = 0.25;
const SELFIE_HEAD_MAX_DISTANCE = 0.30;

// Reusable scratch buffers to avoid per-frame allocations in the hot path.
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

function selfieJointWeight(idx: number): number {
  if (idx === 0 || idx === 7 || idx === 8) return 3;
  if (idx === 13 || idx === 14 || idx === 15 || idx === 16) return 2;
  return 1;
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

function isTemplateHandRaised(
  template: Array<TemplatePoint | undefined>,
  wristIdx: number,
  shoulderIdx: number,
): boolean {
  const wrist = template[wristIdx];
  const shoulder = template[shoulderIdx];
  if (!wrist || !shoulder) return false;
  return wrist.y < shoulder.y + 0.08;
}

function isArmJointScorable(
  idx: number,
  observed: Landmark[],
  template: Array<TemplatePoint | undefined>,
): boolean {
  if (idx !== 13 && idx !== 14 && idx !== 15 && idx !== 16) return true;
  const isLeft = idx === 13 || idx === 15;
  const wristIdx = isLeft ? 15 : 16;
  const shoulderIdx = isLeft ? 11 : 12;
  if (isTemplateHandRaised(template, wristIdx, shoulderIdx)) {
    return true;
  }
  const obs = observed[idx];
  if (!obs) return false;
  return (
    (obs.visibility ?? 0) > 0.55 &&
    obs.x > 0.03 &&
    obs.x < 0.97 &&
    obs.y > 0.03 &&
    obs.y < 0.96
  );
}

export function isExpressionSatisfied(
  face: FaceTelemetry | undefined,
  target: ExpressionTarget,
): boolean {
  if (!face) return true;
  switch (target) {
    case 'smile':
      return face.smile >= 0.25;
    case 'smirk':
      return face.smile >= 0.12;
    case 'laugh':
      return face.smile >= 0.30 || face.jawOpen >= 0.22;
    case 'pout':
      return face.pout >= 0.18;
    case 'wink':
      return face.wink;
    case 'soft_gaze':
      return face.smile < 0.40 && face.jawOpen < 0.25;
  }
}

export function scoreFacePoseAndExpression(
  face: FaceTelemetry | undefined,
  template: PoseTemplate,
): number {
  if (!face) return 0;

  const dx = Math.abs(face.centerX - template.centerX);
  const posScore = Math.max(0, Math.min(100, (1 - dx / 0.28) * 100));

  const tiltDelta = Math.abs(face.tiltDeg - template.targetTiltDeg);
  const tiltScore = Math.max(0, Math.min(100, (1 - Math.max(0, tiltDelta - 4) / 22) * 100));

  let exprScore = 60;
  switch (template.targetExpression) {
    case 'smile':
      exprScore = Math.min(100, (face.smile / 0.28) * 100);
      break;
    case 'smirk':
      exprScore = Math.min(100, (face.smile / 0.14) * 100);
      break;
    case 'laugh':
      exprScore = Math.min(
        100,
        Math.max(face.smile / 0.32, face.jawOpen / 0.24) * 100,
      );
      break;
    case 'pout':
      exprScore = Math.min(100, (face.pout / 0.20) * 100);
      break;
    case 'wink':
      exprScore = face.wink ? 100 : 45;
      break;
    case 'soft_gaze':
      exprScore = face.smile < 0.38 ? 96 : 68;
      break;
  }

  return Math.round(posScore * 0.30 + tiltScore * 0.35 + exprScore * 0.35);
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

  for (let i = 0; i < SELFIE_JOINT_INDICES.length; i++) {
    const idx = SELFIE_JOINT_INDICES[i];
    if (!obsValid[idx] || !tplValid[idx]) continue;
    if (!isArmJointScorable(idx, observed, template)) continue;

    const w = selfieJointWeight(idx);
    const maxD = w === 3 ? SELFIE_HEAD_MAX_DISTANCE : MAX_DISTANCE;
    const d = Math.hypot(obsNormX[idx] - tplNormX[idx], obsNormY[idx] - tplNormY[idx]);
    const jointScore = Math.max(0, Math.min(100, (1 - d / maxD) * 100));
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

  const faceX = Math.max(0, Math.min(100, (1 - Math.abs(cx - 0.5) / 0.35) * 100));

  let faceY = 100;
  if (cy < 0.38) {
    faceY = Math.max(0, Math.min(100, ((cy - 0.15) / 0.23) * 100));
  } else {
    faceY = Math.max(0, Math.min(100, ((0.75 - cy) / 0.37) * 100));
  }

  let faceSize = 100;
  if (faceH < 0.25) {
    faceSize = Math.max(0, Math.min(100, ((faceH - 0.10) / 0.15) * 100));
  } else if (faceH > 0.45) {
    faceSize = Math.max(0, Math.min(100, ((0.65 - faceH) / 0.20) * 100));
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
  for (let i = 0; i < SELFIE_JOINT_INDICES.length; i++) {
    const idx = SELFIE_JOINT_INDICES[i];
    if (!obsValid[idx] || !tplValid[idx]) continue;
    if (!isArmJointScorable(idx, observed, template)) continue;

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
