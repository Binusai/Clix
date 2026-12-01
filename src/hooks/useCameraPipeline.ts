import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  FaceLandmarker,
  ObjectDetector,
  PoseLandmarker,
} from '@mediapipe/tasks-vision';
import { CaptureController } from '../lib/captureSequence';
import {
  FACE_MODEL_DOWNLOAD_URL,
  loadFaceLandmarker,
  type FaceBbox,
  type FaceTelemetry,
} from '../lib/facePipeline';
import { setCameraStreamsActive } from '../lib/networkCounter';
import {
  POSE_MODEL_DOWNLOAD_URL,
  loadPoseLandmarker,
  type SmoothedPose,
} from '../lib/poseLandmarker';
import { pickTemplate, type AnchorType, type PoseTemplate } from '../lib/poseTemplates';
import {
  loadObjectDetector,
  type DetectedSceneInfo,
} from '../lib/sceneDetector';
import { useAppStore, type ShotType } from '../store/useAppStore';
import { useDetectionLoop } from './useDetectionLoop';
import { useRenderLoop } from './useRenderLoop';
import { useStoreSync } from './useStoreSync';

const TEMPLATE_POLL_MS = 120;

export function useCameraPipeline() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const currentFacingRef = useRef<'user' | 'environment' | null>(null);
  const videoDimsRef = useRef({ width: 0, height: 0 });
  const landmarkerRef = useRef<PoseLandmarker | null>(null);
  const faceLandmarkerRef = useRef<FaceLandmarker | null>(null);
  const objectDetectorRef = useRef<ObjectDetector | null>(null);
  const poseLandmarksRef = useRef<SmoothedPose[]>([]);
  const eyesOpenRef = useRef<boolean[]>([]);
  const faceCentersRef = useRef<Array<{ x: number; y: number }>>([]);
  const faceBboxesRef = useRef<FaceBbox[]>([]);
  const faceTelemetryRef = useRef<FaceTelemetry[]>([]);
  const detectedSceneRef = useRef<DetectedSceneInfo>({
    props: [],
    prop: 'none',
    environment: 'plain',
    peopleCount: 0,
    vehiclePeopleCount: 0,
    label: 'Plain Scene',
  });
  const maxSmileRef = useRef(0);
  const anchorRef = useRef<AnchorType | null>('bike');
  const activeTemplateRef = useRef<PoseTemplate | null>(null);
  const perPersonScoresRef = useRef<number[]>([]);
  const perPersonWorstJointsRef = useRef<number[][]>([]);
  const ringProgressRef = useRef(0);
  const backlitUntilRef = useRef(0);
  const renderFpsRef = useRef(0);
  const detectionFpsRef = useRef(0);
  const captureControllerRef = useRef<CaptureController | null>(null);

  const shot = useAppStore((s) => s.shot);
  const vibe = useAppStore((s) => s.vibe);
  const friendsSize = useAppStore((s) => s.friendsSize);
  const autoSubFilter = useAppStore((s) => s.autoSubFilter);
  const detectedScene = useAppStore((s) => s.detectedScene);
  const selectedPoseIndex = useAppStore((s) => s.selectedPoseIndex);

  const [isReady, setIsReady] = useState(false);
  const [isSwitching, setIsSwitching] = useState(false);
  const [mirrored, setMirrored] = useState(true);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const stopStream = useCallback(() => {
    setCameraStreamsActive(0);
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
      console.log('Camera stopped');
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    currentFacingRef.current = null;
  }, []);

  const acquireCameraStream = useCallback(
    async (constraints: MediaTrackConstraints): Promise<MediaStream> => {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('getUserMedia unsupported');
      }
      return navigator.mediaDevices.getUserMedia({
        video: constraints,
        audio: false,
      });
    },
    [],
  );

  const attachStream = useCallback(
    async (stream: MediaStream, facingMode: 'user' | 'environment') => {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (!video) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      streamRef.current = stream;
      currentFacingRef.current = facingMode;
      setMirrored(facingMode === 'user');
      video.srcObject = stream;

      await new Promise<void>((resolve) => {
        if (video.readyState >= 1 && video.videoWidth > 0) {
          resolve();
          return;
        }
        const onMeta = () => {
          video.removeEventListener('loadedmetadata', onMeta);
          resolve();
        };
        video.addEventListener('loadedmetadata', onMeta);
      });

      await video.play();
      const vw = video.videoWidth;
      const vh = video.videoHeight;
      videoDimsRef.current = { width: vw, height: vh };
      if (canvas && vw > 0 && vh > 0) {
        canvas.width = vw;
        canvas.height = vh;
      }
      setCameraStreamsActive(1);
      console.log('Camera started');

      if (navigator.mediaDevices?.enumerateDevices) {
        const devices = await navigator.mediaDevices.enumerateDevices();
        const videoInputs = devices.filter((d) => d.kind === 'videoinput');
        if (videoInputs.length > 1) {
          useAppStore.getState().setAvailableShots(['selfie', 'full']);
        }
      }
    },
    [],
  );

  const switchStream = useCallback(
    async (targetShot: ShotType) => {
      const targetFacing: 'user' | 'environment' =
        targetShot === 'full' ? 'environment' : 'user';
      if (currentFacingRef.current === targetFacing && streamRef.current) {
        return;
      }

      const hadStream = streamRef.current !== null;
      const currentDeviceId =
        streamRef.current?.getVideoTracks()[0]?.getSettings().deviceId;
      if (hadStream) {
        setIsSwitching(true);
      }

      stopStream();

      if (hadStream) {
        await new Promise<void>((resolve) => window.setTimeout(resolve, 80));
      }

      try {
        let stream: MediaStream;
        let resolvedFacing: 'user' | 'environment' = targetFacing;

        if (targetFacing === 'environment') {
          try {
            stream = await acquireCameraStream({
              facingMode: { exact: 'environment' },
              width: { ideal: 1920 },
              height: { ideal: 1080 },
            });
          } catch {
            let backStream: MediaStream | null = null;
            if (navigator.mediaDevices?.enumerateDevices) {
              const devices = await navigator.mediaDevices.enumerateDevices();
              const cams = devices.filter((d) => d.kind === 'videoinput');
              const backCam =
                cams.find((d) => /back|rear|environment|camera\s*0/i.test(d.label)) ??
                cams.find(
                  (d) =>
                    d.deviceId &&
                    d.deviceId !== currentDeviceId &&
                    !/front|user|facetime/i.test(d.label),
                );
              if (backCam) {
                try {
                  backStream = await acquireCameraStream({
                    deviceId: { exact: backCam.deviceId },
                    width: { ideal: 1920 },
                    height: { ideal: 1080 },
                  });
                } catch {
                  backStream = null;
                }
              }
            }

            if (backStream) {
              stream = backStream;
            } else {
              console.log('Back camera unavailable — using front');
              resolvedFacing = 'user';
              stream = await acquireCameraStream({
                facingMode: 'user',
                width: { ideal: 1920 },
                height: { ideal: 1080 },
              });
              useAppStore.getState().setShot('selfie', false);
            }
          }
        } else {
          stream = await acquireCameraStream({
            facingMode: 'user',
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          });
        }

        await attachStream(stream, resolvedFacing);
      } catch {
        setError('Camera unavailable — check permissions.');
      } finally {
        if (hadStream) {
          window.setTimeout(() => setIsSwitching(false), 150);
        }
      }
    },
    [acquireCameraStream, attachStream, stopStream],
  );

  // Load and warm up PoseLandmarker + FaceLandmarker before starting camera; load ObjectDetector lazily after.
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

      // Load ObjectDetector lazily in the background so mobile startup stays fast.
      void loadObjectDetector().then((detector) => {
        if (!active) {
          detector?.close();
          return;
        }
        objectDetectorRef.current = detector;
      });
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
      if (objectDetectorRef.current) {
        objectDetectorRef.current.close();
        objectDetectorRef.current = null;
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

  // Acquire initial camera stream on ready, and switch facingMode on shot change (debounced 100ms).
  useEffect(() => {
    if (!isReady || error) return;

    const timer = window.setTimeout(() => {
      void switchStream(shot);
    }, streamRef.current ? 100 : 0);

    return () => window.clearTimeout(timer);
  }, [isReady, error, shot, switchStream]);

  // Stop stream on unmount.
  useEffect(() => {
    return () => {
      stopStream();
      console.log('Pipeline stopped');
    };
  }, [stopStream]);

  const loopsActive = isReady && !error;

  // Always keep the selected vibe + group size + scene filter + pose index active immediately.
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

      activeTemplateRef.current = pickTemplate(
        Math.max(1, count),
        anchorRef.current,
        shot,
        vibe,
        selectedPoseIndex,
        friendsSize,
        detectedScene,
        autoSubFilter,
      );
    };

    updateTemplate();
    const timer = window.setInterval(updateTemplate, TEMPLATE_POLL_MS);
    return () => {
      window.clearInterval(timer);
      activeTemplateRef.current = null;
    };
  }, [
    loopsActive,
    shot,
    vibe,
    friendsSize,
    autoSubFilter,
    detectedScene,
    selectedPoseIndex,
  ]);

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
    objectDetectorRef,
    poseLandmarksRef,
    eyesOpenRef,
    faceCentersRef,
    faceBboxesRef,
    faceTelemetryRef,
    detectedSceneRef,
    maxSmileRef,
    detectionFpsRef,
  });

  useRenderLoop({
    active: loopsActive,
    canvasRef,
    videoDimsRef,
    poseLandmarksRef,
    faceBboxesRef,
    faceTelemetryRef,
    detectedSceneRef,
    activeTemplateRef,
    perPersonScoresRef,
    perPersonWorstJointsRef,
    ringProgressRef,
    backlitUntilRef,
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
    backlitUntilRef,
    eyesOpenRef,
    faceBboxesRef,
    faceTelemetryRef,
    detectedSceneRef,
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
    isSwitching,
    mirrored,
    progress,
    error,
  };
}
