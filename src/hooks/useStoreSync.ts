import { useEffect, useRef, type MutableRefObject } from 'react';
import type { Landmark } from '@mediapipe/tasks-vision';
import { AutoExposureController } from '../lib/autoExposure';
import {
  createDirectorState,
  evaluateDirectorState,
} from '../lib/directorState';
import type { FaceBbox, FaceTelemetry } from '../lib/facePipeline';
import { analyzeFraming, type FramingKind } from '../lib/framingAnalyzer';
import type { SmoothedPose } from '../lib/poseLandmarker';
import type { PoseTemplate } from '../lib/poseTemplates';
import type { DetectedSceneInfo } from '../lib/sceneDetector';
import { detectShot } from '../lib/shotDetector';
import { alignChime } from '../lib/sound';
import { voiceDirector } from '../lib/voiceDirector';
import {
  useAppStore,
  type PersonHint,
  type PersonState,
  type PersonStatus,
  type ShotType,
} from '../store/useAppStore';

const SYNC_INTERVAL_MS = 60;
const EXPOSURE_INTERVAL_MS = 500;
const SHOT_HYSTERESIS_TICKS = 30;
const FRAMING_HYSTERESIS_TICKS = 8;
const MANUAL_SHOT_OVERRIDE_MS = 30000;

interface UseStoreSyncOptions {
  active: boolean;
  videoRef: MutableRefObject<HTMLVideoElement | null>;
  poseLandmarksRef: MutableRefObject<SmoothedPose[]>;
  perPersonScoresRef: MutableRefObject<number[]>;
  perPersonWorstJointsRef: MutableRefObject<number[][]>;
  activeTemplateRef: MutableRefObject<PoseTemplate | null>;
  ringProgressRef: MutableRefObject<number>;
  backlitUntilRef: MutableRefObject<number>;
  eyesOpenRef: MutableRefObject<boolean[]>;
  faceBboxesRef: MutableRefObject<FaceBbox[]>;
  faceTelemetryRef: MutableRefObject<FaceTelemetry[]>;
  detectedSceneRef: MutableRefObject<DetectedSceneInfo>;
  maxSmileRef: MutableRefObject<number>;
  onAutoFire: () => void;
}

function deriveHint(state: PersonState, worstJointIndex: number | undefined): PersonHint {
  if (state === 'matched') return 'matched';
  if (worstJointIndex === undefined) return 'adjust';
  if (worstJointIndex <= 10) return 'head';
  if (worstJointIndex <= 22) return 'arms';
  if (worstJointIndex === 23 || worstJointIndex === 24) return 'torso';
  return 'legs';
}

function statusesEqual(a: PersonStatus[], b: PersonStatus[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (
      a[i].id !== b[i].id ||
      Math.abs(a[i].score - b[i].score) >= 1 ||
      a[i].hint !== b[i].hint ||
      a[i].state !== b[i].state
    ) {
      return false;
    }
  }
  return true;
}

export function useStoreSync({
  active,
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
  onAutoFire,
}: UseStoreSyncOptions): void {
  const directorStateRef = useRef(createDirectorState());
  const wasAllMatchedRef = useRef(false);
  const luminanceRef = useRef({ frameLum: 128, faceLum: 128 });
  const shotCandidateRef = useRef<{ shot: ShotType | null; ticks: number }>({
    shot: null,
    ticks: 0,
  });
  const framingCandidateRef = useRef<{ framing: FramingKind | null; ticks: number }>({
    framing: null,
    ticks: 0,
  });

  useEffect(() => {
    if (!active) return;

    const autoExposure = new AutoExposureController();
    let lastExposureAt = 0;
    let backlitHintTimer: number | null = null;
    const poseOnlyScratch: Landmark[][] = [];

    const timer = window.setInterval(() => {
      const now = performance.now();
      const video = videoRef.current;

      if (video && now - lastExposureAt >= EXPOSURE_INTERVAL_MS) {
        lastExposureAt = now;
        const sample = autoExposure.sampleAndApply(video, faceBboxesRef.current);
        luminanceRef.current.frameLum = sample.frameLum;
        luminanceRef.current.faceLum = sample.faceLum;
      }

      const poses = poseLandmarksRef.current;
      const faces = faceTelemetryRef.current;
      const posesCount = poses.length;
      const scores = perPersonScoresRef.current;
      const worstJoints = perPersonWorstJointsRef.current;
      const count = scores.length;

      const store = useAppStore.getState();

      poseOnlyScratch.length = posesCount;
      for (let i = 0; i < posesCount; i++) {
        poseOnlyScratch[i] = poses[i].landmarks;
      }

      // Update live framing classification (face / half / sitting / full) with 800ms hysteresis.
      const detectedFraming = analyzeFraming(poseOnlyScratch, faceBboxesRef.current);
      if (detectedFraming !== store.framing) {
        if (framingCandidateRef.current.framing === detectedFraming) {
          framingCandidateRef.current.ticks += 1;
        } else {
          framingCandidateRef.current.framing = detectedFraming;
          framingCandidateRef.current.ticks = 1;
        }
        if (framingCandidateRef.current.ticks >= FRAMING_HYSTERESIS_TICKS) {
          framingCandidateRef.current.framing = null;
          framingCandidateRef.current.ticks = 0;
          store.setFraming(detectedFraming);
        }
      } else {
        framingCandidateRef.current.framing = null;
        framingCandidateRef.current.ticks = 0;
      }

      // Auto-detect shot type ONLY when platform supports multiple shots (mobile).
      if (store.availableShots.length > 1) {
        const manualShotOverride =
          store.lastManualShotChangeAt > 0 &&
          now - store.lastManualShotChangeAt < MANUAL_SHOT_OVERRIDE_MS;

        if (!manualShotOverride && video && video.videoHeight > 0) {
          const detected = detectShot(
            poseOnlyScratch,
            faceBboxesRef.current,
            video.videoWidth,
            video.videoHeight,
          );
          if (detected && detected !== store.shot) {
            if (shotCandidateRef.current.shot === detected) {
              shotCandidateRef.current.ticks += 1;
            } else {
              shotCandidateRef.current.shot = detected;
              shotCandidateRef.current.ticks = 1;
            }
            if (shotCandidateRef.current.ticks >= SHOT_HYSTERESIS_TICKS) {
              shotCandidateRef.current.shot = null;
              shotCandidateRef.current.ticks = 0;
              store.setShot(detected, false);
            }
          } else {
            shotCandidateRef.current.shot = null;
            shotCandidateRef.current.ticks = 0;
          }
        } else {
          shotCandidateRef.current.shot = null;
          shotCandidateRef.current.ticks = 0;
        }
      }

      const currentShot = useAppStore.getState().shot;
      const currentVibe = useAppStore.getState().vibe;
      const matchThreshold = currentShot === 'selfie' ? 70 : currentVibe === 'auto' ? 70 : 74;

      const latestScene = detectedSceneRef.current;
      const prevScene = store.detectedScene;
      if (
        latestScene.prop !== prevScene.prop ||
        latestScene.props.join(',') !== prevScene.props.join(',') ||
        latestScene.environment !== prevScene.environment ||
        latestScene.peopleCount !== prevScene.peopleCount ||
        latestScene.vehiclePeopleCount !== prevScene.vehiclePeopleCount ||
        latestScene.label !== prevScene.label
      ) {
        store.setDetectedScene(latestScene);
      }

      const next: PersonStatus[] = [];
      for (let i = 0; i < count; i++) {
        const score = Math.round(scores[i] ?? 0);
        const state: PersonState = score >= matchThreshold ? 'matched' : 'adjust';
        const worstIdx = worstJoints[i]?.[0];
        const hint = deriveHint(state, worstIdx);
        next.push({ id: i, score, hint, state });
      }

      if (!statusesEqual(store.perPersonStatus, next)) {
        store.setPerPersonStatus(next);
      }

      // Rising-edge alignment chime when all tracked persons first cross threshold.
      const allMatchedNow =
        next.length > 0 && next.every((p) => p.state === 'matched');
      if (allMatchedNow && !wasAllMatchedRef.current) {
        alignChime();
      }
      wasAllMatchedRef.current = allMatchedNow;

      const latestStore = useAppStore.getState();
      if (latestStore.previewUrl) {
        if (latestStore.statusBanner !== null) {
          latestStore.setStatusBanner(null);
        }
        ringProgressRef.current = 0;
        return;
      }

      const decision = evaluateDirectorState({
        perPersonStatus: next,
        ringProgress: ringProgressRef.current,
        eyesOpen: eyesOpenRef.current,
        faceBboxes: faceBboxesRef.current,
        faceTelemetry: faces,
        maxSmile: maxSmileRef.current,
        frameLum: luminanceRef.current.frameLum,
        faceLum: luminanceRef.current.faceLum,
        poses,
        worstJoints,
        activeTemplate: activeTemplateRef.current,
        isCapturing: latestStore.isCapturing,
        lastCaptureAt: latestStore.lastCaptureAt,
        mode: latestStore.mode,
        shot: latestStore.shot,
        framing: latestStore.framing,
        autoFireEnabled: latestStore.autoFireEnabled,
        lastManualModeChangeAt: latestStore.lastManualModeChangeAt,
        now,
        state: directorStateRef.current,
      });

      if (decision.nextMode) {
        useAppStore.getState().setMode(decision.nextMode, false);
      }

      if (decision.isBacklit) {
        backlitUntilRef.current = now + 1500;
        if (useAppStore.getState().mode === 'assisted') {
          useAppStore.getState().setShowBacklitHint(true);
          if (backlitHintTimer !== null) {
            window.clearTimeout(backlitHintTimer);
          }
          backlitHintTimer = window.setTimeout(() => {
            backlitHintTimer = null;
            useAppStore.getState().setShowBacklitHint(false);
          }, 2000);
        }
      }

      if (decision.isRescue) {
        ringProgressRef.current = 0;
      }

      if (decision.cue) {
        voiceDirector.speak(decision.cue, { overrideText: decision.cueText });
      }

      let banner: string | null = null;
      if (decision.poseCompleted) {
        banner = null;
      } else if (decision.cueText) {
        banner = decision.cueText;
      } else if (decision.cue === 'smile') {
        banner = 'Give a warm smile';
      } else if (decision.cue === 'smirk') {
        banner = 'Micro-smirk';
      } else if (decision.cue === 'pout') {
        banner = 'Gen-Z pout';
      } else if (decision.cue === 'wink') {
        banner = 'Playful wink';
      } else if (decision.cue === 'laugh') {
        banner = 'Candid laugh!';
      } else if (decision.cue === 'surprise') {
        banner = 'Playful gasp!';
      } else if (decision.cue === 'soft_gaze') {
        banner = 'Soft relaxed gaze';
      } else if (decision.cue === 'shift_left') {
        banner = 'Shift slightly left';
      } else if (decision.cue === 'shift_right') {
        banner = 'Shift slightly right';
      } else if (allMatchedNow) {
        banner = 'Matched!';
      } else if (decision.cue === 'backlit') {
        banner = 'Turn toward the light';
      } else if (decision.cue === 'chin_down') {
        banner = 'Chin down a little';
      } else if (decision.cue === 'chin_up') {
        banner = 'Chin up a little';
      } else if (decision.cue === 'hand_hair') {
        banner = 'Tuck hair behind ear';
      } else if (decision.cue === 'hand_cover') {
        banner = 'Cover half face lightly';
      } else if (decision.cue === 'hand_cheek') {
        banner = 'Hand lightly on cheek';
      } else if (decision.cue === 'hand_chin') {
        banner = 'Rest chin on hand';
      } else if (decision.cue === 'hand_peace') {
        banner = 'Show peace sign';
      } else if (decision.cue === 'hand_wave') {
        banner = 'Casual wave';
      } else if (decision.cue === 'hand_glasses') {
        banner = 'Touch temple / glasses';
      } else if (decision.cue === 'hand_collar') {
        banner = 'Adjust collar lightly';
      } else if (decision.cue === 'hand_shush') {
        banner = 'Finger near lips';
      } else if (decision.cue === 'hand_shade') {
        banner = 'Shade brow lightly';
      } else if (decision.cue === 'hand_heart') {
        banner = 'Hand heart near cheek';
      } else if (decision.cue === 'hand_highfive') {
        banner = 'Raise hand high';
      } else if (decision.cue === 'hand_face') {
        banner = 'Raise hand to match pose';
      } else if (decision.cue === 'come_closer') {
        banner = 'Come a little closer';
      } else if (decision.cue === 'step_back') {
        banner = 'Step back slightly';
      } else if (decision.cue === 'eyes_closed') {
        banner = 'Eyes open';
      }
      if (useAppStore.getState().statusBanner !== banner) {
        useAppStore.getState().setStatusBanner(banner);
      }

      if (decision.shouldAutoFire) {
        ringProgressRef.current = 0;
        onAutoFire();
      }
    }, SYNC_INTERVAL_MS);

    return () => {
      window.clearInterval(timer);
      if (backlitHintTimer !== null) {
        window.clearTimeout(backlitHintTimer);
      }
      wasAllMatchedRef.current = false;
      shotCandidateRef.current = { shot: null, ticks: 0 };
      framingCandidateRef.current = { framing: null, ticks: 0 };
    };
  }, [
    active,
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
    onAutoFire,
  ]);
}
