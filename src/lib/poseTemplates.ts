import type {
  AutoSubFilter,
  FriendsGroupSize,
  PoseVibe,
} from '../store/useAppStore';
import type { FramingKind } from './framingAnalyzer';
import type { DetectedSceneInfo } from './sceneDetector';

export type AnchorType =
  | 'bike'
  | 'arch'
  | 'tree'
  | 'bench'
  | 'car'
  | 'mountain'
  | 'stairs'
  | 'specs'
  | 'pet'
  | 'none';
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
  people: number;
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
    anchor?: AnchorType;
    people?: number;
    cx1?: number;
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

  const skeletons: Array<Array<TemplatePoint | undefined>> = [];
  for (let i = 0; i < people; i++) {
    const x = people === 1 ? cx1 : 0.2 + (i / Math.max(1, people - 1)) * 0.6;
    skeletons.push(buildSelfiePerson(x, 0.37, i % 2 === 0 ? tiltDeg : -tiltDeg, i === 0 ? gesture : 'none'));
  }

  return {
    id,
    label,
    anchor: opts.anchor ?? 'none',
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
    anchor?: AnchorType;
    people?: number;
    cx1?: number;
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

  const skeletons: Array<Array<TemplatePoint | undefined>> = [];
  for (let i = 0; i < people; i++) {
    const x = people === 1 ? cx1 : 0.18 + (i / Math.max(1, people - 1)) * 0.64;
    skeletons.push(buildFullPerson(x, i % 2 === 0 ? tiltDeg : -tiltDeg, opts.handMode));
  }

  return {
    id,
    label,
    anchor: opts.anchor ?? 'none',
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

function countFromFriendsSize(size: FriendsGroupSize): number {
  if (size === '2') return 2;
  if (size === '3') return 3;
  if (size === '4') return 4;
  if (size === '5') return 5;
  return 6;
}

function buildFriendsPosesForSize(
  shot: 'selfie' | 'full',
  size: FriendsGroupSize,
): PoseTemplate[] {
  const count = countFromFriendsSize(size);
  const tag = size === '5+' ? '5+' : `${count}`;
  if (shot === 'selfie') {
    return [
      makeSelfiePose(`sf-${tag}-1`, 'Huddle Smile', 'friends', { people: count, tiltDeg: 6, expression: 'smile', expressionLabel: 'Warm Smile' }),
      makeSelfiePose(`sf-${tag}-2`, 'Peace Squad', 'friends', { people: count, expression: 'smile', expressionLabel: 'Peace Smile', gesture: 'peace' }),
      makeSelfiePose(`sf-${tag}-3`, 'Big Laugh', 'friends', { people: count, expression: 'laugh', expressionLabel: 'Candid Laugh' }),
      makeSelfiePose(`sf-${tag}-4`, 'Group Wave', 'friends', { people: count, expression: 'smile', expressionLabel: 'Happy Wave', gesture: 'wave' }),
      makeSelfiePose(`sf-${tag}-5`, 'Bestie Wink', 'friends', { people: count, tiltDeg: -8, expression: 'wink', expressionLabel: 'Playful Wink' }),
      makeSelfiePose(`sf-${tag}-6`, 'Cheek Lean', 'friends', { people: count, tiltDeg: 8, expression: 'smile', expressionLabel: 'Warm Smile', gesture: 'cheek' }),
      makeSelfiePose(`sf-${tag}-7`, 'Silly Pout', 'friends', { people: count, expression: 'pout', expressionLabel: 'Gen-Z Pout' }),
      makeSelfiePose(`sf-${tag}-8`, 'High Five', 'friends', { people: count, expression: 'laugh', expressionLabel: 'Big Laugh', gesture: 'highfive' }),
      makeSelfiePose(`sf-${tag}-9`, 'Cool Smirk', 'friends', { people: count, tiltDeg: -6, expression: 'smirk', expressionLabel: 'Cool Smirk' }),
      makeSelfiePose(`sf-${tag}-10`, 'Whoa Gasp', 'friends', { people: count, expression: 'surprise', expressionLabel: 'Playful Gasp' }),
    ];
  }

  return [
    makeFullPose(`ff-${tag}-1`, 'V-Formation', 'friends', { people: count, expression: 'smile', expressionLabel: 'Warm Smile', handMode: 'relaxed' }),
    makeFullPose(`ff-${tag}-2`, 'Squad Wave', 'friends', { people: count, expression: 'laugh', expressionLabel: 'Candid Laugh', handMode: 'wave' }),
    makeFullPose(`ff-${tag}-3`, 'Street Walk', 'friends', { people: count, expression: 'laugh', expressionLabel: 'Candid Laugh', handMode: 'walk' }),
    makeFullPose(`ff-${tag}-4`, 'Bench Row', 'friends', { people: count, expression: 'smile', expressionLabel: 'Warm Smile', handMode: 'sit' }),
    makeFullPose(`ff-${tag}-5`, 'Cool Cross', 'friends', { people: count, expression: 'smirk', expressionLabel: 'Soft Smirk', handMode: 'crossed' }),
    makeFullPose(`ff-${tag}-6`, 'Hip Crew', 'friends', { people: count, expression: 'wink', expressionLabel: 'Playful Wink', handMode: 'hip' }),
    makeFullPose(`ff-${tag}-7`, 'Open Arms', 'friends', { people: count, expression: 'laugh', expressionLabel: 'Big Laugh', handMode: 'open' }),
    makeFullPose(`ff-${tag}-8`, 'Pocket Stand', 'friends', { people: count, expression: 'smile', expressionLabel: 'Warm Smile', handMode: 'pocket' }),
    makeFullPose(`ff-${tag}-9`, 'Staggered Chill', 'friends', { people: count, tiltDeg: 6, expression: 'smirk', expressionLabel: 'Micro-Smirk', handMode: 'chin' }),
    makeFullPose(`ff-${tag}-10`, 'Circle Huddle', 'friends', { people: count, expression: 'smile', expressionLabel: 'Warm Smile', handMode: 'relaxed' }),
  ];
}

// Back Camera Auto scene/prop poses.
export const AUTO_SCENE_POSES: PoseTemplate[] = [
  // Bike poses
  makeFullPose('auto-bike-1', 'Bike Lean', 'auto', { anchor: 'bike', cx1: 0.42, tiltDeg: 8, expression: 'smirk', expressionLabel: 'Cool Smirk', handMode: 'pocket' }),
  makeFullPose('auto-bike-2', 'Handlebar Sit', 'auto', { anchor: 'bike', cx1: 0.50, expression: 'smile', expressionLabel: 'Warm Smile', handMode: 'sit' }),
  makeFullPose('auto-bike-3', 'Beside Bike', 'auto', { anchor: 'bike', cx1: 0.36, expression: 'soft_gaze', expressionLabel: 'Rider Gaze', handMode: 'hip' }),
  makeFullPose('auto-bike-4', 'Rider Cross', 'auto', { anchor: 'bike', cx1: 0.58, tiltDeg: -6, expression: 'smirk', expressionLabel: 'Bold Smirk', handMode: 'crossed' }),
  makeFullPose('auto-bike-5', 'Rider Duo', 'auto', { anchor: 'bike', people: 2, expression: 'laugh', expressionLabel: 'Candid Laugh', handMode: 'relaxed' }),

  // Bench poses
  makeFullPose('auto-bench-1', 'Bench Chill', 'auto', { anchor: 'bench', expression: 'smile', expressionLabel: 'Warm Smile', handMode: 'sit' }),
  makeFullPose('auto-bench-2', 'Bench Lean', 'auto', { anchor: 'bench', tiltDeg: 8, expression: 'soft_gaze', expressionLabel: 'Soft Gaze', handMode: 'chin' }),
  makeFullPose('auto-bench-3', 'Bench Duo', 'auto', { anchor: 'bench', people: 2, expression: 'laugh', expressionLabel: 'Candid Laugh', handMode: 'sit' }),

  // Car poses
  makeFullPose('auto-car-1', 'Hood Lean', 'auto', { anchor: 'car', cx1: 0.40, tiltDeg: 8, expression: 'smirk', expressionLabel: 'Cool Smirk', handMode: 'crossed' }),
  makeFullPose('auto-car-2', 'Door Frame', 'auto', { anchor: 'car', cx1: 0.58, expression: 'smile', expressionLabel: 'Warm Smile', handMode: 'pocket' }),
  makeFullPose('auto-car-3', 'Roofline Stand', 'auto', { anchor: 'car', cx1: 0.36, expression: 'soft_gaze', expressionLabel: 'Editorial', handMode: 'hip' }),

  // Stairs poses
  makeFullPose('auto-stairs-1', 'Step Sit', 'auto', { anchor: 'stairs', expression: 'soft_gaze', expressionLabel: 'Soft Gaze', handMode: 'sit' }),
  makeFullPose('auto-stairs-2', 'Stairs Lean', 'auto', { anchor: 'stairs', cx1: 0.36, tiltDeg: 8, expression: 'smirk', expressionLabel: 'Micro-Smirk', handMode: 'pocket' }),
  makeFullPose('auto-stairs-3', 'Walk Up Glance', 'auto', { anchor: 'stairs', cx1: 0.62, expression: 'smile', expressionLabel: 'Warm Smile', handMode: 'walk' }),
  makeFullPose('auto-stairs-4', 'Railing Chill', 'auto', { anchor: 'stairs', cx1: 0.40, expression: 'soft_gaze', expressionLabel: 'Calm Look', handMode: 'chin' }),
  makeFullPose('auto-stairs-5', 'Steps Duo', 'auto', { anchor: 'stairs', people: 2, expression: 'laugh', expressionLabel: 'Candid Laugh', handMode: 'sit' }),

  // Specs / Glasses poses
  makeFullPose('auto-specs-1', 'Glasses Touch', 'auto', { anchor: 'specs', tiltDeg: 6, expression: 'smirk', expressionLabel: 'Cool Smirk', handMode: 'chin' }),
  makeFullPose('auto-specs-2', 'Over-Rim Look', 'auto', { anchor: 'specs', cx1: 0.44, tiltDeg: -8, expression: 'soft_gaze', expressionLabel: 'Over-Rim Gaze', handMode: 'pocket' }),
  makeFullPose('auto-specs-3', 'Sunglass Stance', 'auto', { anchor: 'specs', expression: 'smirk', expressionLabel: 'Bold Vibe', handMode: 'crossed' }),

  // Pet poses
  makeFullPose('auto-pet-1', 'Pet Cuddle', 'auto', { anchor: 'pet', cx1: 0.44, expression: 'laugh', expressionLabel: 'Happy Laugh', handMode: 'sit' }),
  makeFullPose('auto-pet-2', 'Buddy Walk', 'auto', { anchor: 'pet', cx1: 0.42, expression: 'smile', expressionLabel: 'Warm Smile', handMode: 'walk' }),

  // Mountain / Hill poses
  makeFullPose('auto-mtn-1', 'Mountain Horizon', 'auto', { anchor: 'mountain', cx1: 0.35, expression: 'soft_gaze', expressionLabel: 'Scenic Gaze', handMode: 'open' }),
  makeFullPose('auto-mtn-2', 'Summit Arms', 'auto', { anchor: 'mountain', expression: 'laugh', expressionLabel: 'Summit Joy', handMode: 'wave' }),
  makeFullPose('auto-mtn-3', 'Ridge Sit', 'auto', { anchor: 'mountain', cx1: 0.38, expression: 'soft_gaze', expressionLabel: 'Calm View', handMode: 'sit' }),
  makeFullPose('auto-mtn-4', 'Hilltop Walk', 'auto', { anchor: 'mountain', cx1: 0.64, expression: 'smile', expressionLabel: 'Warm Smile', handMode: 'walk' }),

  // Nature / Trees poses
  makeFullPose('auto-nat-1', 'Tree Lean', 'auto', { anchor: 'tree', cx1: 0.34, tiltDeg: 10, expression: 'smirk', expressionLabel: 'Micro-Smirk', handMode: 'pocket' }),
  makeFullPose('auto-nat-2', 'Trail Stride', 'auto', { anchor: 'tree', cx1: 0.65, expression: 'smile', expressionLabel: 'Warm Smile', handMode: 'walk' }),
  makeFullPose('auto-nat-3', 'Meadow Open', 'auto', { anchor: 'tree', expression: 'laugh', expressionLabel: 'Candid Laugh', handMode: 'open' }),

  // Plain poses (always offered alongside detected prop/scene poses)
  makeFullPose('auto-plain-1', 'Clean Stance', 'auto', { anchor: 'none', expression: 'smile', expressionLabel: 'Warm Smile', handMode: 'relaxed' }),
  makeFullPose('auto-plain-2', 'Wall Lean', 'auto', { anchor: 'none', cx1: 0.36, tiltDeg: 8, expression: 'smirk', expressionLabel: 'Soft Smirk', handMode: 'pocket' }),
  makeFullPose('auto-plain-3', 'Candid Walk', 'auto', { anchor: 'none', cx1: 0.64, expression: 'smile', expressionLabel: 'Warm Smile', handMode: 'walk' }),
  makeFullPose('auto-plain-4', 'CEO Cross', 'auto', { anchor: 'none', expression: 'smirk', expressionLabel: 'Confident', handMode: 'crossed' }),
  makeFullPose('auto-plain-5', 'Editorial Hip', 'auto', { anchor: 'none', cx1: 0.36, expression: 'soft_gaze', expressionLabel: 'Editorial', handMode: 'hip' }),
];

export const SELFIE_POSES_BY_VIBE: Record<Exclude<PoseVibe, 'auto'>, PoseTemplate[]> = {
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
  friends: buildFriendsPosesForSize('selfie', '2'),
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
    makeSelfiePose('sr-1', 'Close Tilt', 'romantic', { people: 2, tiltDeg: 8, expression: 'smile', expressionLabel: 'Warm Smile' }),
    makeSelfiePose('sr-2', 'Half-Heart', 'romantic', { people: 2, expression: 'smile', expressionLabel: 'Heart Hands', gesture: 'heart' }),
    makeSelfiePose('sr-3', 'Soft Gaze', 'romantic', { people: 2, expression: 'soft_gaze', expressionLabel: 'Soft Gaze' }),
    makeSelfiePose('sr-4', 'Forehead Lean', 'romantic', { people: 2, tiltDeg: 12, expression: 'smirk', expressionLabel: 'Sweet Smirk' }),
    makeSelfiePose('sr-5', 'Sweet Cheek', 'romantic', { people: 2, expression: 'smile', expressionLabel: 'Warm Smile', gesture: 'cheek' }),
    makeSelfiePose('sr-6', 'Blush Laugh', 'romantic', { people: 2, tiltDeg: -8, expression: 'laugh', expressionLabel: 'Candid Laugh' }),
    makeSelfiePose('sr-7', 'Sweet Pout', 'romantic', { people: 2, expression: 'pout', expressionLabel: 'Kiss Pout' }),
    makeSelfiePose('sr-8', 'Dreamy Chin', 'romantic', { people: 2, expression: 'soft_gaze', expressionLabel: 'Dreamy', gesture: 'chin' }),
    makeSelfiePose('sr-9', 'Cozy Glance', 'romantic', { people: 2, yaw: 'right', expression: 'smile', expressionLabel: 'Side Smile' }),
    makeSelfiePose('sr-10', 'Wink Together', 'romantic', { people: 2, expression: 'wink', expressionLabel: 'Playful Wink' }),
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

export const FULL_POSES_BY_VIBE: Record<Exclude<PoseVibe, 'auto'>, PoseTemplate[]> = {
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
  friends: buildFriendsPosesForSize('full', '2'),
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
    makeFullPose('fr-1', 'Couple Close', 'romantic', { people: 2, tiltDeg: 8, expression: 'smile', expressionLabel: 'Warm Smile', handMode: 'relaxed' }),
    makeFullPose('fr-2', 'Walk & Hold', 'romantic', { people: 2, expression: 'laugh', expressionLabel: 'Candid Laugh', handMode: 'walk' }),
    makeFullPose('fr-3', 'Sunset Frame', 'romantic', { people: 2, expression: 'soft_gaze', expressionLabel: 'Soft Gaze', handMode: 'open' }),
    makeFullPose('fr-4', 'Bench Duo', 'romantic', { people: 2, expression: 'smile', expressionLabel: 'Warm Smile', handMode: 'sit' }),
    makeFullPose('fr-5', 'Sweet Lean', 'romantic', { people: 2, tiltDeg: 10, expression: 'smirk', expressionLabel: 'Sweet Smirk', handMode: 'pocket' }),
    makeFullPose('fr-6', 'Arch Duo', 'romantic', { people: 2, expression: 'smile', expressionLabel: 'Warm Smile', handMode: 'hip' }),
    makeFullPose('fr-7', 'Playful Wave', 'romantic', { people: 2, expression: 'wink', expressionLabel: 'Playful Wink', handMode: 'wave' }),
    makeFullPose('fr-8', 'Quiet Moment', 'romantic', { people: 2, expression: 'soft_gaze', expressionLabel: 'Dreamy', handMode: 'chin' }),
    makeFullPose('fr-9', 'Together Cross', 'romantic', { people: 2, expression: 'smile', expressionLabel: 'Warm Smile', handMode: 'crossed' }),
    makeFullPose('fr-10', 'Right Duo', 'romantic', { people: 2, expression: 'laugh', expressionLabel: 'Candid Laugh', handMode: 'relaxed' }),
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

const AUTO_SELFIE_POSES: PoseTemplate[] = [
  // Specs selfies
  makeSelfiePose('sa-specs-1', 'Rim Touch', 'auto', { anchor: 'specs', tiltDeg: 8, expression: 'smirk', expressionLabel: 'Cool Smirk', gesture: 'cheek' }),
  makeSelfiePose('sa-specs-2', 'Over-Rim Gaze', 'auto', { anchor: 'specs', tiltDeg: -10, expression: 'soft_gaze', expressionLabel: 'Over-Rim' }),
  makeSelfiePose('sa-specs-3', 'Specs Smile', 'auto', { anchor: 'specs', cx1: 0.56, expression: 'smile', expressionLabel: 'Warm Smile' }),
  // Bike selfies
  makeSelfiePose('sa-bike-1', 'Rider Self-Shot', 'auto', { anchor: 'bike', tiltDeg: 10, expression: 'smirk', expressionLabel: 'Rider Vibe' }),
  makeSelfiePose('sa-bike-2', 'Helmet Peace', 'auto', { anchor: 'bike', cx1: 0.44, expression: 'smile', expressionLabel: 'Peace Ride', gesture: 'peace' }),
  // Car selfies
  makeSelfiePose('sa-car-1', 'Driver Window', 'auto', { anchor: 'car', cx1: 0.44, tiltDeg: 8, expression: 'soft_gaze', expressionLabel: 'Window Glow' }),
  makeSelfiePose('sa-car-2', 'Roadtrip Wink', 'auto', { anchor: 'car', tiltDeg: -8, expression: 'wink', expressionLabel: 'Roadtrip Wink' }),
  // Stairs / Bench / Mountain / Nature selfies
  makeSelfiePose('sa-stairs-1', 'Steps Angle', 'auto', { anchor: 'stairs', tiltDeg: 10, expression: 'smirk', expressionLabel: 'Gen-Z Angle' }),
  makeSelfiePose('sa-bench-1', 'Bench Breeze', 'auto', { anchor: 'bench', expression: 'smile', expressionLabel: 'Warm Smile', gesture: 'chin' }),
  makeSelfiePose('sa-mtn-1', 'Hill Horizon', 'auto', { anchor: 'mountain', cx1: 0.38, tiltDeg: -6, expression: 'smile', expressionLabel: 'Scenic Joy' }),
  makeSelfiePose('sa-nat-1', 'Sunlit Glow', 'auto', { anchor: 'tree', tiltDeg: 8, expression: 'soft_gaze', expressionLabel: 'Golden Glow' }),
  // Plain Auto selfies (always offered)
  makeSelfiePose('sa-plain-1', 'Natural Smile', 'auto', { anchor: 'none', expression: 'smile', expressionLabel: 'Natural Smile' }),
  makeSelfiePose('sa-plain-2', 'Soft Tilt', 'auto', { anchor: 'none', tiltDeg: 8, expression: 'soft_gaze', expressionLabel: 'Soft Gaze' }),
  makeSelfiePose('sa-plain-3', 'Quick Smirk', 'auto', { anchor: 'none', tiltDeg: -8, expression: 'smirk', expressionLabel: 'Micro-Smirk' }),
  makeSelfiePose('sa-plain-4', 'Chin Lean', 'auto', { anchor: 'none', cx1: 0.56, expression: 'smile', expressionLabel: 'Chin Rest', gesture: 'chin' }),
];

function buildVehicleMultiPoses(
  anchor: 'bike' | 'car',
  count: number,
): PoseTemplate[] {
  const tag = `${count}`;
  const groupTag = count === 2 ? 'Duo' : count === 3 ? 'Trio' : count === 4 ? 'Crew' : 'Squad';

  if (anchor === 'car') {
    if (count === 2) {
      return [
        makeFullPose(`auto-car-${tag}-1`, 'Hood & Door Duo', 'auto', { anchor: 'car', people: 2, tiltDeg: 6, expression: 'smirk', expressionLabel: 'Cool Smirk', handMode: 'crossed' }),
        makeFullPose(`auto-car-${tag}-2`, 'Side-by-Side Car', 'auto', { anchor: 'car', people: 2, expression: 'smile', expressionLabel: 'Warm Smile', handMode: 'pocket' }),
        makeFullPose(`auto-car-${tag}-3`, 'Trunk Chill Duo', 'auto', { anchor: 'car', people: 2, expression: 'laugh', expressionLabel: 'Candid Laugh', handMode: 'sit' }),
        makeFullPose(`auto-car-${tag}-4`, 'Door Frame Duo', 'auto', { anchor: 'car', people: 2, expression: 'soft_gaze', expressionLabel: 'Editorial', handMode: 'hip' }),
        makeFullPose(`auto-car-${tag}-5`, 'Roadtrip Wave', 'auto', { anchor: 'car', people: 2, expression: 'laugh', expressionLabel: 'Trip Joy', handMode: 'wave' }),
      ];
    }
    return [
      makeFullPose(`auto-car-${tag}-1`, `Car Hood ${groupTag}`, 'auto', { anchor: 'car', people: count, expression: 'smile', expressionLabel: 'Crew Smile', handMode: 'crossed' }),
      makeFullPose(`auto-car-${tag}-2`, `Doors & Hood ${groupTag}`, 'auto', { anchor: 'car', people: count, tiltDeg: 6, expression: 'smirk', expressionLabel: 'Chill Vibe', handMode: 'pocket' }),
      makeFullPose(`auto-car-${tag}-3`, `Roadtrip ${groupTag}`, 'auto', { anchor: 'car', people: count, expression: 'laugh', expressionLabel: 'Big Laugh', handMode: 'relaxed' }),
      makeFullPose(`auto-car-${tag}-4`, `Fender ${groupTag}`, 'auto', { anchor: 'car', people: count, expression: 'soft_gaze', expressionLabel: 'Squad Look', handMode: 'hip' }),
      makeFullPose(`auto-car-${tag}-5`, `Car Walk ${groupTag}`, 'auto', { anchor: 'car', people: count, expression: 'smile', expressionLabel: 'Motion Vibe', handMode: 'walk' }),
    ];
  }

  if (count === 2) {
    return [
      makeFullPose(`auto-bike-${tag}-1`, 'Rider & Pillion', 'auto', { anchor: 'bike', people: 2, expression: 'smile', expressionLabel: 'Rider Smile', handMode: 'sit' }),
      makeFullPose(`auto-bike-${tag}-2`, 'Twin Bike Lean', 'auto', { anchor: 'bike', people: 2, tiltDeg: 6, expression: 'smirk', expressionLabel: 'Cool Smirk', handMode: 'pocket' }),
      makeFullPose(`auto-bike-${tag}-3`, 'Dual Rider Stand', 'auto', { anchor: 'bike', people: 2, expression: 'smirk', expressionLabel: 'Bold Duo', handMode: 'crossed' }),
      makeFullPose(`auto-bike-${tag}-4`, 'Bike Side Duo', 'auto', { anchor: 'bike', people: 2, expression: 'soft_gaze', expressionLabel: 'Street Look', handMode: 'hip' }),
      makeFullPose(`auto-bike-${tag}-5`, 'Ride Crew Wave', 'auto', { anchor: 'bike', people: 2, expression: 'laugh', expressionLabel: 'Candid Laugh', handMode: 'wave' }),
    ];
  }

  return [
    makeFullPose(`auto-bike-${tag}-1`, `Biker ${groupTag}`, 'auto', { anchor: 'bike', people: count, expression: 'smile', expressionLabel: 'Crew Smile', handMode: 'relaxed' }),
    makeFullPose(`auto-bike-${tag}-2`, `Side-by-Side ${groupTag}`, 'auto', { anchor: 'bike', people: count, tiltDeg: 6, expression: 'smirk', expressionLabel: 'Street Vibe', handMode: 'crossed' }),
    makeFullPose(`auto-bike-${tag}-3`, `Bike Lean ${groupTag}`, 'auto', { anchor: 'bike', people: count, expression: 'smirk', expressionLabel: 'Chill Crew', handMode: 'pocket' }),
    makeFullPose(`auto-bike-${tag}-4`, `Rider Stand ${groupTag}`, 'auto', { anchor: 'bike', people: count, expression: 'soft_gaze', expressionLabel: 'Crew Look', handMode: 'hip' }),
    makeFullPose(`auto-bike-${tag}-5`, `Squad Ride Wave`, 'auto', { anchor: 'bike', people: count, expression: 'laugh', expressionLabel: 'Big Laugh', handMode: 'wave' }),
  ];
}

function adaptAnchorPosesForPeople(
  anchor: AnchorType,
  basePoses: PoseTemplate[],
  count: number,
): PoseTemplate[] {
  if (count >= 2 && (anchor === 'car' || anchor === 'bike')) {
    return buildVehicleMultiPoses(anchor, count);
  }
  const matching = basePoses.filter((p) => p.anchor === anchor);
  if (count <= 1) return matching;

  return matching.map((p, idx) =>
    makeFullPose(`${p.id}-p${count}`, `${p.label} (${count === 6 ? '5+' : count})`, 'auto', {
      anchor,
      people: count,
      tiltDeg: p.targetTiltDeg,
      expression: p.targetExpression,
      expressionLabel: p.expressionLabel,
      handMode: idx % 3 === 0 ? 'relaxed' : idx % 3 === 1 ? 'pocket' : 'crossed',
    }),
  );
}

function anchorsForScene(scene: DetectedSceneInfo): AnchorType[] {
  const anchors: AnchorType[] = [];
  for (const prop of scene.props) {
    if (prop !== 'none') anchors.push(prop);
  }
  if (scene.environment === 'mountain') anchors.push('mountain');
  if (scene.environment === 'nature') anchors.push('tree');
  return anchors;
}

function anchorForAutoFilter(filter: AutoSubFilter): AnchorType | null {
  if (filter === 'all' || filter === 'plain') return null;
  if (filter === 'nature') return 'tree';
  return filter;
}

export interface PoseQueryOptions {
  shot: 'full' | 'selfie';
  vibe: PoseVibe;
  friendsSize?: FriendsGroupSize;
  detectedScene?: DetectedSceneInfo;
  autoSubFilter?: AutoSubFilter;
}

export function getPosesForContext({
  shot,
  vibe,
  friendsSize = '2',
  detectedScene,
  autoSubFilter = 'all',
}: PoseQueryOptions): PoseTemplate[] {
  if (vibe === 'friends') {
    return buildFriendsPosesForSize(shot, friendsSize);
  }

  if (vibe === 'auto') {
    if (shot === 'selfie') {
      const plainPoses = AUTO_SELFIE_POSES.filter((p) => p.anchor === 'none');
      const sceneAnchors = detectedScene ? anchorsForScene(detectedScene) : [];
      const scenePoses = sceneAnchors.length > 0
        ? AUTO_SELFIE_POSES.filter((p) => sceneAnchors.includes(p.anchor))
        : [];
      if (autoSubFilter === 'plain') return plainPoses;
      const filterAnchor = anchorForAutoFilter(autoSubFilter);
      if (filterAnchor) {
        const filtered = AUTO_SELFIE_POSES.filter((p) => p.anchor === filterAnchor);
        if (filtered.length > 0) return filtered;
      }
      return [...scenePoses, ...plainPoses];
    }

    const rawPeople = detectedScene
      ? Math.max(1, detectedScene.vehiclePeopleCount || detectedScene.peopleCount || 1)
      : 1;
    const autoPeople = Math.min(6, rawPeople);

    const plainPoses = adaptAnchorPosesForPeople('none', AUTO_SCENE_POSES, autoPeople);
    const sceneAnchors = detectedScene ? anchorsForScene(detectedScene) : [];
    const scenePoses: PoseTemplate[] = [];
    for (const anchor of sceneAnchors) {
      scenePoses.push(...adaptAnchorPosesForPeople(anchor, AUTO_SCENE_POSES, autoPeople));
    }

    if (autoSubFilter === 'plain') return plainPoses;

    const filterAnchor = anchorForAutoFilter(autoSubFilter);
    if (filterAnchor) {
      const filtered = adaptAnchorPosesForPeople(filterAnchor, AUTO_SCENE_POSES, autoPeople);
      if (filtered.length > 0) return filtered;
    }

    // 'all' or fallback: prioritize detected vehicle/scene poses tailored to person count + plain poses.
    return [...scenePoses, ...plainPoses];
  }

  return shot === 'selfie' ? SELFIE_POSES_BY_VIBE[vibe] : FULL_POSES_BY_VIBE[vibe];
}

export function getPosesForVibe(
  shot: 'full' | 'selfie',
  vibe: PoseVibe,
): PoseTemplate[] {
  return getPosesForContext({ shot, vibe });
}

export function pickTemplate(
  _activeCount: number,
  _anchor: AnchorType | null,
  shot: 'full' | 'selfie' = 'full',
  vibe: PoseVibe = 'casual',
  index = 0,
  friendsSize: FriendsGroupSize = '2',
  detectedScene?: DetectedSceneInfo,
  autoSubFilter: AutoSubFilter = 'all',
): PoseTemplate {
  const list = getPosesForContext({
    shot,
    vibe,
    friendsSize,
    detectedScene,
    autoSubFilter,
  });
  return list[Math.max(0, Math.min(list.length - 1, index))] ?? SELFIE_POSES_BY_VIBE.casual[0];
}
