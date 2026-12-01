import { FilesetResolver, ObjectDetector, type NormalizedLandmark } from '@mediapipe/tasks-vision';
import { POSE_WASM_BASE_PATH } from './poseLandmarker';

export const OBJECT_MODEL_PATH = '/models/efficientdet_lite0.tflite';

export type DetectedProp = 'bike' | 'car' | 'bench' | 'stairs' | 'specs' | 'pet' | 'none';
export type DetectedEnvironment = 'mountain' | 'nature' | 'urban' | 'plain';

export interface DetectedSceneInfo {
  props: DetectedProp[];
  prop: DetectedProp;
  environment: DetectedEnvironment;
  label: string;
}

const OBJ_INPUT_SIZE = 320;
const ENV_SAMPLE_SIZE = 48;
const PROP_HOLD_MS = 2500;

let objCanvas: HTMLCanvasElement | null = null;
let objCtx: CanvasRenderingContext2D | null = null;
let sampleCanvas: HTMLCanvasElement | null = null;
let sampleCtx: CanvasRenderingContext2D | null = null;

// Temporal sticky timestamps per prop to prevent flicker when occluded by a rider/person.
const propLastSeenAt = new Map<DetectedProp, number>();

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
        // 0.22 catches bikes/cars/benches even when partially occluded by a seated rider.
        scoreThreshold: 0.22,
        maxResults: 15,
      });
    } catch {
      detector = await ObjectDetector.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: OBJECT_MODEL_PATH,
          delegate: 'CPU',
        },
        runningMode: 'VIDEO',
        scoreThreshold: 0.22,
        maxResults: 15,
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

function drawAspectPreserved(
  video: HTMLVideoElement,
  ctx: CanvasRenderingContext2D,
  targetSize: number,
): void {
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
}

function detectStairsFromGray(gray: Float32Array, size: number): boolean {
  // Stairs create strong repeated horizontal edge bands across rows in the mid/lower frame.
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

  // Sample bridge region between eyes and compare vertical dark frame edge vs cheek skin tone.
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

  // Thick frames or metallic rims create sharp local contrast across the 5px bridge strip.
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
  timestampMs: number,
): DetectedSceneInfo {
  const now = performance.now();
  const seenNow = new Set<DetectedProp>();

  if (detector && video.videoWidth > 0 && video.videoHeight > 0) {
    if (!objCanvas) {
      objCanvas = document.createElement('canvas');
      objCanvas.width = OBJ_INPUT_SIZE;
      objCanvas.height = OBJ_INPUT_SIZE;
      objCtx = objCanvas.getContext('2d');
    }
    if (objCtx && objCanvas) {
      drawAspectPreserved(video, objCtx, OBJ_INPUT_SIZE);
      try {
        const result = detector.detectForVideo(objCanvas, timestampMs);
        for (let i = 0; i < result.detections.length; i++) {
          const cats = result.detections[i].categories;
          if (!cats) continue;
          for (let c = 0; c < cats.length; c++) {
            const name = cats[c].categoryName?.toLowerCase() ?? '';
            const score = cats[c].score ?? 0;
            if (score < 0.22) continue;

            if (name === 'motorcycle' || name === 'bicycle') {
              seenNow.add('bike');
            } else if (name === 'car' || name === 'truck' || name === 'bus') {
              seenNow.add('car');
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

  return {
    props: activeProps,
    prop: primaryProp,
    environment,
    label,
  };
}
