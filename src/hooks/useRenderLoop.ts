import { useEffect, type MutableRefObject } from 'react';
import {
  fillSelfieWorstJoints,
  fillWorstJoints,
  scoreFacePoseAndExpression,
  scoreFullPoseMatch,
} from '../lib/alignment';
import type { FaceBbox, FaceTelemetry } from '../lib/facePipeline';
import type { SmoothedPose } from '../lib/poseLandmarker';
import type { PoseTemplate } from '../lib/poseTemplates';
import type { DetectedSceneInfo } from '../lib/sceneDetector';
import { useAppStore } from '../store/useAppStore';

export interface LetterboxRect {
  drawX: number;
  drawY: number;
  drawW: number;
  drawH: number;
}

export function computeLetterbox(
  canvasW: number,
  canvasH: number,
  videoW: number,
  videoH: number,
): LetterboxRect {
  const videoAspect = videoW / videoH;
  const canvasAspect = canvasW / canvasH;
  if (canvasAspect > videoAspect) {
    const drawW = canvasH * videoAspect;
    return { drawX: (canvasW - drawW) * 0.5, drawY: 0, drawW, drawH: canvasH };
  }
  const drawH = canvasW / videoAspect;
  return { drawX: 0, drawY: (canvasH - drawH) * 0.5, drawW: canvasW, drawH };
}

interface UseRenderLoopOptions {
  active: boolean;
  canvasRef: MutableRefObject<HTMLCanvasElement | null>;
  videoDimsRef: MutableRefObject<{ width: number; height: number }>;
  poseLandmarksRef: MutableRefObject<SmoothedPose[]>;
  faceBboxesRef: MutableRefObject<FaceBbox[]>;
  faceTelemetryRef: MutableRefObject<FaceTelemetry[]>;
  detectedSceneRef: MutableRefObject<DetectedSceneInfo>;
  activeTemplateRef: MutableRefObject<PoseTemplate | null>;
  perPersonScoresRef: MutableRefObject<number[]>;
  perPersonWorstJointsRef: MutableRefObject<number[][]>;
  ringProgressRef: MutableRefObject<number>;
  backlitUntilRef: MutableRefObject<number>;
  renderFpsRef: MutableRefObject<number>;
}

export function useRenderLoop({
  active,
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
}: UseRenderLoopOptions): void {
  useEffect(() => {
    if (!active) return;

    let rafId = 0;
    let frames = 0;
    let fpsWindowStart = performance.now();
    let prevNow = 0;

    const draw = (now: number) => {
      rafId = requestAnimationFrame(draw);

      const deltaMs = prevNow > 0 ? Math.min(100, now - prevNow) : 16.67;
      prevNow = now;

      frames += 1;
      const elapsed = now - fpsWindowStart;
      if (elapsed >= 1000) {
        renderFpsRef.current = Math.round((frames * 1000) / elapsed);
        frames = 0;
        fpsWindowStart = now;
      }

      const canvas = canvasRef.current;
      const { width: vw, height: vh } = videoDimsRef.current;
      if (!canvas || vw === 0 || vh === 0) {
        return;
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const cw = canvas.width;
      const ch = canvas.height;
      ctx.clearRect(0, 0, cw, ch);

      const { shot, vibe } = useAppStore.getState();
      const isSelfie = shot === 'selfie';
      const matchThreshold = isSelfie ? 70 : vibe === 'auto' ? 70 : 74;

      const poses = poseLandmarksRef.current;
      const faces = faceTelemetryRef.current;
      const template = activeTemplateRef.current;
      const baseTracked = Math.max(poses.length, faces.length);
      const scenePeople =
        detectedSceneRef.current.vehiclePeopleCount || detectedSceneRef.current.peopleCount || 0;
      const trackedCount =
        vibe === 'auto' ? Math.max(baseTracked, scenePeople) : baseTracked;

      if (template) {
        const scoredCount = Math.min(trackedCount, template.people);
        perPersonScoresRef.current.length = scoredCount;
        perPersonWorstJointsRef.current.length = scoredCount;

        for (let i = 0; i < scoredCount; i++) {
          const observed = poses[i]?.landmarks;
          const tplSkeleton = template.skeletons[i];
          if (!tplSkeleton) continue;

          if (isSelfie) {
            perPersonScoresRef.current[i] = scoreFacePoseAndExpression(
              faces[i] ?? faces[0],
              template,
              observed,
            );
            if (!perPersonWorstJointsRef.current[i]) {
              perPersonWorstJointsRef.current[i] = [];
            }
            if (observed) {
              fillSelfieWorstJoints(observed, tplSkeleton, perPersonWorstJointsRef.current[i]);
            } else {
              perPersonWorstJointsRef.current[i].length = 0;
            }
          } else if (observed || faces[i]) {
            perPersonScoresRef.current[i] = scoreFullPoseMatch(
              observed,
              faces[i] ?? faces[0],
              template,
              trackedCount,
            );
            if (!perPersonWorstJointsRef.current[i]) {
              perPersonWorstJointsRef.current[i] = [];
            }
            if (observed) {
              fillWorstJoints(observed, tplSkeleton, perPersonWorstJointsRef.current[i]);
            } else {
              perPersonWorstJointsRef.current[i].length = 0;
            }
          } else {
            // Person confirmed by ObjectDetector near vehicle while partially occluded from skeleton tracker.
            perPersonScoresRef.current[i] = 82;
            if (!perPersonWorstJointsRef.current[i]) {
              perPersonWorstJointsRef.current[i] = [];
            } else {
              perPersonWorstJointsRef.current[i].length = 0;
            }
          }
        }
      } else {
        perPersonScoresRef.current.length = 0;
        perPersonWorstJointsRef.current.length = 0;
      }

      // Subtle amber face outline for 1.5s when backlit; zero stick-figure lines or rings in both cameras.
      if (backlitUntilRef.current > now) {
        const boxes = faceBboxesRef.current;
        if (boxes.length > 0) {
          ctx.save();
          ctx.strokeStyle = '#F59E0B';
          ctx.lineWidth = Math.max(2, cw * 0.0025);
          ctx.globalAlpha = 0.75;
          for (let i = 0; i < boxes.length; i++) {
            const b = boxes[i];
            ctx.strokeRect(
              b.minX * cw,
              b.minY * ch,
              (b.maxX - b.minX) * cw,
              (b.maxY - b.minY) * ch,
            );
          }
          ctx.restore();
        }
      }

      // Fast capture readiness pulse (~85ms) in both Selfie and Back Camera.
      const scores = perPersonScoresRef.current;
      const requiredPeople = template ? (template.people >= 6 ? 5 : template.people) : 1;
      const allMatched =
        scores.length >= requiredPeople && scores.every((s) => s >= matchThreshold);
      if (allMatched) {
        ringProgressRef.current = Math.min(1, ringProgressRef.current + deltaMs / 85);
      } else {
        ringProgressRef.current = Math.max(0, ringProgressRef.current - deltaMs / 200);
      }
    };

    rafId = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(rafId);
      renderFpsRef.current = 0;
      ringProgressRef.current = 0;
    };
  }, [
    active,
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
  ]);
}
