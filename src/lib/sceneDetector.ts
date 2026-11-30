import { FilesetResolver, ObjectDetector } from '@mediapipe/tasks-vision';
import { POSE_WASM_BASE_PATH } from './poseLandmarker';

export const OBJECT_MODEL_PATH = '/models/efficientdet_lite0.tflite';

export type DetectedProp = 'bike' | 'bench' | 'car' | 'none';
export type DetectedEnvironment = 'mountain' | 'nature' | 'urban' | 'plain';

export interface DetectedSceneInfo {
  prop: DetectedProp;
  environment: DetectedEnvironment;
  label: string;
}

const COLOR_SAMPLE_SIZE = 32;
let sampleCanvas: HTMLCanvasElement | null = null;
let sampleCtx: CanvasRenderingContext2D | null = null;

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
        scoreThreshold: 0.4,
        maxResults: 8,
      });
    } catch {
      detector = await ObjectDetector.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: OBJECT_MODEL_PATH,
          delegate: 'CPU',
        },
        runningMode: 'VIDEO',
        scoreThreshold: 0.4,
        maxResults: 8,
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

function classifyEnvironment(frameCanvas: HTMLCanvasElement): DetectedEnvironment {
  if (!sampleCanvas) {
    sampleCanvas = document.createElement('canvas');
    sampleCanvas.width = COLOR_SAMPLE_SIZE;
    sampleCanvas.height = COLOR_SAMPLE_SIZE;
    sampleCtx = sampleCanvas.getContext('2d', { willReadFrequently: true });
  }
  if (!sampleCtx) return 'plain';

  sampleCtx.drawImage(frameCanvas, 0, 0, COLOR_SAMPLE_SIZE, COLOR_SAMPLE_SIZE);
  const { data } = sampleCtx.getImageData(0, 0, COLOR_SAMPLE_SIZE, COLOR_SAMPLE_SIZE);

  let topSkyPixels = 0;
  let greenPixels = 0;
  let grayPixels = 0;
  const totalTop = (COLOR_SAMPLE_SIZE * COLOR_SAMPLE_SIZE) / 3;
  const totalPixels = COLOR_SAMPLE_SIZE * COLOR_SAMPLE_SIZE;

  for (let y = 0; y < COLOR_SAMPLE_SIZE; y++) {
    for (let x = 0; x < COLOR_SAMPLE_SIZE; x++) {
      const idx = (y * COLOR_SAMPLE_SIZE + x) * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];

      const isSky = y < COLOR_SAMPLE_SIZE / 3 && b > r + 14 && b > 105;
      if (isSky) topSkyPixels += 1;

      const isGreen = g > r + 10 && g > b + 6 && g > 55;
      if (isGreen) greenPixels += 1;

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

  if (skyRatio > 0.22 && greenRatio > 0.08) return 'mountain';
  if (greenRatio > 0.18) return 'nature';
  if (skyRatio > 0.28) return 'mountain';
  if (grayRatio > 0.55) return 'urban';
  return 'plain';
}

export function detectSceneAndProps(
  detector: ObjectDetector | null,
  offscreenFrame: HTMLCanvasElement,
  timestampMs: number,
): DetectedSceneInfo {
  let prop: DetectedProp = 'none';

  if (detector) {
    try {
      const result = detector.detectForVideo(offscreenFrame, timestampMs);
      for (let i = 0; i < result.detections.length; i++) {
        const cat = result.detections[i].categories?.[0]?.categoryName?.toLowerCase() ?? '';
        if (cat === 'motorcycle' || cat === 'bicycle') {
          prop = 'bike';
          break;
        }
        if (cat === 'bench' || cat === 'chair' || cat === 'couch') {
          if (prop === 'none') prop = 'bench';
        } else if (cat === 'car') {
          if (prop === 'none') prop = 'car';
        }
      }
    } catch {
      // Ignore single-frame detector glitches.
    }
  }

  const environment = classifyEnvironment(offscreenFrame);

  let label = 'Plain Scene';
  if (prop === 'bike') label = 'Bike Detected';
  else if (prop === 'bench') label = 'Bench Detected';
  else if (prop === 'car') label = 'Car Detected';
  else if (environment === 'mountain') label = 'Hill / Mountain';
  else if (environment === 'nature') label = 'Nature / Outdoor';
  else if (environment === 'urban') label = 'Street / Urban';

  return { prop, environment, label };
}
