export type AnchorType = 'bike' | 'arch' | 'tree' | 'bench' | 'none';
export type PoseVibe = 'casual' | 'pro' | 'aesthetic';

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

function makeStandingSkeleton(cx: number, topY: number, scale = 1, leanX = 0): Array<TemplatePoint | undefined> {
  const s = scale;
  return makeSkeleton({
    0: { x: cx + leanX * 0.8, y: topY },
    11: { x: cx - 0.065 * s + leanX * 0.5, y: topY + 0.10 * s },
    12: { x: cx + 0.065 * s + leanX * 0.5, y: topY + 0.10 * s },
    13: { x: cx - 0.095 * s + leanX * 0.3, y: topY + 0.23 * s },
    14: { x: cx + 0.095 * s + leanX * 0.3, y: topY + 0.23 * s },
    15: { x: cx - 0.085 * s + leanX * 0.1, y: topY + 0.36 * s },
    16: { x: cx + 0.085 * s + leanX * 0.1, y: topY + 0.36 * s },
    23: { x: cx - 0.045 * s, y: topY + 0.35 * s },
    24: { x: cx + 0.045 * s, y: topY + 0.35 * s },
    25: { x: cx - 0.050 * s, y: topY + 0.53 * s },
    26: { x: cx + 0.055 * s, y: topY + 0.53 * s },
    27: { x: cx - 0.055 * s, y: topY + 0.70 * s },
    28: { x: cx + 0.065 * s, y: topY + 0.70 * s },
  });
}

export const POSES: PoseTemplate[] = [
  {
    id: 't1',
    label: 'Lean on bike',
    anchor: 'bike',
    people: 1,
    vibe: 'casual',
    skeletons: [
      makeSkeleton({
        0: { x: 0.48, y: 0.18 },
        11: { x: 0.42, y: 0.28 },
        12: { x: 0.55, y: 0.29 },
        13: { x: 0.39, y: 0.41 },
        14: { x: 0.60, y: 0.40 },
        15: { x: 0.42, y: 0.53 },
        16: { x: 0.64, y: 0.49 },
        23: { x: 0.44, y: 0.53 },
        24: { x: 0.53, y: 0.53 },
        25: { x: 0.43, y: 0.71 },
        26: { x: 0.56, y: 0.70 },
        27: { x: 0.42, y: 0.88 },
        28: { x: 0.58, y: 0.87 },
      }),
    ],
  },
  {
    id: 't2',
    label: 'Stand by arch',
    anchor: 'arch',
    people: 1,
    vibe: 'aesthetic',
    skeletons: [makeStandingSkeleton(0.5, 0.16, 1.0, 0)],
  },
  {
    id: 't3',
    label: 'Two by bike',
    anchor: 'bike',
    people: 2,
    vibe: 'casual',
    skeletons: [
      makeStandingSkeleton(0.36, 0.17, 0.96, 0.025),
      makeStandingSkeleton(0.64, 0.18, 0.96, -0.015),
    ],
  },
  {
    id: 't4',
    label: 'Framed by arch',
    anchor: 'arch',
    people: 2,
    vibe: 'aesthetic',
    skeletons: [
      makeStandingSkeleton(0.35, 0.16, 1.0, 0),
      makeStandingSkeleton(0.65, 0.16, 1.0, 0),
    ],
  },
  {
    id: 't5',
    label: 'Sit on bench',
    anchor: 'bench',
    people: 1,
    vibe: 'casual',
    skeletons: [
      makeSkeleton({
        0: { x: 0.50, y: 0.24 },
        11: { x: 0.44, y: 0.34 },
        12: { x: 0.56, y: 0.34 },
        13: { x: 0.41, y: 0.46 },
        14: { x: 0.59, y: 0.46 },
        15: { x: 0.45, y: 0.55 },
        16: { x: 0.55, y: 0.55 },
        23: { x: 0.45, y: 0.58 },
        24: { x: 0.55, y: 0.58 },
        25: { x: 0.42, y: 0.69 },
        26: { x: 0.58, y: 0.69 },
        27: { x: 0.43, y: 0.86 },
        28: { x: 0.57, y: 0.86 },
      }),
    ],
  },
  {
    id: 't6',
    label: 'Arms crossed',
    anchor: 'none',
    people: 2,
    vibe: 'pro',
    skeletons: [
      makeSkeleton({
        0: { x: 0.36, y: 0.17 },
        11: { x: 0.30, y: 0.27 },
        12: { x: 0.42, y: 0.27 },
        13: { x: 0.28, y: 0.39 },
        14: { x: 0.44, y: 0.39 },
        15: { x: 0.39, y: 0.39 },
        16: { x: 0.33, y: 0.39 },
        23: { x: 0.32, y: 0.52 },
        24: { x: 0.40, y: 0.52 },
        25: { x: 0.32, y: 0.70 },
        26: { x: 0.40, y: 0.70 },
        27: { x: 0.32, y: 0.87 },
        28: { x: 0.40, y: 0.87 },
      }),
      makeSkeleton({
        0: { x: 0.64, y: 0.17 },
        11: { x: 0.58, y: 0.27 },
        12: { x: 0.70, y: 0.27 },
        13: { x: 0.56, y: 0.39 },
        14: { x: 0.72, y: 0.39 },
        15: { x: 0.67, y: 0.39 },
        16: { x: 0.61, y: 0.39 },
        23: { x: 0.60, y: 0.52 },
        24: { x: 0.68, y: 0.52 },
        25: { x: 0.60, y: 0.70 },
        26: { x: 0.68, y: 0.70 },
        27: { x: 0.60, y: 0.87 },
        28: { x: 0.68, y: 0.87 },
      }),
    ],
  },
];

// Selfie templates use ONLY landmarks 0, 7, 8, 11, 12, 13, 14, 15, 16.
export const POSES_SELFIE: PoseTemplate[] = [
  {
    id: 'ts1',
    label: 'Hand on cheek',
    anchor: 'none',
    people: 1,
    vibe: 'casual',
    skeletons: [
      makeSkeleton({
        0: { x: 0.49, y: 0.38 },
        7: { x: 0.42, y: 0.37 },
        8: { x: 0.57, y: 0.39 },
        11: { x: 0.36, y: 0.64 },
        12: { x: 0.64, y: 0.64 },
        13: { x: 0.32, y: 0.86 },
        14: { x: 0.68, y: 0.68 },
        15: { x: 0.36, y: 0.96 },
        16: { x: 0.58, y: 0.42 },
      }),
    ],
  },
  {
    id: 'ts2',
    label: 'Chin on hand',
    anchor: 'none',
    people: 1,
    vibe: 'aesthetic',
    skeletons: [
      makeSkeleton({
        0: { x: 0.50, y: 0.37 },
        7: { x: 0.42, y: 0.37 },
        8: { x: 0.58, y: 0.37 },
        11: { x: 0.36, y: 0.64 },
        12: { x: 0.64, y: 0.64 },
        13: { x: 0.33, y: 0.88 },
        14: { x: 0.66, y: 0.72 },
        15: { x: 0.38, y: 0.96 },
        16: { x: 0.52, y: 0.45 },
      }),
    ],
  },
  {
    id: 'ts3',
    label: 'Peace by temple',
    anchor: 'none',
    people: 1,
    vibe: 'casual',
    skeletons: [
      makeSkeleton({
        0: { x: 0.50, y: 0.38 },
        7: { x: 0.42, y: 0.38 },
        8: { x: 0.58, y: 0.38 },
        11: { x: 0.36, y: 0.65 },
        12: { x: 0.64, y: 0.65 },
        13: { x: 0.32, y: 0.88 },
        14: { x: 0.70, y: 0.62 },
        15: { x: 0.35, y: 0.96 },
        16: { x: 0.64, y: 0.34 },
      }),
    ],
  },
  {
    id: 'ts4',
    label: 'Hand in hair',
    anchor: 'none',
    people: 1,
    vibe: 'aesthetic',
    skeletons: [
      makeSkeleton({
        0: { x: 0.50, y: 0.34 },
        7: { x: 0.42, y: 0.38 },
        8: { x: 0.58, y: 0.38 },
        11: { x: 0.36, y: 0.65 },
        12: { x: 0.64, y: 0.65 },
        13: { x: 0.32, y: 0.88 },
        14: { x: 0.71, y: 0.46 },
        15: { x: 0.36, y: 0.96 },
        16: { x: 0.60, y: 0.22 },
      }),
    ],
  },
  {
    id: 'ts5',
    label: 'Two heads together',
    anchor: 'none',
    people: 2,
    vibe: 'casual',
    skeletons: [
      makeSkeleton({
        0: { x: 0.42, y: 0.38 },
        7: { x: 0.35, y: 0.38 },
        8: { x: 0.48, y: 0.38 },
        11: { x: 0.26, y: 0.65 },
        12: { x: 0.50, y: 0.65 },
        13: { x: 0.22, y: 0.88 },
        14: { x: 0.52, y: 0.88 },
        15: { x: 0.26, y: 0.96 },
        16: { x: 0.50, y: 0.96 },
      }),
      makeSkeleton({
        0: { x: 0.58, y: 0.38 },
        7: { x: 0.52, y: 0.38 },
        8: { x: 0.65, y: 0.38 },
        11: { x: 0.50, y: 0.65 },
        12: { x: 0.74, y: 0.65 },
        13: { x: 0.48, y: 0.88 },
        14: { x: 0.78, y: 0.88 },
        15: { x: 0.50, y: 0.96 },
        16: { x: 0.74, y: 0.96 },
      }),
    ],
  },
  {
    id: 'ts6',
    label: 'Over-shoulder glance',
    anchor: 'none',
    people: 1,
    vibe: 'pro',
    skeletons: [
      makeSkeleton({
        0: { x: 0.56, y: 0.37 },
        7: { x: 0.47, y: 0.37 },
        8: { x: 0.53, y: 0.38 },
        11: { x: 0.38, y: 0.64 },
        12: { x: 0.62, y: 0.62 },
        13: { x: 0.34, y: 0.86 },
        14: { x: 0.66, y: 0.84 },
        15: { x: 0.36, y: 0.95 },
        16: { x: 0.64, y: 0.95 },
      }),
    ],
  },
];

export function pickTemplateSelfie(activeCount: number, vibe?: PoseVibe): PoseTemplate {
  const targetPeople = activeCount >= 2 ? 2 : 1;
  if (vibe) {
    const match = POSES_SELFIE.find((p) => p.people === targetPeople && p.vibe === vibe);
    if (match) return match;
  }
  const sameCount = POSES_SELFIE.find((p) => p.people === targetPeople);
  return sameCount ?? POSES_SELFIE[0];
}

export function pickTemplate(
  activeCount: number,
  anchor: AnchorType | null,
  shot: 'full' | 'selfie' = 'full',
): PoseTemplate {
  if (shot === 'selfie') {
    return pickTemplateSelfie(activeCount);
  }

  const targetPeople = activeCount >= 2 ? 2 : 1;

  if (anchor) {
    const exact = POSES.find((p) => p.people === targetPeople && p.anchor === anchor);
    if (exact) return exact;
  }

  const neutral = POSES.find((p) => p.people === targetPeople && p.anchor === 'none');
  if (neutral) return neutral;

  const sameCount = POSES.find((p) => p.people === targetPeople);
  return sameCount ?? POSES[0];
}
