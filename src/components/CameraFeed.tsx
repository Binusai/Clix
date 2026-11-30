import type { RefObject } from 'react';
import { useAppStore } from '../store/useAppStore';

interface CameraFeedProps {
  videoRef: RefObject<HTMLVideoElement>;
  canvasRef: RefObject<HTMLCanvasElement>;
  error: string | null;
}

export function CameraFeed({ videoRef, canvasRef, error }: CameraFeedProps) {
  const shot = useAppStore((s) => s.shot);

  if (error) {
    return (
      <div className="fixed inset-0 flex items-center justify-center bg-[#0A0A0B] px-6 text-center text-sm text-white/80">
        {error}
      </div>
    );
  }

  return (
    <div className="fixed inset-0 bg-[#0A0A0B]">
      <div
        className="relative h-full w-full"
        style={{
          transform: shot === 'selfie' ? 'scaleX(-1)' : 'scaleX(1)',
        }}
      >
        <video
          ref={videoRef}
          autoPlay
          muted
          playsInline
          className="h-full w-full object-cover"
        />
        <canvas
          ref={canvasRef}
          className="pointer-events-none absolute inset-0 h-full w-full"
        />
      </div>
    </div>
  );
}
