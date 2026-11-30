import { create } from 'zustand';
import { availableShots, defaultShot } from './platformAccessor';

export type AppMode = 'solo' | 'assisted';
export type ShotType = 'full' | 'selfie';
export type PoseVibe =
  | 'professional'
  | 'friends'
  | 'casual'
  | 'romantic'
  | 'nature'
  | 'aesthetic';
export type PersonHint = 'matched' | 'arms' | 'legs' | 'torso' | 'head' | 'adjust';
export type PersonState = 'idle' | 'adjust' | 'matched';

export interface PersonStatus {
  id: number;
  score: number;
  hint: PersonHint;
  state: PersonState;
}

export interface Scorecard {
  framing: number;
  lighting: number;
  expression: number;
  composition: number;
}

const initialAvailableShots = availableShots();
const initialShot: ShotType = initialAvailableShots.includes(defaultShot())
  ? defaultShot()
  : initialAvailableShots[0];

interface AppState {
  mode: AppMode;
  shot: ShotType;
  vibe: PoseVibe;
  availableShots: ShotType[];
  autoFireEnabled: boolean;
  lastModeChangeAt: number;
  lastManualModeChangeAt: number;
  lastShotChangeAt: number;
  lastManualShotChangeAt: number;
  isCapturing: boolean;
  showBacklitHint: boolean;
  lastScore: Scorecard | null;
  burstReason: string | null;
  commentary: string | null;
  perPersonStatus: PersonStatus[];
  thumbnailUrl: string | null;
  multiShotUrls: string[];
  setMode: (mode: AppMode, isManual?: boolean) => void;
  setShot: (shot: ShotType, isManual?: boolean) => void;
  setVibe: (vibe: PoseVibe) => void;
  setAvailableShots: (shots: ShotType[]) => void;
  setAutoFireEnabled: (autoFireEnabled: boolean) => void;
  setIsCapturing: (isCapturing: boolean) => void;
  setShowBacklitHint: (showBacklitHint: boolean) => void;
  setPerPersonStatus: (perPersonStatus: PersonStatus[]) => void;
  setLastScore: (lastScore: Scorecard | null) => void;
  setCaptureScorecard: (
    lastScore: Scorecard | null,
    burstReason: string | null,
    commentary: string | null,
  ) => void;
  setThumbnailUrl: (thumbnailUrl: string | null) => void;
  setMultiShotUrls: (multiShotUrls: string[]) => void;
  clearAll: () => void;
}

export const useAppStore = create<AppState>((set, get) => ({
  mode: 'solo',
  shot: initialShot,
  vibe: 'casual',
  availableShots: initialAvailableShots,
  autoFireEnabled: true,
  lastModeChangeAt: 0,
  lastManualModeChangeAt: 0,
  lastShotChangeAt: 0,
  lastManualShotChangeAt: 0,
  isCapturing: false,
  showBacklitHint: false,
  lastScore: null,
  burstReason: null,
  commentary: null,
  perPersonStatus: [],
  thumbnailUrl: null,
  multiShotUrls: [],
  setMode: (mode, isManual = false) => {
    const now = performance.now();
    const prevMode = get().mode;
    if (mode === 'assisted' && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    set({
      mode,
      ...(mode !== prevMode ? { lastModeChangeAt: now } : {}),
      ...(isManual ? { lastManualModeChangeAt: now } : {}),
    });
  },
  setShot: (shot, isManual = false) => {
    const allowed = get().availableShots;
    if (!allowed.includes(shot)) return;
    const now = performance.now();
    const prevShot = get().shot;
    set({
      shot,
      ...(shot !== prevShot ? { lastShotChangeAt: now } : {}),
      ...(isManual ? { lastManualShotChangeAt: now } : {}),
    });
  },
  setVibe: (vibe) => set({ vibe }),
  setAvailableShots: (shots) => {
    const current = get().shot;
    set({
      availableShots: shots,
      shot: shots.includes(current) ? current : shots[0],
    });
  },
  setAutoFireEnabled: (autoFireEnabled) => set({ autoFireEnabled }),
  setIsCapturing: (isCapturing) => set({ isCapturing }),
  setShowBacklitHint: (showBacklitHint) => set({ showBacklitHint }),
  setPerPersonStatus: (perPersonStatus) => set({ perPersonStatus }),
  setLastScore: (lastScore) => set({ lastScore }),
  setCaptureScorecard: (lastScore, burstReason, commentary) =>
    set({ lastScore, burstReason, commentary }),
  setThumbnailUrl: (thumbnailUrl) => set({ thumbnailUrl }),
  setMultiShotUrls: (multiShotUrls) => set({ multiShotUrls }),
  clearAll: () =>
    set({
      isCapturing: false,
      showBacklitHint: false,
      lastScore: null,
      burstReason: null,
      commentary: null,
      perPersonStatus: [],
      thumbnailUrl: null,
      multiShotUrls: [],
    }),
}));
