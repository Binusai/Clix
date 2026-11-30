interface TrustBadgeProps {
  onOpen: () => void;
}

export function TrustBadge({ onOpen }: TrustBadgeProps) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className="fixed left-4 top-4 z-20 flex items-center gap-2 rounded-[6px] bg-[rgba(10,10,11,0.72)] px-[10px] py-[6px] font-mono text-[12px] leading-none text-white/90 backdrop-blur-[8px]"
    >
      <span className="inline-block h-2 w-2 rounded-full bg-[#34D399]" />
      <span>On-device only</span>
    </button>
  );
}
