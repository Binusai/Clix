import type { PoseVibe } from '../store/useAppStore';
import type { FramingKind } from './framingAnalyzer';

export type AnchorType = 'bike' | 'arch' | 'tree' | 'bench' | 'none';
export type ExpressionTarget = 'smile' | 'smirk' | 'soft_gaze' | 'pout' | 'wink' | 'laugh';
export type { PoseVibe };

export interface TemplatePoint {
  x: number;
  y: number;
}

export interface PoseTemplate {
  id: string;
  label: string;
  anchor: AnchorType;
  people: 1 | 2 | 3;
  vibe: PoseVibe;
  framing: FramingKind;
  targetTiltDeg: number;
  targetExpression: ExpressionTarget;
  expressionLabel: string;
  centerX: number;
  skeletons: Array<Array<TemplatePoint | undefined>>;
}

function makeSkeleton(joints: Record<number, TemplatePoint>): Array<TemplatePoint | undefined> {
  const arr: Array<TemplatePoint | undefined> = new Array(33).fill(undefined);
  for (const [key, pt] of Object.entries(joints)) {
    const idx = Number(key);
    if (idx >= 0 && idx < 33) {
      arr[idx] = pt;
    }
  }
  return arr;
}

function clamp01(v: number): number {
  return Math.max(0.05, Math.min(0.95, v));
}

function mirrorSkeletonX(skeleton: Array<TemplatePoint | undefined>): Array<TemplatePoint | undefined> {
  const out: Array<TemplatePoint | undefined> = new Array(33).fill(undefined);
  const swapPairs: ReadonlyArray<readonly [number, number]> = [
    [7, 8],
    [11, 12],
    [13, 14],
    [15, 16],
    [23, 24],
    [25, 26],
    [27, 28],
  ];
  if (skeleton[0]) {
    out[0] = { x: 1 - skeleton[0].x, y: skeleton[0].y };
  }
  for (const [a, b] of swapPairs) {
    if (skeleton[a]) out[b] = { x: 1 - skeleton[a]!.x, y: skeleton[a]!.y };
    if (skeleton[b]) out[a] = { x: 1 - skeleton[b]!.x, y: skeleton[b]!.y };
  }
  return out;
}

function shiftSkeleton(
  skeleton: Array<TemplatePoint | undefined>,
  dx: number,
  dy: number,
  headTiltDeg: number,
): Array<TemplatePoint | undefined> {
  const tiltOffset = (headTiltDeg / 15) * 0.025;
  return skeleton.map((pt, idx) => {
    if (!pt) return undefined;
    const isHead = idx === 0 || idx === 7 || idx === 8;
    const earSlope = idx === 7 ? -tiltOffset * 0.6 : idx === 8 ? tiltOffset * 0.6 : 0;
    return {
      x: clamp01(pt.x + dx + (isHead ? tiltOffset : 0)),
      y: clamp01(pt.y + dy + earSlope),
    };
  });
}

// ---------- Gen-Z & Portrait Archetype Builders ----------

interface SelfieArchetype {
  label: string;
  framing: 'face' | 'half';
  people: 1 | 2;
  cx1: number;
  cx2?: number;
  headY: number;
  tiltDeg: number;
  expression: ExpressionTarget;
  expressionLabel: string;
  armStyle: 'none' | 'cheek' | 'chin' | 'peace' | 'hair' | 'wave' | 'heart' | 'collar' | 'shoulder_glance';
}

function buildSelfiePerson(
  cx: number,
  headY: number,
  tiltDeg: number,
  armStyle: SelfieArchetype['armStyle'],
): Array<TemplatePoint | undefined> {
  const tiltOffset = (tiltDeg / 15) * 0.03;
  const earDeltaY = (tiltDeg / 15) * 0.025;

  const base: Record<number, TemplatePoint> = {
    0: { x: clamp01(cx + tiltOffset), y: headY },
    7: { x: clamp01(cx - 0.09 + tiltOffset * 0.6), y: headY - earDeltaY },
    8: { x: clamp01(cx + 0.09 + tiltOffset * 0.6), y: headY + earDeltaY },
    11: { x: clamp01(cx - 0.17), y: headY + 0.28 },
    12: { x: clamp01(cx + 0.17), y: headY + 0.28 },
    13: { x: clamp01(cx - 0.21), y: headY + 0.50 },
    14: { x: clamp01(cx + 0.21), y: headY + 0.50 },
    15: { x: clamp01(cx - 0.18), y: headY + 0.60 },
    16: { x: clamp01(cx + 0.18), y: headY + 0.60 },
  };

  if (armStyle === 'cheek') {
    base[14] = { x: clamp01(cx + 0.19), y: headY + 0.30 };
    base[16] = { x: clamp01(cx + 0.09), y: headY + 0.05 };
  } else if (armStyle === 'chin') {
    base[14] = { x: clamp01(cx + 0.16), y: headY + 0.34 };
    base[16] = { x: clamp01(cx + 0.02), y: headY + 0.11 };
  } else if (armStyle === 'peace') {
    base[14] = { x: clamp01(cx + 0.21), y: headY + 0.25 };
    base[16] = { x: clamp01(cx + 0.16), y: headY - 0.02 };
  } else if (armStyle === 'hair') {
    base[14] = { x: clamp01(cx + 0.22), y: headY + 0.12 };
    base[16] = { x: clamp01(cx + 0.11), y: headY - 0.13 };
  } else if (armStyle === 'wave') {
    base[14] = { x: clamp01(cx + 0.23), y: headY + 0.22 };
    base[16] = { x: clamp01(cx + 0.25), y: headY - 0.02 };
  } else if (armStyle === 'heart') {
    base[13] = { x: clamp01(cx - 0.17), y: headY + 0.34 };
    base[14] = { x: clamp01(cx + 0.17), y: headY + 0.34 };
    base[15] = { x: clamp01(cx - 0.03), y: headY + 0.16 };
    base[16] = { x: clamp01(cx + 0.03), y: headY + 0.16 };
  } else if (armStyle === 'collar') {
    base[13] = { x: clamp01(cx - 0.16), y: headY + 0.36 };
    base[15] = { x: clamp01(cx - 0.06), y: headY + 0.24 };
  } else if (armStyle === 'shoulder_glance') {
    base[0] = { x: clamp01(cx + 0.06), y: headY };
    base[7] = { x: clamp01(cx - 0.04), y: headY + 0.01 };
    base[8] = { x: clamp01(cx + 0.04), y: headY + 0.01 };
  }

  return makeSkeleton(base);
}

interface FullArchetype {
  label: string;
  framing: 'sitting' | 'full';
  people: 1 | 2;
  cx1: number;
  cx2?: number;
  tiltDeg: number;
  expression: ExpressionTarget;
  expressionLabel: string;
  handMode: 'relaxed' | 'crossed' | 'hip' | 'wave' | 'chin' | 'open' | 'walk' | 'pocket' | 'sit_chill' | 'sit_lean';
}

function buildFullPerson(cx: number, tiltDeg: number, handMode: FullArchetype['handMode']): Array<TemplatePoint | undefined> {
  const topY = handMode.startsWith('sit') ? 0.24 : 0.16;
  const s = 0.96;
  const lean = (tiltDeg / 15) * 0.025;
  const isSit = handMode.startsWith('sit');

  const base: Record<number, TemplatePoint> = {
    0: { x: clamp01(cx + lean), y: topY },
    7: { x: clamp01(cx - 0.035 + lean), y: topY },
    8: { x: clamp01(cx + 0.035 + lean), y: topY },
    11: { x: clamp01(cx - 0.068 * s + lean * 0.5), y: topY + 0.10 * s },
    12: { x: clamp01(cx + 0.068 * s + lean * 0.5), y: topY + 0.10 * s },
    13: { x: clamp01(cx - 0.095 * s), y: topY + 0.23 * s },
    14: { x: clamp01(cx + 0.095 * s), y: topY + 0.23 * s },
    15: { x: clamp01(cx - 0.088 * s), y: topY + 0.36 * s },
    16: { x: clamp01(cx + 0.088 * s), y: topY + 0.36 * s },
    23: { x: clamp01(cx - 0.045 * s), y: topY + 0.35 * s },
    24: { x: clamp01(cx + 0.045 * s), y: topY + 0.35 * s },
    25: { x: clamp01(cx - (isSit ? 0.07 : 0.048) * s), y: topY + (isSit ? 0.43 : 0.53) * s },
    26: { x: clamp01(cx + (isSit ? 0.07 : 0.052) * s), y: topY + (isSit ? 0.43 : 0.53) * s },
    27: { x: clamp01(cx - (isSit ? 0.06 : 0.052) * s), y: topY + (isSit ? 0.63 : 0.70) * s },
    28: { x: clamp01(cx + (isSit ? 0.06 : 0.058) * s), y: topY + (isSit ? 0.63 : 0.70) * s },
  };

  if (handMode === 'crossed') {
    base[15] = { x: clamp01(cx + 0.04), y: topY + 0.24 };
    base[16] = { x: clamp01(cx - 0.04), y: topY + 0.24 };
  } else if (handMode === 'hip') {
    base[14] = { x: clamp01(cx + 0.12), y: topY + 0.21 };
    base[16] = { x: clamp01(cx + 0.055), y: topY + 0.34 };
  } else if (handMode === 'wave') {
    base[14] = { x: clamp01(cx + 0.13), y: topY + 0.12 };
    base[16] = { x: clamp01(cx + 0.16), y: topY + 0.02 };
  } else if (handMode === 'chin') {
    base[14] = { x: clamp01(cx + 0.10), y: topY + 0.19 };
    base[16] = { x: clamp01(cx + 0.03), y: topY + 0.06 };
  } else if (handMode === 'open') {
    base[13] = { x: clamp01(cx - 0.12), y: topY + 0.21 };
    base[14] = { x: clamp01(cx + 0.12), y: topY + 0.21 };
    base[15] = { x: clamp01(cx - 0.16), y: topY + 0.32 };
    base[16] = { x: clamp01(cx + 0.16), y: topY + 0.32 };
  } else if (handMode === 'walk') {
    base[25] = { x: clamp01(cx - 0.07), y: topY + 0.52 };
    base[27] = { x: clamp01(cx - 0.09), y: topY + 0.69 };
    base[26] = { x: clamp01(cx + 0.06), y: topY + 0.54 };
    base[28] = { x: clamp01(cx + 0.09), y: topY + 0.71 };
  } else if (handMode === 'pocket') {
    base[13] = { x: clamp01(cx - 0.09), y: topY + 0.22 };
    base[15] = { x: clamp01(cx - 0.05), y: topY + 0.34 };
  } else if (handMode === 'sit_lean') {
    base[13] = { x: clamp01(cx - 0.08), y: topY + 0.26 };
    base[15] = { x: clamp01(cx - 0.06), y: topY + 0.41 };
    base[14] = { x: clamp01(cx + 0.10), y: topY + 0.22 };
    base[16] = { x: clamp01(cx + 0.03), y: topY + 0.06 };
  }

  return makeSkeleton(base);
}

// Mix of center (0.50), left-third (0.34), and right-third (0.66) Gen-Z poses!
const SELFIE_ARCHETYPES: Record<PoseVibe, SelfieArchetype[]> = {
  professional: [
    { label: 'Warm Headshot', framing: 'face', people: 1, cx1: 0.50, headY: 0.36, tiltDeg: 0, expression: 'smile', expressionLabel: 'Warm Smile', armStyle: 'none' },
    { label: 'Left-Third Pro', framing: 'face', people: 1, cx1: 0.35, headY: 0.36, tiltDeg: 8, expression: 'smirk', expressionLabel: 'Micro-Smirk', armStyle: 'none' },
    { label: 'Right-Third CEO', framing: 'face', people: 1, cx1: 0.65, headY: 0.36, tiltDeg: -8, expression: 'smile', expressionLabel: 'Warm Smile', armStyle: 'none' },
    { label: 'Editorial Gaze', framing: 'face', people: 1, cx1: 0.38, headY: 0.35, tiltDeg: 10, expression: 'soft_gaze', expressionLabel: 'Soft Gaze', armStyle: 'none' },
    { label: 'Confident 5°', framing: 'face', people: 1, cx1: 0.50, headY: 0.35, tiltDeg: -5, expression: 'smirk', expressionLabel: 'Micro-Smirk', armStyle: 'none' },
    { label: 'Thoughtful Chin', framing: 'half', people: 1, cx1: 0.50, headY: 0.36, tiltDeg: 6, expression: 'soft_gaze', expressionLabel: 'Soft Gaze', armStyle: 'chin' },
    { label: 'Collar Adjust', framing: 'half', people: 1, cx1: 0.62, headY: 0.36, tiltDeg: -10, expression: 'smirk', expressionLabel: 'Micro-Smirk', armStyle: 'collar' },
    { label: 'Power Glance', framing: 'half', people: 1, cx1: 0.38, headY: 0.35, tiltDeg: 12, expression: 'soft_gaze', expressionLabel: 'Soft Gaze', armStyle: 'shoulder_glance' },
    { label: 'Founder Smile', framing: 'face', people: 1, cx1: 0.50, headY: 0.34, tiltDeg: 4, expression: 'smile', expressionLabel: 'Warm Smile', armStyle: 'none' },
    { label: 'Studio Angle', framing: 'face', people: 1, cx1: 0.64, headY: 0.35, tiltDeg: -12, expression: 'soft_gaze', expressionLabel: 'Soft Gaze', armStyle: 'none' },
  ],
  friends: [
    { label: 'Heads Together', framing: 'face', people: 2, cx1: 0.38, cx2: 0.62, headY: 0.38, tiltDeg: 8, expression: 'smile', expressionLabel: 'Warm Smile', armStyle: 'none' },
    { label: 'Candid Laugh', framing: 'face', people: 2, cx1: 0.36, cx2: 0.64, headY: 0.37, tiltDeg: -8, expression: 'laugh', expressionLabel: 'Candid Laugh', armStyle: 'none' },
    { label: 'Bestie Wink', framing: 'face', people: 2, cx1: 0.40, cx2: 0.60, headY: 0.38, tiltDeg: 10, expression: 'wink', expressionLabel: 'Playful Wink', armStyle: 'none' },
    { label: 'Left Squad', framing: 'face', people: 2, cx1: 0.30, cx2: 0.54, headY: 0.37, tiltDeg: 6, expression: 'smile', expressionLabel: 'Warm Smile', armStyle: 'none' },
    { label: 'Right Squad', framing: 'face', people: 2, cx1: 0.46, cx2: 0.70, headY: 0.37, tiltDeg: -6, expression: 'smirk', expressionLabel: 'Micro-Smirk', armStyle: 'none' },
    { label: 'Bestie Peace', framing: 'half', people: 2, cx1: 0.37, cx2: 0.63, headY: 0.38, tiltDeg: 8, expression: 'smile', expressionLabel: 'Warm Smile', armStyle: 'peace' },
    { label: 'Squad Wave', framing: 'half', people: 2, cx1: 0.36, cx2: 0.64, headY: 0.37, tiltDeg: -8, expression: 'laugh', expressionLabel: 'Candid Laugh', armStyle: 'wave' },
    { label: 'Cheek Lean', framing: 'half', people: 2, cx1: 0.41, cx2: 0.59, headY: 0.38, tiltDeg: 12, expression: 'smile', expressionLabel: 'Warm Smile', armStyle: 'cheek' },
    { label: 'Heart Hands', framing: 'half', people: 2, cx1: 0.38, cx2: 0.62, headY: 0.38, tiltDeg: 0, expression: 'smile', expressionLabel: 'Warm Smile', armStyle: 'heart' },
    { label: 'Gen-Z Pout', framing: 'face', people: 2, cx1: 0.39, cx2: 0.61, headY: 0.38, tiltDeg: -10, expression: 'pout', expressionLabel: 'Gen-Z Pout', armStyle: 'none' },
  ],
  casual: [
    { label: 'Micro-Smirk', framing: 'face', people: 1, cx1: 0.50, headY: 0.37, tiltDeg: 8, expression: 'smirk', expressionLabel: 'Micro-Smirk', armStyle: 'none' },
    { label: 'Left-Third Chill', framing: 'face', people: 1, cx1: 0.34, headY: 0.36, tiltDeg: -10, expression: 'soft_gaze', expressionLabel: 'Soft Gaze', armStyle: 'none' },
    { label: 'Right-Third Smile', framing: 'face', people: 1, cx1: 0.66, headY: 0.36, tiltDeg: 10, expression: 'smile', expressionLabel: 'Warm Smile', armStyle: 'none' },
    { label: 'Gen-Z Pout', framing: 'face', people: 1, cx1: 0.36, headY: 0.38, tiltDeg: 12, expression: 'pout', expressionLabel: 'Gen-Z Pout', armStyle: 'none' },
    { label: 'Playful Wink', framing: 'face', people: 1, cx1: 0.64, headY: 0.37, tiltDeg: -12, expression: 'wink', expressionLabel: 'Playful Wink', armStyle: 'none' },
    { label: 'Candid Laugh', framing: 'face', people: 1, cx1: 0.50, headY: 0.36, tiltDeg: 6, expression: 'laugh', expressionLabel: 'Candid Laugh', armStyle: 'none' },
    { label: 'Peace Sign', framing: 'half', people: 1, cx1: 0.50, headY: 0.37, tiltDeg: 10, expression: 'smile', expressionLabel: 'Warm Smile', armStyle: 'peace' },
    { label: 'Hand on Cheek', framing: 'half', people: 1, cx1: 0.36, headY: 0.37, tiltDeg: -12, expression: 'smirk', expressionLabel: 'Micro-Smirk', armStyle: 'cheek' },
    { label: 'Chin Rest', framing: 'half', people: 1, cx1: 0.64, headY: 0.37, tiltDeg: 8, expression: 'soft_gaze', expressionLabel: 'Soft Gaze', armStyle: 'chin' },
    { label: 'Hair Tuck', framing: 'half', people: 1, cx1: 0.50, headY: 0.36, tiltDeg: -10, expression: 'smile', expressionLabel: 'Warm Smile', armStyle: 'hair' },
  ],
  romantic: [
    { label: 'Close Tilt', framing: 'face', people: 2, cx1: 0.43, cx2: 0.57, headY: 0.38, tiltDeg: 10, expression: 'smile', expressionLabel: 'Warm Smile', armStyle: 'none' },
    { label: 'Left-Third Duo', framing: 'face', people: 2, cx1: 0.32, cx2: 0.48, headY: 0.38, tiltDeg: 8, expression: 'soft_gaze', expressionLabel: 'Soft Gaze', armStyle: 'none' },
    { label: 'Right-Third Duo', framing: 'face', people: 2, cx1: 0.52, cx2: 0.68, headY: 0.38, tiltDeg: -8, expression: 'smile', expressionLabel: 'Warm Smile', armStyle: 'none' },
    { label: 'Sweet Wink', framing: 'face', people: 2, cx1: 0.42, cx2: 0.58, headY: 0.37, tiltDeg: -10, expression: 'wink', expressionLabel: 'Playful Wink', armStyle: 'none' },
    { label: 'Candid Giggle', framing: 'face', people: 2, cx1: 0.41, cx2: 0.59, headY: 0.37, tiltDeg: 12, expression: 'laugh', expressionLabel: 'Candid Laugh', armStyle: 'none' },
    { label: 'Heart Frame', framing: 'half', people: 2, cx1: 0.40, cx2: 0.60, headY: 0.38, tiltDeg: 0, expression: 'smile', expressionLabel: 'Warm Smile', armStyle: 'heart' },
    { label: 'Soft Cheek', framing: 'half', people: 2, cx1: 0.42, cx2: 0.58, headY: 0.38, tiltDeg: 10, expression: 'smirk', expressionLabel: 'Micro-Smirk', armStyle: 'cheek' },
    { label: 'Dreamy Chin', framing: 'half', people: 2, cx1: 0.41, cx2: 0.59, headY: 0.38, tiltDeg: -8, expression: 'soft_gaze', expressionLabel: 'Soft Gaze', armStyle: 'chin' },
    { label: 'Couple Pout', framing: 'face', people: 2, cx1: 0.43, cx2: 0.57, headY: 0.38, tiltDeg: 6, expression: 'pout', expressionLabel: 'Gen-Z Pout', armStyle: 'none' },
    { label: 'Golden Pair', framing: 'half', people: 2, cx1: 0.39, cx2: 0.61, headY: 0.37, tiltDeg: -10, expression: 'smile', expressionLabel: 'Warm Smile', armStyle: 'hair' },
  ],
  nature: [
    { label: 'Sunlit Gaze', framing: 'face', people: 1, cx1: 0.34, headY: 0.34, tiltDeg: 10, expression: 'soft_gaze', expressionLabel: 'Soft Gaze', armStyle: 'none' },
    { label: 'Sky Smile', framing: 'face', people: 1, cx1: 0.66, headY: 0.33, tiltDeg: -10, expression: 'smile', expressionLabel: 'Warm Smile', armStyle: 'none' },
    { label: 'Golden Smirk', framing: 'face', people: 1, cx1: 0.50, headY: 0.35, tiltDeg: 8, expression: 'smirk', expressionLabel: 'Micro-Smirk', armStyle: 'none' },
    { label: 'Outdoor Laugh', framing: 'face', people: 1, cx1: 0.36, headY: 0.35, tiltDeg: -12, expression: 'laugh', expressionLabel: 'Candid Laugh', armStyle: 'none' },
    { label: 'Horizon Side', framing: 'face', people: 1, cx1: 0.65, headY: 0.35, tiltDeg: 14, expression: 'soft_gaze', expressionLabel: 'Soft Gaze', armStyle: 'none' },
    { label: 'Breeze in Hair', framing: 'half', people: 1, cx1: 0.35, headY: 0.35, tiltDeg: -10, expression: 'smile', expressionLabel: 'Warm Smile', armStyle: 'hair' },
    { label: 'Trail Wave', framing: 'half', people: 1, cx1: 0.64, headY: 0.36, tiltDeg: 8, expression: 'smile', expressionLabel: 'Warm Smile', armStyle: 'wave' },
    { label: 'Warm Cheek', framing: 'half', people: 1, cx1: 0.50, headY: 0.36, tiltDeg: 12, expression: 'soft_gaze', expressionLabel: 'Soft Gaze', armStyle: 'cheek' },
    { label: 'Park Peace', framing: 'half', people: 1, cx1: 0.36, headY: 0.36, tiltDeg: -8, expression: 'wink', expressionLabel: 'Playful Wink', armStyle: 'peace' },
    { label: 'Soft Wind', framing: 'half', people: 1, cx1: 0.50, headY: 0.35, tiltDeg: 6, expression: 'smirk', expressionLabel: 'Micro-Smirk', armStyle: 'shoulder_glance' },
  ],
  aesthetic: [
    { label: 'Unbothered Gaze', framing: 'face', people: 1, cx1: 0.34, headY: 0.37, tiltDeg: 14, expression: 'soft_gaze', expressionLabel: 'Soft Gaze', armStyle: 'none' },
    { label: 'Gen-Z Pout', framing: 'face', people: 1, cx1: 0.66, headY: 0.37, tiltDeg: -14, expression: 'pout', expressionLabel: 'Gen-Z Pout', armStyle: 'none' },
    { label: 'Indie Smirk', framing: 'face', people: 1, cx1: 0.36, headY: 0.36, tiltDeg: -10, expression: 'smirk', expressionLabel: 'Micro-Smirk', armStyle: 'none' },
    { label: 'Vogue 15°', framing: 'face', people: 1, cx1: 0.64, headY: 0.36, tiltDeg: 15, expression: 'soft_gaze', expressionLabel: 'Soft Gaze', armStyle: 'none' },
    { label: 'Film Smile', framing: 'face', people: 1, cx1: 0.50, headY: 0.35, tiltDeg: -8, expression: 'smile', expressionLabel: 'Warm Smile', armStyle: 'none' },
    { label: 'Editorial Cheek', framing: 'half', people: 1, cx1: 0.36, headY: 0.37, tiltDeg: 12, expression: 'pout', expressionLabel: 'Gen-Z Pout', armStyle: 'cheek' },
    { label: 'High Hair', framing: 'half', people: 1, cx1: 0.64, headY: 0.35, tiltDeg: -12, expression: 'soft_gaze', expressionLabel: 'Soft Gaze', armStyle: 'hair' },
    { label: 'Soft Chin', framing: 'half', people: 1, cx1: 0.50, headY: 0.37, tiltDeg: 8, expression: 'smirk', expressionLabel: 'Micro-Smirk', armStyle: 'chin' },
    { label: 'Over Shoulder', framing: 'half', people: 1, cx1: 0.36, headY: 0.36, tiltDeg: 12, expression: 'soft_gaze', expressionLabel: 'Soft Gaze', armStyle: 'shoulder_glance' },
    { label: 'Y2K Peace', framing: 'half', people: 1, cx1: 0.64, headY: 0.37, tiltDeg: -10, expression: 'wink', expressionLabel: 'Playful Wink', armStyle: 'peace' },
  ],
};

const FULL_ARCHETYPES: Record<PoseVibe, FullArchetype[]> = {
  professional: [
    { label: 'CEO Stance', framing: 'full', people: 1, cx1: 0.50, tiltDeg: 0, expression: 'smile', expressionLabel: 'Warm Smile', handMode: 'crossed' },
    { label: 'Left-Third Exec', framing: 'full', people: 1, cx1: 0.36, tiltDeg: 6, expression: 'smirk', expressionLabel: 'Micro-Smirk', handMode: 'pocket' },
    { label: 'Right-Third Pro', framing: 'full', people: 1, cx1: 0.64, tiltDeg: -6, expression: 'smile', expressionLabel: 'Warm Smile', handMode: 'hip' },
    { label: 'Seated Chair', framing: 'sitting', people: 1, cx1: 0.50, tiltDeg: 5, expression: 'smile', expressionLabel: 'Warm Smile', handMode: 'sit_lean' },
    { label: 'Keynote Open', framing: 'full', people: 1, cx1: 0.50, tiltDeg: 0, expression: 'smile', expressionLabel: 'Warm Smile', handMode: 'open' },
    { label: 'Confident Walk', framing: 'full', people: 1, cx1: 0.38, tiltDeg: 8, expression: 'smirk', expressionLabel: 'Micro-Smirk', handMode: 'walk' },
    { label: 'Seated Lounge', framing: 'sitting', people: 1, cx1: 0.38, tiltDeg: -8, expression: 'soft_gaze', expressionLabel: 'Soft Gaze', handMode: 'sit_chill' },
    { label: 'Founder Cross', framing: 'full', people: 1, cx1: 0.62, tiltDeg: -5, expression: 'smile', expressionLabel: 'Warm Smile', handMode: 'crossed' },
    { label: 'Thoughtful Pro', framing: 'full', people: 1, cx1: 0.50, tiltDeg: 10, expression: 'soft_gaze', expressionLabel: 'Soft Gaze', handMode: 'chin' },
    { label: 'Studio Classic', framing: 'full', people: 1, cx1: 0.50, tiltDeg: 0, expression: 'smile', expressionLabel: 'Warm Smile', handMode: 'relaxed' },
  ],
  friends: [
    { label: 'Two Friends', framing: 'full', people: 2, cx1: 0.34, cx2: 0.66, tiltDeg: 6, expression: 'smile', expressionLabel: 'Warm Smile', handMode: 'relaxed' },
    { label: 'Squad Wave', framing: 'full', people: 2, cx1: 0.35, cx2: 0.65, tiltDeg: -6, expression: 'laugh', expressionLabel: 'Candid Laugh', handMode: 'wave' },
    { label: 'Bench Hangout', framing: 'sitting', people: 2, cx1: 0.36, cx2: 0.64, tiltDeg: 8, expression: 'smile', expressionLabel: 'Warm Smile', handMode: 'sit_chill' },
    { label: 'City Walk', framing: 'full', people: 2, cx1: 0.34, cx2: 0.66, tiltDeg: 0, expression: 'laugh', expressionLabel: 'Candid Laugh', handMode: 'walk' },
    { label: 'Cool Cross', framing: 'full', people: 2, cx1: 0.37, cx2: 0.63, tiltDeg: -8, expression: 'smirk', expressionLabel: 'Micro-Smirk', handMode: 'crossed' },
    { label: 'Cafe Sit', framing: 'sitting', people: 2, cx1: 0.38, cx2: 0.62, tiltDeg: 6, expression: 'smile', expressionLabel: 'Warm Smile', handMode: 'sit_lean' },
    { label: 'Hip & Chill', framing: 'full', people: 2, cx1: 0.35, cx2: 0.65, tiltDeg: 10, expression: 'wink', expressionLabel: 'Playful Wink', handMode: 'hip' },
    { label: 'Open Arms', framing: 'full', people: 2, cx1: 0.34, cx2: 0.66, tiltDeg: 0, expression: 'laugh', expressionLabel: 'Candid Laugh', handMode: 'open' },
    { label: 'Left-Side Duo', framing: 'full', people: 2, cx1: 0.28, cx2: 0.52, tiltDeg: 8, expression: 'smile', expressionLabel: 'Warm Smile', handMode: 'pocket' },
    { label: 'Right-Side Duo', framing: 'full', people: 2, cx1: 0.48, cx2: 0.72, tiltDeg: -8, expression: 'smirk', expressionLabel: 'Micro-Smirk', handMode: 'relaxed' },
  ],
  casual: [
    { label: 'Wall Lean', framing: 'full', people: 1, cx1: 0.35, tiltDeg: 10, expression: 'smirk', expressionLabel: 'Micro-Smirk', handMode: 'pocket' },
    { label: 'Candid Walk', framing: 'full', people: 1, cx1: 0.64, tiltDeg: -8, expression: 'smile', expressionLabel: 'Warm Smile', handMode: 'walk' },
    { label: 'Floor Sit', framing: 'sitting', people: 1, cx1: 0.38, tiltDeg: 12, expression: 'soft_gaze', expressionLabel: 'Soft Gaze', handMode: 'sit_chill' },
    { label: 'Bench Lean', framing: 'sitting', people: 1, cx1: 0.62, tiltDeg: -10, expression: 'smile', expressionLabel: 'Warm Smile', handMode: 'sit_lean' },
    { label: 'Easy Wave', framing: 'full', people: 1, cx1: 0.50, tiltDeg: 6, expression: 'laugh', expressionLabel: 'Candid Laugh', handMode: 'wave' },
    { label: 'Street Cross', framing: 'full', people: 1, cx1: 0.36, tiltDeg: -6, expression: 'smirk', expressionLabel: 'Micro-Smirk', handMode: 'crossed' },
    { label: 'Cool Hip', framing: 'full', people: 1, cx1: 0.64, tiltDeg: 8, expression: 'wink', expressionLabel: 'Playful Wink', handMode: 'hip' },
    { label: 'Look Away', framing: 'full', people: 1, cx1: 0.34, tiltDeg: 12, expression: 'soft_gaze', expressionLabel: 'Soft Gaze', handMode: 'pocket' },
    { label: 'Chin Think', framing: 'full', people: 1, cx1: 0.50, tiltDeg: -8, expression: 'pout', expressionLabel: 'Gen-Z Pout', handMode: 'chin' },
    { label: 'Weekend Chill', framing: 'full', people: 1, cx1: 0.50, tiltDeg: 0, expression: 'smile', expressionLabel: 'Warm Smile', handMode: 'relaxed' },
  ],
  romantic: [
    { label: 'Couple Close', framing: 'full', people: 2, cx1: 0.41, cx2: 0.59, tiltDeg: 10, expression: 'smile', expressionLabel: 'Warm Smile', handMode: 'relaxed' },
    { label: 'Bench Sit', framing: 'sitting', people: 2, cx1: 0.40, cx2: 0.60, tiltDeg: 8, expression: 'smile', expressionLabel: 'Warm Smile', handMode: 'sit_chill' },
    { label: 'Walk & Hold', framing: 'full', people: 2, cx1: 0.38, cx2: 0.62, tiltDeg: -6, expression: 'laugh', expressionLabel: 'Candid Laugh', handMode: 'walk' },
    { label: 'Sweet Lean', framing: 'full', people: 2, cx1: 0.34, cx2: 0.52, tiltDeg: 12, expression: 'soft_gaze', expressionLabel: 'Soft Gaze', handMode: 'pocket' },
    { label: 'Sunset Frame', framing: 'full', people: 2, cx1: 0.48, cx2: 0.68, tiltDeg: -8, expression: 'smile', expressionLabel: 'Warm Smile', handMode: 'open' },
    { label: 'Cafe Sit', framing: 'sitting', people: 2, cx1: 0.41, cx2: 0.59, tiltDeg: -10, expression: 'soft_gaze', expressionLabel: 'Soft Gaze', handMode: 'sit_lean' },
    { label: 'Arch Duo', framing: 'full', people: 2, cx1: 0.40, cx2: 0.60, tiltDeg: 6, expression: 'smile', expressionLabel: 'Warm Smile', handMode: 'hip' },
    { label: 'Playful Wave', framing: 'full', people: 2, cx1: 0.39, cx2: 0.61, tiltDeg: -8, expression: 'wink', expressionLabel: 'Playful Wink', handMode: 'wave' },
    { label: 'Quiet Moment', framing: 'full', people: 2, cx1: 0.43, cx2: 0.57, tiltDeg: 10, expression: 'soft_gaze', expressionLabel: 'Soft Gaze', handMode: 'chin' },
    { label: 'Together Forever', framing: 'full', people: 2, cx1: 0.42, cx2: 0.58, tiltDeg: 0, expression: 'smile', expressionLabel: 'Warm Smile', handMode: 'crossed' },
  ],
  nature: [
    { label: 'Open Horizon', framing: 'full', people: 1, cx1: 0.34, tiltDeg: 8, expression: 'soft_gaze', expressionLabel: 'Soft Gaze', handMode: 'open' },
    { label: 'Trail Stride', framing: 'full', people: 1, cx1: 0.66, tiltDeg: -6, expression: 'smile', expressionLabel: 'Warm Smile', handMode: 'walk' },
    { label: 'Rock Sit', framing: 'sitting', people: 1, cx1: 0.36, tiltDeg: 10, expression: 'soft_gaze', expressionLabel: 'Soft Gaze', handMode: 'sit_chill' },
    { label: 'Summit Wave', framing: 'full', people: 1, cx1: 0.50, tiltDeg: 0, expression: 'laugh', expressionLabel: 'Candid Laugh', handMode: 'wave' },
    { label: 'Tree Lean', framing: 'full', people: 1, cx1: 0.32, tiltDeg: 12, expression: 'smirk', expressionLabel: 'Micro-Smirk', handMode: 'pocket' },
    { label: 'Grass Sit', framing: 'sitting', people: 1, cx1: 0.64, tiltDeg: -10, expression: 'smile', expressionLabel: 'Warm Smile', handMode: 'sit_lean' },
    { label: 'Look Out', framing: 'full', people: 1, cx1: 0.66, tiltDeg: -8, expression: 'soft_gaze', expressionLabel: 'Soft Gaze', handMode: 'hip' },
    { label: 'Calm Pause', framing: 'full', people: 1, cx1: 0.50, tiltDeg: 6, expression: 'smile', expressionLabel: 'Warm Smile', handMode: 'chin' },
    { label: 'Meadow Arms', framing: 'full', people: 1, cx1: 0.36, tiltDeg: -8, expression: 'laugh', expressionLabel: 'Candid Laugh', handMode: 'open' },
    { label: 'Outdoor Chill', framing: 'full', people: 1, cx1: 0.50, tiltDeg: 0, expression: 'smile', expressionLabel: 'Warm Smile', handMode: 'relaxed' },
  ],
  aesthetic: [
    { label: 'Editorial Arch', framing: 'full', people: 1, cx1: 0.34, tiltDeg: 12, expression: 'soft_gaze', expressionLabel: 'Soft Gaze', handMode: 'chin' },
    { label: 'Model Cross', framing: 'full', people: 1, cx1: 0.66, tiltDeg: -12, expression: 'pout', expressionLabel: 'Gen-Z Pout', handMode: 'crossed' },
    { label: 'Floor Sit', framing: 'sitting', people: 1, cx1: 0.36, tiltDeg: 14, expression: 'soft_gaze', expressionLabel: 'Soft Gaze', handMode: 'sit_chill' },
    { label: 'Runway Stride', framing: 'full', people: 1, cx1: 0.50, tiltDeg: 6, expression: 'smirk', expressionLabel: 'Micro-Smirk', handMode: 'walk' },
    { label: 'Hip Contour', framing: 'full', people: 1, cx1: 0.36, tiltDeg: -10, expression: 'pout', expressionLabel: 'Gen-Z Pout', handMode: 'hip' },
    { label: 'Curb Sit', framing: 'sitting', people: 1, cx1: 0.64, tiltDeg: -12, expression: 'smirk', expressionLabel: 'Micro-Smirk', handMode: 'sit_lean' },
    { label: 'Wall Lean', framing: 'full', people: 1, cx1: 0.32, tiltDeg: 14, expression: 'soft_gaze', expressionLabel: 'Soft Gaze', handMode: 'pocket' },
    { label: 'High Reach', framing: 'full', people: 1, cx1: 0.64, tiltDeg: -8, expression: 'wink', expressionLabel: 'Playful Wink', handMode: 'wave' },
    { label: 'Wide Frame', framing: 'full', people: 1, cx1: 0.50, tiltDeg: 0, expression: 'soft_gaze', expressionLabel: 'Soft Gaze', handMode: 'open' },
    { label: 'Lookbook Pose', framing: 'full', people: 1, cx1: 0.50, tiltDeg: 10, expression: 'smirk', expressionLabel: 'Micro-Smirk', handMode: 'hip' },
  ],
};

// 10 distinct composition/tilt variations per archetype => 100 unique poses per category.
const VARIATION_PARAMS: ReadonlyArray<{
  dx: number;
  dy: number;
  extraTiltDeg: number;
  mirror: boolean;
}> = [
  { dx: 0, dy: 0, extraTiltDeg: 0, mirror: false },
  { dx: 0, dy: 0, extraTiltDeg: 0, mirror: true },
  { dx: -0.06, dy: 0, extraTiltDeg: 4, mirror: false },
  { dx: 0.06, dy: 0, extraTiltDeg: -4, mirror: true },
  { dx: -0.04, dy: -0.02, extraTiltDeg: 6, mirror: false },
  { dx: 0.04, dy: -0.02, extraTiltDeg: -6, mirror: true },
  { dx: -0.08, dy: 0.01, extraTiltDeg: -5, mirror: false },
  { dx: 0.08, dy: 0.01, extraTiltDeg: 5, mirror: true },
  { dx: 0, dy: 0.02, extraTiltDeg: 8, mirror: false },
  { dx: 0, dy: 0.02, extraTiltDeg: -8, mirror: true },
];

const ALL_VIBES: PoseVibe[] = [
  'professional',
  'friends',
  'casual',
  'romantic',
  'nature',
  'aesthetic',
];

function buildSelfieLibrary(): Record<PoseVibe, PoseTemplate[]> {
  const lib = {} as Record<PoseVibe, PoseTemplate[]>;
  for (const vibe of ALL_VIBES) {
    const list: PoseTemplate[] = [];
    const archetypes = SELFIE_ARCHETYPES[vibe];
    for (let vIdx = 0; vIdx < VARIATION_PARAMS.length; vIdx++) {
      const vp = VARIATION_PARAMS[vIdx];
      for (let aIdx = 0; aIdx < archetypes.length; aIdx++) {
        const spec = archetypes[aIdx];
        const num = list.length + 1;
        const rawTilt = spec.tiltDeg + vp.extraTiltDeg;
        const targetTiltDeg = Math.max(-18, Math.min(18, vp.mirror ? -rawTilt : rawTilt));
        const p1Base = buildSelfiePerson(spec.cx1, spec.headY, spec.tiltDeg, spec.armStyle);
        const p1Mirrored = vp.mirror ? mirrorSkeletonX(p1Base) : p1Base;
        const p1Final = shiftSkeleton(p1Mirrored, vp.dx, vp.dy, vp.extraTiltDeg);
        const skeletons = [p1Final];

        if (spec.people === 2 && spec.cx2 !== undefined) {
          const p2Base = buildSelfiePerson(spec.cx2, spec.headY, -spec.tiltDeg, 'none');
          const p2Mirrored = vp.mirror ? mirrorSkeletonX(p2Base) : p2Base;
          skeletons.push(shiftSkeleton(p2Mirrored, -vp.dx, vp.dy, -vp.extraTiltDeg));
        }

        const centerX = clamp01((vp.mirror ? 1 - spec.cx1 : spec.cx1) + vp.dx);

        list.push({
          id: `s-${vibe}-${num}`,
          label: vIdx === 0 ? spec.label : `${spec.label} ${num}`,
          anchor: 'none',
          people: spec.people,
          vibe,
          framing: spec.framing,
          targetTiltDeg,
          targetExpression: spec.expression,
          expressionLabel: spec.expressionLabel,
          centerX,
          skeletons,
        });
      }
    }
    lib[vibe] = list;
  }
  return lib;
}

function buildFullLibrary(): Record<PoseVibe, PoseTemplate[]> {
  const lib = {} as Record<PoseVibe, PoseTemplate[]>;
  for (const vibe of ALL_VIBES) {
    const list: PoseTemplate[] = [];
    const archetypes = FULL_ARCHETYPES[vibe];
    for (let vIdx = 0; vIdx < VARIATION_PARAMS.length; vIdx++) {
      const vp = VARIATION_PARAMS[vIdx];
      for (let aIdx = 0; aIdx < archetypes.length; aIdx++) {
        const spec = archetypes[aIdx];
        const num = list.length + 1;
        const rawTilt = spec.tiltDeg + vp.extraTiltDeg;
        const targetTiltDeg = Math.max(-18, Math.min(18, vp.mirror ? -rawTilt : rawTilt));
        const p1Base = buildFullPerson(spec.cx1, spec.tiltDeg, spec.handMode);
        const p1Mirrored = vp.mirror ? mirrorSkeletonX(p1Base) : p1Base;
        const p1Final = shiftSkeleton(p1Mirrored, vp.dx, vp.dy, vp.extraTiltDeg);
        const skeletons = [p1Final];

        if (spec.people === 2 && spec.cx2 !== undefined) {
          const p2Base = buildFullPerson(spec.cx2, -spec.tiltDeg, spec.handMode);
          const p2Mirrored = vp.mirror ? mirrorSkeletonX(p2Base) : p2Base;
          skeletons.push(shiftSkeleton(p2Mirrored, -vp.dx, vp.dy, -vp.extraTiltDeg));
        }

        const centerX = clamp01((vp.mirror ? 1 - spec.cx1 : spec.cx1) + vp.dx);

        list.push({
          id: `f-${vibe}-${num}`,
          label: vIdx === 0 ? spec.label : `${spec.label} ${num}`,
          anchor: 'none',
          people: spec.people,
          vibe,
          framing: spec.framing,
          targetTiltDeg,
          targetExpression: spec.expression,
          expressionLabel: spec.expressionLabel,
          centerX,
          skeletons,
        });
      }
    }
    lib[vibe] = list;
  }
  return lib;
}

export const SELFIE_POSES_BY_VIBE: Record<PoseVibe, PoseTemplate[]> = buildSelfieLibrary();
export const FULL_POSES_BY_VIBE: Record<PoseVibe, PoseTemplate[]> = buildFullLibrary();

export const POSES_SELFIE: PoseTemplate[] = ALL_VIBES.flatMap((v) => SELFIE_POSES_BY_VIBE[v]);
export const POSES: PoseTemplate[] = ALL_VIBES.flatMap((v) => FULL_POSES_BY_VIBE[v]);

export function getPosesForVibe(
  shot: 'full' | 'selfie',
  vibe: PoseVibe,
  framing?: FramingKind,
): PoseTemplate[] {
  const base = shot === 'selfie' ? SELFIE_POSES_BY_VIBE[vibe] : FULL_POSES_BY_VIBE[vibe];
  if (!framing) return base;
  // Prioritize poses matching the user's current framing (face / half / sitting / full) first.
  const matching = base.filter((p) => p.framing === framing);
  const rest = base.filter((p) => p.framing !== framing);
  return [...matching, ...rest];
}

export function pickTemplateSelfie(
  activeCount: number,
  vibe: PoseVibe = 'casual',
  index = 0,
  framing?: FramingKind,
): PoseTemplate {
  const list = getPosesForVibe('selfie', vibe, framing);
  if (list.length > 0) {
    return list[Math.max(0, Math.min(list.length - 1, index))];
  }
  const targetPeople = activeCount >= 2 ? 2 : 1;
  return POSES_SELFIE.find((p) => p.people === targetPeople) ?? POSES_SELFIE[0];
}

export function pickTemplate(
  activeCount: number,
  _anchor: AnchorType | null,
  shot: 'full' | 'selfie' = 'full',
  vibe: PoseVibe = 'casual',
  index = 0,
  framing?: FramingKind,
): PoseTemplate {
  if (shot === 'selfie') {
    return pickTemplateSelfie(activeCount, vibe, index, framing);
  }
  const list = getPosesForVibe('full', vibe, framing);
  if (list.length > 0) {
    return list[Math.max(0, Math.min(list.length - 1, index))];
  }
  const targetPeople = activeCount >= 2 ? 2 : 1;
  return POSES.find((p) => p.people === targetPeople) ?? POSES[0];
}
