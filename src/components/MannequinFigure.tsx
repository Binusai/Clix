import { memo, useId } from 'react';
import type { PoseTemplate } from '../lib/poseTemplates';

interface MannequinFigureProps {
  pose: PoseTemplate;
  shot: 'selfie' | 'full';
  matched?: boolean;
  size?: 'sm' | 'md';
}

export const MannequinFigure = memo(function MannequinFigure({
  pose,
  shot,
  matched = false,
  size = 'sm',
}: MannequinFigureProps) {
  const gradId = useId();
  const w = size === 'sm' ? 44 : 74;
  const h = size === 'sm' ? 50 : 88;
  const isDuo = pose.people === 2;

  const lightStop = matched ? '#6EE7B7' : '#67E8F9';
  const midStop = matched ? '#10B981' : '#06B6D4';
  const darkStop = matched ? '#065F46' : '#0E4A5C';

  const renderSingleMannequin = (
    cx: number,
    scale: number,
    tiltDeg: number,
    key: number,
  ) => {
    const headY = shot === 'selfie' ? 21 : 14;
    const shoulderY = shot === 'selfie' ? 37 : 26;
    const g = pose.handGesture;
    const isSit = pose.framing === 'sitting';

    return (
      <g
        key={key}
        transform={`translate(${cx}, 0) scale(${scale})`}
      >
        {/* Neck */}
        <rect
          x={-3.5}
          y={headY + 7}
          width={7}
          height={9}
          rx={3}
          fill={`url(#${gradId}-dark)`}
        />

        {/* Sculpted Torso */}
        {shot === 'selfie' ? (
          <path
            d={`M -16 ${shoulderY + 22} Q -18 ${shoulderY} -8 ${shoulderY - 3} L 8 ${shoulderY - 3} Q 18 ${shoulderY} 16 ${shoulderY + 22} Z`}
            fill={`url(#${gradId}-body)`}
          />
        ) : (
          <path
            d={`M -12 ${shoulderY} Q 0 ${shoulderY - 3} 12 ${shoulderY} L 9 ${shoulderY + 21} L -9 ${shoulderY + 21} Z`}
            fill={`url(#${gradId}-body)`}
          />
        )}

        {/* Full-body Legs */}
        {shot === 'full' && (
          <g fill={`url(#${gradId}-body)`}>
            {isSit ? (
              <>
                <rect x={-10} y={shoulderY + 20} width={8} height={15} rx={4} transform={`rotate(-18 -6 ${shoulderY + 20})`} />
                <rect x={2} y={shoulderY + 20} width={8} height={15} rx={4} transform={`rotate(18 6 ${shoulderY + 20})`} />
                <rect x={-13} y={shoulderY + 32} width={6.5} height={16} rx={3.2} />
                <rect x={6.5} y={shoulderY + 32} width={6.5} height={16} rx={3.2} />
              </>
            ) : (
              <>
                <rect x={-9.5} y={shoulderY + 19} width={7} height={32} rx={3.5} />
                <rect x={2.5} y={shoulderY + 19} width={7} height={32} rx={3.5} />
              </>
            )}
          </g>
        )}

        {/* Sculpted Arms + Hand Gestures */}
        {g === 'hair' && (
          <g stroke={`url(#${gradId}-body)`} strokeWidth={5.5} strokeLinecap="round" fill="none">
            <path d={`M 12 ${shoulderY + 2} Q 22 ${headY + 8} 12 ${headY - 4}`} />
            <circle cx={11} cy={headY - 4} r={3.2} fill={lightStop} stroke="none" />
          </g>
        )}
        {g === 'cover' && (
          <g stroke={`url(#${gradId}-body)`} strokeWidth={5.5} strokeLinecap="round" fill="none">
            <path d={`M 12 ${shoulderY + 4} Q 18 ${headY + 10} 5 ${headY + 1}`} />
            <ellipse cx={4} cy={headY + 1} rx={3.8} ry={4.8} fill={lightStop} stroke="none" />
          </g>
        )}
        {g === 'cheek' && (
          <g stroke={`url(#${gradId}-body)`} strokeWidth={5.5} strokeLinecap="round" fill="none">
            <path d={`M 12 ${shoulderY + 4} Q 20 ${headY + 14} 10 ${headY + 4}`} />
            <circle cx={10} cy={headY + 4} r={3.2} fill={lightStop} stroke="none" />
          </g>
        )}
        {g === 'chin' && (
          <g stroke={`url(#${gradId}-body)`} strokeWidth={5.2} strokeLinecap="round" fill="none">
            <path d={`M 11 ${shoulderY + 6} Q 15 ${shoulderY - 1} 2 ${headY + 11}`} />
            <circle cx={2} cy={headY + 11} r={3.2} fill={lightStop} stroke="none" />
          </g>
        )}
        {(g === 'peace' || g === 'wave' || g === 'highfive') && (
          <g stroke={`url(#${gradId}-body)`} strokeWidth={5.2} strokeLinecap="round" fill="none">
            <path d={`M 12 ${shoulderY + 4} Q 22 ${headY + 12} 17 ${headY - 2}`} />
            {g === 'peace' ? (
              <g stroke={lightStop} strokeWidth={2.2}>
                <line x1={16} y1={headY - 3} x2={14} y2={headY - 9} />
                <line x1={18} y1={headY - 3} x2={20} y2={headY - 9} />
              </g>
            ) : (
              <circle cx={17} cy={headY - 3} r={3.5} fill={lightStop} stroke="none" />
            )}
          </g>
        )}
        {(g === 'glasses' || g === 'shade') && (
          <g stroke={`url(#${gradId}-body)`} strokeWidth={5.2} strokeLinecap="round" fill="none">
            <path d={`M 12 ${shoulderY + 4} Q 20 ${headY + 8} 9 ${headY - 5}`} />
            <circle cx={9} cy={headY - 5} r={3.2} fill={lightStop} stroke="none" />
          </g>
        )}
        {g === 'shush' && (
          <g stroke={`url(#${gradId}-body)`} strokeWidth={5} strokeLinecap="round" fill="none">
            <path d={`M 11 ${shoulderY + 6} Q 15 ${shoulderY - 2} 1 ${headY + 6}`} />
            <line x1={1} y1={headY + 6} x2={1} y2={headY + 1} stroke={lightStop} strokeWidth={2.5} />
          </g>
        )}
        {g === 'collar' && (
          <g stroke={`url(#${gradId}-body)`} strokeWidth={5.2} strokeLinecap="round" fill="none">
            <path d={`M -12 ${shoulderY + 4} Q -16 ${shoulderY + 10} -5 ${shoulderY - 1}`} />
            <circle cx={-5} cy={shoulderY - 1} r={3} fill={lightStop} stroke="none" />
          </g>
        )}
        {g === 'heart' && (
          <g stroke={`url(#${gradId}-body)`} strokeWidth={4.8} strokeLinecap="round" fill="none">
            <path d={`M -11 ${shoulderY + 4} Q -14 ${headY + 14} -3 ${headY + 12}`} />
            <path d={`M 11 ${shoulderY + 4} Q 14 ${headY + 14} 3 ${headY + 12}`} />
          </g>
        )}

        {/* Sculpted 3D Head with tilt + expression cue */}
        <g transform={`rotate(${tiltDeg} 0 ${headY})`}>
          <ellipse
            cx={0}
            cy={headY}
            rx={9.2}
            ry={11.5}
            fill={`url(#${gradId}-head)`}
          />
          {/* Subtle face expression cues */}
          <g fill="#0A0A0B" opacity={0.7}>
            <circle
              cx={pose.targetYawDir === 'left' ? -4.5 : pose.targetYawDir === 'right' ? -1.5 : -3}
              cy={headY - 1.5}
              r={1.1}
            />
            {pose.targetExpression === 'wink' ? (
              <path
                d={`M 1.5 ${headY - 1.5} Q 3.2 ${headY - 2.6} 5 ${headY - 1.5}`}
                stroke="#0A0A0B"
                strokeWidth={1.2}
                fill="none"
                strokeLinecap="round"
              />
            ) : (
              <circle
                cx={pose.targetYawDir === 'left' ? 1.5 : pose.targetYawDir === 'right' ? 4.5 : 3}
                cy={headY - 1.5}
                r={1.1}
              />
            )}
          </g>
          {/* Mouth expression */}
          {pose.targetExpression === 'smile' && (
            <path
              d={`M -3.5 ${headY + 3.5} Q 0 ${headY + 6.8} 3.5 ${headY + 3.5}`}
              stroke="#0A0A0B"
              strokeWidth={1.3}
              fill="none"
              strokeLinecap="round"
            />
          )}
          {pose.targetExpression === 'laugh' && (
            <path
              d={`M -4 ${headY + 3} Q 0 ${headY + 8} 4 ${headY + 3} Z`}
              fill="#0A0A0B"
              opacity={0.75}
            />
          )}
          {pose.targetExpression === 'smirk' && (
            <path
              d={`M -2.5 ${headY + 4.2} Q 1.5 ${headY + 5.2} 3.8 ${headY + 3.2}`}
              stroke="#0A0A0B"
              strokeWidth={1.2}
              fill="none"
              strokeLinecap="round"
            />
          )}
          {pose.targetExpression === 'pout' && (
            <circle cx={0} cy={headY + 4.5} r={1.6} fill="#0A0A0B" opacity={0.75} />
          )}
          {pose.targetExpression === 'surprise' && (
            <ellipse cx={0} cy={headY + 4.8} rx={1.8} ry={2.4} fill="#0A0A0B" opacity={0.75} />
          )}
          {pose.targetExpression === 'soft_gaze' && (
            <line
              x1={-2.5}
              y1={headY + 4.2}
              x2={2.5}
              y2={headY + 4.2}
              stroke="#0A0A0B"
              strokeWidth={1.2}
              strokeLinecap="round"
              opacity={0.65}
            />
          )}
        </g>
      </g>
    );
  };

  return (
    <svg
      width={w}
      height={h}
      viewBox="0 0 60 72"
      className="shrink-0 drop-shadow-[0_2px_8px_rgba(34,211,238,0.28)]"
    >
      <defs>
        <radialGradient id={`${gradId}-head`} cx="35%" cy="30%" r="70%">
          <stop offset="0%" stopColor={lightStop} />
          <stop offset="55%" stopColor={midStop} />
          <stop offset="100%" stopColor={darkStop} />
        </radialGradient>
        <linearGradient id={`${gradId}-body`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={lightStop} />
          <stop offset="60%" stopColor={midStop} />
          <stop offset="100%" stopColor={darkStop} />
        </linearGradient>
        <linearGradient id={`${gradId}-dark`} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor={darkStop} />
          <stop offset="100%" stopColor={midStop} />
        </linearGradient>
      </defs>

      {isDuo ? (
        <>
          {renderSingleMannequin(20, 0.78, pose.targetTiltDeg, 0)}
          {renderSingleMannequin(40, 0.78, -pose.targetTiltDeg, 1)}
        </>
      ) : (
        renderSingleMannequin(30, shot === 'selfie' ? 1.05 : 0.85, pose.targetTiltDeg, 0)
      )}
    </svg>
  );
});
