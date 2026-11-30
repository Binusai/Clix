import { useEffect, useState } from 'react';
import { BacklitHint } from './components/BacklitHint';
import { CameraFeed } from './components/CameraFeed';
import { CaptureOverlay } from './components/CaptureOverlay';
import { CaptureScorecard } from './components/CaptureScorecard';
import { ControlBar } from './components/ControlBar';
import { Loader } from './components/Loader';
import { ModeTransition } from './components/ModeTransition';
import { PerPersonPills } from './components/PerPersonPills';
import { PoseVibeBar } from './components/PoseVibeBar';
import { PrivacyPanel } from './components/PrivacyPanel';
import { ShutterButton } from './components/ShutterButton';
import { StatusBanner } from './components/StatusBanner';
import { TrustBadge } from './components/TrustBadge';
import { useCameraPipeline } from './hooks/useCameraPipeline';
import { voiceDirector } from './lib/voiceDirector';
import { useAppStore } from './store/useAppStore';

const DEV_FPS = false;

export default function App() {
  const {
    videoRef,
    canvasRef,
    renderFpsRef,
    detectionFpsRef,
    activeTemplateRef,
    perPersonScoresRef,
    ringProgressRef,
    eyesOpenRef,
    triggerCapture,
    isReady,
    isSwitching,
    mirrored,
    progress,
    error,
  } = useCameraPipeline();

  const [privacyOpen, setPrivacyOpen] = useState(false);

  const [debugDisplay, setDebugDisplay] = useState({
    render: 0,
    detection: 0,
    templateId: 'none',
    scores: '',
    ring: 0,
    eyes: '',
    cue: '-',
    mode: 'solo',
    shot: 'selfie',
    af: 'on',
  });

  useEffect(() => {
    if (!DEV_FPS) return;

    const timer = window.setInterval(() => {
      const { mode, shot, autoFireEnabled } = useAppStore.getState();
      setDebugDisplay({
        render: renderFpsRef.current,
        detection: detectionFpsRef.current,
        templateId: activeTemplateRef.current?.id ?? 'none',
        scores: perPersonScoresRef.current.join(','),
        ring: ringProgressRef.current,
        eyes: eyesOpenRef.current.map((e) => (e ? '1' : '0')).join(','),
        cue: voiceDirector.getLastCueId() ?? '-',
        mode,
        shot,
        af: autoFireEnabled ? 'on' : 'off',
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [
    renderFpsRef,
    detectionFpsRef,
    activeTemplateRef,
    perPersonScoresRef,
    ringProgressRef,
    eyesOpenRef,
  ]);

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-[#0A0A0B]">
      {!isReady && !error ? (
        <Loader progress={progress} />
      ) : (
        <>
          <CameraFeed
            videoRef={videoRef}
            canvasRef={canvasRef}
            error={error}
            isSwitching={isSwitching}
            mirrored={mirrored}
          />
          <TrustBadge onOpen={() => setPrivacyOpen(true)} />
          <StatusBanner />
          <BacklitHint />
          <CaptureScorecard />
          <PerPersonPills />
          <PoseVibeBar />
          <ControlBar />
          <ShutterButton onCapture={triggerCapture} />
          <ModeTransition />
          <CaptureOverlay />
          <PrivacyPanel
            open={privacyOpen}
            onClose={() => setPrivacyOpen(false)}
          />
        </>
      )}

      {DEV_FPS && (
        <div className="pointer-events-none fixed right-3 top-3 z-50 flex flex-col items-end gap-0.5 font-mono text-xs text-white/70">
          <div className="flex flex-wrap justify-end gap-3">
            <span>Shot: {debugDisplay.shot}</span>
            <span>Mode: {debugDisplay.mode}</span>
            <span>AF: {debugDisplay.af}</span>
            <span>T: {debugDisplay.templateId}</span>
            <span>S: {debugDisplay.scores || '-'}</span>
            <span>R: {debugDisplay.render}</span>
            <span>D: {debugDisplay.detection}</span>
            <span>Ring: {debugDisplay.ring.toFixed(2)}</span>
            <span>Eyes: {debugDisplay.eyes || '-'}</span>
            <span>Cue: {debugDisplay.cue}</span>
          </div>
        </div>
      )}
    </main>
  );
}
