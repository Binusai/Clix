import { useEffect, type MutableRefObject } from 'react';
import type {
  FaceLandmarker,
  Landmark,
  NormalizedLandmark,
  ObjectDetector,
  PoseLandmarker,
} from '@mediapipe/tasks-vision';
import {
  extractEyesOpen,
  extractFaceBboxes,
  extractFaceCenters,
  extractFaceTelemetry,
  extractMaxSmile,
  type FaceBbox,
  type FaceTelemetry,
} from '../lib/facePipeline';
import { bumpFramesProcessed } from '../lib/networkCounter';
import type { SmoothedPose } from '../lib/poseLandmarker';
import {
  detectSceneAndProps,
  type DetectedSceneInfo,
} from '../lib/sceneDetector';
import { useAppStore } from '../store/useAppStore';

const DETECTION_SIZE = 384;
const DETECTION_INTERVAL_MS = 45;
const SCENE_INTERVAL_MS = 200;
const LERP_ALPHA = 0.35;

interface UseDetectionLoopOptions {
  active: boolean;
  videoRef: MutableRefObject<HTMLVideoElement | null>;
  landmarkerRef: MutableRefObject<PoseLandmarker | null>;
  faceLandmarkerRef: MutableRefObject<FaceLandmarker | null>;
  objectDetectorRef: MutableRefObject<ObjectDetector | null>;
  poseLandmarksRef: MutableRefObject<SmoothedPose[]>;
  eyesOpenRef: MutableRefObject<boolean[]>;
  faceCentersRef: MutableRefObject<Array<{ x: number; y: number }>>;
  faceBboxesRef: MutableRefObject<FaceBbox[]>;
  faceTelemetryRef: MutableRefObject<FaceTelemetry[]>;
  detectedSceneRef: MutableRefObject<DetectedSceneInfo>;
  maxSmileRef: MutableRefObject<number>;
  detectionFpsRef: MutableRefObject<number>;
}

function lerpLandmark(prev: NormalizedLandmark, raw: NormalizedLandmark): void {
  prev.x = prev.x + (raw.x - prev.x) * LERP_ALPHA;
  prev.y = prev.y + (raw.y - prev.y) * LERP_ALPHA;
  prev.z = prev.z + (raw.z - prev.z) * LERP_ALPHA;
  prev.visibility = raw.visibility;
}

function lerpWorldLandmark(prev: Landmark, raw: Landmark): void {
  prev.x = prev.x + (raw.x - prev.x) * LERP_ALPHA;
  prev.y = prev.y + (raw.y - prev.y) * LERP_ALPHA;
  prev.z = prev.z + (raw.z - prev.z) * LERP_ALPHA;
  prev.visibility = raw.visibility;
}

export function useDetectionLoop({
  active,
  videoRef,
  landmarkerRef,
  faceLandmarkerRef,
  objectDetectorRef,
  poseLandmarksRef,
  eyesOpenRef,
  faceCentersRef,
  faceBboxesRef,
  faceTelemetryRef,
  detectedSceneRef,
  maxSmileRef,
  detectionFpsRef,
}: UseDetectionLoopOptions): void {
  useEffect(() => {
    if (!active) return;

    // Downscale to 480x480 on a persistent offscreen canvas — see smoothness rule 1.
    const offscreenCanvas = document.createElement('canvas');
    offscreenCanvas.width = DETECTION_SIZE;
    offscreenCanvas.height = DETECTION_SIZE;
    const offscreenCtx = offscreenCanvas.getContext('2d');
    if (!offscreenCtx) return;

    let rafId = 0;
    let lastRun = 0;
    let lastSceneRun = 0;
    let lastTimestamp = 0;
    let detections = 0;
    let fpsWindowStart = performance.now();

    const tick = (now: number) => {
      rafId = requestAnimationFrame(tick);

      if (now - lastRun < DETECTION_INTERVAL_MS) return;

      const video = videoRef.current;
      const landmarker = landmarkerRef.current;
      if (!video || !landmarker || video.readyState < 2 || video.videoWidth === 0) {
        return;
      }

      lastRun = now;
      offscreenCtx.drawImage(video, 0, 0, DETECTION_SIZE, DETECTION_SIZE);

      const timestampMs = now > lastTimestamp ? now : lastTimestamp + 1;
      lastTimestamp = timestampMs;

      const result = landmarker.detectForVideo(offscreenCanvas, timestampMs);
      bumpFramesProcessed();

      const targetPoses = poseLandmarksRef.current;
      const detectedCount = result.landmarks.length;

      targetPoses.length = detectedCount;

      for (let i = 0; i < detectedCount; i++) {
        const rawLandmarks = result.landmarks[i];
        const rawWorld = result.worldLandmarks[i] ?? [];
        let entry = targetPoses[i];

        if (!entry || entry.landmarks.length !== rawLandmarks.length) {
          entry = {
            landmarks: rawLandmarks.map((lm) => ({ ...lm })),
            worldLandmarks: rawWorld.map((lm) => ({ ...lm })),
          };
          targetPoses[i] = entry;
          continue;
        }

        for (let j = 0; j < rawLandmarks.length; j++) {
          lerpLandmark(entry.landmarks[j], rawLandmarks[j]);
        }
        for (let j = 0; j < rawWorld.length && j < entry.worldLandmarks.length; j++) {
          lerpWorldLandmark(entry.worldLandmarks[j], rawWorld[j]);
        }
      }

      // Run FaceLandmarker on the same 480x480 offscreen frame right after pose.
      const faceLandmarker = faceLandmarkerRef.current;
      let faceLandmarks: import('@mediapipe/tasks-vision').NormalizedLandmark[][] = [];
      if (faceLandmarker) {
        const faceResult = faceLandmarker.detectForVideo(offscreenCanvas, timestampMs);
        faceLandmarks = faceResult.faceLandmarks;
        extractEyesOpen(faceResult, eyesOpenRef.current);
        extractFaceCenters(faceResult, faceCentersRef.current);
        extractFaceBboxes(faceResult, faceBboxesRef.current);
        extractFaceTelemetry(faceResult, faceTelemetryRef.current);
        maxSmileRef.current = extractMaxSmile(faceResult);
      }

      // Run on-device ObjectDetector + vehicle-person proximity + scene classifier every ~200ms.
      const { shot: currentShot, vibe: currentVibe } = useAppStore.getState();
      if (
        (currentShot === 'full' || currentVibe === 'auto') &&
        now - lastSceneRun >= SCENE_INTERVAL_MS
      ) {
        lastSceneRun = now;
        detectedSceneRef.current = detectSceneAndProps(
          objectDetectorRef.current,
          video,
          faceLandmarks,
          poseLandmarksRef.current,
          timestampMs,
        );
      }

      detections += 1;
      const elapsed = now - fpsWindowStart;
      if (elapsed >= 1000) {
        detectionFpsRef.current = Math.round((detections * 1000) / elapsed);
        detections = 0;
        fpsWindowStart = now;
      }
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      detectionFpsRef.current = 0;
    };
  }, [
    active,
    videoRef,
    landmarkerRef,
    faceLandmarkerRef,
    objectDetectorRef,
    poseLandmarksRef,
    eyesOpenRef,
    faceCentersRef,
    faceBboxesRef,
    faceTelemetryRef,
    detectedSceneRef,
    maxSmileRef,
    detectionFpsRef,
  ]);
}
