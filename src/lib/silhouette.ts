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

function strokeSegment(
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

function drawTorsoOutline(
  ctx: CanvasRenderingContext2D,
  lShoulder: TemplatePoint,
  rShoulder: TemplatePoint,
  lHip: TemplatePoint,
  rHip: TemplatePoint,
  w: number,
  h: number,
  strokeW: number,
): void {
  ctx.lineWidth = strokeW;
  ctx.beginPath();
  ctx.moveTo(lShoulder.x * w, lShoulder.y * h);
  ctx.lineTo(rShoulder.x * w, rShoulder.y * h);
  ctx.lineTo(rHip.x * w, rHip.y * h);
  ctx.lineTo(lHip.x * w, lHip.y * h);
  ctx.closePath();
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

  const outlineWidth = Math.max(3, Math.min(8, shoulderWidthPx * 0.045));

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

  ctx.setLineDash(opts.dashed ? [8, 8] : []);

  const nose = landmarks[0];

  if (opts.mode === 'selfie') {
    if (nose) {
      const headRadius = shoulderWidthPx * 0.62;
      ctx.lineWidth = outlineWidth;
      ctx.beginPath();
      ctx.arc(nose.x * w, nose.y * h, headRadius, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Smooth shoulder arch + arms outline (hollow so the face & body show inside).
    const shoulderMidX = (lShoulder.x + rShoulder.x) * 0.5 * w;
    const shoulderMidY = (lShoulder.y + rShoulder.y) * 0.5 * h - shoulderWidthPx * 0.08;
    ctx.lineWidth = outlineWidth * 1.15;
    ctx.beginPath();
    ctx.moveTo(lShoulder.x * w, lShoulder.y * h);
    ctx.quadraticCurveTo(shoulderMidX, shoulderMidY, rShoulder.x * w, rShoulder.y * h);
    ctx.stroke();

    const armWidth = outlineWidth * 1.1;
    strokeSegment(ctx, landmarks[11], landmarks[13], w, h, armWidth, true);
    strokeSegment(ctx, landmarks[12], landmarks[14], w, h, armWidth, true);
    strokeSegment(ctx, landmarks[13], landmarks[15], w, h, armWidth, true);
    strokeSegment(ctx, landmarks[14], landmarks[16], w, h, armWidth, true);

    ctx.restore();
    return;
  }

  // Full-body hollow outline.
  if (nose) {
    const headRadius = shoulderWidthPx * 0.48;
    ctx.lineWidth = outlineWidth;
    ctx.beginPath();
    ctx.arc(nose.x * w, nose.y * h, headRadius, 0, Math.PI * 2);
    ctx.stroke();
  }

  const lHip = landmarks[23];
  const rHip = landmarks[24];
  if (lHip && rHip) {
    drawTorsoOutline(ctx, lShoulder, rShoulder, lHip, rHip, w, h, outlineWidth);
  } else {
    strokeSegment(ctx, lShoulder, rShoulder, w, h, outlineWidth);
  }

  const limbWidth = outlineWidth * 1.05;
  strokeSegment(ctx, landmarks[11], landmarks[13], w, h, limbWidth);
  strokeSegment(ctx, landmarks[12], landmarks[14], w, h, limbWidth);
  strokeSegment(ctx, landmarks[13], landmarks[15], w, h, limbWidth);
  strokeSegment(ctx, landmarks[14], landmarks[16], w, h, limbWidth);
  strokeSegment(ctx, landmarks[23], landmarks[25], w, h, limbWidth);
  strokeSegment(ctx, landmarks[24], landmarks[26], w, h, limbWidth);
  strokeSegment(ctx, landmarks[25], landmarks[27], w, h, limbWidth);
  strokeSegment(ctx, landmarks[26], landmarks[28], w, h, limbWidth);

  ctx.restore();
}
