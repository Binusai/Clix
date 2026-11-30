interface LoaderProps {
  progress: number;
}

export function Loader({ progress }: LoaderProps) {
  const clamped = Math.min(1, Math.max(0, progress));

  return (
    <div className="fixed inset-0 flex flex-col items-center justify-center bg-[#0A0A0B] text-white">
      <div className="flex flex-col items-center gap-2">
        <img
          src="/clix-logo.jpg"
          alt="Clix PoseSetter"
          className="h-20 w-auto select-none object-contain mix-blend-screen"
        />
        <p className="font-mono text-xs tracking-wide text-white/50">
          On-device only
        </p>
      </div>

      <div className="mt-6 h-[2px] w-48 overflow-hidden bg-[#1a1a1d]">
        <div
          className="h-full bg-[#22D3EE]"
          style={{ width: `${Math.round(clamped * 100)}%` }}
        />
      </div>
    </div>
  );
}
