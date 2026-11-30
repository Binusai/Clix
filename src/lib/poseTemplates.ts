import type { PoseVibe } from '../store/useAppStore';
import type { FramingKind } from './framingAnalyzer';

export type AnchorType = 'bike' | 'arch' | 'tree' | 'bench' | 'none';
export type ExpressionTarget = 'smile' | 'smirk' | 'soft_gaze' | 'pout' | 'wink' | 'laugh';
export type HandGesture = 'none' | 'hair' | 'cheek' | 'chin' | 'cover' | 'peace' | 'wave' | 'heart';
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
  } else if (gesture === 'wave') {
    base[14] = { x: clamp01(cx + 0.23), y: headY + 0.20 };
    base[16] = { x: clamp01(cx + 0.24), y: headY - 0.02 };
  } else if (gesture === 'heart') {
    base[13] = { x: clamp01(cx - 0.17), y: headY + 0.34 };
    base[14] = { x: clamp01(cx + 0.17), y: headY + 0.34 };
    base[15] = { x: clamp01(cx - 0.03), y: headY + 0.15 };
    base[16] = { x: clamp01(cx + 0.03), y: headY + 0.15 };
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
    headY?: number;
    tiltDeg?: number;
    expression: ExpressionTarget;
    expressionLabel: string;
    gesture?: HandGesture;
  },
): PoseTemplate {
  const people = opts.people ?? 1;
  const cx1 = opts.cx1 ?? 0.5;
  const headY = opts.headY ?? 0.37;
  const tiltDeg = opts.tiltDeg ?? 0;
  const gesture = opts.gesture ?? 'none';
  const requiresHand = gesture !== 'none';

  const skeletons = [buildSelfiePerson(cx1, headY, tiltDeg, gesture)];
  if (people === 2) {
    skeletons.push(buildSelfiePerson(opts.cx2 ?? 0.62, headY, -tiltDeg, 'none'));
  }

  return {
    id,
    label,
    anchor: 'none',
    people,
    vibe,
    framing: requiresHand ? 'half' : 'face',
    targetTiltDeg: tiltDeg,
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
    targetExpression: opts.expression,
    expressionLabel: opts.expressionLabel,
    requiresHand: opts.handMode === 'chin' || opts.handMode === 'wave' || opts.handMode === 'crossed',
    handGesture: opts.handMode === 'chin' ? 'chin' : opts.handMode === 'wave' ? 'wave' : 'none',
    centerX: cx1,
    skeletons,
  };
}

// Curated, distinct Selfie poses (4-5 iconic options per category).
export const SELFIE_POSES_BY_VIBE: Record<PoseVibe, PoseTemplate[]> = {
  professional: [
    makeSelfiePose('sp-1', 'Natural Smile', 'professional', {
      expression: 'smile',
      expressionLabel: 'Warm Smile',
    }),
    makeSelfiePose('sp-2', 'Soft Angle', 'professional', {
      tiltDeg: 8,
      expression: 'smirk',
      expressionLabel: 'Soft Smirk',
    }),
    makeSelfiePose('sp-3', 'Left Third', 'professional', {
      cx1: 0.36,
      tiltDeg: 6,
      expression: 'smile',
      expressionLabel: 'Warm Smile',
    }),
    makeSelfiePose('sp-4', 'Chin Think', 'professional', {
      expression: 'soft_gaze',
      expressionLabel: 'Soft Gaze',
      gesture: 'chin',
    }),
  ],
  friends: [
    makeSelfiePose('sf-1', 'Heads Together', 'friends', {
      people: 2,
      cx1: 0.38,
      cx2: 0.62,
      tiltDeg: 6,
      expression: 'smile',
      expressionLabel: 'Warm Smile',
    }),
    makeSelfiePose('sf-2', 'Candid Laugh', 'friends', {
      people: 2,
      cx1: 0.36,
      cx2: 0.64,
      expression: 'laugh',
      expressionLabel: 'Candid Laugh',
    }),
    makeSelfiePose('sf-3', 'Bestie Peace', 'friends', {
      people: 2,
      cx1: 0.37,
      cx2: 0.63,
      expression: 'smile',
      expressionLabel: 'Warm Smile',
      gesture: 'peace',
    }),
    makeSelfiePose('sf-4', 'Squad Wave', 'friends', {
      people: 2,
      cx1: 0.36,
      cx2: 0.64,
      expression: 'laugh',
      expressionLabel: 'Candid Laugh',
      gesture: 'wave',
    }),
  ],
  casual: [
    makeSelfiePose('sc-1', 'Easy Smile', 'casual', {
      expression: 'smile',
      expressionLabel: 'Warm Smile',
    }),
    makeSelfiePose('sc-2', 'Left-Third Chill', 'casual', {
      cx1: 0.35,
      tiltDeg: -8,
      expression: 'smirk',
      expressionLabel: 'Micro-Smirk',
    }),
    makeSelfiePose('sc-3', 'Peace Sign', 'casual', {
      tiltDeg: 8,
      expression: 'smile',
      expressionLabel: 'Warm Smile',
      gesture: 'peace',
    }),
    makeSelfiePose('sc-4', 'Playful Wink', 'casual', {
      cx1: 0.64,
      tiltDeg: -10,
      expression: 'wink',
      expressionLabel: 'Playful Wink',
    }),
    makeSelfiePose('sc-5', 'Hand on Cheek', 'casual', {
      tiltDeg: 8,
      expression: 'smirk',
      expressionLabel: 'Soft Smirk',
      gesture: 'cheek',
    }),
  ],
  romantic: [
    makeSelfiePose('sr-1', 'Close Tilt', 'romantic', {
      people: 2,
      cx1: 0.42,
      cx2: 0.58,
      tiltDeg: 8,
      expression: 'smile',
      expressionLabel: 'Warm Smile',
    }),
    makeSelfiePose('sr-2', 'Soft Gaze', 'romantic', {
      people: 2,
      cx1: 0.34,
      cx2: 0.50,
      expression: 'soft_gaze',
      expressionLabel: 'Soft Gaze',
    }),
    makeSelfiePose('sr-3', 'Heart Hands', 'romantic', {
      people: 2,
      cx1: 0.40,
      cx2: 0.60,
      expression: 'smile',
      expressionLabel: 'Warm Smile',
      gesture: 'heart',
    }),
    makeSelfiePose('sr-4', 'Candid Giggle', 'romantic', {
      people: 2,
      cx1: 0.41,
      cx2: 0.59,
      tiltDeg: 10,
      expression: 'laugh',
      expressionLabel: 'Candid Laugh',
    }),
  ],
  nature: [
    makeSelfiePose('sn-1', 'Sunlit Gaze', 'nature', {
      cx1: 0.35,
      tiltDeg: 8,
      expression: 'soft_gaze',
      expressionLabel: 'Soft Gaze',
    }),
    makeSelfiePose('sn-2', 'Sky Smile', 'nature', {
      cx1: 0.65,
      tiltDeg: -8,
      expression: 'smile',
      expressionLabel: 'Warm Smile',
    }),
    makeSelfiePose('sn-3', 'Breeze Hair', 'nature', {
      expression: 'smile',
      expressionLabel: 'Warm Smile',
      gesture: 'hair',
    }),
    makeSelfiePose('sn-4', 'Golden Laugh', 'nature', {
      tiltDeg: 6,
      expression: 'laugh',
      expressionLabel: 'Candid Laugh',
    }),
  ],
  aesthetic: [
    makeSelfiePose('sa-1', 'Tuck Hair', 'aesthetic', {
      tiltDeg: -8,
      expression: 'soft_gaze',
      expressionLabel: 'Soft Gaze',
      gesture: 'hair',
    }),
    makeSelfiePose('sa-2', 'Cover Face', 'aesthetic', {
      tiltDeg: 8,
      expression: 'soft_gaze',
      expressionLabel: 'Soft Gaze',
      gesture: 'cover',
    }),
    makeSelfiePose('sa-3', 'Chin Rest', 'aesthetic', {
      cx1: 0.62,
      tiltDeg: 8,
      expression: 'smirk',
      expressionLabel: 'Soft Smirk',
      gesture: 'chin',
    }),
    makeSelfiePose('sa-4', 'Gen-Z Pout', 'aesthetic', {
      cx1: 0.64,
      tiltDeg: -10,
      expression: 'pout',
      expressionLabel: 'Gen-Z Pout',
    }),
    makeSelfiePose('sa-5', 'Unbothered', 'aesthetic', {
      cx1: 0.35,
      tiltDeg: 10,
      expression: 'soft_gaze',
      expressionLabel: 'Soft Gaze',
    }),
  ],
};

// Curated, distinct Full-Body / Sitting poses for Back Camera (4-5 options per category).
export const FULL_POSES_BY_VIBE: Record<PoseVibe, PoseTemplate[]> = {
  professional: [
    makeFullPose('fp-1', 'CEO Stance', 'professional', {
      expression: 'smile',
      expressionLabel: 'Warm Smile',
      handMode: 'crossed',
    }),
    makeFullPose('fp-2', 'Left-Third Exec', 'professional', {
      cx1: 0.36,
      expression: 'smirk',
      expressionLabel: 'Soft Smirk',
      handMode: 'pocket',
    }),
    makeFullPose('fp-3', 'Right-Third Hip', 'professional', {
      cx1: 0.64,
      expression: 'smile',
      expressionLabel: 'Warm Smile',
      handMode: 'hip',
    }),
    makeFullPose('fp-4', 'Seated Pro', 'professional', {
      expression: 'smile',
      expressionLabel: 'Warm Smile',
      handMode: 'sit',
    }),
  ],
  friends: [
    makeFullPose('ff-1', 'Two Friends', 'friends', {
      people: 2,
      cx1: 0.35,
      cx2: 0.65,
      expression: 'smile',
      expressionLabel: 'Warm Smile',
      handMode: 'relaxed',
    }),
    makeFullPose('ff-2', 'Squad Wave', 'friends', {
      people: 2,
      cx1: 0.35,
      cx2: 0.65,
      expression: 'laugh',
      expressionLabel: 'Candid Laugh',
      handMode: 'wave',
    }),
    makeFullPose('ff-3', 'City Walk', 'friends', {
      people: 2,
      cx1: 0.35,
      cx2: 0.65,
      expression: 'laugh',
      expressionLabel: 'Candid Laugh',
      handMode: 'walk',
    }),
    makeFullPose('ff-4', 'Bench Chill', 'friends', {
      people: 2,
      cx1: 0.36,
      cx2: 0.64,
      expression: 'smile',
      expressionLabel: 'Warm Smile',
      handMode: 'sit',
    }),
  ],
  casual: [
    makeFullPose('fc-1', 'Wall Lean', 'casual', {
      cx1: 0.36,
      tiltDeg: 8,
      expression: 'smirk',
      expressionLabel: 'Soft Smirk',
      handMode: 'pocket',
    }),
    makeFullPose('fc-2', 'Candid Walk', 'casual', {
      cx1: 0.64,
      expression: 'smile',
      expressionLabel: 'Warm Smile',
      handMode: 'walk',
    }),
    makeFullPose('fc-3', 'Easy Wave', 'casual', {
      expression: 'laugh',
      expressionLabel: 'Candid Laugh',
      handMode: 'wave',
    }),
    makeFullPose('fc-4', 'Bench Sit', 'casual', {
      expression: 'soft_gaze',
      expressionLabel: 'Soft Gaze',
      handMode: 'sit',
    }),
  ],
  romantic: [
    makeFullPose('fr-1', 'Couple Close', 'romantic', {
      people: 2,
      cx1: 0.41,
      cx2: 0.59,
      tiltDeg: 8,
      expression: 'smile',
      expressionLabel: 'Warm Smile',
      handMode: 'relaxed',
    }),
    makeFullPose('fr-2', 'Walk & Hold', 'romantic', {
      people: 2,
      cx1: 0.38,
      cx2: 0.62,
      expression: 'laugh',
      expressionLabel: 'Candid Laugh',
      handMode: 'walk',
    }),
    makeFullPose('fr-3', 'Sunset Frame', 'romantic', {
      people: 2,
      cx1: 0.34,
      cx2: 0.52,
      expression: 'soft_gaze',
      expressionLabel: 'Soft Gaze',
      handMode: 'open',
    }),
    makeFullPose('fr-4', 'Bench Duo', 'romantic', {
      people: 2,
      cx1: 0.40,
      cx2: 0.60,
      expression: 'smile',
      expressionLabel: 'Warm Smile',
      handMode: 'sit',
    }),
  ],
  nature: [
    makeFullPose('fn-1', 'Open Horizon', 'nature', {
      cx1: 0.35,
      expression: 'soft_gaze',
      expressionLabel: 'Soft Gaze',
      handMode: 'open',
    }),
    makeFullPose('fn-2', 'Trail Stride', 'nature', {
      cx1: 0.65,
      expression: 'smile',
      expressionLabel: 'Warm Smile',
      handMode: 'walk',
    }),
    makeFullPose('fn-3', 'Summit Wave', 'nature', {
      expression: 'laugh',
      expressionLabel: 'Candid Laugh',
      handMode: 'wave',
    }),
    makeFullPose('fn-4', 'Rock Sit', 'nature', {
      cx1: 0.38,
      expression: 'soft_gaze',
      expressionLabel: 'Soft Gaze',
      handMode: 'sit',
    }),
  ],
  aesthetic: [
    makeFullPose('fa-1', 'Editorial Arch', 'aesthetic', {
      cx1: 0.35,
      tiltDeg: 10,
      expression: 'soft_gaze',
      expressionLabel: 'Soft Gaze',
      handMode: 'chin',
    }),
    makeFullPose('fa-2', 'Model Cross', 'aesthetic', {
      cx1: 0.65,
      tiltDeg: -10,
      expression: 'pout',
      expressionLabel: 'Gen-Z Pout',
      handMode: 'crossed',
    }),
    makeFullPose('fa-3', 'Hip Contour', 'aesthetic', {
      cx1: 0.36,
      expression: 'smirk',
      expressionLabel: 'Soft Smirk',
      handMode: 'hip',
    }),
    makeFullPose('fa-4', 'Floor Sit', 'aesthetic', {
      cx1: 0.62,
      expression: 'soft_gaze',
      expressionLabel: 'Soft Gaze',
      handMode: 'sit',
    }),
  ],
};

export const POSES_SELFIE: PoseTemplate[] = Object.values(SELFIE_POSES_BY_VIBE).flat();
export const POSES: PoseTemplate[] = Object.values(FULL_POSES_BY_VIBE).flat();

export function getPosesForVibe(
  shot: 'full' | 'selfie',
  vibe: PoseVibe,
  framing?: FramingKind,
): PoseTemplate[] {
  const base = shot === 'selfie' ? SELFIE_POSES_BY_VIBE[vibe] : FULL_POSES_BY_VIBE[vibe];
  if (!framing) return base;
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
