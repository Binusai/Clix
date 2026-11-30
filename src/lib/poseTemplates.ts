import type { PoseVibe } from '../store/useAppStore';
import type { FramingKind } from './framingAnalyzer';

export type AnchorType = 'bike' | 'arch' | 'tree' | 'bench' | 'none';
export type ExpressionTarget =
  | 'smile'
  | 'smirk'
  | 'soft_gaze'
  | 'pout'
  | 'wink'
  | 'laugh'
  | 'surprise';
export type HandGesture =
  | 'none'
  | 'hair'
  | 'cheek'
  | 'chin'
  | 'cover'
  | 'peace'
  | 'wave'
  | 'heart'
  | 'glasses'
  | 'collar'
  | 'shush'
  | 'highfive'
  | 'shade';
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
  targetYawDir: 'center' | 'left' | 'right';
  targetExpression: ExpressionTarget;
  expressionLabel: string;
  requiresHand: boolean;
  handGesture: HandGesture;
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
  return Math.max(0.06, Math.min(0.94, v));
}

function buildSelfiePerson(
  cx: number,
  headY: number,
  tiltDeg: number,
  gesture: HandGesture,
): Array<TemplatePoint | undefined> {
  const tiltOffset = (tiltDeg / 15) * 0.025;
  const earDeltaY = (tiltDeg / 15) * 0.022;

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

  if (gesture === 'cheek') {
    base[14] = { x: clamp01(cx + 0.19), y: headY + 0.28 };
    base[16] = { x: clamp01(cx + 0.09), y: headY + 0.04 };
  } else if (gesture === 'chin') {
    base[14] = { x: clamp01(cx + 0.16), y: headY + 0.32 };
    base[16] = { x: clamp01(cx + 0.02), y: headY + 0.10 };
  } else if (gesture === 'peace') {
    base[14] = { x: clamp01(cx + 0.21), y: headY + 0.24 };
    base[16] = { x: clamp01(cx + 0.15), y: headY - 0.02 };
  } else if (gesture === 'hair') {
    base[14] = { x: clamp01(cx + 0.22), y: headY + 0.12 };
    base[16] = { x: clamp01(cx + 0.12), y: headY - 0.10 };
  } else if (gesture === 'cover') {
    base[14] = { x: clamp01(cx + 0.15), y: headY + 0.22 };
    base[16] = { x: clamp01(cx + 0.04), y: headY - 0.01 };
  } else if (gesture === 'wave' || gesture === 'highfive') {
    base[14] = { x: clamp01(cx + 0.23), y: headY + 0.20 };
    base[16] = { x: clamp01(cx + 0.24), y: headY - 0.02 };
  } else if (gesture === 'heart') {
    base[13] = { x: clamp01(cx - 0.17), y: headY + 0.34 };
    base[14] = { x: clamp01(cx + 0.17), y: headY + 0.34 };
    base[15] = { x: clamp01(cx - 0.03), y: headY + 0.15 };
    base[16] = { x: clamp01(cx + 0.03), y: headY + 0.15 };
  } else if (gesture === 'glasses' || gesture === 'shade') {
    base[14] = { x: clamp01(cx + 0.20), y: headY + 0.18 };
    base[16] = { x: clamp01(cx + 0.08), y: headY - 0.06 };
  } else if (gesture === 'collar') {
    base[13] = { x: clamp01(cx - 0.16), y: headY + 0.35 };
    base[15] = { x: clamp01(cx - 0.05), y: headY + 0.22 };
  } else if (gesture === 'shush') {
    base[14] = { x: clamp01(cx + 0.14), y: headY + 0.28 };
    base[16] = { x: clamp01(cx + 0.01), y: headY + 0.06 };
  }

  return makeSkeleton(base);
}

function buildFullPerson(
  cx: number,
  tiltDeg: number,
  handMode: 'relaxed' | 'crossed' | 'hip' | 'wave' | 'chin' | 'open' | 'walk' | 'pocket' | 'sit',
): Array<TemplatePoint | undefined> {
  const isSit = handMode === 'sit';
  const topY = isSit ? 0.24 : 0.16;
  const s = 0.96;
  const lean = (tiltDeg / 15) * 0.02;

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
  }

  return makeSkeleton(base);
}

function makeSelfiePose(
  id: string,
  label: string,
  vibe: PoseVibe,
  opts: {
    people?: 1 | 2;
    cx1?: number;
    cx2?: number;
    tiltDeg?: number;
    yaw?: 'center' | 'left' | 'right';
    expression: ExpressionTarget;
    expressionLabel: string;
    gesture?: HandGesture;
  },
): PoseTemplate {
  const people = opts.people ?? 1;
  const cx1 = opts.cx1 ?? 0.5;
  const tiltDeg = opts.tiltDeg ?? 0;
  const gesture = opts.gesture ?? 'none';
  const requiresHand = gesture !== 'none';

  const skeletons = [buildSelfiePerson(cx1, 0.37, tiltDeg, gesture)];
  if (people === 2) {
    skeletons.push(buildSelfiePerson(opts.cx2 ?? 0.62, 0.37, -tiltDeg, 'none'));
  }

  return {
    id,
    label,
    anchor: 'none',
    people,
    vibe,
    framing: requiresHand ? 'half' : 'face',
    targetTiltDeg: tiltDeg,
    targetYawDir: opts.yaw ?? 'center',
    targetExpression: opts.expression,
    expressionLabel: opts.expressionLabel,
    requiresHand,
    handGesture: gesture,
    centerX: cx1,
    skeletons,
  };
}

function makeFullPose(
  id: string,
  label: string,
  vibe: PoseVibe,
  opts: {
    people?: 1 | 2;
    cx1?: number;
    cx2?: number;
    tiltDeg?: number;
    expression: ExpressionTarget;
    expressionLabel: string;
    handMode: 'relaxed' | 'crossed' | 'hip' | 'wave' | 'chin' | 'open' | 'walk' | 'pocket' | 'sit';
  },
): PoseTemplate {
  const people = opts.people ?? 1;
  const cx1 = opts.cx1 ?? 0.5;
  const tiltDeg = opts.tiltDeg ?? 0;
  const isSit = opts.handMode === 'sit';

  const skeletons = [buildFullPerson(cx1, tiltDeg, opts.handMode)];
  if (people === 2) {
    skeletons.push(buildFullPerson(opts.cx2 ?? 0.64, -tiltDeg, opts.handMode));
  }

  return {
    id,
    label,
    anchor: 'none',
    people,
    vibe,
    framing: isSit ? 'sitting' : 'full',
    targetTiltDeg: tiltDeg,
    targetYawDir: 'center',
    targetExpression: opts.expression,
    expressionLabel: opts.expressionLabel,
    requiresHand: opts.handMode === 'chin' || opts.handMode === 'wave' || opts.handMode === 'crossed',
    handGesture: opts.handMode === 'chin' ? 'chin' : opts.handMode === 'wave' ? 'wave' : 'none',
    centerX: cx1,
    skeletons,
  };
}

// 60 completely distinct Selfie poses (10 per category × 6 categories).
export const SELFIE_POSES_BY_VIBE: Record<PoseVibe, PoseTemplate[]> = {
  professional: [
    makeSelfiePose('sp-1', 'Executive Smile', 'professional', { expression: 'smile', expressionLabel: 'Warm Smile' }),
    makeSelfiePose('sp-2', 'Soft Smirk', 'professional', { tiltDeg: 6, expression: 'smirk', expressionLabel: 'Micro-Smirk' }),
    makeSelfiePose('sp-3', 'Thoughtful Chin', 'professional', { expression: 'soft_gaze', expressionLabel: 'Soft Gaze', gesture: 'chin' }),
    makeSelfiePose('sp-4', 'Side Glance', 'professional', { yaw: 'right', tiltDeg: 6, expression: 'soft_gaze', expressionLabel: 'Side Look' }),
    makeSelfiePose('sp-5', 'Collar Fix', 'professional', { expression: 'smile', expressionLabel: 'Warm Smile', gesture: 'collar' }),
    makeSelfiePose('sp-6', 'Founder Look', 'professional', { expression: 'soft_gaze', expressionLabel: 'Composed' }),
    makeSelfiePose('sp-7', 'Tilt Right 10°', 'professional', { tiltDeg: 10, expression: 'smirk', expressionLabel: 'Soft Smirk' }),
    makeSelfiePose('sp-8', 'Glasses Touch', 'professional', { expression: 'smirk', expressionLabel: 'Smart Smirk', gesture: 'glasses' }),
    makeSelfiePose('sp-9', 'Left Angle', 'professional', { yaw: 'left', tiltDeg: -8, expression: 'smile', expressionLabel: 'Warm Smile' }),
    makeSelfiePose('sp-10', 'Keynote Laugh', 'professional', { expression: 'laugh', expressionLabel: 'Big Laugh' }),
  ],
  friends: [
    makeSelfiePose('sf-1', 'Heads Together', 'friends', { people: 2, cx1: 0.38, cx2: 0.62, tiltDeg: 6, expression: 'smile', expressionLabel: 'Warm Smile' }),
    makeSelfiePose('sf-2', 'Double Peace', 'friends', { people: 2, cx1: 0.37, cx2: 0.63, expression: 'smile', expressionLabel: 'Peace Smile', gesture: 'peace' }),
    makeSelfiePose('sf-3', 'Squad Laugh', 'friends', { people: 2, cx1: 0.36, cx2: 0.64, expression: 'laugh', expressionLabel: 'Candid Laugh' }),
    makeSelfiePose('sf-4', 'Bestie Wink', 'friends', { people: 2, cx1: 0.39, cx2: 0.61, tiltDeg: -8, expression: 'wink', expressionLabel: 'Playful Wink' }),
    makeSelfiePose('sf-5', 'Friendly Wave', 'friends', { people: 2, cx1: 0.36, cx2: 0.64, expression: 'smile', expressionLabel: 'Happy Wave', gesture: 'wave' }),
    makeSelfiePose('sf-6', 'Cheek Lean', 'friends', { people: 2, cx1: 0.41, cx2: 0.59, tiltDeg: 10, expression: 'smile', expressionLabel: 'Warm Smile', gesture: 'cheek' }),
    makeSelfiePose('sf-7', 'Silly Pout', 'friends', { people: 2, cx1: 0.38, cx2: 0.62, expression: 'pout', expressionLabel: 'Gen-Z Pout' }),
    makeSelfiePose('sf-8', 'High Five', 'friends', { people: 2, cx1: 0.37, cx2: 0.63, expression: 'laugh', expressionLabel: 'Big Laugh', gesture: 'highfive' }),
    makeSelfiePose('sf-9', 'Duo Smirk', 'friends', { people: 2, cx1: 0.38, cx2: 0.62, tiltDeg: -8, expression: 'smirk', expressionLabel: 'Cool Smirk' }),
    makeSelfiePose('sf-10', 'Whoa Surprise', 'friends', { people: 2, cx1: 0.38, cx2: 0.62, expression: 'surprise', expressionLabel: 'Playful Gasp' }),
  ],
  casual: [
    makeSelfiePose('sc-1', 'Easy Smile', 'casual', { expression: 'smile', expressionLabel: 'Warm Smile' }),
    makeSelfiePose('sc-2', 'Peace Sign', 'casual', { tiltDeg: 8, expression: 'smile', expressionLabel: 'Warm Smile', gesture: 'peace' }),
    makeSelfiePose('sc-3', 'Chin Prop', 'casual', { tiltDeg: -6, expression: 'smirk', expressionLabel: 'Micro-Smirk', gesture: 'chin' }),
    makeSelfiePose('sc-4', 'Playful Wink', 'casual', { tiltDeg: -10, expression: 'wink', expressionLabel: 'Playful Wink' }),
    makeSelfiePose('sc-5', 'Micro-Smirk', 'casual', { tiltDeg: 8, expression: 'smirk', expressionLabel: 'Micro-Smirk' }),
    makeSelfiePose('sc-6', 'Shush Finger', 'casual', { expression: 'smirk', expressionLabel: 'Playful Shh', gesture: 'shush' }),
    makeSelfiePose('sc-7', 'Casual Wave', 'casual', { expression: 'smile', expressionLabel: 'Warm Smile', gesture: 'wave' }),
    makeSelfiePose('sc-8', 'Tilt Left 12°', 'casual', { tiltDeg: -12, expression: 'smile', expressionLabel: 'Warm Smile' }),
    makeSelfiePose('sc-9', 'Big Grin', 'casual', { expression: 'laugh', expressionLabel: 'Big Grin' }),
    makeSelfiePose('sc-10', 'Chill Unposed', 'casual', { yaw: 'left', expression: 'soft_gaze', expressionLabel: 'Relaxed Look' }),
  ],
  romantic: [
    makeSelfiePose('sr-1', 'Close Tilt', 'romantic', { people: 2, cx1: 0.42, cx2: 0.58, tiltDeg: 8, expression: 'smile', expressionLabel: 'Warm Smile' }),
    makeSelfiePose('sr-2', 'Half-Heart', 'romantic', { people: 2, cx1: 0.40, cx2: 0.60, expression: 'smile', expressionLabel: 'Heart Hands', gesture: 'heart' }),
    makeSelfiePose('sr-3', 'Soft Gaze', 'romantic', { people: 2, cx1: 0.41, cx2: 0.59, expression: 'soft_gaze', expressionLabel: 'Soft Gaze' }),
    makeSelfiePose('sr-4', 'Forehead Lean', 'romantic', { people: 2, cx1: 0.43, cx2: 0.57, tiltDeg: 12, expression: 'smirk', expressionLabel: 'Sweet Smirk' }),
    makeSelfiePose('sr-5', 'Sweet Cheek', 'romantic', { people: 2, cx1: 0.41, cx2: 0.59, expression: 'smile', expressionLabel: 'Warm Smile', gesture: 'cheek' }),
    makeSelfiePose('sr-6', 'Blush Laugh', 'romantic', { people: 2, cx1: 0.40, cx2: 0.60, tiltDeg: -8, expression: 'laugh', expressionLabel: 'Candid Laugh' }),
    makeSelfiePose('sr-7', 'Sweet Pout', 'romantic', { people: 2, cx1: 0.42, cx2: 0.58, expression: 'pout', expressionLabel: 'Kiss Pout' }),
    makeSelfiePose('sr-8', 'Dreamy Chin', 'romantic', { people: 2, cx1: 0.41, cx2: 0.59, expression: 'soft_gaze', expressionLabel: 'Dreamy', gesture: 'chin' }),
    makeSelfiePose('sr-9', 'Cozy Glance', 'romantic', { people: 2, cx1: 0.42, cx2: 0.58, yaw: 'right', expression: 'smile', expressionLabel: 'Side Smile' }),
    makeSelfiePose('sr-10', 'Wink Together', 'romantic', { people: 2, cx1: 0.41, cx2: 0.59, expression: 'wink', expressionLabel: 'Playful Wink' }),
  ],
  nature: [
    makeSelfiePose('sn-1', 'Sunlit Gaze', 'nature', { tiltDeg: 8, expression: 'soft_gaze', expressionLabel: 'Soft Gaze' }),
    makeSelfiePose('sn-2', 'Breeze Hair', 'nature', { expression: 'smile', expressionLabel: 'Warm Smile', gesture: 'hair' }),
    makeSelfiePose('sn-3', 'Sky Look', 'nature', { tiltDeg: -10, expression: 'soft_gaze', expressionLabel: 'Skyward' }),
    makeSelfiePose('sn-4', 'Park Laugh', 'nature', { expression: 'laugh', expressionLabel: 'Candid Laugh' }),
    makeSelfiePose('sn-5', 'Sun Shade', 'nature', { expression: 'smirk', expressionLabel: 'Soft Smirk', gesture: 'shade' }),
    makeSelfiePose('sn-6', 'Meadow Smile', 'nature', { tiltDeg: 6, expression: 'smile', expressionLabel: 'Warm Smile' }),
    makeSelfiePose('sn-7', 'Horizon Look', 'nature', { yaw: 'left', expression: 'soft_gaze', expressionLabel: 'Horizon Gaze' }),
    makeSelfiePose('sn-8', 'Flower Chin', 'nature', { expression: 'smile', expressionLabel: 'Sweet Smile', gesture: 'chin' }),
    makeSelfiePose('sn-9', 'Trail Wave', 'nature', { expression: 'laugh', expressionLabel: 'Upbeat Wave', gesture: 'wave' }),
    makeSelfiePose('sn-10', 'Calm Breeze', 'nature', { yaw: 'right', tiltDeg: -6, expression: 'smirk', expressionLabel: 'Peaceful' }),
  ],
  aesthetic: [
    makeSelfiePose('sa-1', 'Tuck Hair', 'aesthetic', { tiltDeg: -8, expression: 'soft_gaze', expressionLabel: 'Soft Gaze', gesture: 'hair' }),
    makeSelfiePose('sa-2', 'Cover Half Face', 'aesthetic', { tiltDeg: 8, expression: 'soft_gaze', expressionLabel: 'Mysterious', gesture: 'cover' }),
    makeSelfiePose('sa-3', 'Gen-Z Pout', 'aesthetic', { tiltDeg: -10, expression: 'pout', expressionLabel: 'Gen-Z Pout' }),
    makeSelfiePose('sa-4', 'Unbothered', 'aesthetic', { tiltDeg: 10, expression: 'soft_gaze', expressionLabel: 'Unbothered' }),
    makeSelfiePose('sa-5', 'Over Shoulder', 'aesthetic', { yaw: 'right', tiltDeg: 10, expression: 'smirk', expressionLabel: 'Side Smirk' }),
    makeSelfiePose('sa-6', 'Jawline 14°', 'aesthetic', { yaw: 'left', tiltDeg: -14, expression: 'soft_gaze', expressionLabel: 'Sharp Jaw' }),
    makeSelfiePose('sa-7', 'Hand on Cheek', 'aesthetic', { tiltDeg: 8, expression: 'smirk', expressionLabel: 'Soft Smirk', gesture: 'cheek' }),
    makeSelfiePose('sa-8', 'Y2K Peace', 'aesthetic', { tiltDeg: -10, expression: 'wink', expressionLabel: 'Y2K Wink', gesture: 'peace' }),
    makeSelfiePose('sa-9', 'Editorial Chin', 'aesthetic', { expression: 'pout', expressionLabel: 'Editorial', gesture: 'chin' }),
    makeSelfiePose('sa-10', 'Film Laugh', 'aesthetic', { expression: 'laugh', expressionLabel: 'Candid Film' }),
  ],
};

// 60 completely distinct Full-Body / Back-Camera poses (10 per category × 6 categories).
export const FULL_POSES_BY_VIBE: Record<PoseVibe, PoseTemplate[]> = {
  professional: [
    makeFullPose('fp-1', 'CEO Stance', 'professional', { expression: 'smile', expressionLabel: 'Warm Smile', handMode: 'crossed' }),
    makeFullPose('fp-2', 'Pocket Exec', 'professional', { cx1: 0.38, expression: 'smirk', expressionLabel: 'Soft Smirk', handMode: 'pocket' }),
    makeFullPose('fp-3', 'Power Hip', 'professional', { cx1: 0.62, expression: 'smile', expressionLabel: 'Warm Smile', handMode: 'hip' }),
    makeFullPose('fp-4', 'Seated Pro', 'professional', { expression: 'smile', expressionLabel: 'Warm Smile', handMode: 'sit' }),
    makeFullPose('fp-5', 'Keynote Open', 'professional', { expression: 'smile', expressionLabel: 'Warm Smile', handMode: 'open' }),
    makeFullPose('fp-6', 'Boardroom Walk', 'professional', { expression: 'smirk', expressionLabel: 'Soft Smirk', handMode: 'walk' }),
    makeFullPose('fp-7', 'Founder Chin', 'professional', { expression: 'soft_gaze', expressionLabel: 'Soft Gaze', handMode: 'chin' }),
    makeFullPose('fp-8', 'Friendly Wave', 'professional', { expression: 'smile', expressionLabel: 'Warm Smile', handMode: 'wave' }),
    makeFullPose('fp-9', 'Studio Classic', 'professional', { expression: 'smile', expressionLabel: 'Warm Smile', handMode: 'relaxed' }),
    makeFullPose('fp-10', 'Editorial Lean', 'professional', { cx1: 0.36, tiltDeg: 8, expression: 'soft_gaze', expressionLabel: 'Composed', handMode: 'crossed' }),
  ],
  friends: [
    makeFullPose('ff-1', 'Two Friends', 'friends', { people: 2, cx1: 0.35, cx2: 0.65, expression: 'smile', expressionLabel: 'Warm Smile', handMode: 'relaxed' }),
    makeFullPose('ff-2', 'Squad Wave', 'friends', { people: 2, cx1: 0.35, cx2: 0.65, expression: 'laugh', expressionLabel: 'Candid Laugh', handMode: 'wave' }),
    makeFullPose('ff-3', 'City Walk', 'friends', { people: 2, cx1: 0.35, cx2: 0.65, expression: 'laugh', expressionLabel: 'Candid Laugh', handMode: 'walk' }),
    makeFullPose('ff-4', 'Bench Chill', 'friends', { people: 2, cx1: 0.36, cx2: 0.64, expression: 'smile', expressionLabel: 'Warm Smile', handMode: 'sit' }),
    makeFullPose('ff-5', 'Cool Cross', 'friends', { people: 2, cx1: 0.36, cx2: 0.64, expression: 'smirk', expressionLabel: 'Soft Smirk', handMode: 'crossed' }),
    makeFullPose('ff-6', 'Hip & Chill', 'friends', { people: 2, cx1: 0.35, cx2: 0.65, expression: 'wink', expressionLabel: 'Playful Wink', handMode: 'hip' }),
    makeFullPose('ff-7', 'Open Arms', 'friends', { people: 2, cx1: 0.35, cx2: 0.65, expression: 'laugh', expressionLabel: 'Candid Laugh', handMode: 'open' }),
    makeFullPose('ff-8', 'Pocket Crew', 'friends', { people: 2, cx1: 0.36, cx2: 0.64, expression: 'smile', expressionLabel: 'Warm Smile', handMode: 'pocket' }),
    makeFullPose('ff-9', 'Think Pair', 'friends', { people: 2, cx1: 0.37, cx2: 0.63, expression: 'smirk', expressionLabel: 'Micro-Smirk', handMode: 'chin' }),
    makeFullPose('ff-10', 'Left Duo', 'friends', { people: 2, cx1: 0.30, cx2: 0.56, expression: 'smile', expressionLabel: 'Warm Smile', handMode: 'relaxed' }),
  ],
  casual: [
    makeFullPose('fc-1', 'Wall Lean', 'casual', { cx1: 0.36, tiltDeg: 8, expression: 'smirk', expressionLabel: 'Soft Smirk', handMode: 'pocket' }),
    makeFullPose('fc-2', 'Candid Walk', 'casual', { cx1: 0.64, expression: 'smile', expressionLabel: 'Warm Smile', handMode: 'walk' }),
    makeFullPose('fc-3', 'Easy Wave', 'casual', { expression: 'laugh', expressionLabel: 'Candid Laugh', handMode: 'wave' }),
    makeFullPose('fc-4', 'Bench Sit', 'casual', { expression: 'soft_gaze', expressionLabel: 'Soft Gaze', handMode: 'sit' }),
    makeFullPose('fc-5', 'Street Cross', 'casual', { expression: 'smirk', expressionLabel: 'Micro-Smirk', handMode: 'crossed' }),
    makeFullPose('fc-6', 'Cool Hip', 'casual', { expression: 'wink', expressionLabel: 'Playful Wink', handMode: 'hip' }),
    makeFullPose('fc-7', 'Open Stance', 'casual', { expression: 'smile', expressionLabel: 'Warm Smile', handMode: 'open' }),
    makeFullPose('fc-8', 'Chin Think', 'casual', { expression: 'pout', expressionLabel: 'Gen-Z Pout', handMode: 'chin' }),
    makeFullPose('fc-9', 'Weekend Chill', 'casual', { expression: 'smile', expressionLabel: 'Warm Smile', handMode: 'relaxed' }),
    makeFullPose('fc-10', 'Left Stride', 'casual', { cx1: 0.35, expression: 'laugh', expressionLabel: 'Big Laugh', handMode: 'walk' }),
  ],
  romantic: [
    makeFullPose('fr-1', 'Couple Close', 'romantic', { people: 2, cx1: 0.41, cx2: 0.59, tiltDeg: 8, expression: 'smile', expressionLabel: 'Warm Smile', handMode: 'relaxed' }),
    makeFullPose('fr-2', 'Walk & Hold', 'romantic', { people: 2, cx1: 0.38, cx2: 0.62, expression: 'laugh', expressionLabel: 'Candid Laugh', handMode: 'walk' }),
    makeFullPose('fr-3', 'Sunset Frame', 'romantic', { people: 2, cx1: 0.34, cx2: 0.52, expression: 'soft_gaze', expressionLabel: 'Soft Gaze', handMode: 'open' }),
    makeFullPose('fr-4', 'Bench Duo', 'romantic', { people: 2, cx1: 0.40, cx2: 0.60, expression: 'smile', expressionLabel: 'Warm Smile', handMode: 'sit' }),
    makeFullPose('fr-5', 'Sweet Lean', 'romantic', { people: 2, cx1: 0.42, cx2: 0.58, tiltDeg: 10, expression: 'smirk', expressionLabel: 'Sweet Smirk', handMode: 'pocket' }),
    makeFullPose('fr-6', 'Arch Duo', 'romantic', { people: 2, cx1: 0.40, cx2: 0.60, expression: 'smile', expressionLabel: 'Warm Smile', handMode: 'hip' }),
    makeFullPose('fr-7', 'Playful Wave', 'romantic', { people: 2, cx1: 0.39, cx2: 0.61, expression: 'wink', expressionLabel: 'Playful Wink', handMode: 'wave' }),
    makeFullPose('fr-8', 'Quiet Moment', 'romantic', { people: 2, cx1: 0.42, cx2: 0.58, expression: 'soft_gaze', expressionLabel: 'Dreamy', handMode: 'chin' }),
    makeFullPose('fr-9', 'Together Cross', 'romantic', { people: 2, cx1: 0.41, cx2: 0.59, expression: 'smile', expressionLabel: 'Warm Smile', handMode: 'crossed' }),
    makeFullPose('fr-10', 'Right Duo', 'romantic', { people: 2, cx1: 0.48, cx2: 0.66, expression: 'laugh', expressionLabel: 'Candid Laugh', handMode: 'relaxed' }),
  ],
  nature: [
    makeFullPose('fn-1', 'Open Horizon', 'nature', { cx1: 0.35, expression: 'soft_gaze', expressionLabel: 'Soft Gaze', handMode: 'open' }),
    makeFullPose('fn-2', 'Trail Stride', 'nature', { cx1: 0.65, expression: 'smile', expressionLabel: 'Warm Smile', handMode: 'walk' }),
    makeFullPose('fn-3', 'Summit Wave', 'nature', { expression: 'laugh', expressionLabel: 'Candid Laugh', handMode: 'wave' }),
    makeFullPose('fn-4', 'Rock Sit', 'nature', { cx1: 0.38, expression: 'soft_gaze', expressionLabel: 'Soft Gaze', handMode: 'sit' }),
    makeFullPose('fn-5', 'Tree Lean', 'nature', { cx1: 0.34, tiltDeg: 10, expression: 'smirk', expressionLabel: 'Micro-Smirk', handMode: 'pocket' }),
    makeFullPose('fn-6', 'Look Out', 'nature', { cx1: 0.64, expression: 'soft_gaze', expressionLabel: 'Horizon Look', handMode: 'hip' }),
    makeFullPose('fn-7', 'Calm Pause', 'nature', { expression: 'smile', expressionLabel: 'Warm Smile', handMode: 'chin' }),
    makeFullPose('fn-8', 'Meadow Cross', 'nature', { expression: 'smirk', expressionLabel: 'Peaceful', handMode: 'crossed' }),
    makeFullPose('fn-9', 'Outdoor Chill', 'nature', { expression: 'smile', expressionLabel: 'Warm Smile', handMode: 'relaxed' }),
    makeFullPose('fn-10', 'Breeze Walk', 'nature', { cx1: 0.50, expression: 'laugh', expressionLabel: 'Big Laugh', handMode: 'walk' }),
  ],
  aesthetic: [
    makeFullPose('fa-1', 'Editorial Arch', 'aesthetic', { cx1: 0.35, tiltDeg: 10, expression: 'soft_gaze', expressionLabel: 'Soft Gaze', handMode: 'chin' }),
    makeFullPose('fa-2', 'Model Cross', 'aesthetic', { cx1: 0.65, tiltDeg: -10, expression: 'pout', expressionLabel: 'Gen-Z Pout', handMode: 'crossed' }),
    makeFullPose('fa-3', 'Hip Contour', 'aesthetic', { cx1: 0.36, expression: 'smirk', expressionLabel: 'Soft Smirk', handMode: 'hip' }),
    makeFullPose('fa-4', 'Floor Sit', 'aesthetic', { cx1: 0.62, expression: 'soft_gaze', expressionLabel: 'Soft Gaze', handMode: 'sit' }),
    makeFullPose('fa-5', 'Runway Walk', 'aesthetic', { expression: 'soft_gaze', expressionLabel: 'Runway', handMode: 'walk' }),
    makeFullPose('fa-6', 'Curb Lean', 'aesthetic', { cx1: 0.34, tiltDeg: 12, expression: 'smirk', expressionLabel: 'Unbothered', handMode: 'pocket' }),
    makeFullPose('fa-7', 'High Reach', 'aesthetic', { expression: 'wink', expressionLabel: 'Playful Wink', handMode: 'wave' }),
    makeFullPose('fa-8', 'Wide Editorial', 'aesthetic', { expression: 'soft_gaze', expressionLabel: 'Minimal', handMode: 'open' }),
    makeFullPose('fa-9', 'Lookbook Calm', 'aesthetic', { cx1: 0.64, expression: 'pout', expressionLabel: 'Gen-Z Pout', handMode: 'relaxed' }),
    makeFullPose('fa-10', 'Studio Sit', 'aesthetic', { cx1: 0.38, expression: 'smirk', expressionLabel: 'Editorial', handMode: 'sit' }),
  ],
};

export const POSES_SELFIE: PoseTemplate[] = Object.values(SELFIE_POSES_BY_VIBE).flat();
export const POSES: PoseTemplate[] = Object.values(FULL_POSES_BY_VIBE).flat();

export function getPosesForVibe(
  shot: 'full' | 'selfie',
  vibe: PoseVibe,
  _framing?: FramingKind,
): PoseTemplate[] {
  return shot === 'selfie' ? SELFIE_POSES_BY_VIBE[vibe] : FULL_POSES_BY_VIBE[vibe];
}

export function pickTemplateSelfie(
  activeCount: number,
  vibe: PoseVibe = 'casual',
  index = 0,
): PoseTemplate {
  const list = SELFIE_POSES_BY_VIBE[vibe];
  if (list && list.length > 0) {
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
): PoseTemplate {
  if (shot === 'selfie') {
    return pickTemplateSelfie(activeCount, vibe, index);
  }
  const list = FULL_POSES_BY_VIBE[vibe];
  if (list && list.length > 0) {
    return list[Math.max(0, Math.min(list.length - 1, index))];
  }
  const targetPeople = activeCount >= 2 ? 2 : 1;
  return POSES.find((p) => p.people === targetPeople) ?? POSES[0];
}
