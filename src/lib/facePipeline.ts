import {
  FaceLandmarker,
  FilesetResolver,
  type FaceLandmarkerResult,
} from '@mediapipe/tasks-vision';
import { POSE_WASM_BASE_PATH } from './poseLandmarker';

export const FACE_MODEL_PATH = '/models/face_landmarker.task';
export const FACE_MODEL_DOWNLOAD_URL =
  'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/latest/face_landmarker.task';

const BLINK_THRESHOLD = 0.5;

export interface FaceBbox {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export interface FaceTelemetry {
  tiltDeg: number;
  yaw: number;
  smile: number;
  pout: number;
  wink: boolean;
  jawOpen: number;
  centerX: number;
  centerY: number;
}

export async function loadFaceLandmarker(): Promise<FaceLandmarker> {
  const vision = await FilesetResolver.forVisionTasks(POSE_WASM_BASE_PATH);
  let landmarker: FaceLandmarker;
  try {
    landmarker = await FaceLandmarker.createFromOptions(vision, {
      baseOptions: {
        modelAssetPath: FACE_MODEL_PATH,
        delegate: 'GPU',
      },
      runningMode: 'VIDEO',
      numFaces: 6,
      outputFaceBlendshapes: true,
      outputFacialTransformationMatrixes: false,
    });
  } catch {
    landmarker = await FaceLandmarker.createFromOptions(vision, {
      baseOptions: {
        modelAssetPath: FACE_MODEL_PATH,
        delegate: 'CPU',
      },
      runningMode: 'VIDEO',
      numFaces: 6,
      outputFaceBlendshapes: true,
      outputFacialTransformationMatrixes: false,
    });
  }

  // Warm shaders on a 1x1 blank frame before camera starts.
  const warmupCanvas = document.createElement('canvas');
  warmupCanvas.width = 1;
  warmupCanvas.height = 1;
  landmarker.detectForVideo(warmupCanvas, performance.now());

  return landmarker;
}

export function extractEyesOpen(
  result: FaceLandmarkerResult,
  outEyesOpen: boolean[],
): void {
  const faceCount = result.faceLandmarks.length;
  outEyesOpen.length = faceCount;

  for (let i = 0; i < faceCount; i++) {
    const categories = result.faceBlendshapes?.[i]?.categories;
    if (!categories) {
      outEyesOpen[i] = true;
      continue;
    }

    let leftBlink = 0;
    let rightBlink = 0;
    for (let c = 0; c < categories.length; c++) {
      const cat = categories[c];
      if (cat.categoryName === 'eyeBlinkLeft') {
        leftBlink = cat.score;
      } else if (cat.categoryName === 'eyeBlinkRight') {
        rightBlink = cat.score;
      }
    }

    outEyesOpen[i] = !(leftBlink > BLINK_THRESHOLD && rightBlink > BLINK_THRESHOLD);
  }
}

export function extractMaxSmile(result: FaceLandmarkerResult): number {
  let maxSmile = 0;
  const blendshapes = result.faceBlendshapes;
  if (!blendshapes) return 0;

  for (let i = 0; i < blendshapes.length; i++) {
    const categories = blendshapes[i]?.categories;
    if (!categories) continue;
    for (let c = 0; c < categories.length; c++) {
      const cat = categories[c];
      if (
        (cat.categoryName === 'mouthSmileLeft' ||
          cat.categoryName === 'mouthSmileRight') &&
        cat.score > maxSmile
      ) {
        maxSmile = cat.score;
      }
    }
  }
  return maxSmile;
}

export function extractFaceCenters(
  result: FaceLandmarkerResult,
  outCenters: Array<{ x: number; y: number }>,
): void {
  const faceCount = result.faceLandmarks.length;
  outCenters.length = faceCount;

  for (let i = 0; i < faceCount; i++) {
    const landmarks = result.faceLandmarks[i];
    const anchor = landmarks[1] ?? landmarks[0];
    if (!anchor) continue;
    if (!outCenters[i]) {
      outCenters[i] = { x: anchor.x, y: anchor.y };
    } else {
      outCenters[i].x = anchor.x;
      outCenters[i].y = anchor.y;
    }
  }
}

export function extractFaceBboxes(
  result: FaceLandmarkerResult,
  outBboxes: FaceBbox[],
): void {
  const faceCount = result.faceLandmarks.length;
  outBboxes.length = faceCount;

  for (let i = 0; i < faceCount; i++) {
    const landmarks = result.faceLandmarks[i];
    let minX = 1;
    let minY = 1;
    let maxX = 0;
    let maxY = 0;
    for (let k = 0; k < landmarks.length; k++) {
      const lm = landmarks[k];
      if (lm.x < minX) minX = lm.x;
      if (lm.y < minY) minY = lm.y;
      if (lm.x > maxX) maxX = lm.x;
      if (lm.y > maxY) maxY = lm.y;
    }
    if (!outBboxes[i]) {
      outBboxes[i] = { minX, minY, maxX, maxY };
    } else {
      outBboxes[i].minX = minX;
      outBboxes[i].minY = minY;
      outBboxes[i].maxX = maxX;
      outBboxes[i].maxY = maxY;
    }
  }
}

export function extractFaceTelemetry(
  result: FaceLandmarkerResult,
  outTelemetry: FaceTelemetry[],
): void {
  const faceCount = result.faceLandmarks.length;
  outTelemetry.length = faceCount;

  for (let i = 0; i < faceCount; i++) {
    const lms = result.faceLandmarks[i];
    const leftEye = lms[33];
    const rightEye = lms[263];
    const nose = lms[1] ?? lms[0];

    let tiltDeg = 0;
    let yaw = 0;
    let centerX = nose?.x ?? 0.5;
    let centerY = nose?.y ?? 0.4;

    if (leftEye && rightEye) {
      const dx = rightEye.x - leftEye.x;
      const dy = rightEye.y - leftEye.y;
      tiltDeg = (Math.atan2(dy, dx) * 180) / Math.PI;
      const eyeMidX = (leftEye.x + rightEye.x) * 0.5;
      const eyeSpan = Math.max(0.02, Math.hypot(dx, dy));
      if (nose) {
        yaw = (nose.x - eyeMidX) / eyeSpan;
      }
    }

    let smileLeft = 0;
    let smileRight = 0;
    let pucker = 0;
    let blinkLeft = 0;
    let blinkRight = 0;
    let jawOpen = 0;

    const cats = result.faceBlendshapes?.[i]?.categories;
    if (cats) {
      for (let c = 0; c < cats.length; c++) {
        const cat = cats[c];
        if (cat.categoryName === 'mouthSmileLeft') smileLeft = cat.score;
        else if (cat.categoryName === 'mouthSmileRight') smileRight = cat.score;
        else if (cat.categoryName === 'mouthPucker') pucker = cat.score;
        else if (cat.categoryName === 'eyeBlinkLeft') blinkLeft = cat.score;
        else if (cat.categoryName === 'eyeBlinkRight') blinkRight = cat.score;
        else if (cat.categoryName === 'jawOpen') jawOpen = cat.score;
      }
    }

    const smile = (smileLeft + smileRight) * 0.5;
    const wink = Math.abs(blinkLeft - blinkRight) > 0.35;

    if (!outTelemetry[i]) {
      outTelemetry[i] = {
        tiltDeg,
        yaw,
        smile,
        pout: pucker,
        wink,
        jawOpen,
        centerX,
        centerY,
      };
    } else {
      const t = outTelemetry[i];
      t.tiltDeg = tiltDeg;
      t.yaw = yaw;
      t.smile = smile;
      t.pout = pucker;
      t.wink = wink;
      t.jawOpen = jawOpen;
      t.centerX = centerX;
      t.centerY = centerY;
    }
  }
}
