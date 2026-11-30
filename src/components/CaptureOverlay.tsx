import { useState } from 'react';
import { motion } from 'framer-motion';
import { useAppStore } from '../store/useAppStore';

export function CaptureOverlay() {
  const isCapturing = useAppStore((s) => s.isCapturing);
  const thumbnailUrl = useAppStore((s) => s.thumbnailUrl);
  const multiShotUrls = useAppStore((s) => s.multiShotUrls);
  const galleryUrls = useAppStore((s) => s.galleryUrls);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  if (!thumbnailUrl) return null;

  const stripUrls = galleryUrls.length > 0 ? galleryUrls : multiShotUrls;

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
          onClick={() => setPreviewUrl(thumbnailUrl)}
          aria-label="Open gallery preview"
          className="fixed bottom-4 left-4 z-20 h-14 w-14 overflow-hidden rounded-[8px] border border-white/25 p-0"
        >
          <img
            src={thumbnailUrl}
            alt=""
            className="h-full w-full object-cover"
          />
          {galleryUrls.length > 1 && (
            <span className="absolute bottom-0.5 right-0.5 rounded bg-black/75 px-1 font-mono text-[9px] text-white">
              {galleryUrls.length}
            </span>
          )}
        </button>
      )}

      {previewUrl && !isCapturing && (
        <div
          onClick={() => setPreviewUrl(null)}
          className="fixed inset-0 z-40 flex flex-col items-center justify-center bg-[#0A0A0B] p-4"
        >
          <img
            src={previewUrl}
            alt=""
            className="max-h-[70vh] w-full object-contain"
          />

          <div
            onClick={(e) => e.stopPropagation()}
            className="mt-4 flex flex-col items-center gap-3"
          >
            {multiShotUrls.length > 0 && (
              <div className="flex items-center gap-2">
                {multiShotUrls.map((url) => (
                  <button
                    key={url}
                    type="button"
                    onClick={() => setPreviewUrl(url)}
                    className={`h-14 w-14 overflow-hidden rounded-[6px] border-2 p-0 ${
                      previewUrl === url ? 'border-[#22D3EE]' : 'border-white/20'
                    }`}
                  >
                    <img src={url} alt="" className="h-full w-full object-cover" />
                  </button>
                ))}
              </div>
            )}

            {stripUrls.length > 1 && (
              <div className="no-scrollbar flex max-w-[90vw] items-center gap-2 overflow-x-auto">
                {stripUrls.map((url) => (
                  <button
                    key={url}
                    type="button"
                    onClick={() => setPreviewUrl(url)}
                    className={`h-12 w-12 shrink-0 overflow-hidden rounded-[6px] border p-0 ${
                      previewUrl === url ? 'border-[#34D399]' : 'border-white/15'
                    }`}
                  >
                    <img src={url} alt="" className="h-full w-full object-cover" />
                  </button>
                ))}
              </div>
            )}

            <div className="flex items-center gap-3">
              <a
                href={previewUrl}
                download="clix-photo.jpg"
                className="rounded-full bg-[#22D3EE] px-5 py-2 text-xs font-medium text-[#0A0A0B]"
              >
                Save Photo
              </a>
              <button
                type="button"
                onClick={() => setPreviewUrl(null)}
                className="rounded-full border border-white/20 px-5 py-2 text-xs text-white"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
