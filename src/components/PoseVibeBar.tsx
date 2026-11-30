import { useAppStore, type PoseVibe } from '../store/useAppStore';

const VIBES: ReadonlyArray<{ id: PoseVibe; label: string }> = [
  { id: 'professional', label: 'Professional' },
  { id: 'friends', label: 'Friends' },
  { id: 'casual', label: 'Casual' },
  { id: 'romantic', label: 'Romantic' },
  { id: 'nature', label: 'Nature' },
  { id: 'aesthetic', label: 'Aesthetic' },
];

export function PoseVibeBar() {
  const vibe = useAppStore((s) => s.vibe);
  const setVibe = useAppStore((s) => s.setVibe);

  return (
    <div className="no-scrollbar fixed bottom-[124px] left-1/2 z-20 flex max-w-[calc(100vw-24px)] -translate-x-1/2 items-center gap-1.5 overflow-x-auto px-1">
      {VIBES.map((item) => {
        const active = vibe === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => setVibe(item.id)}
            className={`h-[34px] shrink-0 whitespace-nowrap rounded-[6px] px-2.5 text-[11px] font-medium backdrop-blur-[8px] transition-colors duration-150 ${
              active
                ? 'bg-[#22D3EE] text-[#0A0A0B]'
                : 'bg-[rgba(10,10,11,0.72)] text-white/75'
            }`}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );
}
