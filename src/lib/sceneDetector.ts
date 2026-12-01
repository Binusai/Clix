import { FilesetResolver, ObjectDetector, type NormalizedLandmark } from '@mediapipe/tasks-vision';
import { POSE_WASM_BASE_PATH, type SmoothedPose } from './poseLandmarker';

export const OBJECT_MODEL_PATH = '/models/efficientdet_lite0.tflite';

export type DetectedProp = 'bike' | 'car' | 'bench' | 'stairs' | 'specs' | 'pet' | 'none';
export type DetectedEnvironment = 'mountain' | 'nature' | 'urban' | 'plain';

export interface DetectedSceneInfo {
  props: DetectedProp[];
  prop: DetectedProp;
  environment: DetectedEnvironment;
  peopleCount: number;
  vehiclePeopleCount: number;
  label: string;
}

interface Box2D {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

interface VehicleBox extends Box2D {
  kind: 'bike' | 'car';
  seenAt: number;
}

const OBJ_INPUT_SIZE = 320;
const ENV_SAMPLE_SIZE = 48;
const PROP_HOLD_MS = 2500;
const VEHICLE_BOX_HOLD_MS = 1800;
const PEOPLE_DROP_HOLD_MS = 900;

let objCanvas: HTMLCanvasElement | null = null;
let objCtx: CanvasRenderingContext2D | null = null;
let sampleCanvas: HTMLCanvasElement | null = null;
let sampleCtx: CanvasRenderingContext2D | null = null;

// Temporal sticky memory so brief rider/friend occlusion never flickers detection or people count.
const propLastSeenAt = new Map<DetectedProp, number>();
let cachedVehicleBoxes: VehicleBox[] = [];
let stablePeopleCount = 0;
let peopleLastHigherAt = 0;
let stableVehiclePeopleCount = 0;
let vehiclePeopleLastHigherAt = 0;

export async function loadObjectDetector(): Promise<ObjectDetector | null> {
  try {
    const vision = await FilesetResolver.forVisionTasks(POSE_WASM_BASE_PATH);
    let detector: ObjectDetector;
    try {
      detector = await ObjectDetector.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: OBJECT_MODEL_PATH,
          delegate: 'GPU',
        },
        runningMode: 'VIDEO',
        // 0.22 catches bikes/cars/people even when partially occluded.
        scoreThreshold: 0.22,
        maxResults: 20,
      });
    } catch {
      detector = await ObjectDetector.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: OBJECT_MODEL_PATH,
          delegate: 'CPU',
        },
        runningMode: 'VIDEO',
        scoreThreshold: 0.22,
        maxResults: 20,
      });
    }

    const warmup = document.createElement('canvas');
    warmup.width = 1;
    warmup.height = 1;
    detector.detectForVideo(warmup, performance.now());
    return detector;
  } catch {
    return null;
  }
}

interface DrawRect {
  dx: number;
  dy: number;
  dw: number;
  dh: number;
}

function drawAspectPreserved(
  video: HTMLVideoElement,
  ctx: CanvasRenderingContext2D,
  targetSize: number,
): DrawRect {
  const vw = video.videoWidth || targetSize;
  const vh = video.videoHeight || targetSize;
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, targetSize, targetSize);

  const scale = Math.min(targetSize / vw, targetSize / vh);
  const dw = vw * scale;
  const dh = vh * scale;
  const dx = (targetSize - dw) * 0.5;
  const dy = (targetSize - dh) * 0.5;
  ctx.drawImage(video, dx, dy, dw, dh);
  return { dx, dy, dw, dh };
}

function boxesOverlapOrClose(a: Box2D, b: Box2D, padX: number, padY: number): boolean {
  return (
    a.x0 <= b.x1 + padX &&
    a.x1 >= b.x0 - padX &&
    a.y0 <= b.y1 + padY &&
    a.y1 >= b.y0 - padY
  );
}

function isSamePersonBox(a: Box2D, b: Box2D): boolean {
  const acx = (a.x0 + a.x1) * 0.5;
  const acy = (a.y0 + a.y1) * 0.5;
  const bcx = (b.x0 + b.x1) * 0.5;
  const bcy = (b.y0 + b.y1) * 0.5;
  const aw = Math.max(12, a.x1 - a.x0);
  const bw = Math.max(12, b.x1 - b.x0);
  const ah = Math.max(16, a.y1 - a.y0);
  const bh = Math.max(16, b.y1 - b.y0);
  return (
    Math.abs(acx - bcx) < Math.max(aw, bw) * 0.5 &&
    Math.abs(acy - bcy) < Math.max(ah, bh) * 0.5
  );
}

function addUniquePersonBox(list: Box2D[], candidate: Box2D): void {
  for (let i = 0; i < list.length; i++) {
    if (isSamePersonBox(list[i], candidate)) {
      return;
    }
  }
  list.push(candidate);
}

function poseToBox(pose: SmoothedPose, rect: DrawRect): Box2D | null {
  const lms = pose.landmarks;
  let minX = 1;
  let minY = 1;
  let maxX = 0;
  let maxY = 0;
  let valid = 0;
  for (let i = 0; i < lms.length; i++) {
    const lm = lms[i];
    if (!lm || (lm.visibility !== undefined && lm.visibility < 0.15)) continue;
    if (lm.x < minX) minX = lm.x;
    if (lm.y < minY) minY = lm.y;
    if (lm.x > maxX) maxX = lm.x;
    if (lm.y > maxY) maxY = lm.y;
    valid += 1;
  }
  if (valid < 3) return null;
  return {
    x0: rect.dx + minX * rect.dw,
    y0: rect.dy + minY * rect.dh,
    x1: rect.dx + maxX * rect.dw,
    y1: rect.dy + maxY * rect.dh,
  };
}

function faceToBox(lms: NormalizedLandmark[], rect: DrawRect): Box2D | null {
  if (lms.length < 10) return null;
  let minX = 1;
  let minY = 1;
  let maxX = 0;
  let maxY = 0;
  for (let i = 0; i < lms.length; i += 4) {
    const lm = lms[i];
    if (lm.x < minX) minX = lm.x;
    if (lm.y < minY) minY = lm.y;
    if (lm.x > maxX) maxX = lm.x;
    if (lm.y > maxY) maxY = lm.y;
  }
  const fw = (maxX - minX) * rect.dw;
  const fh = (maxY - minY) * rect.dh;
  const cx = rect.dx + ((minX + maxX) * 0.5) * rect.dw;
  const cy = rect.dy + ((minY + maxY) * 0.5) * rect.dh;
  return {
    x0: cx - fw * 1.1,
    y0: cy - fh * 0.8,
    x1: cx + fw * 1.1,
    y1: cy + fh * 3.5,
  };
}

function detectStairsFromGray(gray: Float32Array, size: number): boolean {
  let horizontalBands = 0;
  let prevBandRow = -10;

  for (let y = Math.floor(size * 0.28); y < size - 2; y++) {
    let rowGradSum = 0;
    let vertGradSum = 0;
    for (let x = 4; x < size - 4; x++) {
      const idx = y * size + x;
      rowGradSum += Math.abs(gray[idx + size] - gray[idx - size]);
      vertGradSum += Math.abs(gray[idx + 1] - gray[idx - 1]);
    }
    const avgHoriz = rowGradSum / (size - 8);
    const avgVert = vertGradSum / (size - 8);
    if (avgHoriz > 20 && avgHoriz > avgVert * 1.45 && y - prevBandRow >= 2) {
      horizontalBands += 1;
      prevBandRow = y;
    }
  }

  return horizontalBands >= 5;
}

function detectSpecsFromFace(
  ctx: CanvasRenderingContext2D,
  size: number,
  faceLandmarks: NormalizedLandmark[][],
): boolean {
  if (faceLandmarks.length === 0) return false;
  const lms = faceLandmarks[0];
  const noseBridge = lms[6] ?? lms[168];
  const leftOuter = lms[33];
  const rightOuter = lms[263];
  if (!noseBridge || !leftOuter || !rightOuter) return false;

  const eyeSpanPx = Math.hypot(
    (rightOuter.x - leftOuter.x) * size,
    (rightOuter.y - leftOuter.y) * size,
  );
  if (eyeSpanPx < 6) return false;

  const bx = Math.max(1, Math.min(size - 2, Math.round(noseBridge.x * size)));
  const by = Math.max(2, Math.min(size - 3, Math.round(noseBridge.y * size)));
  const patch = ctx.getImageData(bx - 1, by - 2, 3, 5).data;

  let minLum = 255;
  let maxLum = 0;
  for (let i = 0; i < patch.length; i += 4) {
    const lum = 0.299 * patch[i] + 0.587 * patch[i + 1] + 0.114 * patch[i + 2];
    if (lum < minLum) minLum = lum;
    if (lum > maxLum) maxLum = lum;
  }

  return maxLum - minLum > 42;
}

function analyzeVisualFeatures(
  video: HTMLVideoElement,
  faceLandmarks: NormalizedLandmark[][],
): { environment: DetectedEnvironment; hasStairs: boolean; hasSpecs: boolean } {
  if (!sampleCanvas) {
    sampleCanvas = document.createElement('canvas');
    sampleCanvas.width = ENV_SAMPLE_SIZE;
    sampleCanvas.height = ENV_SAMPLE_SIZE;
    sampleCtx = sampleCanvas.getContext('2d', { willReadFrequently: true });
  }
  if (!sampleCtx) {
    return { environment: 'plain', hasStairs: false, hasSpecs: false };
  }

  sampleCtx.drawImage(video, 0, 0, ENV_SAMPLE_SIZE, ENV_SAMPLE_SIZE);
  const { data } = sampleCtx.getImageData(0, 0, ENV_SAMPLE_SIZE, ENV_SAMPLE_SIZE);

  const gray = new Float32Array(ENV_SAMPLE_SIZE * ENV_SAMPLE_SIZE);
  let topSkyPixels = 0;
  let greenPixels = 0;
  let grayPixels = 0;
  const totalTop = (ENV_SAMPLE_SIZE * ENV_SAMPLE_SIZE) / 3;
  const totalPixels = ENV_SAMPLE_SIZE * ENV_SAMPLE_SIZE;

  for (let y = 0; y < ENV_SAMPLE_SIZE; y++) {
    for (let x = 0; x < ENV_SAMPLE_SIZE; x++) {
      const pIdx = y * ENV_SAMPLE_SIZE + x;
      const idx = pIdx * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      gray[pIdx] = 0.299 * r + 0.587 * g + 0.114 * b;

      if (y < ENV_SAMPLE_SIZE / 3 && b > r + 14 && b > 105) {
        topSkyPixels += 1;
      }
      if (g > r + 10 && g > b + 6 && g > 55) {
        greenPixels += 1;
      }
      const maxCh = Math.max(r, g, b);
      const minCh = Math.min(r, g, b);
      if (maxCh - minCh < 18 && maxCh > 45 && maxCh < 200) {
        grayPixels += 1;
      }
    }
  }

  const skyRatio = topSkyPixels / totalTop;
  const greenRatio = greenPixels / totalPixels;
  const grayRatio = grayPixels / totalPixels;

  let environment: DetectedEnvironment = 'plain';
  if (skyRatio > 0.22 && greenRatio > 0.08) environment = 'mountain';
  else if (greenRatio > 0.18) environment = 'nature';
  else if (skyRatio > 0.28) environment = 'mountain';
  else if (grayRatio > 0.55) environment = 'urban';

  const hasStairs =
    faceLandmarks.length === 0 || environment === 'urban' || environment === 'plain'
      ? detectStairsFromGray(gray, ENV_SAMPLE_SIZE)
      : false;
  const hasSpecs = detectSpecsFromFace(sampleCtx, ENV_SAMPLE_SIZE, faceLandmarks);

  return { environment, hasStairs, hasSpecs };
}

function propDisplayName(p: DetectedProp): string {
  switch (p) {
    case 'bike':
      return 'Bike';
    case 'car':
      return 'Car';
    case 'bench':
      return 'Bench';
    case 'stairs':
      return 'Stairs';
    case 'specs':
      return 'Specs';
    case 'pet':
      return 'Pet';
    default:
      return 'Plain';
  }
}

export function detectSceneAndProps(
  detector: ObjectDetector | null,
  video: HTMLVideoElement,
  faceLandmarks: NormalizedLandmark[][],
  poseLandmarks: SmoothedPose[],
  timestampMs: number,
): DetectedSceneInfo {
  const now = performance.now();
  const seenNow = new Set<DetectedProp>();
  const personBoxes: Box2D[] = [];
  const freshVehicleBoxes: VehicleBox[] = [];

  let rect: DrawRect = { dx: 0, dy: 0, dw: OBJ_INPUT_SIZE, dh: OBJ_INPUT_SIZE };

  if (video.videoWidth > 0 && video.videoHeight > 0) {
    if (!objCanvas) {
      objCanvas = document.createElement('canvas');
      objCanvas.width = OBJ_INPUT_SIZE;
      objCanvas.height = OBJ_INPUT_SIZE;
      objCtx = objCanvas.getContext('2d');
    }

    if (objCtx && objCanvas) {
      rect = drawAspectPreserved(video, objCtx, OBJ_INPUT_SIZE);
      if (detector) {
        try {
          const result = detector.detectForVideo(objCanvas, timestampMs);
          for (let i = 0; i < result.detections.length; i++) {
            const det = result.detections[i];
            const cats = det.categories;
            if (!cats) continue;

            const bb = det.boundingBox;
            const box: Box2D | null = bb
              ? {
                  x0: bb.originX,
                  y0: bb.originY,
                  x1: bb.originX + bb.width,
                  y1: bb.originY + bb.height,
                }
              : null;

            for (let c = 0; c < cats.length; c++) {
              const name = cats[c].categoryName?.toLowerCase() ?? '';
              const score = cats[c].score ?? 0;
              if (score < 0.22) continue;

              if (name === 'person' && score >= 0.24 && box) {
                addUniquePersonBox(personBoxes, box);
              } else if (name === 'motorcycle' || name === 'bicycle') {
                seenNow.add('bike');
                if (box) freshVehicleBoxes.push({ ...box, kind: 'bike', seenAt: now });
              } else if (name === 'car' || name === 'truck' || name === 'bus') {
                seenNow.add('car');
                if (box) freshVehicleBoxes.push({ ...box, kind: 'car', seenAt: now });
              } else if (name === 'bench' || name === 'chair' || name === 'couch') {
                seenNow.add('bench');
              } else if (name === 'dog' || name === 'cat') {
                seenNow.add('pet');
              }
            }
          }
        } catch {
          // Ignore transient detector errors.
        }
      }
    }
  }

  // Merge PoseLandmarker and FaceLandmarker people with ObjectDetector 'person' boxes (deduplicated).
  for (let i = 0; i < poseLandmarks.length; i++) {
    const pBox = poseToBox(poseLandmarks[i], rect);
    if (pBox) addUniquePersonBox(personBoxes, pBox);
  }
  for (let i = 0; i < faceLandmarks.length; i++) {
    const fBox = faceToBox(faceLandmarks[i], rect);
    if (fBox) addUniquePersonBox(personBoxes, fBox);
  }

  if (freshVehicleBoxes.length > 0) {
    cachedVehicleBoxes = freshVehicleBoxes;
  } else {
    cachedVehicleBoxes = cachedVehicleBoxes.filter((vb) => now - vb.seenAt < VEHICLE_BOX_HOLD_MS);
  }

  const { environment, hasStairs, hasSpecs } = analyzeVisualFeatures(video, faceLandmarks);
  if (hasStairs) seenNow.add('stairs');
  if (hasSpecs) seenNow.add('specs');

  for (const p of seenNow) {
    propLastSeenAt.set(p, now);
  }

  const activeProps: DetectedProp[] = [];
  const priorityOrder: DetectedProp[] = ['bike', 'car', 'bench', 'stairs', 'specs', 'pet'];
  for (const p of priorityOrder) {
    const t = propLastSeenAt.get(p);
    if (t !== undefined && now - t < PROP_HOLD_MS) {
      activeProps.push(p);
    }
  }

  // Count people standing near/on detected car or bike (1, 2, 3, or more).
  let nearVehicleNow = 0;
  const hasVehicle = activeProps.includes('bike') || activeProps.includes('car');
  if (hasVehicle && personBoxes.length > 0) {
    if (cachedVehicleBoxes.length > 0) {
      const nearFlags = new Uint8Array(personBoxes.length);
      for (let v = 0; v < cachedVehicleBoxes.length; v++) {
        const vb = cachedVehicleBoxes[v];
        const vw = Math.max(24, vb.x1 - vb.x0);
        const vh = Math.max(24, vb.y1 - vb.y0);
        const padX = Math.max(vw * 0.55, 65);
        const padY = Math.max(vh * 0.50, 60);
        for (let p = 0; p < personBoxes.length; p++) {
          if (!nearFlags[p] && boxesOverlapOrClose(personBoxes[p], vb, padX, padY)) {
            nearFlags[p] = 1;
            nearVehicleNow += 1;
          }
        }
      }
      // If a vehicle spans a wide area or camera is close, people in frame belong to the vehicle shot.
      if (nearVehicleNow === 0) {
        nearVehicleNow = personBoxes.length;
      }
    } else {
      nearVehicleNow = personBoxes.length;
    }
  }

  // Stabilize counts: instant step-up, short sticky hold before dropping.
  const rawPeople = personBoxes.length;
  if (rawPeople >= stablePeopleCount) {
    stablePeopleCount = rawPeople;
    peopleLastHigherAt = now;
  } else if (now - peopleLastHigherAt >= PEOPLE_DROP_HOLD_MS) {
    stablePeopleCount = rawPeople;
  }

  if (nearVehicleNow >= stableVehiclePeopleCount) {
    stableVehiclePeopleCount = nearVehicleNow;
    vehiclePeopleLastHigherAt = now;
  } else if (now - vehiclePeopleLastHigherAt >= PEOPLE_DROP_HOLD_MS) {
    stableVehiclePeopleCount = nearVehicleNow;
  }

  const effectivePeople = hasVehicle ? Math.max(stableVehiclePeopleCount, stablePeopleCount) : stablePeopleCount;
  const primaryProp: DetectedProp = activeProps[0] ?? 'none';

  let label = 'Plain Scene';
  if (activeProps.length > 0) {
    label = activeProps.map(propDisplayName).join(' + ');
    if (environment === 'mountain') label += ' · Mountain';
    else if (environment === 'nature') label += ' · Nature';
  } else if (environment === 'mountain') {
    label = 'Hill / Mountain';
  } else if (environment === 'nature') {
    label = 'Nature / Outdoor';
  } else if (environment === 'urban') {
    label = 'Street / Urban';
  }

  if (effectivePeople > 0) {
    label += ` · ${effectivePeople} ${effectivePeople === 1 ? 'Person' : 'People'}`;
  }

  return {
    props: activeProps,
    prop: primaryProp,
    environment,
    peopleCount: stablePeopleCount,
    vehiclePeopleCount: hasVehicle ? effectivePeople : 0,
    label,
  };
}
