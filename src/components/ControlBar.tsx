import { motion } from 'framer-motion';
import { useAppStore } from '../store/useAppStore';

export function ControlBar() {
  const shot = useAppStore((s) => s.shot);
  const availableShots = useAppStore((s) => s.availableShots);
  const mode = useAppStore((s) => s.mode);
  const autoFireEnabled = useAppStore((s) => s.autoFireEnabled);
  const setShot = useAppStore((s) => s.setShot);
  const setMode = useAppStore((s) => s.setMode);
  const setAutoFireEnabled = useAppStore((s) => s.setAutoFireEnabled);

  const isSelfie = shot === 'selfie';
  const isHumanMode = mode === 'assisted';
  const showShotPill = availableShots.length > 1;

  return (
    <div className="fixed bottom-[76px] left-1/2 z-20 flex max-w-[calc(100vw-24px)] -translate-x-1/2 items-center justify-center gap-1.5">
      {showShotPill && (
        <button
          type="button"
          onClick={() => setShot(isSelfie ? 'full' : 'selfie', true)}
          className="flex h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[6px] bg-[rgba(10,10,11,0.72)] px-2.5 text-[12px] text-white backdrop-blur-[8px]"
        >
          <span>{isSelfie ? '🤳' : '📷'}</span>
          <span>{isSelfie ? 'Selfie' : 'Back'}</span>
        </button>
      )}

      <motion.button
        type="button"
        onClick={() => setMode(isHumanMode ? 'solo' : 'assisted', true)}
        animate={{
          color: isHumanMode ? 'rgba(255, 255, 255, 0.85)' : '#FFFFFF',
        }}
        transition={{
          type: 'spring',
          stiffness: 400,
          damping: 30,
          duration: 0.15,
        }}
        className="flex h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[6px] bg-[rgba(10,10,11,0.72)] px-2.5 text-[12px] backdrop-blur-[8px]"
      >
        <span>{isHumanMode ? '🧑' : '🤖'}</span>
        <span>{isHumanMode ? 'Human Mode' : 'AI Mode'}</span>
      </motion.button>

      <motion.button
        type="button"
        onClick={() => setAutoFireEnabled(!autoFireEnabled)}
        animate={{
          color: autoFireEnabled ? '#FFFFFF' : 'rgba(255, 255, 255, 0.7)',
        }}
        transition={{
          type: 'spring',
          stiffness: 400,
          damping: 30,
          duration: 0.15,
        }}
        className="flex h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[6px] bg-[rgba(10,10,11,0.72)] px-2.5 text-[12px] backdrop-blur-[8px]"
      >
        <motion.span
          animate={{
            backgroundColor: autoFireEnabled
              ? '#34D399'
              : 'rgba(255, 255, 255, 0.35)',
          }}
          transition={{ duration: 0.15 }}
          className="inline-block h-2 w-2 rounded-full"
        />
        <span>Auto-Fire</span>
        <span className="font-mono tabular-nums">
          {autoFireEnabled ? 'ON' : 'OFF'}
        </span>
      </motion.button>
    </div>
  );
}
