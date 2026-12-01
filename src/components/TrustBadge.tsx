import { useEffect, useState } from 'react';
import {
  getDeferredInstallPrompt,
  isIosSafari,
  isStandaloneInstalled,
  subscribePwaInstall,
  triggerPwaInstall,
} from '../lib/pwaInstall';

interface TrustBadgeProps {
  onOpen: () => void;
}

export function TrustBadge({ onOpen }: TrustBadgeProps) {
  const [canInstall, setCanInstall] = useState(
    () => !isStandaloneInstalled() && getDeferredInstallPrompt() !== null,
  );
  const [showIosGuide, setShowIosGuide] = useState(false);
  const [iosAvailable] = useState(() => !isStandaloneInstalled() && isIosSafari());

  useEffect(() => {
    const update = () => {
      setCanInstall(!isStandaloneInstalled() && getDeferredInstallPrompt() !== null);
    };
    update();
    return subscribePwaInstall(update);
  }, []);

  const handleInstallClick = () => {
    if (canInstall) {
      void triggerPwaInstall();
      return;
    }
    if (iosAvailable) {
      setShowIosGuide((v) => !v);
    }
  };

  return (
    <div className="fixed left-3 top-3 z-20 flex flex-col items-start gap-1.5 sm:left-4 sm:top-4">
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={onOpen}
          className="flex h-[32px] items-center gap-1.5 rounded-[6px] bg-[rgba(10,10,11,0.78)] px-[10px] font-mono text-[11px] leading-none text-white/90 backdrop-blur-[8px]"
        >
          <span className="inline-block h-2 w-2 rounded-full bg-[#34D399]" />
          <span>
            On-device<span className="hidden sm:inline"> only</span>
          </span>
        </button>

        {(canInstall || iosAvailable) && (
          <button
            type="button"
            onClick={handleInstallClick}
            className="flex h-[32px] items-center gap-1 rounded-[6px] border border-[#22D3EE]/50 bg-[rgba(10,10,11,0.82)] px-2.5 text-[11px] font-medium leading-none text-[#22D3EE] backdrop-blur-[8px]"
          >
            <span>⬇</span>
            <span>Install</span>
          </button>
        )}
      </div>

      {showIosGuide && (
        <div
          onClick={() => setShowIosGuide(false)}
          className="max-w-[230px] rounded-[8px] border border-white/15 bg-[rgba(10,10,11,0.92)] px-3 py-2 text-[11px] leading-snug text-white/90 backdrop-blur-[8px]"
        >
          Tap Safari <strong>Share</strong>, then{' '}
          <strong>Add to Home Screen</strong> to install Clix with offline AI.
        </div>
      )}
    </div>
  );
}
