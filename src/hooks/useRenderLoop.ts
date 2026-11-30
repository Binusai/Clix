import { useEffect, type MutableRefObject } from 'react';
import { PoseLandmarker } from '@mediapipe/tasks-vision';
import {
  fillSelfieWorstJoints,
  fillWorstJoints,
  scorePerson,
  scoreSelfiePerson,
} from '../lib/alignment';
import type { SmoothedPose } from '../lib/poseLandmarker';
import type { PoseTemplate } from '../lib/poseTemplates';
import { useAppStore } from '../store/useAppStore';

// Connections limited strictly to the 9 selfie joints: 0, 7, 8, 11, 12, 13, 14, 15, 16.
const SELFIE_CONNECTIONS: ReadonlyArray<readonly [number, number]> = [
  [0, 7],
  [0, 8],
  [7, 8],
  [11, 12],
  [11, 13],
  [13, 15],
  [12, 14],
  [14, 16],
];

interface UseRenderLoopOptions {
  active: boolean;
  videoRef: MutableRefObject<HTMLVideoElement | null>;
  canvasRef: MutableRefObject<HTMLCanvasElement | null>;
  poseLandmarksRef: MutableRefObject<SmoothedPose[]>;
  activeTemplateRef: MutableRefObject<PoseTemplate | null>;
  perPersonScoresRef: MutableRefObject<number[]>;
  perPersonWorstJointsRef: MutableRefObject<number[][]>;
  ringProgressRef: MutableRefObject<number>;
  renderFpsRef: MutableRefObject<number>;
}

function drawSkeletonGraph(
  ctx: CanvasRenderingContext2D,
  landmarks: ReadonlyArray<{ x: number; y: number } | undefined>,
  offsetX: number,
  offsetY: number,
  drawW: number,
  drawH: number,
  selfieOnly: boolean,
): void {
  ctx.beginPath();
  if (selfieOnly) {
    for (let c = 0; c < SELFIE_CONNECTIONS.length; c++) {
      const [start, end] = SELFIE_CONNECTIONS[c];
      const a = landmarks[start];
      const b = landmarks[end];
      if (!a || !b) continue;
      ctx.moveTo(offsetX + a.x * drawW, offsetY + a.y * drawH);
      ctx.lineTo(offsetX + b.x * drawW, offsetY + b.y * drawH);
    }
  } else {
    const connections = PoseLandmarker.POSE_CONNECTIONS;
    for (let c = 0; c < connections.length; c++) {
      const { start, end } = connections[c];
      const a = landmarks[start];
      const b = landmarks[end];
      if (!a || !b) continue;
      ctx.moveTo(offsetX + a.x * drawW, offsetY + a.y * drawH);
      ctx.lineTo(offsetX + b.x * drawW, offsetY + b.y * drawH);
    }
  }
  ctx.stroke();
}

export function useRenderLoop({
  active,
  videoRef,
  canvasRef,
  poseLandmarksRef,
  activeTemplateRef,
  perPersonScoresRef,
  perPersonWorstJointsRef,
  ringProgressRef,
  renderFpsRef,
}: UseRenderLoopOptions): void {
  useEffect(() => {
    if (!active) return;

    let rafId = 0;
    let frames = 0;
    let fpsWindowStart = performance.now();
    let prevNow = 0;
    let ringAlpha = 0;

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
      const video = videoRef.current;
      if (!canvas || !video || video.videoWidth === 0 || video.videoHeight === 0) {
        return;
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const cw = canvas.width;
      const ch = canvas.height;
      ctx.clearRect(0, 0, cw, ch);

      const shot = useAppStore.getState().shot;
      const isSelfie = shot === 'selfie';
      const matchThreshold = isSelfie ? 80 : 85;

      const poses = poseLandmarksRef.current;
      const template = activeTemplateRef.current;
      const dpr = window.devicePixelRatio || 1;

      if (poses.length > 0 || template) {
        // Match <video> object-cover projection so skeletons never stretch on aspect mismatch.
        const vw = video.videoWidth;
        const vh = video.videoHeight;
        const scale = Math.max(cw / vw, ch / vh);
        const drawW = vw * scale;
        const drawH = vh * scale;
        const offsetX = (cw - drawW) * 0.5;
        const offsetY = (ch - drawH) * 0.5;

        // Raw detected skeletons (1.5px white lines, 3px dots).
        if (poses.length > 0) {
          ctx.strokeStyle = '#FFFFFF';
          ctx.fillStyle = '#FFFFFF';
          ctx.lineWidth = 1.5 * dpr;
          ctx.lineCap = 'butt';
          ctx.lineJoin = 'miter';
          const dotRadius = 1.5 * dpr;

          for (let p = 0; p < poses.length; p++) {
            const landmarks = poses[p].landmarks;
            drawSkeletonGraph(ctx, landmarks, offsetX, offsetY, drawW, drawH, isSelfie);

            const maxLm = isSelfie ? 17 : landmarks.length;
            for (let k = 0; k < maxLm && k < landmarks.length; k++) {
              const lm = landmarks[k];
              ctx.beginPath();
              ctx.arc(offsetX + lm.x * drawW, offsetY + lm.y * drawH, dotRadius, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        }

        // Ghost silhouettes from activeTemplateRef + score computation.
        if (template) {
          const scoredCount = Math.min(poses.length, template.people);
          perPersonScoresRef.current.length = scoredCount;
          perPersonWorstJointsRef.current.length = scoredCount;

          for (let i = 0; i < scoredCount; i++) {
            const observed = poses[i].landmarks;
            const tplSkeleton = template.skeletons[i];
            if (!tplSkeleton) continue;

            perPersonScoresRef.current[i] = isSelfie
              ? scoreSelfiePerson(observed, tplSkeleton)
              : scorePerson(observed, tplSkeleton);

            if (!perPersonWorstJointsRef.current[i]) {
              perPersonWorstJointsRef.current[i] = [];
            }
            if (isSelfie) {
              fillSelfieWorstJoints(observed, tplSkeleton, perPersonWorstJointsRef.current[i]);
            } else {
              fillWorstJoints(observed, tplSkeleton, perPersonWorstJointsRef.current[i]);
            }
          }

          ctx.save();
          ctx.lineWidth = 4 * dpr;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.shadowBlur = 12 * dpr;

          for (let i = 0; i < template.people; i++) {
            const tplSkeleton = template.skeletons[i];
            if (!tplSkeleton) continue;

            if (i < poses.length) {
              const score = perPersonScoresRef.current[i] ?? 0;
              const color = score >= 85 ? '#34D399' : '#22D3EE';
              const alpha = score >= 85 ? 0.7 : score >= 60 ? 0.4 : 0.25;
              ctx.strokeStyle = color;
              ctx.shadowColor = color;
              ctx.globalAlpha = alpha;
              ctx.setLineDash([]);
            } else {
              // Faint dashed silhouette when waiting for another person to join.
              ctx.strokeStyle = '#22D3EE';
              ctx.shadowColor = '#22D3EE';
              ctx.globalAlpha = 0.15;
              ctx.setLineDash([8 * dpr, 8 * dpr]);
            }

            drawSkeletonGraph(ctx, tplSkeleton, offsetX, offsetY, drawW, drawH, isSelfie);
          }

          ctx.restore();
        } else {
          perPersonScoresRef.current.length = 0;
          perPersonWorstJointsRef.current.length = 0;
        }
      } else {
        perPersonScoresRef.current.length = 0;
        perPersonWorstJointsRef.current.length = 0;
      }

      // Capture ring update & draw (after ghosts).
      const scores = perPersonScoresRef.current;
      const allMatched = scores.length > 0 && scores.every((s) => s >= matchThreshold);
      if (allMatched) {
        ringProgressRef.current = Math.min(1, ringProgressRef.current + deltaMs / 1500);
      } else {
        ringProgressRef.current = Math.max(0, ringProgressRef.current - deltaMs / 500);
      }

      const targetAlpha = scores.length > 0 ? 1 : 0;
      if (ringAlpha < targetAlpha) {
        ringAlpha = Math.min(1, ringAlpha + deltaMs / 200);
      } else if (ringAlpha > targetAlpha) {
        ringAlpha = Math.max(0, ringAlpha - deltaMs / 200);
      }

      if (ringAlpha > 0.005) {
        const radius = Math.min(cw, ch) * 0.4;
        const cx = cw * 0.5;
        const cy = ch * 0.5;

        ctx.save();
        ctx.lineWidth = 3 * dpr;
        ctx.lineCap = 'round';
        ctx.globalAlpha = ringAlpha;

        ctx.strokeStyle = 'rgba(255, 255, 255, 0.15)';
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.stroke();

        if (ringProgressRef.current > 0) {
          ctx.strokeStyle = '#FFFFFF';
          ctx.beginPath();
          ctx.arc(
            cx,
            cy,
            radius,
            -Math.PI * 0.5,
            -Math.PI * 0.5 + ringProgressRef.current * Math.PI * 2,
          );
          ctx.stroke();
        }

        ctx.restore();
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
    videoRef,
    canvasRef,
    poseLandmarksRef,
    activeTemplateRef,
    perPersonScoresRef,
    perPersonWorstJointsRef,
    ringProgressRef,
    renderFpsRef,
  ]);
}
