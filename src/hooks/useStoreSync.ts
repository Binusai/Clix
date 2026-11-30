import { useEffect, useRef, type MutableRefObject } from 'react';
import type { Landmark } from '@mediapipe/tasks-vision';
import {
  createDirectorState,
  evaluateDirectorState,
} from '../lib/directorState';
import type { FaceBbox } from '../lib/facePipeline';
import type { SmoothedPose } from '../lib/poseLandmarker';
import type { PoseTemplate } from '../lib/poseTemplates';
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

const SYNC_INTERVAL_MS = 100;
const SHOT_HYSTERESIS_TICKS = 30;
const MANUAL_SHOT_OVERRIDE_MS = 30000;

interface UseStoreSyncOptions {
  active: boolean;
  videoRef: MutableRefObject<HTMLVideoElement | null>;
  poseLandmarksRef: MutableRefObject<SmoothedPose[]>;
  perPersonScoresRef: MutableRefObject<number[]>;
  perPersonWorstJointsRef: MutableRefObject<number[][]>;
  activeTemplateRef: MutableRefObject<PoseTemplate | null>;
  ringProgressRef: MutableRefObject<number>;
  eyesOpenRef: MutableRefObject<boolean[]>;
  faceBboxesRef: MutableRefObject<FaceBbox[]>;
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
  eyesOpenRef,
  faceBboxesRef,
  maxSmileRef,
  onAutoFire,
}: UseStoreSyncOptions): void {
  const directorStateRef = useRef(createDirectorState());
  const wasAllMatchedRef = useRef(false);
  const shotCandidateRef = useRef<{ shot: ShotType | null; ticks: number }>({
    shot: null,
    ticks: 0,
  });

  useEffect(() => {
    if (!active) return;

    const poseOnlyScratch: Landmark[][] = [];

    const timer = window.setInterval(() => {
      const now = performance.now();
      const poses = poseLandmarksRef.current;
      const posesCount = poses.length;
      const scores = perPersonScoresRef.current;
      const worstJoints = perPersonWorstJointsRef.current;
      const count = Math.min(posesCount, scores.length);

      const store = useAppStore.getState();

      // Auto-detect shot type with 30-tick (~3s) hysteresis and 30s manual override.
      const manualShotOverride =
        store.lastManualShotChangeAt > 0 &&
        now - store.lastManualShotChangeAt < MANUAL_SHOT_OVERRIDE_MS;

      if (!manualShotOverride && videoRef.current && videoRef.current.videoHeight > 0) {
        poseOnlyScratch.length = posesCount;
        for (let i = 0; i < posesCount; i++) {
          poseOnlyScratch[i] = poses[i].landmarks;
        }
        const detected = detectShot(
          poseOnlyScratch,
          faceBboxesRef.current,
          videoRef.current.videoWidth,
          videoRef.current.videoHeight,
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

      const currentShot = useAppStore.getState().shot;
      const matchThreshold = currentShot === 'selfie' ? 80 : 85;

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
      const decision = evaluateDirectorState({
        perPersonStatus: next,
        ringProgress: ringProgressRef.current,
        eyesOpen: eyesOpenRef.current,
        faceBboxes: faceBboxesRef.current,
        maxSmile: maxSmileRef.current,
        poses,
        worstJoints,
        activeTemplate: activeTemplateRef.current,
        isCapturing: latestStore.isCapturing,
        mode: latestStore.mode,
        shot: latestStore.shot,
        autoFireEnabled: latestStore.autoFireEnabled,
        lastManualModeChangeAt: latestStore.lastManualModeChangeAt,
        now,
        state: directorStateRef.current,
      });

      if (decision.nextMode) {
        useAppStore.getState().setMode(decision.nextMode, false);
      }

      if (decision.isRescue) {
        ringProgressRef.current = 0;
      }

      if (decision.cue) {
        voiceDirector.speak(decision.cue);
      }

      if (decision.shouldAutoFire) {
        ringProgressRef.current = 0;
        onAutoFire();
      }
    }, SYNC_INTERVAL_MS);

    return () => {
      window.clearInterval(timer);
      wasAllMatchedRef.current = false;
      shotCandidateRef.current = { shot: null, ticks: 0 };
    };
  }, [
    active,
    videoRef,
    poseLandmarksRef,
    perPersonScoresRef,
    perPersonWorstJointsRef,
    activeTemplateRef,
    ringProgressRef,
    eyesOpenRef,
    faceBboxesRef,
    maxSmileRef,
    onAutoFire,
  ]);
}
