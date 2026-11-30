import { useEffect } from 'react';
import { useAppStore } from '../store/useAppStore';

interface ShutterButtonProps {
  onCapture: () => void;
}

export function ShutterButton({ onCapture }: ShutterButtonProps) {
  const isCapturing = useAppStore((s) => s.isCapturing);
  const hasPeople = useAppStore((s) => s.perPersonStatus.length > 0);
  const autoFireEnabled = useAppStore((s) => s.autoFireEnabled);
  const disabled = isCapturing || !hasPeople;

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || e.repeat) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }
      e.preventDefault();
      if (!disabled) {
        onCapture();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [disabled, onCapture]);

  const opacityClass = disabled
    ? 'opacity-40'
    : autoFireEnabled
      ? 'opacity-75'
      : 'opacity-100';

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onCapture}
      aria-label="Capture photo"
      className={`fixed bottom-4 left-1/2 z-20 flex h-14 w-14 -translate-x-1/2 items-center justify-center rounded-full border-2 border-white/50 bg-transparent p-1 transition-opacity duration-150 ${opacityClass}`}
    >
      <span className="h-full w-full rounded-full bg-white/[0.94]" />
    </button>
  );
}
