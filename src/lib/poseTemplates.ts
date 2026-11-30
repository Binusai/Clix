import type { PoseVibe } from '../store/useAppStore';

export type AnchorType = 'bike' | 'arch' | 'tree' | 'bench' | 'none';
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
  return Math.max(0.04, Math.min(0.96, v));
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

function varySkeleton(
  skeleton: Array<TemplatePoint | undefined>,
  dx: number,
  dy: number,
  headTiltX: number,
  armLiftY: number,
): Array<TemplatePoint | undefined> {
  return skeleton.map((pt, idx) => {
    if (!pt) return undefined;
    const isHead = idx === 0 || idx === 7 || idx === 8;
    const isArm = idx === 13 || idx === 14 || idx === 15 || idx === 16;
    return {
      x: clamp01(pt.x + dx + (isHead ? headTiltX : 0)),
      y: clamp01(pt.y + dy + (isArm ? armLiftY : 0)),
    };
  });
}

// ---------- Full-body archetype builders ----------

interface FullPoseSpec {
  label: string;
  people: 1 | 2;
  cx1: number;
  cx2?: number;
  lean1?: number;
  lean2?: number;
  handMode: 'relaxed' | 'crossed' | 'hip' | 'wave' | 'chin' | 'open' | 'walk' | 'pocket';
}

function buildFullPerson(cx: number, lean: number, handMode: FullPoseSpec['handMode']): Array<TemplatePoint | undefined> {
  const topY = 0.16;
  const s = 0.98;
  const base: Record<number, TemplatePoint> = {
    0: { x: cx + lean, y: topY },
    11: { x: cx - 0.068 * s + lean * 0.5, y: topY + 0.10 * s },
    12: { x: cx + 0.068 * s + lean * 0.5, y: topY + 0.10 * s },
    13: { x: cx - 0.095 * s + lean * 0.3, y: topY + 0.23 * s },
    14: { x: cx + 0.095 * s + lean * 0.3, y: topY + 0.23 * s },
    15: { x: cx - 0.088 * s, y: topY + 0.36 * s },
    16: { x: cx + 0.088 * s, y: topY + 0.36 * s },
    23: { x: cx - 0.045 * s, y: topY + 0.35 * s },
    24: { x: cx + 0.045 * s, y: topY + 0.35 * s },
    25: { x: cx - 0.048 * s, y: topY + 0.53 * s },
    26: { x: cx + 0.052 * s, y: topY + 0.53 * s },
    27: { x: cx - 0.052 * s, y: topY + 0.70 * s },
    28: { x: cx + 0.058 * s, y: topY + 0.70 * s },
  };

  if (handMode === 'crossed') {
    base[15] = { x: cx + 0.04, y: topY + 0.24 };
    base[16] = { x: cx - 0.04, y: topY + 0.24 };
  } else if (handMode === 'hip') {
    base[14] = { x: cx + 0.12, y: topY + 0.21 };
    base[16] = { x: cx + 0.055, y: topY + 0.34 };
  } else if (handMode === 'wave') {
    base[14] = { x: cx + 0.13, y: topY + 0.12 };
    base[16] = { x: cx + 0.16, y: topY + 0.02 };
  } else if (handMode === 'chin') {
    base[14] = { x: cx + 0.10, y: topY + 0.19 };
    base[16] = { x: cx + 0.03, y: topY + 0.06 };
  } else if (handMode === 'open') {
    base[13] = { x: cx - 0.12, y: topY + 0.21 };
    base[14] = { x: cx + 0.12, y: topY + 0.21 };
    base[15] = { x: cx - 0.16, y: topY + 0.32 };
    base[16] = { x: cx + 0.16, y: topY + 0.32 };
  } else if (handMode === 'walk') {
    base[25] = { x: cx - 0.07, y: topY + 0.52 };
    base[27] = { x: cx - 0.09, y: topY + 0.69 };
    base[26] = { x: cx + 0.06, y: topY + 0.54 };
    base[28] = { x: cx + 0.09, y: topY + 0.71 };
  } else if (handMode === 'pocket') {
    base[13] = { x: cx - 0.09, y: topY + 0.22 };
    base[15] = { x: cx - 0.05, y: topY + 0.34 };
  }

  return makeSkeleton(base);
}

// ---------- Selfie archetype builders ----------

interface SelfiePoseSpec {
  label: string;
  people: 1 | 2;
  cx1: number;
  cx2?: number;
  headTiltX?: number;
  headY?: number;
  armStyle: 'headshot' | 'cheek' | 'chin' | 'peace' | 'hair' | 'shoulder_glance' | 'wave' | 'heart' | 'relaxed' | 'together';
}

function buildSelfiePerson(
  cx: number,
  headY: number,
  headTiltX: number,
  armStyle: SelfiePoseSpec['armStyle'],
): Array<TemplatePoint | undefined> {
  const base: Record<number, TemplatePoint> = {
    0: { x: cx + headTiltX, y: headY },
    7: { x: cx - 0.085 + headTiltX * 0.6, y: headY + 0.01 },
    8: { x: cx + 0.085 + headTiltX * 0.6, y: headY + 0.01 },
    11: { x: cx - 0.165, y: headY + 0.28 },
    12: { x: cx + 0.165, y: headY + 0.28 },
    13: { x: cx - 0.20, y: headY + 0.50 },
    14: { x: cx + 0.20, y: headY + 0.50 },
    15: { x: cx - 0.17, y: headY + 0.60 },
    16: { x: cx + 0.17, y: headY + 0.60 },
  };

  if (armStyle === 'cheek') {
    base[14] = { x: cx + 0.18, y: headY + 0.30 };
    base[16] = { x: cx + 0.09, y: headY + 0.05 };
  } else if (armStyle === 'chin') {
    base[14] = { x: cx + 0.15, y: headY + 0.34 };
    base[16] = { x: cx + 0.02, y: headY + 0.10 };
  } else if (armStyle === 'peace') {
    base[14] = { x: cx + 0.20, y: headY + 0.26 };
    base[16] = { x: cx + 0.15, y: headY - 0.02 };
  } else if (armStyle === 'hair') {
    base[14] = { x: cx + 0.21, y: headY + 0.12 };
    base[16] = { x: cx + 0.10, y: headY - 0.12 };
  } else if (armStyle === 'wave') {
    base[14] = { x: cx + 0.23, y: headY + 0.22 };
    base[16] = { x: cx + 0.24, y: headY - 0.02 };
  } else if (armStyle === 'heart') {
    base[13] = { x: cx - 0.16, y: headY + 0.34 };
    base[14] = { x: cx + 0.16, y: headY + 0.34 };
    base[15] = { x: cx - 0.03, y: headY + 0.16 };
    base[16] = { x: cx + 0.03, y: headY + 0.16 };
  } else if (armStyle === 'shoulder_glance') {
    base[0] = { x: cx + 0.05, y: headY };
    base[7] = { x: cx - 0.04, y: headY + 0.01 };
    base[8] = { x: cx + 0.03, y: headY + 0.01 };
  }

  return makeSkeleton(base);
}

const VIBE_SELFIE_ARCHETYPES: Record<PoseVibe, SelfiePoseSpec[]> = {
  professional: [
    { label: 'Classic Headshot', people: 1, cx1: 0.50, headY: 0.35, headTiltX: 0, armStyle: 'headshot' },
    { label: 'CEO Tilt', people: 1, cx1: 0.50, headY: 0.35, headTiltX: 0.02, armStyle: 'headshot' },
    { label: 'Thoughtful Chin', people: 1, cx1: 0.50, headY: 0.36, headTiltX: -0.01, armStyle: 'chin' },
    { label: 'Power Shoulder', people: 1, cx1: 0.48, headY: 0.35, headTiltX: 0.03, armStyle: 'shoulder_glance' },
    { label: 'Composed Gaze', people: 1, cx1: 0.52, headY: 0.36, headTiltX: -0.02, armStyle: 'relaxed' },
    { label: 'Studio Portrait', people: 1, cx1: 0.50, headY: 0.33, headTiltX: 0, armStyle: 'headshot' },
    { label: 'Founder Frame', people: 1, cx1: 0.49, headY: 0.35, headTiltX: 0.015, armStyle: 'chin' },
    { label: 'LinkedIn Clean', people: 1, cx1: 0.50, headY: 0.34, headTiltX: 0, armStyle: 'headshot' },
    { label: 'Side Angle', people: 1, cx1: 0.51, headY: 0.35, headTiltX: -0.03, armStyle: 'shoulder_glance' },
    { label: 'Confident Smile', people: 1, cx1: 0.50, headY: 0.36, headTiltX: 0.01, armStyle: 'relaxed' },
  ],
  friends: [
    { label: 'Heads Together', people: 2, cx1: 0.39, cx2: 0.61, headY: 0.38, armStyle: 'together' },
    { label: 'Bestie Peace', people: 2, cx1: 0.38, cx2: 0.62, headY: 0.38, armStyle: 'peace' },
    { label: 'Squad Wave', people: 2, cx1: 0.37, cx2: 0.63, headY: 0.37, armStyle: 'wave' },
    { label: 'Lean In', people: 2, cx1: 0.41, cx2: 0.59, headY: 0.38, headTiltX: 0.02, armStyle: 'together' },
    { label: 'Cheek Bump', people: 2, cx1: 0.42, cx2: 0.58, headY: 0.39, armStyle: 'cheek' },
    { label: 'Duo Smile', people: 2, cx1: 0.38, cx2: 0.62, headY: 0.36, armStyle: 'headshot' },
    { label: 'Party Frame', people: 2, cx1: 0.39, cx2: 0.61, headY: 0.37, armStyle: 'peace' },
    { label: 'Coffee Catchup', people: 2, cx1: 0.40, cx2: 0.60, headY: 0.38, armStyle: 'chin' },
    { label: 'Double Heart', people: 2, cx1: 0.39, cx2: 0.61, headY: 0.38, armStyle: 'heart' },
    { label: 'Side by Side', people: 2, cx1: 0.36, cx2: 0.64, headY: 0.37, armStyle: 'relaxed' },
  ],
  casual: [
    { label: 'Easy Smile', people: 1, cx1: 0.50, headY: 0.36, headTiltX: 0, armStyle: 'relaxed' },
    { label: 'Peace Sign', people: 1, cx1: 0.50, headY: 0.37, headTiltX: 0.01, armStyle: 'peace' },
    { label: 'Hand on Cheek', people: 1, cx1: 0.50, headY: 0.37, headTiltX: -0.02, armStyle: 'cheek' },
    { label: 'Chin Rest', people: 1, cx1: 0.50, headY: 0.37, headTiltX: 0.01, armStyle: 'chin' },
    { label: 'Friendly Wave', people: 1, cx1: 0.49, headY: 0.36, headTiltX: 0, armStyle: 'wave' },
    { label: 'Head Tilt', people: 1, cx1: 0.50, headY: 0.36, headTiltX: 0.03, armStyle: 'relaxed' },
    { label: 'Hair Tuck', people: 1, cx1: 0.50, headY: 0.36, headTiltX: -0.02, armStyle: 'hair' },
    { label: 'Chill Vibe', people: 1, cx1: 0.49, headY: 0.35, headTiltX: 0.02, armStyle: 'headshot' },
    { label: 'Quick Glance', people: 1, cx1: 0.51, headY: 0.36, headTiltX: 0.03, armStyle: 'shoulder_glance' },
    { label: 'Weekend Snap', people: 1, cx1: 0.50, headY: 0.37, headTiltX: -0.01, armStyle: 'peace' },
  ],
  romantic: [
    { label: 'Close Tilt', people: 2, cx1: 0.43, cx2: 0.57, headY: 0.38, headTiltX: 0.02, armStyle: 'together' },
    { label: 'Heart Frame', people: 2, cx1: 0.41, cx2: 0.59, headY: 0.38, armStyle: 'heart' },
    { label: 'Soft Cheek', people: 2, cx1: 0.42, cx2: 0.58, headY: 0.38, armStyle: 'cheek' },
    { label: 'Golden Duo', people: 2, cx1: 0.40, cx2: 0.60, headY: 0.37, armStyle: 'relaxed' },
    { label: 'Forehead Lean', people: 2, cx1: 0.44, cx2: 0.56, headY: 0.38, headTiltX: 0.03, armStyle: 'together' },
    { label: 'Warm Gaze', people: 2, cx1: 0.42, cx2: 0.58, headY: 0.36, armStyle: 'headshot' },
    { label: 'Date Night', people: 2, cx1: 0.41, cx2: 0.59, headY: 0.38, armStyle: 'chin' },
    { label: 'Sweet Smile', people: 2, cx1: 0.40, cx2: 0.60, headY: 0.37, armStyle: 'peace' },
    { label: 'Couple Glance', people: 2, cx1: 0.43, cx2: 0.57, headY: 0.38, armStyle: 'shoulder_glance' },
    { label: 'Dreamy Pair', people: 2, cx1: 0.42, cx2: 0.58, headY: 0.39, armStyle: 'hair' },
  ],
  nature: [
    { label: 'Sunlit Gaze', people: 1, cx1: 0.50, headY: 0.34, headTiltX: 0.02, armStyle: 'relaxed' },
    { label: 'Breeze in Hair', people: 1, cx1: 0.50, headY: 0.35, headTiltX: -0.02, armStyle: 'hair' },
    { label: 'Golden Hour', people: 1, cx1: 0.49, headY: 0.35, headTiltX: 0.01, armStyle: 'cheek' },
    { label: 'Sky Look', people: 1, cx1: 0.50, headY: 0.33, headTiltX: 0.03, armStyle: 'headshot' },
    { label: 'Trail Pause', people: 1, cx1: 0.50, headY: 0.36, headTiltX: 0, armStyle: 'wave' },
    { label: 'Open Air', people: 1, cx1: 0.51, headY: 0.35, headTiltX: -0.02, armStyle: 'chin' },
    { label: 'Horizon Glance', people: 1, cx1: 0.52, headY: 0.35, headTiltX: 0.03, armStyle: 'shoulder_glance' },
    { label: 'Park Smile', people: 1, cx1: 0.50, headY: 0.36, headTiltX: 0, armStyle: 'peace' },
    { label: 'Warm Light', people: 1, cx1: 0.49, headY: 0.36, headTiltX: -0.01, armStyle: 'relaxed' },
    { label: 'Soft Wind', people: 1, cx1: 0.50, headY: 0.35, headTiltX: 0.02, armStyle: 'hair' },
  ],
  aesthetic: [
    { label: 'Editorial Cheek', people: 1, cx1: 0.50, headY: 0.37, headTiltX: 0.02, armStyle: 'cheek' },
    { label: 'High Hair', people: 1, cx1: 0.50, headY: 0.35, headTiltX: -0.02, armStyle: 'hair' },
    { label: 'Soft Chin', people: 1, cx1: 0.50, headY: 0.37, headTiltX: 0.01, armStyle: 'chin' },
    { label: 'Over Shoulder', people: 1, cx1: 0.51, headY: 0.36, headTiltX: 0.03, armStyle: 'shoulder_glance' },
    { label: 'Minimalist', people: 1, cx1: 0.50, headY: 0.35, headTiltX: 0, armStyle: 'headshot' },
    { label: 'Indie Peace', people: 1, cx1: 0.49, headY: 0.37, headTiltX: -0.02, armStyle: 'peace' },
    { label: 'Vogue Tilt', people: 1, cx1: 0.50, headY: 0.36, headTiltX: 0.03, armStyle: 'cheek' },
    { label: 'Studio Shadow', people: 1, cx1: 0.50, headY: 0.36, headTiltX: -0.02, armStyle: 'chin' },
    { label: 'Heart Accent', people: 1, cx1: 0.50, headY: 0.37, headTiltX: 0, armStyle: 'heart' },
    { label: 'Film Portrait', people: 1, cx1: 0.50, headY: 0.35, headTiltX: 0.015, armStyle: 'relaxed' },
  ],
};

const VIBE_FULL_ARCHETYPES: Record<PoseVibe, FullPoseSpec[]> = {
  professional: [
    { label: 'CEO Stance', people: 1, cx1: 0.50, lean1: 0, handMode: 'crossed' },
    { label: 'Executive Lean', people: 1, cx1: 0.49, lean1: 0.015, handMode: 'pocket' },
    { label: 'Power Hip', people: 1, cx1: 0.50, lean1: 0, handMode: 'hip' },
    { label: 'Keynote Open', people: 1, cx1: 0.50, lean1: 0, handMode: 'open' },
    { label: 'Studio Classic', people: 1, cx1: 0.50, lean1: 0, handMode: 'relaxed' },
    { label: 'Confident Walk', people: 1, cx1: 0.50, lean1: 0.01, handMode: 'walk' },
    { label: 'Thoughtful Pose', people: 1, cx1: 0.50, lean1: -0.01, handMode: 'chin' },
    { label: 'Founder Cross', people: 1, cx1: 0.51, lean1: 0, handMode: 'crossed' },
    { label: 'Formal Upright', people: 1, cx1: 0.50, lean1: 0, handMode: 'pocket' },
    { label: 'Editorial Pro', people: 1, cx1: 0.49, lean1: 0.02, handMode: 'hip' },
  ],
  friends: [
    { label: 'Two Friends', people: 2, cx1: 0.36, cx2: 0.64, lean1: 0.01, lean2: -0.01, handMode: 'relaxed' },
    { label: 'Squad Wave', people: 2, cx1: 0.35, cx2: 0.65, lean1: 0, lean2: 0, handMode: 'wave' },
    { label: 'Walk Together', people: 2, cx1: 0.36, cx2: 0.64, lean1: 0.01, lean2: -0.01, handMode: 'walk' },
    { label: 'Cool Cross', people: 2, cx1: 0.37, cx2: 0.63, lean1: 0, lean2: 0, handMode: 'crossed' },
    { label: 'Hip & Chill', people: 2, cx1: 0.36, cx2: 0.64, lean1: 0.02, lean2: -0.02, handMode: 'hip' },
    { label: 'Open Arms', people: 2, cx1: 0.35, cx2: 0.65, lean1: 0, lean2: 0, handMode: 'open' },
    { label: 'Side Pockets', people: 2, cx1: 0.37, cx2: 0.63, lean1: 0.01, lean2: -0.01, handMode: 'pocket' },
    { label: 'Close Buddies', people: 2, cx1: 0.39, cx2: 0.61, lean1: 0.02, lean2: -0.02, handMode: 'relaxed' },
    { label: 'City Walk', people: 2, cx1: 0.36, cx2: 0.64, lean1: 0, lean2: 0, handMode: 'walk' },
    { label: 'Besties Pose', people: 2, cx1: 0.38, cx2: 0.62, lean1: 0.015, lean2: -0.015, handMode: 'wave' },
  ],
  casual: [
    { label: 'Relaxed Lean', people: 1, cx1: 0.50, lean1: 0.02, handMode: 'pocket' },
    { label: 'Candid Walk', people: 1, cx1: 0.50, lean1: 0, handMode: 'walk' },
    { label: 'Easy Wave', people: 1, cx1: 0.50, lean1: -0.01, handMode: 'wave' },
    { label: 'Street Cross', people: 1, cx1: 0.50, lean1: 0, handMode: 'crossed' },
    { label: 'Cool Hip', people: 1, cx1: 0.50, lean1: 0.015, handMode: 'hip' },
    { label: 'Standing Chill', people: 1, cx1: 0.50, lean1: 0, handMode: 'relaxed' },
    { label: 'Look Away', people: 1, cx1: 0.49, lean1: 0.025, handMode: 'pocket' },
    { label: 'Chin Think', people: 1, cx1: 0.50, lean1: 0, handMode: 'chin' },
    { label: 'Open Stance', people: 1, cx1: 0.50, lean1: 0, handMode: 'open' },
    { label: 'Weekend Stride', people: 1, cx1: 0.51, lean1: -0.015, handMode: 'walk' },
  ],
  romantic: [
    { label: 'Couple Close', people: 2, cx1: 0.41, cx2: 0.59, lean1: 0.025, lean2: -0.025, handMode: 'relaxed' },
    { label: 'Walk & Hold', people: 2, cx1: 0.40, cx2: 0.60, lean1: 0.015, lean2: -0.015, handMode: 'walk' },
    { label: 'Sweet Lean', people: 2, cx1: 0.42, cx2: 0.58, lean1: 0.03, lean2: -0.03, handMode: 'pocket' },
    { label: 'Sunset Frame', people: 2, cx1: 0.39, cx2: 0.61, lean1: 0.02, lean2: -0.02, handMode: 'open' },
    { label: 'Arch Duo', people: 2, cx1: 0.40, cx2: 0.60, lean1: 0.01, lean2: -0.01, handMode: 'hip' },
    { label: 'Playful Wave', people: 2, cx1: 0.40, cx2: 0.60, lean1: 0.02, lean2: -0.02, handMode: 'wave' },
    { label: 'Quiet Moment', people: 2, cx1: 0.43, cx2: 0.57, lean1: 0.025, lean2: -0.025, handMode: 'relaxed' },
    { label: 'Date Stroll', people: 2, cx1: 0.41, cx2: 0.59, lean1: 0.01, lean2: -0.01, handMode: 'walk' },
    { label: 'Soft Chin', people: 2, cx1: 0.41, cx2: 0.59, lean1: 0.02, lean2: -0.02, handMode: 'chin' },
    { label: 'Together Forever', people: 2, cx1: 0.42, cx2: 0.58, lean1: 0.02, lean2: -0.02, handMode: 'crossed' },
  ],
  nature: [
    { label: 'Open Horizon', people: 1, cx1: 0.50, lean1: 0, handMode: 'open' },
    { label: 'Trail Stride', people: 1, cx1: 0.50, lean1: 0.01, handMode: 'walk' },
    { label: 'Summit Wave', people: 1, cx1: 0.50, lean1: 0, handMode: 'wave' },
    { label: 'Breeze Stand', people: 1, cx1: 0.50, lean1: 0.02, handMode: 'relaxed' },
    { label: 'Tree Lean', people: 1, cx1: 0.48, lean1: 0.025, handMode: 'pocket' },
    { label: 'Look Out', people: 1, cx1: 0.51, lean1: -0.02, handMode: 'hip' },
    { label: 'Calm Pause', people: 1, cx1: 0.50, lean1: 0, handMode: 'chin' },
    { label: 'Forest Walk', people: 1, cx1: 0.49, lean1: 0.01, handMode: 'walk' },
    { label: 'Meadow Arms', people: 1, cx1: 0.50, lean1: 0, handMode: 'open' },
    { label: 'Outdoor Chill', people: 1, cx1: 0.50, lean1: 0.015, handMode: 'crossed' },
  ],
  aesthetic: [
    { label: 'Editorial Arch', people: 1, cx1: 0.50, lean1: 0.02, handMode: 'chin' },
    { label: 'Model Cross', people: 1, cx1: 0.50, lean1: -0.015, handMode: 'crossed' },
    { label: 'Runway Stride', people: 1, cx1: 0.50, lean1: 0.01, handMode: 'walk' },
    { label: 'Hip Contour', people: 1, cx1: 0.50, lean1: 0.02, handMode: 'hip' },
    { label: 'Minimal Line', people: 1, cx1: 0.50, lean1: 0, handMode: 'relaxed' },
    { label: 'Wall Lean', people: 1, cx1: 0.48, lean1: 0.03, handMode: 'pocket' },
    { label: 'High Reach', people: 1, cx1: 0.50, lean1: -0.01, handMode: 'wave' },
    { label: 'Wide Frame', people: 1, cx1: 0.50, lean1: 0, handMode: 'open' },
    { label: 'Soft Look', people: 1, cx1: 0.51, lean1: -0.02, handMode: 'chin' },
    { label: 'Lookbook Pose', people: 1, cx1: 0.50, lean1: 0.015, handMode: 'hip' },
  ],
};

// Deterministic 10-step posture variations per archetype => 10 * 10 = 100 poses per category.
const VARIATION_PARAMS: ReadonlyArray<{
  dx: number;
  dy: number;
  headTiltX: number;
  armLiftY: number;
  mirror: boolean;
}> = [
  { dx: 0, dy: 0, headTiltX: 0, armLiftY: 0, mirror: false },
  { dx: 0, dy: 0, headTiltX: 0, armLiftY: 0, mirror: true },
  { dx: -0.02, dy: 0, headTiltX: 0.015, armLiftY: -0.02, mirror: false },
  { dx: 0.02, dy: 0, headTiltX: -0.015, armLiftY: -0.02, mirror: true },
  { dx: 0, dy: -0.02, headTiltX: 0.02, armLiftY: 0.02, mirror: false },
  { dx: 0, dy: 0.02, headTiltX: -0.02, armLiftY: 0.02, mirror: true },
  { dx: -0.025, dy: -0.01, headTiltX: 0.025, armLiftY: -0.03, mirror: false },
  { dx: 0.025, dy: -0.01, headTiltX: -0.025, armLiftY: -0.03, mirror: true },
  { dx: -0.015, dy: 0.015, headTiltX: -0.01, armLiftY: 0.03, mirror: false },
  { dx: 0.015, dy: 0.015, headTiltX: 0.01, armLiftY: 0.03, mirror: true },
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
    const archetypes = VIBE_SELFIE_ARCHETYPES[vibe];
    for (let vIdx = 0; vIdx < VARIATION_PARAMS.length; vIdx++) {
      const vp = VARIATION_PARAMS[vIdx];
      for (let aIdx = 0; aIdx < archetypes.length; aIdx++) {
        const spec = archetypes[aIdx];
        const num = list.length + 1;
        const p1Base = buildSelfiePerson(
          spec.cx1,
          spec.headY ?? 0.36,
          spec.headTiltX ?? 0,
          spec.armStyle,
        );
        const skeletons = [
          varySkeleton(
            vp.mirror ? mirrorSkeletonX(p1Base) : p1Base,
            vp.dx,
            vp.dy,
            vp.headTiltX,
            vp.armLiftY,
          ),
        ];
        if (spec.people === 2 && spec.cx2 !== undefined) {
          const p2Base = buildSelfiePerson(
            spec.cx2,
            spec.headY ?? 0.38,
            -(spec.headTiltX ?? 0),
            spec.armStyle === 'together' ? 'together' : 'relaxed',
          );
          skeletons.push(
            varySkeleton(
              vp.mirror ? mirrorSkeletonX(p2Base) : p2Base,
              -vp.dx,
              vp.dy,
              -vp.headTiltX,
              vp.armLiftY,
            ),
          );
        }
        list.push({
          id: `s-${vibe}-${num}`,
          label: vIdx === 0 ? spec.label : `${spec.label} ${num}`,
          anchor: 'none',
          people: spec.people,
          vibe,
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
    const archetypes = VIBE_FULL_ARCHETYPES[vibe];
    for (let vIdx = 0; vIdx < VARIATION_PARAMS.length; vIdx++) {
      const vp = VARIATION_PARAMS[vIdx];
      for (let aIdx = 0; aIdx < archetypes.length; aIdx++) {
        const spec = archetypes[aIdx];
        const num = list.length + 1;
        const p1Base = buildFullPerson(spec.cx1, spec.lean1 ?? 0, spec.handMode);
        const skeletons = [
          varySkeleton(
            vp.mirror ? mirrorSkeletonX(p1Base) : p1Base,
            vp.dx,
            vp.dy,
            vp.headTiltX,
            vp.armLiftY,
          ),
        ];
        if (spec.people === 2 && spec.cx2 !== undefined) {
          const p2Base = buildFullPerson(spec.cx2, spec.lean2 ?? 0, spec.handMode);
          skeletons.push(
            varySkeleton(
              vp.mirror ? mirrorSkeletonX(p2Base) : p2Base,
              -vp.dx,
              vp.dy,
              -vp.headTiltX,
              vp.armLiftY,
            ),
          );
        }
        list.push({
          id: `f-${vibe}-${num}`,
          label: vIdx === 0 ? spec.label : `${spec.label} ${num}`,
          anchor: 'none',
          people: spec.people,
          vibe,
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

export function getPosesForVibe(shot: 'full' | 'selfie', vibe: PoseVibe): PoseTemplate[] {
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
