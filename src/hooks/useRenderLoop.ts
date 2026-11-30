import { useEffect, type MutableRefObject } from 'react';
import {
  fillSelfieWorstJoints,
  fillWorstJoints,
  scoreFacePoseAndExpression,
  scorePerson,
} from '../lib/alignment';
import type { FaceBbox, FaceTelemetry } from '../lib/facePipeline';
import type { SmoothedPose } from '../lib/poseLandmarker';
import type { PoseTemplate } from '../lib/poseTemplates';
import { drawBodySilhouette } from '../lib/silhouette';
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

interface RgbColor {
  r: number;
  g: number;
  b: number;
}

const CYAN: RgbColor = { r: 34, g: 211, b: 238 };
const AMBER: RgbColor = { r: 245, g: 158, b: 11 };
const GREEN: RgbColor = { r: 52, g: 211, b: 153 };

function targetColorForScore(score: number, threshold: number): RgbColor {
  if (score >= threshold) return GREEN;
  if (score >= 58) return AMBER;
  return CYAN;
}

function targetOpacityForScore(score: number, threshold: number): number {
  if (score >= threshold) return 0.65;
  if (score >= 58) return 0.42;
  return 0.30;
}

interface UseRenderLoopOptions {
  active: boolean;
  canvasRef: MutableRefObject<HTMLCanvasElement | null>;
  videoDimsRef: MutableRefObject<{ width: number; height: number }>;
  poseLandmarksRef: MutableRefObject<SmoothedPose[]>;
  faceBboxesRef: MutableRefObject<FaceBbox[]>;
  faceTelemetryRef: MutableRefObject<FaceTelemetry[]>;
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
    let ringAlpha = 0;

    const slotColors: RgbColor[] = [
      { ...CYAN },
      { ...CYAN },
      { ...CYAN },
      { ...CYAN },
    ];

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

      const { shot } = useAppStore.getState();
      const isSelfie = shot === 'selfie';
      const matchThreshold = isSelfie ? 70 : 75;
      const colorStep = Math.min(1, deltaMs / 150);

      const poses = poseLandmarksRef.current;
      const faces = faceTelemetryRef.current;
      const template = activeTemplateRef.current;
      const trackedCount = Math.max(poses.length, faces.length);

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
          } else if (observed) {
            perPersonScoresRef.current[i] = scorePerson(observed, tplSkeleton);
            if (!perPersonWorstJointsRef.current[i]) {
              perPersonWorstJointsRef.current[i] = [];
            }
            fillWorstJoints(observed, tplSkeleton, perPersonWorstJointsRef.current[i]);
          }
        }

        // In Selfie mode, keep the camera feed 100% clean (3D Mannequin card shows the pose).
        // In Full / Back Camera mode, draw the clean full-body silhouette outline.
        if (!isSelfie) {
          for (let i = 0; i < template.people; i++) {
            const tplSkeleton = template.skeletons[i];
            if (!tplSkeleton) continue;

            if (i < trackedCount) {
              const score = perPersonScoresRef.current[i] ?? 0;
              const target = targetColorForScore(score, matchThreshold);
              const cur = slotColors[i];
              cur.r = cur.r + (target.r - cur.r) * colorStep;
              cur.g = cur.g + (target.g - cur.g) * colorStep;
              cur.b = cur.b + (target.b - cur.b) * colorStep;

              const colorStr = `rgb(${Math.round(cur.r)}, ${Math.round(cur.g)}, ${Math.round(cur.b)})`;
              const opacity = targetOpacityForScore(score, matchThreshold);

              drawBodySilhouette(ctx, tplSkeleton, cw, ch, {
                color: colorStr,
                opacity,
                glow: true,
                mode: 'full',
                dashed: false,
              });
            } else {
              drawBodySilhouette(ctx, tplSkeleton, cw, ch, {
                color: '#22D3EE',
                opacity: 0.25,
                glow: true,
                mode: 'full',
                dashed: i > 0,
              });
            }
          }
        }
      } else {
        perPersonScoresRef.current.length = 0;
        perPersonWorstJointsRef.current.length = 0;
      }

      // Subtle amber face outline for 1.5s when backlit.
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

      // Instant capture readiness pulse (~150ms) in both modes; only draw ring in Full mode.
      const scores = perPersonScoresRef.current;
      const allMatched = scores.length > 0 && scores.every((s) => s >= matchThreshold);
      if (allMatched) {
        ringProgressRef.current = Math.min(1, ringProgressRef.current + deltaMs / 150);
      } else {
        ringProgressRef.current = Math.max(0, ringProgressRef.current - deltaMs / 200);
      }

      if (!isSelfie) {
        const targetAlpha = scores.length > 0 ? 1 : 0;
        if (ringAlpha < targetAlpha) {
          ringAlpha = Math.min(1, ringAlpha + deltaMs / 200);
        } else if (ringAlpha > targetAlpha) {
          ringAlpha = Math.max(0, ringAlpha - deltaMs / 200);
        }

        if (ringAlpha > 0.005) {
          const radius = Math.min(cw, ch) * 0.36;
          const cx = cw * 0.5;
          const cy = ch * 0.45;

          ctx.save();
          ctx.lineWidth = Math.max(3, Math.min(cw, ch) * 0.004);
          ctx.lineCap = 'round';
          ctx.globalAlpha = ringAlpha;

          ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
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
    activeTemplateRef,
    perPersonScoresRef,
    perPersonWorstJointsRef,
    ringProgressRef,
    backlitUntilRef,
    renderFpsRef,
  ]);
}
