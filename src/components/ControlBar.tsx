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
    <>
      {/* Top-right: explicit AI Mode vs Human Mode + Auto-Fire toggles */}
      <div className="fixed right-3 top-3 z-20 flex items-center gap-1.5 sm:right-4 sm:top-4">
        <motion.button
          type="button"
          onClick={() => setMode(isHumanMode ? 'solo' : 'assisted', true)}
          animate={{
            borderColor: isHumanMode
              ? 'rgba(255,255,255,0.2)'
              : 'rgba(34,211,238,0.6)',
          }}
          transition={{
            type: 'spring',
            stiffness: 400,
            damping: 30,
            duration: 0.15,
          }}
          className="flex h-[32px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[6px] border bg-[rgba(10,10,11,0.78)] px-2.5 text-[11px] font-medium text-white backdrop-blur-[8px]"
        >
          <span>{isHumanMode ? '🧑' : '🤖'}</span>
          <span>{isHumanMode ? 'Human Mode' : 'AI Mode'}</span>
        </motion.button>

        <motion.button
          type="button"
          onClick={() => setAutoFireEnabled(!autoFireEnabled)}
          animate={{
            color: autoFireEnabled ? '#FFFFFF' : 'rgba(255, 255, 255, 0.65)',
          }}
          transition={{
            type: 'spring',
            stiffness: 400,
            damping: 30,
            duration: 0.15,
          }}
          className="flex h-[32px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[6px] bg-[rgba(10,10,11,0.78)] px-2.5 text-[11px] backdrop-blur-[8px]"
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
          <span className="font-mono tabular-nums">
            Auto {autoFireEnabled ? 'ON' : 'OFF'}
          </span>
        </motion.button>
      </div>

      {/* Bottom-right: Camera flip pill on multi-camera devices */}
      {showShotPill && (
        <button
          type="button"
          onClick={() => setShot(isSelfie ? 'full' : 'selfie', true)}
          className="fixed bottom-4 right-4 z-20 flex h-[44px] items-center gap-1.5 whitespace-nowrap rounded-full border border-white/15 bg-[rgba(10,10,11,0.78)] px-3.5 text-[12px] font-medium text-white backdrop-blur-[8px]"
        >
          <span>{isSelfie ? '🤳' : '📷'}</span>
          <span>{isSelfie ? 'Selfie' : 'Back'}</span>
        </button>
      )}
    </>
  );
}
