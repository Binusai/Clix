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
  | 'hand_hair'
  | 'hand_cover'
  | 'hand_cheek'
  | 'hand_chin'
  | 'hand_peace'
  | 'hand_wave'
  | 'hand_glasses'
  | 'hand_collar'
  | 'hand_shush'
  | 'hand_shade'
  | 'hand_heart'
  | 'hand_highfive'
  | 'smile'
  | 'smirk'
  | 'soft_gaze'
  | 'pout'
  | 'wink'
  | 'laugh'
  | 'surprise'
  | 'shift_left'
  | 'shift_right'
  | 'look_cam'
  | 'turn_shoulder'
  | 'backlit'
  | 'need_group';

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
  done: 'Photo captured.',
  rescue: 'Almost there. Relax your shoulders and hold.',
  come_closer: 'Come a little closer.',
  step_back: 'Step back just a touch.',
  chin_down: 'Chin down a little.',
  chin_up: 'Chin up a little.',
  tilt_left: 'Tilt your head slightly left.',
  tilt_right: 'Tilt your head slightly right.',
  hand_face: 'Bring your hand up to match the pose.',
  hand_hair: 'Tuck your hair gently behind your ear.',
  hand_cover: 'Bring a hand lightly near half your face.',
  hand_cheek: 'Rest a hand softly on your cheek.',
  hand_chin: 'Rest your chin lightly on your hand.',
  hand_peace: 'Show a peace sign near your cheek.',
  hand_wave: 'Give a casual wave.',
  hand_glasses: 'Touch near your temple or glasses.',
  hand_collar: 'Adjust your collar lightly.',
  hand_shush: 'Bring a finger near your lips.',
  hand_shade: 'Shade your brow lightly with a hand.',
  hand_heart: 'Make a hand heart near your cheek.',
  hand_highfive: 'Raise a hand for a high five.',
  smile: 'Give a warm smile.',
  smirk: 'Give a subtle smirk.',
  soft_gaze: 'Soft relaxed gaze.',
  pout: 'Give a slight pout.',
  wink: 'Give a playful wink.',
  laugh: 'Candid laugh.',
  surprise: 'Give a playful surprised look.',
  shift_left: 'Move slightly to the left third.',
  shift_right: 'Move slightly to the right third.',
  look_cam: 'Look toward the lens.',
  turn_shoulder: 'Angle your shoulders slightly.',
  backlit: 'The light is behind you — turn toward the light.',
  need_group: 'Bring everyone into frame.',
};

const PER_CUE_COOLDOWN_MS = 3000;
const GLOBAL_COOLDOWN_MS = 1600;

class VoiceDirector {
  private lastGlobalSpokenAt = 0;
  private lastCueSpokenAt = new Map<string, number>();
  private lastCueId: CueId | null = null;
  private cachedVoice: SpeechSynthesisVoice | null = null;
  private pendingTimer: number | null = null;
  private unlocked = false;

  constructor() {
    this.installUnlockHook();
  }

  private installUnlockHook(): void {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const onGesture = () => {
      this.unlock();
    };
    window.addEventListener('pointerdown', onGesture, { once: true, passive: true });
    window.addEventListener('keydown', onGesture, { once: true, passive: true });
  }

  unlock(): void {
    if (this.unlocked || typeof window === 'undefined' || !('speechSynthesis' in window)) {
      return;
    }
    this.unlocked = true;
    try {
      const u = new SpeechSynthesisUtterance(' ');
      u.volume = 0;
      u.rate = 2;
      window.speechSynthesis.speak(u);
      window.speechSynthesis.resume();
    } catch {
      // Ignore browser speechSynthesis errors.
    }
  }

  private pickVoice(): SpeechSynthesisVoice | null {
    if (this.cachedVoice) return this.cachedVoice;
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;

    const voices = window.speechSynthesis.getVoices();
    if (voices.length === 0) return null;

    const enUs = voices.filter((v) => v.lang.toLowerCase().startsWith('en-us'));
    const natural = enUs.find((v) =>
      /natural|google|microsoft|neural|samantha/i.test(v.name),
    );
    this.cachedVoice =
      natural ?? enUs[0] ?? voices.find((v) => v.lang.startsWith('en')) ?? voices[0];
    return this.cachedVoice;
  }

  cancel(): void {
    if (this.pendingTimer !== null) {
      window.clearTimeout(this.pendingTimer);
      this.pendingTimer = null;
    }
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
  }

  speak(
    cueId: CueId,
    options?: {
      bypassGlobalCooldown?: boolean;
      bypassPerCueCooldown?: boolean;
      allowInAssisted?: boolean;
      overrideText?: string;
    },
  ): boolean {
    if (useAppStore.getState().mode === 'assisted' && !options?.allowInAssisted) return false;
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return false;

    const now = performance.now();
    const lastCueTime = this.lastCueSpokenAt.get(cueId) ?? 0;
    if (!options?.bypassPerCueCooldown && now - lastCueTime < PER_CUE_COOLDOWN_MS) return false;
    if (!options?.bypassGlobalCooldown && now - this.lastGlobalSpokenAt < GLOBAL_COOLDOWN_MS) {
      return false;
    }

    const text = options?.overrideText ?? CUE_TEXT[cueId];
    this.lastGlobalSpokenAt = now;
    this.lastCueSpokenAt.set(cueId, now);
    this.lastCueId = cueId;

    try {
      if (this.pendingTimer !== null) {
        window.clearTimeout(this.pendingTimer);
      }
      window.speechSynthesis.cancel();
      if (window.speechSynthesis.paused) {
        window.speechSynthesis.resume();
      }

      // Small 40ms gap after cancel() prevents Chrome from silently dropping the new utterance.
      this.pendingTimer = window.setTimeout(() => {
        this.pendingTimer = null;
        if (useAppStore.getState().mode === 'assisted' && !options?.allowInAssisted) return;
        const utterance = new SpeechSynthesisUtterance(text);
        const voice = this.pickVoice();
        if (voice) utterance.voice = voice;
        utterance.rate = 1.02;
        utterance.pitch = 1.0;
        utterance.volume = 1.0;
        window.speechSynthesis.speak(utterance);
      }, 40);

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
