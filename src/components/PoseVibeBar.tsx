import { memo, useMemo } from 'react';
import type { FramingKind } from '../lib/framingAnalyzer';
import {
  getPosesForVibe,
  type PoseTemplate,
  type TemplatePoint,
} from '../lib/poseTemplates';
import { useAppStore, type PoseVibe } from '../store/useAppStore';

const VIBES: ReadonlyArray<{ id: PoseVibe; label: string }> = [
  { id: 'professional', label: 'Professional' },
  { id: 'friends', label: 'Friends' },
  { id: 'casual', label: 'Casual' },
  { id: 'romantic', label: 'Romantic' },
  { id: 'nature', label: 'Nature' },
  { id: 'aesthetic', label: 'Aesthetic' },
];

const FRAMING_LABELS: Record<FramingKind, string> = {
  face: 'Face Only',
  half: 'Half Body',
  sitting: 'Sitting',
  full: 'Full Body',
};

interface MiniPoseCardProps {
  pose: PoseTemplate;
  shot: 'selfie' | 'full';
  selected: boolean;
  onSelect: () => void;
}

function pt(p: TemplatePoint | undefined): { x: number; y: number } | null {
  if (!p) return null;
  return { x: p.x * 40, y: p.y * 48 };
}

const MiniPoseCard = memo(function MiniPoseCard({
  pose,
  shot,
  selected,
  onSelect,
}: MiniPoseCardProps) {
  const stroke = selected ? '#22D3EE' : 'rgba(255,255,255,0.75)';
  const tiltTag =
    pose.targetTiltDeg !== 0
      ? `${pose.targetTiltDeg > 0 ? '+' : ''}${pose.targetTiltDeg}°`
      : '';

  return (
    <button
      type="button"
      onClick={onSelect}
      className={`flex w-[74px] shrink-0 flex-col items-center gap-0.5 rounded-[8px] border px-1 py-1.5 backdrop-blur-[8px] transition-colors duration-150 ${
        selected
          ? 'border-[#22D3EE] bg-[#22D3EE]/15 text-white'
          : 'border-white/10 bg-[rgba(10,10,11,0.72)] text-white/65'
      }`}
    >
      <svg
        width="40"
        height="48"
        viewBox="0 0 40 48"
        fill="none"
        className="shrink-0"
      >
        {pose.skeletons.map((skel, sIdx) => {
          const nose = pt(skel[0]);
          const ls = pt(skel[11]);
          const rs = pt(skel[12]);
          const le = pt(skel[13]);
          const re = pt(skel[14]);
          const lw = pt(skel[15]);
          const rw = pt(skel[16]);
          const lh = pt(skel[23]);
          const rh = pt(skel[24]);
          const lk = pt(skel[25]);
          const rk = pt(skel[26]);
          const la = pt(skel[27]);
          const ra = pt(skel[28]);

          if (!ls || !rs) return null;
          const sw = Math.hypot(rs.x - ls.x, rs.y - ls.y);
          const headR = Math.max(3, sw * (shot === 'selfie' ? 0.36 : 0.45));

          return (
            <g
              key={sIdx}
              stroke={stroke}
              strokeWidth={1.8}
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              {nose && (
                <circle
                  cx={nose.x}
                  cy={shot === 'selfie' ? nose.y - 1.5 : nose.y}
                  r={headR}
                />
              )}
              <line x1={ls.x} y1={ls.y} x2={rs.x} y2={rs.y} />
              {shot === 'full' && lh && rh && (
                <>
                  <line x1={ls.x} y1={ls.y} x2={lh.x} y2={lh.y} />
                  <line x1={rs.x} y1={rs.y} x2={rh.x} y2={rh.y} />
                  <line x1={lh.x} y1={lh.y} x2={rh.x} y2={rh.y} />
                </>
              )}
              {pose.framing !== 'face' && le && (
                <line x1={ls.x} y1={ls.y} x2={le.x} y2={le.y} />
              )}
              {pose.framing !== 'face' && re && (
                <line x1={rs.x} y1={rs.y} x2={re.x} y2={re.y} />
              )}
              {pose.framing !== 'face' && le && lw && (
                <line x1={le.x} y1={le.y} x2={lw.x} y2={lw.y} />
              )}
              {pose.framing !== 'face' && re && rw && (
                <line x1={re.x} y1={re.y} x2={rw.x} y2={rw.y} />
              )}
              {shot === 'full' && lh && lk && (
                <line x1={lh.x} y1={lh.y} x2={lk.x} y2={lk.y} />
              )}
              {shot === 'full' && rh && rk && (
                <line x1={rh.x} y1={rh.y} x2={rk.x} y2={rk.y} />
              )}
              {shot === 'full' && lk && la && (
                <line x1={lk.x} y1={lk.y} x2={la.x} y2={la.y} />
              )}
              {shot === 'full' && rk && ra && (
                <line x1={rk.x} y1={rk.y} x2={ra.x} y2={ra.y} />
              )}
            </g>
          );
        })}
      </svg>
      <span className="w-full truncate text-center text-[9px] font-medium leading-tight">
        {pose.label}
      </span>
      <span className="w-full truncate text-center font-mono text-[8px] text-[#22D3EE]/90">
        {pose.expressionLabel}
        {tiltTag ? ` ${tiltTag}` : ''}
      </span>
    </button>
  );
});

export function PoseVibeBar() {
  const shot = useAppStore((s) => s.shot);
  const framing = useAppStore((s) => s.framing);
  const vibe = useAppStore((s) => s.vibe);
  const selectedPoseIndex = useAppStore((s) => s.selectedPoseIndex);
  const setVibe = useAppStore((s) => s.setVibe);
  const setSelectedPoseIndex = useAppStore((s) => s.setSelectedPoseIndex);

  const poses = useMemo(
    () => getPosesForVibe(shot, vibe, framing),
    [shot, vibe, framing],
  );
  const activePose = poses[selectedPoseIndex] ?? poses[0];

  return (
    <div className="fixed bottom-[82px] left-1/2 z-20 flex w-[calc(100vw-24px)] max-w-[700px] -translate-x-1/2 flex-col gap-1.5">
      {/* Live framing + active target expression & tilt indicator */}
      {activePose && (
        <div className="flex items-center justify-center gap-2 text-[10px] text-white/80">
          <span className="rounded-full bg-[rgba(10,10,11,0.75)] px-2 py-0.5 font-mono text-[#34D399] backdrop-blur-[8px]">
            {FRAMING_LABELS[framing]}
          </span>
          <span className="rounded-full bg-[rgba(10,10,11,0.75)] px-2.5 py-0.5 font-mono backdrop-blur-[8px]">
            {activePose.expressionLabel}
            {activePose.targetTiltDeg !== 0
              ? ` · Tilt ${activePose.targetTiltDeg > 0 ? '+' : ''}${activePose.targetTiltDeg}°`
              : ''}
          </span>
        </div>
      )}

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

      {/* Row 2: 100 Pose Outline Cards ordered by live detected framing */}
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
  );
}
