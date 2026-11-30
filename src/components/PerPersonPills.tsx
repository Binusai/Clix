import { memo } from 'react';
import { motion } from 'framer-motion';
import {
  useAppStore,
  type PersonHint,
  type PersonState,
} from '../store/useAppStore';

const DOT_COLORS: Record<PersonState, string> = {
  matched: '#34D399',
  adjust: '#F59E0B',
  idle: '#22D3EE',
};

interface PersonPillProps {
  id: number;
  score: number;
  hint: PersonHint;
  state: PersonState;
}

const PersonPill = memo(function PersonPill({
  id,
  score,
  hint,
  state,
}: PersonPillProps) {
  const dotColor = DOT_COLORS[state];

  return (
    <motion.div
      animate={{ backgroundColor: 'rgba(10, 10, 11, 0.72)' }}
      transition={{ duration: 0.15 }}
      className="flex items-center gap-2 rounded-[6px] px-[10px] py-[6px] text-[12px] leading-none text-white backdrop-blur-[8px]"
    >
      <motion.span
        animate={{ backgroundColor: dotColor }}
        transition={{
          type: 'spring',
          stiffness: 400,
          damping: 30,
          duration: 0.15,
        }}
        className="inline-block h-2 w-2 shrink-0 rounded-full"
      />
      <span className="whitespace-nowrap font-mono tabular-nums">
        {state === 'matched'
          ? `Person ${id + 1}  ${score}%`
          : `Person ${id + 1}  ${hint}  ·  ${score}%`}
      </span>
    </motion.div>
  );
});

export function PerPersonPills() {
  const perPersonStatus = useAppStore((s) => s.perPersonStatus);

  if (perPersonStatus.length === 0) return null;

  return (
    <div className="pointer-events-none fixed left-4 top-14 z-20 flex flex-col gap-[6px] sm:bottom-6 sm:left-6 sm:top-auto">
      {perPersonStatus.map((p) => (
        <PersonPill
          key={p.id}
          id={p.id}
          score={p.score}
          hint={p.hint}
          state={p.state}
        />
      ))}
    </div>
  );
}
