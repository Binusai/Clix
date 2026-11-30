import type { RefObject } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useAppStore } from '../store/useAppStore';

interface CameraFeedProps {
  videoRef: RefObject<HTMLVideoElement>;
  canvasRef: RefObject<HTMLCanvasElement>;
  error: string | null;
  isSwitching: boolean;
}

export function CameraFeed({
  videoRef,
  canvasRef,
  error,
  isSwitching,
}: CameraFeedProps) {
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
          style={{ transition: 'filter 200ms ease' }}
          className="h-full w-full object-cover"
        />
        <canvas
          ref={canvasRef}
          className="pointer-events-none absolute inset-0 h-full w-full object-cover"
        />
      </div>

      <AnimatePresence>
        {isSwitching && (
          <motion.div
            key="stream-switch-fade"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.05 }}
            className="pointer-events-none absolute inset-0 z-10 bg-black"
          />
        )}
      </AnimatePresence>
    </div>
  );
}
