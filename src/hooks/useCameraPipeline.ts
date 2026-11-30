import { useCallback, useEffect, useRef, useState } from 'react';
import type { FaceLandmarker, PoseLandmarker } from '@mediapipe/tasks-vision';
import { CaptureController } from '../lib/captureSequence';
import {
  FACE_MODEL_DOWNLOAD_URL,
  loadFaceLandmarker,
  type FaceBbox,
} from '../lib/facePipeline';
import { setCameraStreamsActive } from '../lib/networkCounter';
import {
  POSE_MODEL_DOWNLOAD_URL,
  loadPoseLandmarker,
  type SmoothedPose,
} from '../lib/poseLandmarker';
import { pickTemplate, type AnchorType, type PoseTemplate } from '../lib/poseTemplates';
import { useAppStore } from '../store/useAppStore';
import { useDetectionLoop } from './useDetectionLoop';
import { useRenderLoop } from './useRenderLoop';
import { useStoreSync } from './useStoreSync';

const TEMPLATE_POLL_MS = 500;

export function useCameraPipeline() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const landmarkerRef = useRef<PoseLandmarker | null>(null);
  const faceLandmarkerRef = useRef<FaceLandmarker | null>(null);
  const poseLandmarksRef = useRef<SmoothedPose[]>([]);
  const eyesOpenRef = useRef<boolean[]>([]);
  const faceCentersRef = useRef<Array<{ x: number; y: number }>>([]);
  const faceBboxesRef = useRef<FaceBbox[]>([]);
  const maxSmileRef = useRef(0);
  const anchorRef = useRef<AnchorType | null>('bike');
  const activeTemplateRef = useRef<PoseTemplate | null>(null);
  const perPersonScoresRef = useRef<number[]>([]);
  const perPersonWorstJointsRef = useRef<number[][]>([]);
  const ringProgressRef = useRef(0);
  const renderFpsRef = useRef(0);
  const detectionFpsRef = useRef(0);
  const captureControllerRef = useRef<CaptureController | null>(null);

  const shot = useAppStore((s) => s.shot);
  const [isReady, setIsReady] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);

  // Load and warm up PoseLandmarker + FaceLandmarker before starting the camera.
  useEffect(() => {
    let active = true;

    async function initModels() {
      let poseLandmarker: PoseLandmarker | null = null;
      try {
        poseLandmarker = await loadPoseLandmarker((p) => {
          if (active) setProgress(p * 0.7);
        });
      } catch {
        if (active) {
          setError(
            `Pose model unavailable — download float16 .task to public/models/pose_landmarker_full.task from ${POSE_MODEL_DOWNLOAD_URL}`,
          );
        }
        return;
      }

      if (!active) {
        poseLandmarker.close();
        return;
      }

      let faceLandmarker: FaceLandmarker | null = null;
      try {
        faceLandmarker = await loadFaceLandmarker();
        if (active) setProgress(1);
      } catch {
        poseLandmarker.close();
        if (active) {
          setError(
            `Face model unavailable — download .task to public/models/face_landmarker.task from ${FACE_MODEL_DOWNLOAD_URL}`,
          );
        }
        return;
      }

      if (!active) {
        poseLandmarker.close();
        faceLandmarker.close();
        return;
      }

      landmarkerRef.current = poseLandmarker;
      faceLandmarkerRef.current = faceLandmarker;
      setIsReady(true);
    }

    void initModels();

    return () => {
      active = false;
      if (landmarkerRef.current) {
        landmarkerRef.current.close();
        landmarkerRef.current = null;
      }
      if (faceLandmarkerRef.current) {
        faceLandmarkerRef.current.close();
        faceLandmarkerRef.current = null;
      }
    };
  }, []);

  // Manage CaptureController lifecycle and blob URL cleanup on unmount.
  useEffect(() => {
    const controller = new CaptureController();
    captureControllerRef.current = controller;
    return () => {
      controller.dispose();
      captureControllerRef.current = null;
    };
  }, []);

  // Start camera only after model warm-up completes.
  useEffect(() => {
    if (!isReady || error) return;

    let active = true;

    async function startCamera() {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error('getUserMedia unsupported');
        }
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'user', width: 1280, height: 720 },
          audio: false,
        });

        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        streamRef.current = stream;
        setCameraStreamsActive(1);
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
        console.log('Camera started');
      } catch {
        if (active) {
          setCameraStreamsActive(0);
          setError('Camera unavailable — check permissions.');
        }
      }
    }

    void startCamera();

    return () => {
      active = false;
      setCameraStreamsActive(0);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
        console.log('Camera stopped');
      }
      if (videoRef.current) {
        videoRef.current.srcObject = null;
      }
      console.log('Pipeline stopped');
    };
  }, [isReady, error]);

  // Keep canvas drawing buffer matched to displayed video element * devicePixelRatio.
  useEffect(() => {
    if (!isReady || error) return;

    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;

    const syncCanvasSize = () => {
      const rect = video.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      const targetWidth = Math.round(rect.width * dpr);
      const targetHeight = Math.round(rect.height * dpr);
      if (canvas.width !== targetWidth || canvas.height !== targetHeight) {
        canvas.width = targetWidth;
        canvas.height = targetHeight;
      }
    };

    syncCanvasSize();
    const observer = new ResizeObserver(syncCanvasSize);
    observer.observe(video);
    video.addEventListener('loadedmetadata', syncCanvasSize);
    window.addEventListener('resize', syncCanvasSize);

    return () => {
      observer.disconnect();
      video.removeEventListener('loadedmetadata', syncCanvasSize);
      window.removeEventListener('resize', syncCanvasSize);
    };
  }, [isReady, error]);

  const loopsActive = isReady && !error;

  // Select pose template every ~500ms (and immediately on shot change).
  useEffect(() => {
    if (!loopsActive) return;

    const updateTemplate = () => {
      const poses = poseLandmarksRef.current;
      let count = 0;
      for (let i = 0; i < poses.length; i++) {
        if (poses[i].landmarks.length >= 12) {
          count += 1;
        }
      }

      if (count === 0 || count > 3) {
        activeTemplateRef.current = null;
      } else {
        activeTemplateRef.current = pickTemplate(count, anchorRef.current, shot);
      }
    };

    updateTemplate();
    const timer = window.setInterval(updateTemplate, TEMPLATE_POLL_MS);
    return () => {
      window.clearInterval(timer);
      activeTemplateRef.current = null;
    };
  }, [loopsActive, shot]);

  const triggerCapture = useCallback((isAuto = false) => {
    void captureControllerRef.current?.trigger(
      videoRef.current,
      {
        poseLandmarksRef,
        perPersonScoresRef,
        eyesOpenRef,
        faceCentersRef,
        faceBboxesRef,
        maxSmileRef,
        anchorRef,
      },
      isAuto,
    );
  }, []);

  const handleAutoFire = useCallback(() => {
    triggerCapture(true);
  }, [triggerCapture]);

  const handleManualCapture = useCallback(() => {
    triggerCapture(false);
  }, [triggerCapture]);

  useDetectionLoop({
    active: loopsActive,
    videoRef,
    landmarkerRef,
    faceLandmarkerRef,
    poseLandmarksRef,
    eyesOpenRef,
    faceCentersRef,
    faceBboxesRef,
    maxSmileRef,
    detectionFpsRef,
  });

  useRenderLoop({
    active: loopsActive,
    videoRef,
    canvasRef,
    poseLandmarksRef,
    activeTemplateRef,
    perPersonScoresRef,
    perPersonWorstJointsRef,
    ringProgressRef,
    renderFpsRef,
  });

  useStoreSync({
    active: loopsActive,
    videoRef,
    poseLandmarksRef,
    perPersonScoresRef,
    perPersonWorstJointsRef,
    activeTemplateRef,
    ringProgressRef,
    eyesOpenRef,
    faceBboxesRef,
    maxSmileRef,
    onAutoFire: handleAutoFire,
  });

  return {
    videoRef,
    canvasRef,
    renderFpsRef,
    detectionFpsRef,
    activeTemplateRef,
    perPersonScoresRef,
    ringProgressRef,
    eyesOpenRef,
    triggerCapture: handleManualCapture,
    isReady,
    progress,
    error,
  };
}
