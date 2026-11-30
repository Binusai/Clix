import { useAppStore } from '../store/useAppStore';

export type CueId =
  | 'detect1'
  | 'detect2'
  | 'detect3'
  | 'enter_frame'
  | 'too_far'
  | 'step_left'
  | 'step_right'
  | 'arms'
  | 'legs'
  | 'torso'
  | 'head'
  | 'eyes_closed'
  | 'aligned'
  | 'aligned2'
  | 'capturing'
  | 'done'
  | 'rescue'
  | 'come_closer'
  | 'step_back'
  | 'chin_down'
  | 'chin_up'
  | 'tilt_left'
  | 'tilt_right'
  | 'hand_face'
  | 'smile'
  | 'look_cam'
  | 'turn_shoulder'
  | 'backlit';

const CUE_TEXT: Record<CueId, string> = {
  detect1: 'One person detected.',
  detect2: 'Two people detected.',
  detect3: 'Three people detected.',
  enter_frame: 'Step into frame.',
  too_far: 'Come a little closer.',
  step_left: 'Step half a pace left.',
  step_right: 'Step half a pace right.',
  arms: 'Adjust your arms.',
  legs: 'Adjust your stance.',
  torso: 'Turn your shoulders slightly.',
  head: 'Tilt your chin down a little.',
  eyes_closed: 'Eyes open, hold steady.',
  aligned: 'Hold that.',
  aligned2: 'Perfect. Hold.',
  capturing: 'Taking the shot.',
  done: 'Got it.',
  rescue: 'Almost there. Look at the camera and relax your shoulders.',
  come_closer: 'Come a little closer.',
  step_back: 'Step back just a touch.',
  chin_down: 'Chin down a little.',
  chin_up: 'Chin up a little.',
  tilt_left: 'Tilt your head slightly left.',
  tilt_right: 'Tilt your head slightly right.',
  hand_face: 'Bring your hand up near your face.',
  smile: 'Smile.',
  look_cam: 'Look at the camera.',
  turn_shoulder: 'Turn your shoulder slightly.',
  backlit: 'The light is behind you — turn toward the light.',
};

const PER_CUE_COOLDOWN_MS = 3000;
const GLOBAL_COOLDOWN_MS = 1500;

class VoiceDirector {
  private lastGlobalSpokenAt = 0;
  private lastCueSpokenAt = new Map<CueId, number>();
  private lastCueId: CueId | null = null;
  private cachedVoice: SpeechSynthesisVoice | null = null;

  constructor() {
    this.prewarm();
  }

  private prewarm(): void {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      const u = new SpeechSynthesisUtterance('');
      u.volume = 0;
      window.speechSynthesis.speak(u);
      window.speechSynthesis.cancel();
    } catch {
      // Ignore speechSynthesis prewarm failures on restricted browsers.
    }
  }

  private pickVoice(): SpeechSynthesisVoice | null {
    if (this.cachedVoice) return this.cachedVoice;
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;

    const voices = window.speechSynthesis.getVoices();
    if (voices.length === 0) return null;

    const enUs = voices.filter((v) => v.lang.toLowerCase().startsWith('en-us'));
    const natural = enUs.find((v) =>
      /natural|google|microsoft|neural/i.test(v.name),
    );
    this.cachedVoice =
      natural ?? enUs[0] ?? voices.find((v) => v.lang.startsWith('en')) ?? voices[0];
    return this.cachedVoice;
  }

  cancel(): void {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
  }

  speak(cueId: CueId, options?: { bypassGlobalCooldown?: boolean }): boolean {
    if (useAppStore.getState().mode === 'assisted') return false;
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return false;

    const now = performance.now();
    const lastCueTime = this.lastCueSpokenAt.get(cueId) ?? 0;
    if (now - lastCueTime < PER_CUE_COOLDOWN_MS) return false;
    if (!options?.bypassGlobalCooldown && now - this.lastGlobalSpokenAt < GLOBAL_COOLDOWN_MS) {
      return false;
    }

    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(CUE_TEXT[cueId]);
      const voice = this.pickVoice();
      if (voice) utterance.voice = voice;
      utterance.rate = 1.0;
      utterance.pitch = 1.0;
      utterance.volume = 1.0;

      window.speechSynthesis.speak(utterance);
      this.lastGlobalSpokenAt = now;
      this.lastCueSpokenAt.set(cueId, now);
      this.lastCueId = cueId;
      return true;
    } catch {
      return false;
    }
  }

  getLastCueId(): CueId | null {
    return this.lastCueId;
  }
}

export const voiceDirector = new VoiceDirector();
