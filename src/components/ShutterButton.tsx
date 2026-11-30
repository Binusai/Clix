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
      ? 'opacity-60'
      : 'opacity-100';

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onCapture}
      aria-label="Capture photo"
      className={`fixed bottom-6 left-1/2 z-20 flex h-12 w-16 -translate-x-1/2 items-center justify-center rounded-[24px] bg-white/[0.92] transition-opacity duration-150 ${opacityClass}`}
    >
      <span className="h-5 w-5 rounded-full bg-[#0A0A0B]" />
    </button>
  );
}
