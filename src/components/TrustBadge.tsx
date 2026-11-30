interface TrustBadgeProps {
  onOpen: () => void;
}

export function TrustBadge({ onOpen }: TrustBadgeProps) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className="fixed left-3 top-3 z-20 flex h-[32px] items-center gap-2 rounded-[6px] bg-[rgba(10,10,11,0.78)] px-[10px] font-mono text-[11px] leading-none text-white/90 backdrop-blur-[8px] sm:left-4 sm:top-4"
    >
      <span className="inline-block h-2 w-2 rounded-full bg-[#34D399]" />
      <span>On-device only</span>
    </button>
  );
}
