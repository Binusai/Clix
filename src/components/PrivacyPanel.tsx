import { useEffect, useState } from 'react';
import { getPrivacyStats, type PrivacyStats } from '../lib/networkCounter';
import { isStandaloneInstalled } from '../lib/pwaInstall';

interface PrivacyPanelProps {
  open: boolean;
  onClose: () => void;
}

export function PrivacyPanel({ open, onClose }: PrivacyPanelProps) {
  const [stats, setStats] = useState<PrivacyStats>(() => getPrivacyStats());
  const [modelsCached, setModelsCached] = useState(false);

  useEffect(() => {
    if (!open) return;

    setStats(getPrivacyStats());
    if (typeof caches !== 'undefined') {
      void caches
        .match('/models/pose_landmarker_full.task')
        .then((res) => setModelsCached(Boolean(res)))
        .catch(() => setModelsCached(false));
    }

    const timer = window.setInterval(() => {
      setStats(getPrivacyStats());
    }, 1000);

    return () => window.clearInterval(timer);
  }, [open]);

  if (!open) return null;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-[340px] rounded-[12px] border border-white/10 bg-[#0A0A0B] p-5 text-white"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close privacy panel"
          className="absolute right-3 top-3 flex h-7 w-7 items-center justify-center rounded-[6px] text-xs text-white/60"
        >
          ✕
        </button>

        <h2 className="pr-6 text-sm font-medium text-white">
          This app runs entirely on your device
        </h2>

        <div className="mt-4 flex flex-col gap-2.5 text-xs">
          <div className="flex items-center justify-between">
            <span className="text-white/60">Network requests since load</span>
            <span className="font-mono tabular-nums text-white">
              {stats.networkRequests}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-white/60">Frames processed locally</span>
            <span className="font-mono tabular-nums text-white">
              {stats.framesProcessed.toLocaleString()}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-white/60">Frames uploaded</span>
            <span className="font-mono tabular-nums text-[#34D399]">
              {stats.framesUploaded}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-white/60">Camera streams active</span>
            <span className="font-mono tabular-nums text-white">
              {stats.cameraStreamsActive}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-white/60">Capture stored</span>
            <span className="font-mono text-white">In memory only</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-white/60">App mode</span>
            <span className="font-mono text-white">
              {isStandaloneInstalled() ? 'Installed App' : 'Browser'}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-white/60">Offline AI models</span>
            <span
              className={`font-mono ${
                modelsCached ? 'text-[#34D399]' : 'text-white/70'
              }`}
            >
              {modelsCached ? 'Cached locally' : 'Caching...'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
