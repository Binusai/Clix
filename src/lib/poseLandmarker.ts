import {
  FilesetResolver,
  PoseLandmarker,
  type Landmark,
  type NormalizedLandmark,
} from '@mediapipe/tasks-vision';

export const POSE_MODEL_PATH = '/models/pose_landmarker_full.task';
export const POSE_WASM_BASE_PATH = '/wasm';
export const POSE_MODEL_DOWNLOAD_URL =
  'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/latest/pose_landmarker_full.task';

export interface SmoothedPose {
  landmarks: NormalizedLandmark[];
  worldLandmarks: Landmark[];
}

export async function loadPoseLandmarker(
  onProgress?: (progress: number) => void,
): Promise<PoseLandmarker> {
  onProgress?.(0.15);
  const vision = await FilesetResolver.forVisionTasks(POSE_WASM_BASE_PATH);
  onProgress?.(0.5);

  let landmarker: PoseLandmarker;
  try {
    landmarker = await PoseLandmarker.createFromOptions(vision, {
      baseOptions: {
        modelAssetPath: POSE_MODEL_PATH,
        delegate: 'GPU',
      },
      runningMode: 'VIDEO',
      numPoses: 6,
    });
  } catch {
    // Fallback to CPU delegate on devices with restricted WebGL/GPU contexts.
    landmarker = await PoseLandmarker.createFromOptions(vision, {
      baseOptions: {
        modelAssetPath: POSE_MODEL_PATH,
        delegate: 'CPU',
      },
      runningMode: 'VIDEO',
      numPoses: 6,
    });
  }
  onProgress?.(0.85);

  // Warm shaders with one dummy inference on a 1x1 blank frame before camera starts.
  const warmupCanvas = document.createElement('canvas');
  warmupCanvas.width = 1;
  warmupCanvas.height = 1;
  landmarker.detectForVideo(warmupCanvas, performance.now());
  onProgress?.(1);

  return landmarker;
}
