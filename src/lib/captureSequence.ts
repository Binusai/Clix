import type { MutableRefObject } from 'react';
import { useAppStore } from '../store/useAppStore';
import { pickCommentary } from './commentary';
import type { FaceBbox } from './facePipeline';
import type { SmoothedPose } from './poseLandmarker';
import type { AnchorType } from './poseTemplates';
import { computeScorecard } from './scorecard';
import { shutterClick } from './sound';
import { voiceDirector } from './voiceDirector';

export async function captureFrame(video: HTMLVideoElement): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(video);
  } catch {
    // Fallback for mobile browsers that reject createImageBitmap(HTMLVideoElement).
    const c = document.createElement('canvas');
    c.width = video.videoWidth || 1280;
    c.height = video.videoHeight || 720;
    const ctx = c.getContext('2d');
    if (!ctx) throw new Error('2D context unavailable');
    ctx.drawImage(video, 0, 0, c.width, c.height);
    return createImageBitmap(c);
  }
}

interface CropCenter {
  x: number;
  y: number;
}

interface BurstSample {
  bitmap: ImageBitmap;
  poseMean: number;
  perPersonScores: number[];
  allEyesOpen: boolean;
  eyesOpen: boolean[];
  sharpness: number;
  poses: SmoothedPose[];
  faceCenters: Array<{ x: number; y: number }>;
  faceBboxes: FaceBbox[];
  maxSmile: number;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

// Variance of Laplacian on a downscaled 320x320 grayscale frame for burst sharpness.
function estimateSharpness(bitmap: ImageBitmap): number {
  const size = 320;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (!ctx) return 0;

  ctx.drawImage(bitmap, 0, 0, size, size);
  const { data } = ctx.getImageData(0, 0, size, size);
  const gray = new Float32Array(size * size);
  for (let i = 0; i < size * size; i++) {
    const idx = i * 4;
    gray[i] = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
  }

  let sum = 0;
  let sumSq = 0;
  let count = 0;
  for (let y = 1; y < size - 1; y++) {
    for (let x = 1; x < size - 1; x++) {
      const i = y * size + x;
      const lap =
        gray[i - size] +
        gray[i + size] +
        gray[i - 1] +
        gray[i + 1] -
        4 * gray[i];
      sum += lap;
      sumSq += lap * lap;
      count += 1;
    }
  }
  const mean = sum / count;
  return sumSq / count - mean * mean;
}

function computeRegionLuminance(
  data: Uint8ClampedArray,
  w: number,
  h: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
): number {
  const sx = clamp(Math.floor(x0), 0, w - 1);
  const sy = clamp(Math.floor(y0), 0, h - 1);
  const ex = clamp(Math.ceil(x1), sx + 1, w);
  const ey = clamp(Math.ceil(y1), sy + 1, h);

  let total = 0;
  let count = 0;
  for (let y = sy; y < ey; y += 2) {
    for (let x = sx; x < ex; x += 2) {
      const idx = (y * w + x) * 4;
      total += 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
      count += 1;
    }
  }
  return count > 0 ? total / count : 128;
}

// Software-only per-face tonal lift on the captured frame when backlit.
function applyPerFaceTonalCorrection(
  source: ImageBitmap,
  faceBboxes: FaceBbox[],
): { canvas: HTMLCanvasElement; frameLum: number; faceLum: number } {
  const w = source.width;
  const h = source.height;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('2D context unavailable');
  }
  ctx.drawImage(source, 0, 0);

  const imgData = ctx.getImageData(0, 0, w, h);
  const data = imgData.data;
  const frameLum = computeRegionLuminance(data, w, h, 0, 0, w, h);

  if (faceBboxes.length === 0) {
    return { canvas, frameLum, faceLum: frameLum };
  }

  let faceLumSum = 0;
  let modified = false;
  const feather = 20;

  for (let b = 0; b < faceBboxes.length; b++) {
    const box = faceBboxes[b];
    const x0 = clamp(Math.floor(box.minX * w), 0, w - 1);
    const y0 = clamp(Math.floor(box.minY * h), 0, h - 1);
    const x1 = clamp(Math.ceil(box.maxX * w), x0 + 1, w);
    const y1 = clamp(Math.ceil(box.maxY * h), y0 + 1, h);

    const fLum = computeRegionLuminance(data, w, h, x0, y0, x1, y1);
    faceLumSum += fLum;

    if (fLum < 0.6 * frameLum) {
      modified = true;
      const gammaLift = clamp(
        1.0 - (frameLum / Math.max(1, fLum)) * 0.15,
        0.75,
        0.95,
      );
      for (let y = y0; y < y1; y++) {
        const wy = Math.min(1, (y - y0) / feather, (y1 - 1 - y) / feather);
        for (let x = x0; x < x1; x++) {
          const wx = Math.min(1, (x - x0) / feather, (x1 - 1 - x) / feather);
          const alpha = 0.7 * Math.min(wx, wy);
          const idx = (y * w + x) * 4;
          for (let ch = 0; ch < 3; ch++) {
            const orig = data[idx + ch];
            const lifted = Math.pow(orig / 255, gammaLift) * 255;
            data[idx + ch] = Math.round(orig + (lifted - orig) * alpha);
          }
        }
      }
    }
  }

  if (modified) {
    ctx.putImageData(imgData, 0, 0);
  }

  return {
    canvas,
    frameLum,
    faceLum: faceLumSum / faceBboxes.length,
  };
}

async function encodeCropToBlobUrl(
  sourceCanvas: HTMLCanvasElement,
  zoom: number,
  center: CropCenter,
): Promise<string> {
  const bw = sourceCanvas.width;
  const bh = sourceCanvas.height;
  const cropW = Math.max(1, Math.round(bw / zoom));
  const cropH = Math.max(1, Math.round(bh / zoom));
  const sx = clamp(Math.round(center.x * bw - cropW * 0.5), 0, bw - cropW);
  const sy = clamp(Math.round(center.y * bh - cropH * 0.5), 0, bh - cropH);

  const offscreen = document.createElement('canvas');
  offscreen.width = cropW;
  offscreen.height = cropH;
  const ctx = offscreen.getContext('2d');
  if (!ctx) {
    throw new Error('2D context unavailable');
  }
  ctx.drawImage(sourceCanvas, sx, sy, cropW, cropH, 0, 0, cropW, cropH);

  const blob = await new Promise<Blob>((resolve, reject) => {
    offscreen.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Failed to encode capture'))),
      'image/jpeg',
      0.92,
    );
  });

  return URL.createObjectURL(blob);
}

function getMidCropCenter(poses: SmoothedPose[]): CropCenter {
  if (poses.length === 0) return { x: 0.5, y: 0.5 };
  let sumX = 0;
  let sumY = 0;
  let count = 0;

  for (let i = 0; i < poses.length; i++) {
    const lms = poses[i].landmarks;
    const nose = lms[0];
    const lHip = lms[23];
    const rHip = lms[24];
    if (nose && lHip && rHip) {
      sumX += (nose.x + (lHip.x + rHip.x) * 0.5) * 0.5;
      sumY += (nose.y + (lHip.y + rHip.y) * 0.5) * 0.5;
      count += 1;
    } else if (nose) {
      sumX += nose.x;
      sumY += nose.y;
      count += 1;
    }
  }

  return count > 0 ? { x: sumX / count, y: sumY / count } : { x: 0.5, y: 0.5 };
}

function getAverageFaceOrShoulderCenter(
  faceCenters: Array<{ x: number; y: number }>,
  poses: SmoothedPose[],
): CropCenter {
  if (faceCenters.length > 0) {
    let sx = 0;
    let sy = 0;
    for (let i = 0; i < faceCenters.length; i++) {
      sx += faceCenters[i].x;
      sy += faceCenters[i].y;
    }
    return { x: sx / faceCenters.length, y: sy / faceCenters.length };
  }

  let sx = 0;
  let sy = 0;
  let count = 0;
  for (let i = 0; i < poses.length; i++) {
    const lS = poses[i].landmarks[11];
    const rS = poses[i].landmarks[12];
    if (lS && rS) {
      sx += (lS.x + rS.x) * 0.5;
      sy += (lS.y + rS.y) * 0.5;
      count += 1;
    }
  }
  return count > 0 ? { x: sx / count, y: sy / count } : { x: 0.5, y: 0.5 };
}

function getLargestFaceOrNoseCenter(
  faceBboxes: FaceBbox[],
  faceCenters: Array<{ x: number; y: number }>,
  poses: SmoothedPose[],
): CropCenter {
  if (faceBboxes.length > 0) {
    let bestIdx = 0;
    let bestArea = -1;
    for (let i = 0; i < faceBboxes.length; i++) {
      const b = faceBboxes[i];
      const area = (b.maxX - b.minX) * (b.maxY - b.minY);
      if (area > bestArea) {
        bestArea = area;
        bestIdx = i;
      }
    }
    const best = faceBboxes[bestIdx];
    return {
      x: (best.minX + best.maxX) * 0.5,
      y: (best.minY + best.maxY) * 0.5,
    };
  }

  return getCloseCropCenter(faceCenters, poses);
}

function getCloseCropCenter(
  faceCenters: Array<{ x: number; y: number }>,
  poses: SmoothedPose[],
): CropCenter {
  if (faceCenters.length > 0) {
    let sx = 0;
    let sy = 0;
    for (let i = 0; i < faceCenters.length; i++) {
      sx += faceCenters[i].x;
      sy += faceCenters[i].y;
    }
    return { x: sx / faceCenters.length, y: sy / faceCenters.length };
  }

  let sx = 0;
  let sy = 0;
  let count = 0;
  for (let i = 0; i < poses.length; i++) {
    const nose = poses[i].landmarks[0];
    if (nose) {
      sx += nose.x;
      sy += nose.y;
      count += 1;
    }
  }
  return count > 0 ? { x: sx / count, y: sy / count } : { x: 0.5, y: 0.5 };
}

export interface BurstCaptureRefs {
  poseLandmarksRef: MutableRefObject<SmoothedPose[]>;
  perPersonScoresRef: MutableRefObject<number[]>;
  eyesOpenRef: MutableRefObject<boolean[]>;
  faceCentersRef: MutableRefObject<Array<{ x: number; y: number }>>;
  faceBboxesRef: MutableRefObject<FaceBbox[]>;
  maxSmileRef: MutableRefObject<number>;
  anchorRef: MutableRefObject<AnchorType | null>;
}

export class CaptureController {
  private lastBitmap: ImageBitmap | null = null;
  private finishTimer: number | null = null;
  private scorecardTimer: number | null = null;
  private disposed = false;

  private revokeNonGalleryUrls(): void {
    const { thumbnailUrl, multiShotUrls, galleryUrls } = useAppStore.getState();
    const inGallery = new Set(galleryUrls);
    const seen = new Set<string>();
    if (thumbnailUrl && !inGallery.has(thumbnailUrl)) {
      URL.revokeObjectURL(thumbnailUrl);
      seen.add(thumbnailUrl);
    }
    for (let i = 0; i < multiShotUrls.length; i++) {
      const url = multiShotUrls[i];
      if (!seen.has(url) && !inGallery.has(url)) {
        URL.revokeObjectURL(url);
        seen.add(url);
      }
    }
  }

  private revokeAllUrls(): void {
    const { thumbnailUrl, multiShotUrls, galleryUrls } = useAppStore.getState();
    const seen = new Set<string>();
    for (const url of [thumbnailUrl, ...multiShotUrls, ...galleryUrls]) {
      if (url && !seen.has(url)) {
        URL.revokeObjectURL(url);
        seen.add(url);
      }
    }
  }

  private async sampleBurstFrame(
    video: HTMLVideoElement,
    refs: BurstCaptureRefs,
  ): Promise<BurstSample> {
    const bitmap = await captureFrame(video);
    const scores = [...refs.perPersonScoresRef.current];
    const poseMean =
      scores.length > 0 ? scores.reduce((a, b) => a + b, 0) / scores.length : 0;
    const eyesOpen = [...refs.eyesOpenRef.current];
    const allEyesOpen =
      eyesOpen.length === 0 || eyesOpen.every((e) => e !== false);

    return {
      bitmap,
      poseMean,
      perPersonScores: scores,
      allEyesOpen,
      eyesOpen,
      sharpness: estimateSharpness(bitmap),
      poses: refs.poseLandmarksRef.current.map((p) => ({
        landmarks: p.landmarks.map((l) => ({ ...l })),
        worldLandmarks: p.worldLandmarks.map((l) => ({ ...l })),
      })),
      faceCenters: refs.faceCentersRef.current.map((c) => ({ ...c })),
      faceBboxes: refs.faceBboxesRef.current.map((b) => ({ ...b })),
      maxSmile: refs.maxSmileRef.current,
    };
  }

  async trigger(
    video: HTMLVideoElement | null,
    refs: BurstCaptureRefs,
    isAuto: boolean,
  ): Promise<void> {
    const store = useAppStore.getState();
    if (!video || video.videoWidth === 0 || store.isCapturing) return;

    store.setIsCapturing(true);
    shutterClick();

    try {
      const sample = await this.sampleBurstFrame(video, refs);
      if (this.disposed) {
        sample.bitmap.close();
        return;
      }

      if (this.lastBitmap) {
        this.lastBitmap.close();
      }
      this.lastBitmap = sample.bitmap;

      const { canvas: correctedCanvas, frameLum, faceLum } =
        applyPerFaceTonalCorrection(sample.bitmap, sample.faceBboxes);

      const shot = useAppStore.getState().shot;
      const midZoom = shot === 'selfie' ? 1.3 : 1.4;
      const closeZoom = shot === 'selfie' ? 1.7 : 2.0;

      const midCenter =
        shot === 'selfie'
          ? getAverageFaceOrShoulderCenter(sample.faceCenters, sample.poses)
          : getMidCropCenter(sample.poses);
      const closeCenter =
        shot === 'selfie'
          ? getLargestFaceOrNoseCenter(sample.faceBboxes, sample.faceCenters, sample.poses)
          : getCloseCropCenter(sample.faceCenters, sample.poses);

      const [shot1, shot2, shot3] = await Promise.all([
        encodeCropToBlobUrl(correctedCanvas, 1.0, { x: 0.5, y: 0.5 }),
        encodeCropToBlobUrl(correctedCanvas, midZoom, midCenter),
        encodeCropToBlobUrl(correctedCanvas, closeZoom, closeCenter),
      ]);

      if (this.disposed) {
        URL.revokeObjectURL(shot1);
        URL.revokeObjectURL(shot2);
        URL.revokeObjectURL(shot3);
        return;
      }

      const capturedAt = Date.now();
      this.revokeNonGalleryUrls();
      const nextStore = useAppStore.getState();
      nextStore.setThumbnailUrl(shot1);
      nextStore.setMultiShotUrls([shot1, shot2, shot3]);
      nextStore.addGalleryUrls([shot1]);
      nextStore.addPhotoTimestamps([shot1, shot2, shot3], capturedAt);

      // Announce capture by voice for both manual shutter and auto-fire.
      voiceDirector.speak('done', {
        bypassGlobalCooldown: true,
        bypassPerCueCooldown: true,
        allowInAssisted: true,
      });

      const scorecard = computeScorecard({
        shot,
        frameWidth: sample.bitmap.width,
        frameHeight: sample.bitmap.height,
        poses: sample.poses,
        perPersonScores: sample.perPersonScores,
        faceBboxes: sample.faceBboxes,
        eyesOpen: sample.eyesOpen,
        maxSmile: sample.maxSmile,
        faceLuminance: faceLum,
      });
      const reason = isAuto
        ? sample.allEyesOpen
          ? 'Auto-captured — eyes open'
          : 'Auto-captured'
        : 'Photo captured';
      const commentary = pickCommentary(
        scorecard,
        shot === 'selfie' ? 'none' : refs.anchorRef.current,
        faceLum,
        frameLum,
      );

      if (this.finishTimer !== null) window.clearTimeout(this.finishTimer);
      if (this.scorecardTimer !== null) window.clearTimeout(this.scorecardTimer);

      this.finishTimer = window.setTimeout(() => {
        this.finishTimer = null;
        const s = useAppStore.getState();
        s.setIsCapturing(false);
        s.setPreviewUrl(shot1);
        s.setCaptureScorecard(scorecard, reason, commentary);

        this.scorecardTimer = window.setTimeout(() => {
          this.scorecardTimer = null;
          useAppStore.getState().setCaptureScorecard(null, null, null);
        }, 3000);
      }, 320);
    } catch {
      useAppStore.getState().setIsCapturing(false);
    }
  }

  dispose(): void {
    this.disposed = true;
    if (this.finishTimer !== null) {
      window.clearTimeout(this.finishTimer);
      this.finishTimer = null;
    }
    if (this.scorecardTimer !== null) {
      window.clearTimeout(this.scorecardTimer);
      this.scorecardTimer = null;
    }
    if (this.lastBitmap) {
      this.lastBitmap.close();
      this.lastBitmap = null;
    }
    this.revokeAllUrls();
    useAppStore.getState().clearAll();
  }
}
