import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { useAppStore } from '../store/useAppStore';

export function ModeTransition() {
  const mode = useAppStore((s) => s.mode);
  const lastModeChangeAt = useAppStore((s) => s.lastModeChangeAt);
  const [visibleKey, setVisibleKey] = useState<number>(0);

  useEffect(() => {
    if (lastModeChangeAt === 0) return;
    setVisibleKey(lastModeChangeAt);
    const timer = window.setTimeout(() => {
      setVisibleKey(0);
    }, 500);

    return () => window.clearTimeout(timer);
  }, [lastModeChangeAt]);

  if (visibleKey === 0) return null;

  const isHumanMode = mode === 'assisted';

  return (
    <div
      key={visibleKey}
      className="pointer-events-none fixed inset-0 z-30 flex flex-col items-center justify-center gap-3"
    >
      {isHumanMode ? (
        <>
          <motion.div
            initial={{ opacity: 1 }}
            animate={{ opacity: 0 }}
            transition={{ duration: 0.4, ease: 'easeOut' }}
            className="h-[3px] w-[40vw] bg-[#22D3EE]"
          />
          <motion.span
            initial={{ opacity: 0 }}
            animate={{ opacity: [0, 1, 0] }}
            transition={{ duration: 0.4, times: [0, 0.3, 1], ease: 'easeOut' }}
            className="font-mono text-[12px] text-white/70"
          >
            Human Mode (Silent)
          </motion.span>
        </>
      ) : (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: [0, 1, 0] }}
            transition={{ duration: 0.5, times: [0, 0.8, 1], ease: 'easeOut' }}
            className="h-[3px] w-[40vw] bg-[#22D3EE]"
          />
          <motion.span
            initial={{ opacity: 0 }}
            animate={{ opacity: [0, 1, 0] }}
            transition={{ duration: 0.5, times: [0, 0.4, 1], ease: 'easeOut' }}
            className="font-mono text-[12px] text-white/70"
          >
            AI Mode (Voice Director)
          </motion.span>
        </>
      )}
    </div>
  );
}
