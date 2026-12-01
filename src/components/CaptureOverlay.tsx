import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { useAppStore } from '../store/useAppStore';

function formatCaptureDateTime(ts: number): string {
  const d = new Date(ts);
  return d.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function buildPhotoFilename(ts: number): string {
  const d = new Date(ts);
  const pad = (n: number) => String(n).padStart(2, '0');
  const date = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const time = `${pad(d.getHours())}-${pad(d.getMinutes())}-${pad(d.getSeconds())}`;
  return `clix-${date}_${time}.jpg`;
}

export function CaptureOverlay() {
  const isCapturing = useAppStore((s) => s.isCapturing);
  const thumbnailUrl = useAppStore((s) => s.thumbnailUrl);
  const previewUrl = useAppStore((s) => s.previewUrl);
  const setPreviewUrl = useAppStore((s) => s.setPreviewUrl);
  const multiShotUrls = useAppStore((s) => s.multiShotUrls);
  const galleryUrls = useAppStore((s) => s.galleryUrls);
  const photoTimestamps = useAppStore((s) => s.photoTimestamps);
  const lastScore = useAppStore((s) => s.lastScore);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  useEffect(() => {
    setSavedNotice(null);
  }, [previewUrl]);

  useEffect(() => {
    if (!savedNotice) return;
    const t = window.setTimeout(() => setSavedNotice(null), 2600);
    return () => window.clearTimeout(t);
  }, [savedNotice]);

  if (!thumbnailUrl && !previewUrl) return null;

  const stripUrls = galleryUrls.length > 0 ? galleryUrls : multiShotUrls;
  const capturedTs = (previewUrl ? photoTimestamps[previewUrl] : undefined) ?? Date.now();
  const downloadFilename = buildPhotoFilename(capturedTs);

  return (
    <>
      {isCapturing && thumbnailUrl ? (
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
      ) : thumbnailUrl ? (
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
      ) : null}

      {previewUrl && !isCapturing && (
        <div
          onClick={() => setPreviewUrl(null)}
          className="fixed inset-0 z-40 flex flex-col items-center justify-between bg-[#0A0A0B]/95 p-4 backdrop-blur-[10px]"
        >
          {/* Header: clear captured badge + capture date & time */}
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex w-full max-w-2xl flex-wrap items-center justify-between gap-2 pt-1"
          >
            <div className="flex items-center gap-2 rounded-full border border-[#34D399]/50 bg-[#34D399]/15 px-3 py-1">
              <span className="h-2 w-2 rounded-full bg-[#34D399]" />
              <span className="text-xs font-medium text-[#34D399]">
                Photo Captured
              </span>
            </div>
            <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1 font-mono text-[11px] text-white/80">
              {formatCaptureDateTime(capturedTs)}
            </span>
          </div>

          <div
            onClick={(e) => e.stopPropagation()}
            className="relative my-2 flex flex-1 items-center justify-center overflow-hidden"
          >
            <img
              src={previewUrl}
              alt="Captured photo"
              className="max-h-[64vh] w-auto max-w-full rounded-[10px] border border-white/10 object-contain shadow-2xl"
            />
          </div>

          <div
            onClick={(e) => e.stopPropagation()}
            className="flex flex-col items-center gap-2.5 pb-1"
          >
            {lastScore && (
              <div className="rounded-full border border-white/10 bg-white/5 px-3 py-1 font-mono text-[11px] text-white/75">
                Framing {lastScore.framing} · Light {lastScore.lighting} · Expr{' '}
                {lastScore.expression} · Comp {lastScore.composition}
              </div>
            )}

            {multiShotUrls.length > 0 && (
              <div className="flex items-center gap-2">
                {multiShotUrls.map((url, idx) => (
                  <button
                    key={url}
                    type="button"
                    onClick={() => setPreviewUrl(url)}
                    className={`relative h-14 w-14 overflow-hidden rounded-[6px] border-2 p-0 ${
                      previewUrl === url ? 'border-[#22D3EE]' : 'border-white/20'
                    }`}
                  >
                    <img src={url} alt="" className="h-full w-full object-cover" />
                    <span className="absolute bottom-0.5 right-0.5 rounded bg-black/75 px-1 font-mono text-[9px] text-white/85">
                      {idx === 0 ? '1x' : idx === 1 ? 'Mid' : 'Close'}
                    </span>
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
                    className={`h-11 w-11 shrink-0 overflow-hidden rounded-[6px] border p-0 ${
                      previewUrl === url ? 'border-[#34D399]' : 'border-white/15'
                    }`}
                  >
                    <img src={url} alt="" className="h-full w-full object-cover" />
                  </button>
                ))}
              </div>
            )}

            {savedNotice && (
              <div className="rounded-full bg-[#34D399]/20 px-3 py-1 font-mono text-[11px] text-[#34D399]">
                Saved as {savedNotice}
              </div>
            )}

            <div className="flex items-center gap-3">
              <a
                href={previewUrl}
                download={downloadFilename}
                onClick={() => setSavedNotice(downloadFilename)}
                className="rounded-full bg-[#22D3EE] px-5 py-2 text-xs font-medium text-[#0A0A0B]"
              >
                Save Photo
              </a>
              <button
                type="button"
                onClick={() => setPreviewUrl(null)}
                className="rounded-full border border-white/20 px-5 py-2 text-xs text-white"
              >
                Back to Camera
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
