import { AnimatePresence, motion } from 'framer-motion';
import { useAppStore } from '../store/useAppStore';

export function CaptureScorecard() {
  const lastScore = useAppStore((s) => s.lastScore);
  const burstReason = useAppStore((s) => s.burstReason);
  const commentary = useAppStore((s) => s.commentary);

  return (
    <AnimatePresence>
      {lastScore && (
        <motion.div
          key="scorecard"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
          className="pointer-events-none fixed left-1/2 top-10 z-30 w-[280px] -translate-x-1/2 rounded-[6px] bg-[rgba(10,10,11,0.72)] px-3.5 py-2.5 text-center text-white backdrop-blur-[8px]"
        >
          <div className="text-[12px] text-white/70">Composition</div>

          <div className="mt-1 font-mono text-sm tabular-nums text-white">
            {lastScore.framing} · {lastScore.lighting} · {lastScore.expression} ·{' '}
            {lastScore.composition}
          </div>

          <div className="mt-0.5 text-[10px] text-white/50">
            Framing · Lighting · Expression · Composition
          </div>

          {burstReason && (
            <div className="mt-1.5 font-mono text-[11px] text-[#34D399]">
              {burstReason}
            </div>
          )}

          {commentary && (
            <div className="mt-1 font-mono text-[12px] text-white/60">
              {commentary}
            </div>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
