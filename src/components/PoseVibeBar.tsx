import { memo, useMemo } from 'react';
import {
  getPosesForVibe,
  type PoseTemplate,
} from '../lib/poseTemplates';
import { useAppStore, type PoseVibe } from '../store/useAppStore';
import { MannequinFigure } from './MannequinFigure';

const VIBES: ReadonlyArray<{ id: PoseVibe; label: string }> = [
  { id: 'professional', label: 'Professional' },
  { id: 'friends', label: 'Friends' },
  { id: 'casual', label: 'Casual' },
  { id: 'romantic', label: 'Romantic' },
  { id: 'nature', label: 'Nature' },
  { id: 'aesthetic', label: 'Aesthetic' },
];

interface MiniPoseCardProps {
  pose: PoseTemplate;
  shot: 'selfie' | 'full';
  selected: boolean;
  onSelect: () => void;
}

const MiniPoseCard = memo(function MiniPoseCard({
  pose,
  shot,
  selected,
  onSelect,
}: MiniPoseCardProps) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className={`flex w-[76px] shrink-0 flex-col items-center gap-0.5 rounded-[10px] border px-1.5 py-1.5 backdrop-blur-[8px] transition-colors duration-150 ${
        selected
          ? 'border-[#22D3EE] bg-[#22D3EE]/15 text-white'
          : 'border-white/10 bg-[rgba(10,10,11,0.72)] text-white/70'
      }`}
    >
      <MannequinFigure pose={pose} shot={shot} matched={false} size="sm" />
      <span className="w-full truncate text-center text-[9px] font-medium leading-tight">
        {pose.label}
      </span>
      <span className="w-full truncate text-center font-mono text-[8px] text-[#22D3EE]/90">
        {pose.expressionLabel}
      </span>
    </button>
  );
});

export function PoseVibeBar() {
  const shot = useAppStore((s) => s.shot);
  const vibe = useAppStore((s) => s.vibe);
  const selectedPoseIndex = useAppStore((s) => s.selectedPoseIndex);
  const perPersonStatus = useAppStore((s) => s.perPersonStatus);
  const setVibe = useAppStore((s) => s.setVibe);
  const setSelectedPoseIndex = useAppStore((s) => s.setSelectedPoseIndex);

  const poses = useMemo(() => getPosesForVibe(shot, vibe), [shot, vibe]);
  const activePose = poses[selectedPoseIndex] ?? poses[0];
  const isMatched =
    perPersonStatus.length > 0 &&
    perPersonStatus.every((p) => p.state === 'matched');

  return (
    <>
      {/* Floating 3D Mannequin Reference Card in Selfie mode (keeps camera unobstructed) */}
      {shot === 'selfie' && activePose && (
        <div
          className={`pointer-events-none fixed right-3 top-14 z-20 flex flex-col items-center rounded-[12px] border px-2.5 py-2 backdrop-blur-[10px] transition-colors duration-150 sm:right-4 sm:top-16 ${
            isMatched
              ? 'border-[#34D399]/75 bg-[rgba(10,10,11,0.78)]'
              : 'border-white/15 bg-[rgba(10,10,11,0.72)]'
          }`}
        >
          <MannequinFigure
            pose={activePose}
            shot={shot}
            matched={isMatched}
            size="md"
          />
          <span className="mt-1 text-[10px] font-medium text-white">
            {activePose.label}
          </span>
          <span
            className={`font-mono text-[9px] ${
              isMatched ? 'text-[#34D399]' : 'text-[#22D3EE]'
            }`}
          >
            {activePose.expressionLabel}
          </span>
        </div>
      )}

      <div className="fixed bottom-[82px] left-1/2 z-20 flex w-[calc(100vw-24px)] max-w-[780px] -translate-x-1/2 flex-col gap-1.5">
        {/* Row 1: 6 Pose Categories */}
        <div className="no-scrollbar flex items-center justify-start gap-1.5 overflow-x-auto sm:justify-center">
          {VIBES.map((item) => {
            const active = vibe === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setVibe(item.id)}
                className={`h-[30px] shrink-0 whitespace-nowrap rounded-full px-3 text-[11px] font-medium backdrop-blur-[8px] transition-colors duration-150 ${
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

        {/* Row 2: 10 Unique 3D Mannequin Pose Cards */}
        <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {poses.map((pose, idx) => (
            <MiniPoseCard
              key={pose.id}
              pose={pose}
              shot={shot}
              selected={selectedPoseIndex === idx}
              onSelect={() => setSelectedPoseIndex(idx)}
            />
          ))}
        </div>
      </div>
    </>
  );
}
