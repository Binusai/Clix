import { AnimatePresence, motion } from 'framer-motion';
import { useAppStore } from '../store/useAppStore';

export function BacklitHint() {
  const showBacklitHint = useAppStore((s) => s.showBacklitHint);

  return (
    <AnimatePresence>
      {showBacklitHint && (
        <motion.div
          key="backlit-hint"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="pointer-events-none fixed left-1/2 top-4 z-20 -translate-x-1/2 whitespace-nowrap font-mono text-[12px] text-white/80"
        >
          Backlit — turn toward the light
        </motion.div>
      )}
    </AnimatePresence>
  );
}
