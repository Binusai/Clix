import { memo, useMemo } from 'react';
import {
  getPosesForContext,
  type PoseTemplate,
} from '../lib/poseTemplates';
import {
  useAppStore,
  type AutoSubFilter,
  type FriendsGroupSize,
  type PoseVibe,
} from '../store/useAppStore';
import { MannequinFigure } from './MannequinFigure';

const SELFIE_VIBES: ReadonlyArray<{ id: PoseVibe; label: string }> = [
  { id: 'auto', label: '✨ Auto' },
  { id: 'professional', label: 'Professional' },
  { id: 'friends', label: 'Friends' },
  { id: 'casual', label: 'Casual' },
  { id: 'romantic', label: 'Romantic' },
  { id: 'nature', label: 'Nature' },
  { id: 'aesthetic', label: 'Aesthetic' },
];

const FULL_VIBES: ReadonlyArray<{ id: PoseVibe; label: string }> = SELFIE_VIBES;

const GROUP_SIZES: ReadonlyArray<FriendsGroupSize> = ['2', '3', '4', '5', '5+'];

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
  const friendsSize = useAppStore((s) => s.friendsSize);
  const autoSubFilter = useAppStore((s) => s.autoSubFilter);
  const detectedScene = useAppStore((s) => s.detectedScene);
  const selectedPoseIndex = useAppStore((s) => s.selectedPoseIndex);
  const perPersonStatus = useAppStore((s) => s.perPersonStatus);

  const setVibe = useAppStore((s) => s.setVibe);
  const setFriendsSize = useAppStore((s) => s.setFriendsSize);
  const setAutoSubFilter = useAppStore((s) => s.setAutoSubFilter);
  const setSelectedPoseIndex = useAppStore((s) => s.setSelectedPoseIndex);

  const poses = useMemo(
    () =>
      getPosesForContext({
        shot,
        vibe,
        friendsSize,
        detectedScene,
        autoSubFilter,
      }),
    [shot, vibe, friendsSize, detectedScene, autoSubFilter],
  );

  const activePose = poses[selectedPoseIndex] ?? poses[0];
  const requiredPeople = activePose
    ? activePose.people >= 6
      ? 5
      : activePose.people
    : 1;
  const isMatched =
    perPersonStatus.length >= requiredPeople &&
    perPersonStatus.every((p) => p.state === 'matched');

  const categories = shot === 'full' ? FULL_VIBES : SELFIE_VIBES;

  const sceneBadgeIcon =
    detectedScene.prop === 'bike'
      ? '🏍️'
      : detectedScene.prop === 'car'
        ? '🚗'
        : detectedScene.prop === 'bench'
          ? '🪑'
          : detectedScene.prop === 'stairs'
            ? '🪜'
            : detectedScene.prop === 'specs'
              ? '👓'
              : detectedScene.prop === 'pet'
                ? '🐾'
                : detectedScene.environment === 'mountain'
                  ? '⛰️'
                  : detectedScene.environment === 'nature'
                    ? '🌿'
                    : '📍';

  const PROP_CHIP_LABELS: Record<string, string> = {
    bike: '🏍️ Bike',
    car: '🚗 Car',
    bench: '🪑 Bench',
    stairs: '🪜 Stairs',
    specs: '👓 Specs',
    pet: '🐾 Pet',
  };

  const detectedChips: Array<{ id: AutoSubFilter; label: string }> = [];
  for (const prop of detectedScene.props) {
    if (prop !== 'none' && PROP_CHIP_LABELS[prop]) {
      detectedChips.push({ id: prop, label: PROP_CHIP_LABELS[prop] });
    }
  }
  if (detectedScene.environment === 'mountain') {
    detectedChips.push({ id: 'mountain', label: '⛰️ Hill' });
  } else if (detectedScene.environment === 'nature') {
    detectedChips.push({ id: 'nature', label: '🌿 Nature' });
  }

  const activePeople =
    detectedScene.vehiclePeopleCount > 0
      ? detectedScene.vehiclePeopleCount
      : detectedScene.peopleCount;

  const autoSubFilters: Array<{ id: AutoSubFilter; label: string }> =
    detectedChips.length > 0
      ? [
          {
            id: 'all',
            label: activePeople > 1 ? `All (${activePeople >= 6 ? '5+' : activePeople})` : 'All',
          },
          ...detectedChips,
          { id: 'plain', label: 'Plain' },
        ]
      : [
          {
            id: 'plain',
            label: activePeople > 1 ? `Plain (${activePeople >= 6 ? '5+' : activePeople})` : 'Plain Poses',
          },
        ];

  return (
    <>
      {/* Floating 3D Mannequin Reference Card in BOTH Selfie & Back Camera */}
      {activePose && (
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
        {/* Sub-selector: Friends Group Size (2, 3, 4, 5, 5+) */}
        {vibe === 'friends' && (
          <div className="flex items-center justify-center gap-1.5">
            <span className="font-mono text-[10px] text-white/60">People:</span>
            {GROUP_SIZES.map((sz) => {
              const active = friendsSize === sz;
              return (
                <button
                  key={sz}
                  type="button"
                  onClick={() => setFriendsSize(sz)}
                  className={`h-[24px] rounded-full px-2.5 font-mono text-[10px] font-medium backdrop-blur-[8px] transition-colors duration-150 ${
                    active
                      ? 'bg-[#34D399] text-[#0A0A0B]'
                      : 'bg-[rgba(10,10,11,0.72)] text-white/75'
                  }`}
                >
                  {sz}
                </button>
              );
            })}
          </div>
        )}

        {/* Sub-selector: Auto Multi-Prop & Scene Detection (Bike / Car / Bench / Stairs / Specs / Hill / Plain) */}
        {vibe === 'auto' && (
          <div className="no-scrollbar flex items-center justify-center gap-1.5 overflow-x-auto">
            <span className="flex h-[24px] shrink-0 items-center gap-1 rounded-full border border-white/15 bg-[rgba(10,10,11,0.78)] px-2.5 font-mono text-[10px] text-[#34D399] backdrop-blur-[8px]">
              <span>{sceneBadgeIcon}</span>
              <span>{detectedScene.label}</span>
            </span>
            {autoSubFilters.map((sub) => {
              const active = autoSubFilter === sub.id;
              return (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => setAutoSubFilter(sub.id)}
                  className={`h-[24px] shrink-0 rounded-full px-2.5 text-[10px] font-medium backdrop-blur-[8px] transition-colors duration-150 ${
                    active
                      ? 'bg-[#22D3EE] text-[#0A0A0B]'
                      : 'bg-[rgba(10,10,11,0.72)] text-white/75'
                  }`}
                >
                  {sub.label}
                </button>
              );
            })}
          </div>
        )}

        {/* Row 1: Category Tabs */}
        <div className="no-scrollbar flex items-center justify-start gap-1.5 overflow-x-auto sm:justify-center">
          {categories.map((item) => {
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

        {/* Row 2: 3D Mannequin Pose Cards */}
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
