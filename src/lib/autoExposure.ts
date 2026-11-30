import type { FaceBbox } from './facePipeline';

const SAMPLE_SIZE = 64;

export interface LuminanceSample {
  frameLum: number;
  subjectLum: number;
  faceLum: number;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export class AutoExposureController {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D | null;

  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = SAMPLE_SIZE;
    this.canvas.height = SAMPLE_SIZE;
    this.ctx = this.canvas.getContext('2d', { willReadFrequently: true });
  }

  sampleAndApply(
    video: HTMLVideoElement,
    faceBboxes: FaceBbox[],
  ): LuminanceSample {
    if (!this.ctx || video.readyState < 2 || video.videoWidth === 0) {
      return { frameLum: 128, subjectLum: 128, faceLum: 128 };
    }

    this.ctx.drawImage(video, 0, 0, SAMPLE_SIZE, SAMPLE_SIZE);
    const { data } = this.ctx.getImageData(0, 0, SAMPLE_SIZE, SAMPLE_SIZE);

    let totalLum = 0;
    let subjectLumSum = 0;
    let subjectCount = 0;

    for (let y = 0; y < SAMPLE_SIZE; y++) {
      for (let x = 0; x < SAMPLE_SIZE; x++) {
        const idx = (y * SAMPLE_SIZE + x) * 4;
        const lum =
          0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
        totalLum += lum;
        if (x >= 16 && x < 48 && y >= 16 && y < 48) {
          subjectLumSum += lum;
          subjectCount += 1;
        }
      }
    }

    const frameLum = totalLum / (SAMPLE_SIZE * SAMPLE_SIZE);
    const subjectLum = subjectCount > 0 ? subjectLumSum / subjectCount : frameLum;

    let faceLum = subjectLum;
    if (faceBboxes.length > 0) {
      let fSum = 0;
      let fCount = 0;
      for (let b = 0; b < faceBboxes.length; b++) {
        const box = faceBboxes[b];
        const x0 = clamp(Math.floor(box.minX * SAMPLE_SIZE), 0, SAMPLE_SIZE - 1);
        const y0 = clamp(Math.floor(box.minY * SAMPLE_SIZE), 0, SAMPLE_SIZE - 1);
        const x1 = clamp(Math.ceil(box.maxX * SAMPLE_SIZE), x0 + 1, SAMPLE_SIZE);
        const y1 = clamp(Math.ceil(box.maxY * SAMPLE_SIZE), y0 + 1, SAMPLE_SIZE);
        for (let y = y0; y < y1; y++) {
          for (let x = x0; x < x1; x++) {
            const idx = (y * SAMPLE_SIZE + x) * 4;
            fSum +=
              0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
            fCount += 1;
          }
        }
      }
      if (fCount > 0) {
        faceLum = fSum / fCount;
      }
    }

    // Prioritize detected face luminance so backlit rooms still lift the face cleanly.
    const targetLum = faceBboxes.length > 0 ? faceLum : subjectLum;

    let brightness = 1.0;
    let contrast = 1.0;

    if (targetLum < 115) {
      const t = clamp((115 - targetLum) / 75, 0, 1);
      brightness = 1.15 + t * 0.40;
      contrast = 1.05 + t * 0.10;
    } else if (targetLum > 200) {
      const t = clamp((targetLum - 200) / 55, 0, 1);
      brightness = 0.95 - t * 0.10;
    }

    brightness = clamp(brightness, 0.75, 1.55);
    contrast = clamp(contrast, 0.95, 1.2);

    video.style.filter = `brightness(${brightness.toFixed(2)}) contrast(${contrast.toFixed(2)})`;

    return { frameLum, subjectLum, faceLum };
  }
}
