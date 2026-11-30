import { useAppStore } from '../store/useAppStore';

export function StatusBanner() {
  const statusBanner = useAppStore((s) => s.statusBanner);
  const lastScore = useAppStore((s) => s.lastScore);

  if (!statusBanner || lastScore) return null;

  return (
    <div className="pointer-events-none fixed left-1/2 top-12 z-20 -translate-x-1/2 whitespace-nowrap rounded-full bg-[rgba(10,10,11,0.78)] px-3.5 py-1 font-mono text-[11px] text-white/90 backdrop-blur-[8px] sm:top-4">
      {statusBanner}
    </div>
  );
}
