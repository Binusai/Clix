import { create } from 'zustand';
import type { FramingKind } from '../lib/framingAnalyzer';
import type { DetectedSceneInfo } from '../lib/sceneDetector';
import { availableShots, defaultShot } from './platformAccessor';

export type AppMode = 'solo' | 'assisted';
export type ShotType = 'full' | 'selfie';
export type PoseVibe =
  | 'auto'
  | 'professional'
  | 'friends'
  | 'casual'
  | 'romantic'
  | 'nature'
  | 'aesthetic';
export type FriendsGroupSize = '2' | '3' | '4' | '5' | '5+';
export type AutoSubFilter =
  | 'all'
  | 'plain'
  | 'bike'
  | 'car'
  | 'bench'
  | 'stairs'
  | 'specs'
  | 'pet'
  | 'mountain'
  | 'nature';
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
  framing: FramingKind;
  vibe: PoseVibe;
  friendsSize: FriendsGroupSize;
  autoSubFilter: AutoSubFilter;
  detectedScene: DetectedSceneInfo;
  selectedPoseIndex: number;
  availableShots: ShotType[];
  autoFireEnabled: boolean;
  lastModeChangeAt: number;
  lastManualModeChangeAt: number;
  lastShotChangeAt: number;
  lastManualShotChangeAt: number;
  lastCaptureAt: number;
  isCapturing: boolean;
  showBacklitHint: boolean;
  statusBanner: string | null;
  lastScore: Scorecard | null;
  burstReason: string | null;
  commentary: string | null;
  perPersonStatus: PersonStatus[];
  thumbnailUrl: string | null;
  previewUrl: string | null;
  multiShotUrls: string[];
  galleryUrls: string[];
  photoTimestamps: Record<string, number>;
  setMode: (mode: AppMode, isManual?: boolean) => void;
  setShot: (shot: ShotType, isManual?: boolean) => void;
  setFraming: (framing: FramingKind) => void;
  setVibe: (vibe: PoseVibe) => void;
  setFriendsSize: (size: FriendsGroupSize) => void;
  setAutoSubFilter: (filter: AutoSubFilter) => void;
  setDetectedScene: (scene: DetectedSceneInfo) => void;
  setSelectedPoseIndex: (index: number) => void;
  setAvailableShots: (shots: ShotType[]) => void;
  setAutoFireEnabled: (autoFireEnabled: boolean) => void;
  setIsCapturing: (isCapturing: boolean) => void;
  setShowBacklitHint: (showBacklitHint: boolean) => void;
  setStatusBanner: (statusBanner: string | null) => void;
  setPerPersonStatus: (perPersonStatus: PersonStatus[]) => void;
  setLastScore: (lastScore: Scorecard | null) => void;
  setCaptureScorecard: (
    lastScore: Scorecard | null,
    burstReason: string | null,
    commentary: string | null,
  ) => void;
  setThumbnailUrl: (thumbnailUrl: string | null) => void;
  setPreviewUrl: (previewUrl: string | null) => void;
  setMultiShotUrls: (multiShotUrls: string[]) => void;
  addGalleryUrls: (urls: string[]) => void;
  addPhotoTimestamps: (urls: string[], capturedAt: number) => void;
  clearAll: () => void;
}

export const useAppStore = create<AppState>((set, get) => ({
  mode: 'solo',
  shot: initialShot,
  framing: 'face',
  vibe: 'casual',
  friendsSize: '2',
  autoSubFilter: 'all',
  detectedScene: {
    props: [],
    prop: 'none',
    environment: 'plain',
    peopleCount: 0,
    vehiclePeopleCount: 0,
    label: 'Plain Scene',
  },
  selectedPoseIndex: 0,
  availableShots: initialAvailableShots,
  autoFireEnabled: true,
  lastModeChangeAt: 0,
  lastManualModeChangeAt: 0,
  lastShotChangeAt: 0,
  lastManualShotChangeAt: 0,
  lastCaptureAt: 0,
  isCapturing: false,
  showBacklitHint: false,
  statusBanner: null,
  lastScore: null,
  burstReason: null,
  commentary: null,
  perPersonStatus: [],
  thumbnailUrl: null,
  previewUrl: null,
  multiShotUrls: [],
  galleryUrls: [],
  photoTimestamps: {},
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
      ...(shot === 'full' && prevShot !== 'full'
        ? { vibe: 'auto', autoSubFilter: 'all', selectedPoseIndex: 0 }
        : {}),
      ...(shot !== prevShot ? { lastShotChangeAt: now } : {}),
      ...(isManual ? { lastManualShotChangeAt: now } : {}),
    });
  },
  setFraming: (framing) => set({ framing }),
  setVibe: (vibe) => set({ vibe, selectedPoseIndex: 0 }),
  setFriendsSize: (friendsSize) => set({ friendsSize, selectedPoseIndex: 0 }),
  setAutoSubFilter: (autoSubFilter) => set({ autoSubFilter, selectedPoseIndex: 0 }),
  setDetectedScene: (detectedScene) => set({ detectedScene }),
  setSelectedPoseIndex: (selectedPoseIndex) => set({ selectedPoseIndex }),
  setAvailableShots: (shots) => {
    const current = get().shot;
    set({
      availableShots: shots,
      shot: shots.includes(current) ? current : shots[0],
    });
  },
  setAutoFireEnabled: (autoFireEnabled) => set({ autoFireEnabled }),
  setIsCapturing: (isCapturing) =>
    set((s) => ({
      isCapturing,
      lastCaptureAt: isCapturing ? performance.now() : s.lastCaptureAt,
    })),
  setShowBacklitHint: (showBacklitHint) => set({ showBacklitHint }),
  setStatusBanner: (statusBanner) => set({ statusBanner }),
  setPerPersonStatus: (perPersonStatus) => set({ perPersonStatus }),
  setLastScore: (lastScore) => set({ lastScore }),
  setCaptureScorecard: (lastScore, burstReason, commentary) =>
    set({ lastScore, burstReason, commentary }),
  setThumbnailUrl: (thumbnailUrl) => set({ thumbnailUrl }),
  setPreviewUrl: (previewUrl) => set({ previewUrl }),
  setMultiShotUrls: (multiShotUrls) => set({ multiShotUrls }),
  addGalleryUrls: (urls) =>
    set((s) => ({ galleryUrls: [...urls, ...s.galleryUrls].slice(0, 18) })),
  addPhotoTimestamps: (urls, capturedAt) =>
    set((s) => {
      const next = { ...s.photoTimestamps };
      for (const url of urls) {
        next[url] = capturedAt;
      }
      // Keep map bounded to active thumbnails / multiShot / gallery URLs
      const keep = new Set([s.thumbnailUrl, s.previewUrl, ...s.multiShotUrls, ...s.galleryUrls, ...urls]);
      for (const key of Object.keys(next)) {
        if (!keep.has(key)) {
          delete next[key];
        }
      }
      return { photoTimestamps: next };
    }),
  clearAll: () =>
    set({
      isCapturing: false,
      showBacklitHint: false,
      statusBanner: null,
      lastScore: null,
      burstReason: null,
      commentary: null,
      perPersonStatus: [],
      thumbnailUrl: null,
      previewUrl: null,
      multiShotUrls: [],
      galleryUrls: [],
      photoTimestamps: {},
    }),
}));
