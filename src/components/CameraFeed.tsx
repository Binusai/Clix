import type { RefObject } from 'react';
import { AnimatePresence, motion } from 'framer-motion';

interface CameraFeedProps {
  videoRef: RefObject<HTMLVideoElement>;
  canvasRef: RefObject<HTMLCanvasElement>;
  error: string | null;
  isSwitching: boolean;
  mirrored: boolean;
}

export function CameraFeed({
  videoRef,
  canvasRef,
  error,
  isSwitching,
  mirrored,
}: CameraFeedProps) {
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
          transform: mirrored ? 'scaleX(-1)' : 'scaleX(1)',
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

      {/* Subtle viewfinder corner brackets matching Clix camera UI */}
      <div className="pointer-events-none fixed inset-x-4 bottom-[220px] top-16 z-10">
        <span className="absolute left-0 top-0 h-5 w-5 border-l-2 border-t-2 border-white/40" />
        <span className="absolute right-0 top-0 h-5 w-5 border-r-2 border-t-2 border-white/40" />
        <span className="absolute bottom-0 left-0 h-5 w-5 border-b-2 border-l-2 border-white/40" />
        <span className="absolute bottom-0 right-0 h-5 w-5 border-b-2 border-r-2 border-white/40" />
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
