import { useState } from 'react';
import { motion } from 'framer-motion';
import { useAppStore } from '../store/useAppStore';

export function CaptureOverlay() {
  const isCapturing = useAppStore((s) => s.isCapturing);
  const thumbnailUrl = useAppStore((s) => s.thumbnailUrl);
  const multiShotUrls = useAppStore((s) => s.multiShotUrls);
  const [previewIndex, setPreviewIndex] = useState<number | null>(null);

  if (!thumbnailUrl) return null;

  const activePreviewUrl =
    previewIndex !== null ? (multiShotUrls[previewIndex] ?? thumbnailUrl) : null;

  return (
    <>
      {isCapturing ? (
        <div className="pointer-events-none fixed inset-0 z-30 bg-[#0A0A0B]">
          <motion.img
            key={thumbnailUrl}
            src={thumbnailUrl}
            alt=""
            initial={{
              top: 0,
              left: 0,
              width: '100vw',
              height: '100vh',
              borderRadius: 0,
            }}
            animate={{
              top: 'calc(100vh - 72px)',
              left: '16px',
              width: 56,
              height: 56,
              borderRadius: 8,
            }}
            transition={{
              delay: 0.1,
              duration: 0.2,
              ease: [0.32, 0.72, 0, 1],
            }}
            className="fixed object-cover"
          />
          <motion.div
            key={`${thumbnailUrl}-flash`}
            initial={{ opacity: 1 }}
            animate={{ opacity: 0 }}
            transition={{ duration: 0.1, ease: 'easeOut' }}
            className="fixed inset-0 bg-white"
          />
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setPreviewIndex(0)}
          aria-label="View captured photo"
          className="fixed bottom-4 left-4 z-20 h-14 w-14 overflow-hidden rounded-[8px] border border-white/25 p-0"
        >
          <img
            src={thumbnailUrl}
            alt=""
            className="h-full w-full object-cover"
          />
        </button>
      )}

      {activePreviewUrl && !isCapturing && (
        <div
          onClick={() => setPreviewIndex(null)}
          className="fixed inset-0 z-40 flex flex-col items-center justify-center bg-[#0A0A0B] p-4"
        >
          <img
            src={activePreviewUrl}
            alt=""
            className="max-h-[78vh] w-full object-contain"
          />
          {multiShotUrls.length > 0 && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="mt-4 flex items-center gap-2"
            >
              {multiShotUrls.map((url, idx) => (
                <button
                  key={url}
                  type="button"
                  onClick={() => setPreviewIndex(idx)}
                  className={`h-16 w-16 overflow-hidden rounded-[6px] border-2 p-0 ${
                    previewIndex === idx ? 'border-[#22D3EE]' : 'border-white/20'
                  }`}
                >
                  <img src={url} alt="" className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </>
  );
}
