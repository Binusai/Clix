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

  const outlineWidth = Math.max(4, Math.min(9, shoulderWidthPx * 0.032));

  ctx.save();
  ctx.strokeStyle = opts.color;
  ctx.fillStyle = opts.color;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (opts.glow) {
    ctx.shadowBlur = 18;
    ctx.shadowColor = opts.color;
  }

  ctx.setLineDash(opts.dashed ? [10, 8] : []);

  const nose = landmarks[0];
  const lx = lShoulder.x * w;
  const ly = lShoulder.y * h;
  const rx = rShoulder.x * w;
  const ry = rShoulder.y * h;
  const midShoulderX = (lx + rx) * 0.5;
  const midShoulderY = (ly + ry) * 0.5;

  if (opts.mode === 'selfie') {
    // Smooth human bust contour: tilted oval head + neck + curved shoulder/torso arch.
    const headRx = shoulderWidthPx * 0.34;
    const headRy = shoulderWidthPx * 0.44;
    const headCx = nose ? nose.x * w : midShoulderX;
    const headCy = nose ? nose.y * h - headRy * 0.12 : midShoulderY - shoulderWidthPx * 0.55;
    const lEar = landmarks[7];
    const rEar = landmarks[8];
    const headAngle =
      lEar && rEar
        ? Math.atan2(rEar.y * h - lEar.y * h, rEar.x * w - lEar.x * w)
        : 0;

    // Subtle inner tint so the user sees the silhouette boundary clearly.
    if (!opts.dashed) {
      ctx.globalAlpha = opts.opacity * 0.14;
      ctx.beginPath();
      ctx.ellipse(headCx, headCy, headRx, headRy, headAngle, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.globalAlpha = Math.min(0.95, opts.opacity + 0.35);
    ctx.lineWidth = outlineWidth;

    // Head oval outline tilted to match the pose's target head angle.
    ctx.beginPath();
    ctx.ellipse(headCx, headCy, headRx, headRy, headAngle, 0, Math.PI * 2);
    ctx.stroke();

    // Neck + flowing shoulder & torso contour down to bottom of frame.
    const neckHalf = headRx * 0.42;
    const neckTopY = headCy + headRy * 0.88;
    const shoulderArchY = midShoulderY - shoulderWidthPx * 0.12;
    const torsoBottomY = Math.min(h * 0.98, midShoulderY + shoulderWidthPx * 1.15);

    ctx.beginPath();
    ctx.moveTo(headCx - neckHalf, neckTopY);
    ctx.quadraticCurveTo(headCx - neckHalf * 1.1, shoulderArchY, lx, ly);
    ctx.quadraticCurveTo(lx - shoulderWidthPx * 0.14, (ly + torsoBottomY) * 0.5, lx - shoulderWidthPx * 0.08, torsoBottomY);
    ctx.moveTo(headCx + neckHalf, neckTopY);
    ctx.quadraticCurveTo(headCx + neckHalf * 1.1, shoulderArchY, rx, ry);
    ctx.quadraticCurveTo(rx + shoulderWidthPx * 0.14, (ry + torsoBottomY) * 0.5, rx + shoulderWidthPx * 0.08, torsoBottomY);
    ctx.stroke();

    // Draw raised arm gesture ONLY when the template explicitly raises a hand (peace/cheek/chin/wave/hair/heart).
    const lWrist = landmarks[15];
    const rWrist = landmarks[16];
    const lElbow = landmarks[13];
    const rElbow = landmarks[14];
    const armWidth = outlineWidth * 0.95;

    if (lWrist && lElbow && lWrist.y < lShoulder.y + 0.08) {
      strokeSegment(ctx, lShoulder, lElbow, w, h, armWidth);
      strokeSegment(ctx, lElbow, lWrist, w, h, armWidth);
    }
    if (rWrist && rElbow && rWrist.y < rShoulder.y + 0.08) {
      strokeSegment(ctx, rShoulder, rElbow, w, h, armWidth);
      strokeSegment(ctx, rElbow, rWrist, w, h, armWidth);
    }

    ctx.restore();
    return;
  }

  // Full-body smooth outline contour.
  ctx.globalAlpha = Math.min(0.95, opts.opacity + 0.35);
  ctx.lineWidth = outlineWidth;

  if (nose) {
    const headRx = shoulderWidthPx * 0.34;
    const headRy = shoulderWidthPx * 0.44;
    ctx.beginPath();
    ctx.ellipse(nose.x * w, nose.y * h, headRx, headRy, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  const lHip = landmarks[23];
  const rHip = landmarks[24];
  if (lHip && rHip) {
    ctx.beginPath();
    ctx.moveTo(lx, ly);
    ctx.quadraticCurveTo(midShoulderX, midShoulderY - shoulderWidthPx * 0.1, rx, ry);
    ctx.lineTo(rHip.x * w, rHip.y * h);
    ctx.lineTo(lHip.x * w, lHip.y * h);
    ctx.closePath();
    ctx.stroke();
  } else {
    strokeSegment(ctx, lShoulder, rShoulder, w, h, outlineWidth);
  }

  const limbWidth = outlineWidth * 0.95;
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
