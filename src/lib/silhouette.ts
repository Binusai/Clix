import type { TemplatePoint } from './poseTemplates';

export interface SilhouetteOptions {
  color: string;
  opacity: number;
  glow: boolean;
  mode: 'full' | 'selfie';
  dashed?: boolean;
}

type PointLike = (TemplatePoint & { visibility?: number }) | undefined;

function dist(a: TemplatePoint, b: TemplatePoint): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

function drawLimb(
  ctx: CanvasRenderingContext2D,
  a: PointLike,
  b: PointLike,
  w: number,
  h: number,
  lineWidth: number,
  requireVisible = false,
): void {
  if (!a || !b) return;
  if (requireVisible) {
    if ((a.visibility ?? 1) <= 0.4 || (b.visibility ?? 1) <= 0.4) return;
  }
  ctx.lineWidth = lineWidth;
  ctx.beginPath();
  ctx.moveTo(a.x * w, a.y * h);
  ctx.lineTo(b.x * w, b.y * h);
  ctx.stroke();
}

export function drawBodySilhouette(
  ctx: CanvasRenderingContext2D,
  landmarks: ReadonlyArray<PointLike>,
  w: number,
  h: number,
  opts: SilhouetteOptions,
): void {
  const lShoulder = landmarks[11];
  const rShoulder = landmarks[12];
  if (!lShoulder || !rShoulder) return;

  const shoulderWidthPx = dist(
    { x: lShoulder.x * w, y: lShoulder.y * h },
    { x: rShoulder.x * w, y: rShoulder.y * h },
  );
  if (shoulderWidthPx < 4) return;

  ctx.save();
  ctx.strokeStyle = opts.color;
  ctx.fillStyle = opts.color;
  ctx.globalAlpha = opts.opacity;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (opts.glow) {
    ctx.shadowBlur = 16;
    ctx.shadowColor = opts.color;
  }

  if (opts.dashed) {
    ctx.setLineDash([6, 6]);
  } else {
    ctx.setLineDash([]);
  }

  const nose = landmarks[0];

  if (opts.mode === 'selfie') {
    if (nose) {
      const headRadius = shoulderWidthPx * 0.75;
      ctx.beginPath();
      ctx.arc(nose.x * w, nose.y * h, headRadius, 0, Math.PI * 2);
      if (opts.dashed) {
        ctx.lineWidth = Math.max(2, shoulderWidthPx * 0.06);
        ctx.stroke();
      } else {
        ctx.fill();
      }
    }

    drawLimb(ctx, lShoulder, rShoulder, w, h, shoulderWidthPx * 0.5);
    drawLimb(ctx, landmarks[11], landmarks[13], w, h, shoulderWidthPx * 0.28, true);
    drawLimb(ctx, landmarks[12], landmarks[14], w, h, shoulderWidthPx * 0.28, true);
    drawLimb(ctx, landmarks[13], landmarks[15], w, h, shoulderWidthPx * 0.24, true);
    drawLimb(ctx, landmarks[14], landmarks[16], w, h, shoulderWidthPx * 0.24, true);
    ctx.restore();
    return;
  }

  // Full-body silhouette.
  if (nose) {
    const headRadius = shoulderWidthPx * 0.55;
    ctx.beginPath();
    ctx.arc(nose.x * w, nose.y * h, headRadius, 0, Math.PI * 2);
    if (opts.dashed) {
      ctx.lineWidth = Math.max(2, shoulderWidthPx * 0.06);
      ctx.stroke();
    } else {
      ctx.fill();
    }
  }

  const lHip = landmarks[23];
  const rHip = landmarks[24];
  if (lHip && rHip) {
    const shoulderMid = {
      x: (lShoulder.x + rShoulder.x) * 0.5,
      y: (lShoulder.y + rShoulder.y) * 0.5,
    };
    const hipMid = {
      x: (lHip.x + rHip.x) * 0.5,
      y: (lHip.y + rHip.y) * 0.5,
    };
    drawLimb(ctx, shoulderMid, hipMid, w, h, shoulderWidthPx * 0.95);
  }

  drawLimb(ctx, landmarks[11], landmarks[13], w, h, shoulderWidthPx * 0.28);
  drawLimb(ctx, landmarks[12], landmarks[14], w, h, shoulderWidthPx * 0.28);
  drawLimb(ctx, landmarks[13], landmarks[15], w, h, shoulderWidthPx * 0.24);
  drawLimb(ctx, landmarks[14], landmarks[16], w, h, shoulderWidthPx * 0.24);
  drawLimb(ctx, landmarks[23], landmarks[25], w, h, shoulderWidthPx * 0.36);
  drawLimb(ctx, landmarks[24], landmarks[26], w, h, shoulderWidthPx * 0.36);
  drawLimb(ctx, landmarks[25], landmarks[27], w, h, shoulderWidthPx * 0.30);
  drawLimb(ctx, landmarks[26], landmarks[28], w, h, shoulderWidthPx * 0.30);

  ctx.restore();
}
