import type { AppMode, PersonHint, PersonStatus, ShotType } from '../store/useAppStore';
import { isExpressionSatisfied, isHandGestureSatisfied } from './alignment';
import type { FaceBbox, FaceTelemetry } from './facePipeline';
import type { FramingKind } from './framingAnalyzer';
import type { SmoothedPose } from './poseLandmarker';
import type { ExpressionTarget, HandGesture, PoseTemplate } from './poseTemplates';
import type { CueId } from './voiceDirector';

export interface DirectorMutableState {
  prevPersonCount: number;
  enteredAt: number;
  lastAutoFireAt: number;
  announcedAbsence: boolean;
  alignedToggle: boolean;
  soloReturnSince: number | null;
  noSmileSince: number | null;
  backlitSince: number | null;
  lastBacklitAlertAt: number;
}

export interface DirectorInput {
  perPersonStatus: PersonStatus[];
  ringProgress: number;
  eyesOpen: boolean[];
  faceBboxes: FaceBbox[];
  faceTelemetry: FaceTelemetry[];
  maxSmile: number;
  frameLum: number;
  faceLum: number;
  poses: SmoothedPose[];
  worstJoints: number[][];
  activeTemplate: PoseTemplate | null;
  isCapturing: boolean;
  mode: AppMode;
  shot: ShotType;
  framing: FramingKind;
  autoFireEnabled: boolean;
  lastManualModeChangeAt: number;
  now: number;
  state: DirectorMutableState;
}

export interface DirectorOutput {
  cue: CueId | null;
  cueText?: string;
  shouldAutoFire: boolean;
  isRescue: boolean;
  isBacklit: boolean;
  nextMode: AppMode | null;
}

const RESCUE_TIMEOUT_MS = 12000;
const AUTO_FIRE_DEBOUNCE_MS = 2500;
const SOLO_HYSTERESIS_MS = 10000;
const MANUAL_OVERRIDE_WINDOW_MS = 30000;
const BACKLIT_HOLD_MS = 2000;
const BACKLIT_COOLDOWN_MS = 6000;

function hintToCue(hint: PersonHint): CueId {
  switch (hint) {
    case 'arms':
      return 'arms';
    case 'legs':
      return 'legs';
    case 'torso':
      return 'torso';
    case 'head':
      return 'head';
    default:
      return 'arms';
  }
}

function expressionToCue(target: ExpressionTarget): CueId {
  switch (target) {
    case 'smile':
      return 'smile';
    case 'smirk':
      return 'smirk';
    case 'soft_gaze':
      return 'soft_gaze';
    case 'pout':
      return 'pout';
    case 'wink':
      return 'wink';
    case 'laugh':
      return 'laugh';
  }
}

function gestureToCue(gesture: HandGesture): CueId {
  switch (gesture) {
    case 'hair':
      return 'hand_hair';
    case 'cover':
      return 'hand_cover';
    case 'cheek':
      return 'hand_cheek';
    case 'chin':
      return 'hand_chin';
    case 'peace':
      return 'hand_peace';
    case 'wave':
      return 'hand_wave';
    default:
      return 'hand_face';
  }
}

export function createDirectorState(): DirectorMutableState {
  return {
    prevPersonCount: 0,
    enteredAt: performance.now(),
    lastAutoFireAt: 0,
    announcedAbsence: false,
    alignedToggle: false,
    soloReturnSince: null,
    noSmileSince: null,
    backlitSince: null,
    lastBacklitAlertAt: 0,
  };
}

export function evaluateDirectorState({
  perPersonStatus,
  ringProgress,
  eyesOpen,
  faceBboxes,
  faceTelemetry,
  maxSmile,
  frameLum,
  faceLum,
  poses,
  activeTemplate,
  isCapturing,
  mode,
  shot,
  autoFireEnabled,
  lastManualModeChangeAt,
  now,
  state,
}: DirectorInput): DirectorOutput {
  const personCount = perPersonStatus.length;
  const prevCount = state.prevPersonCount;
  const manualOverrideActive =
    lastManualModeChangeAt > 0 && now - lastManualModeChangeAt < MANUAL_OVERRIDE_WINDOW_MS;

  let nextMode: AppMode | null = null;
  if (!manualOverrideActive) {
    if (mode === 'solo' && prevCount <= 1 && personCount >= 2) {
      nextMode = 'assisted';
      state.soloReturnSince = null;
    } else if (mode === 'assisted' && personCount === 1) {
      if (state.soloReturnSince === null) {
        state.soloReturnSince = now;
      } else if (now - state.soloReturnSince >= SOLO_HYSTERESIS_MS) {
        nextMode = 'solo';
        state.soloReturnSince = null;
      }
    } else {
      state.soloReturnSince = null;
    }
  } else {
    state.soloReturnSince = null;
  }

  let isBacklit = false;
  if (personCount > 0 && faceBboxes.length > 0 && frameLum > 0 && faceLum < 0.5 * frameLum) {
    if (state.backlitSince === null) {
      state.backlitSince = now;
    } else if (
      now - state.backlitSince >= BACKLIT_HOLD_MS &&
      now - state.lastBacklitAlertAt >= BACKLIT_COOLDOWN_MS
    ) {
      isBacklit = true;
      state.lastBacklitAlertAt = now;
      state.backlitSince = now;
    }
  } else {
    state.backlitSince = null;
  }

  // a. Person count changed.
  if (personCount !== prevCount) {
    state.prevPersonCount = personCount;
    state.enteredAt = now;
    state.noSmileSince = null;

    if (personCount === 1) {
      state.announcedAbsence = false;
      return { cue: 'detect1', shouldAutoFire: false, isRescue: false, isBacklit, nextMode };
    }
    if (personCount === 2) {
      state.announcedAbsence = false;
      return { cue: 'detect2', shouldAutoFire: false, isRescue: false, isBacklit, nextMode };
    }
    if (personCount >= 3) {
      state.announcedAbsence = false;
      return { cue: 'detect3', shouldAutoFire: false, isRescue: false, isBacklit, nextMode };
    }
    state.announcedAbsence = true;
    return { cue: 'enter_frame', shouldAutoFire: false, isRescue: false, isBacklit, nextMode };
  }

  // b. Zero people in frame.
  if (personCount === 0) {
    state.noSmileSince = null;
    if (!state.announcedAbsence) {
      state.announcedAbsence = true;
      return { cue: 'enter_frame', shouldAutoFire: false, isRescue: false, isBacklit: false, nextMode };
    }
    return { cue: null, shouldAutoFire: false, isRescue: false, isBacklit: false, nextMode };
  }

  if (isBacklit) {
    return { cue: 'backlit', shouldAutoFire: false, isRescue: false, isBacklit: true, nextMode };
  }

  let allEyesOpen = true;
  for (let i = 0; i < Math.min(personCount, eyesOpen.length); i++) {
    if (eyesOpen[i] === false) {
      allEyesOpen = false;
      break;
    }
  }

  if (allEyesOpen && faceBboxes.length > 0 && maxSmile < 0.16) {
    if (state.noSmileSince === null) {
      state.noSmileSince = now;
    }
  } else {
    state.noSmileSince = null;
  }

  const face0 = faceTelemetry[0];
  const pose0 = poses[0]?.landmarks;
  const exprSatisfied =
    !activeTemplate || isExpressionSatisfied(face0, activeTemplate.targetExpression);
  const handSatisfied =
    !activeTemplate ||
    !activeTemplate.requiresHand ||
    isHandGestureSatisfied(pose0, face0, activeTemplate.handGesture);

  const allMatched = perPersonStatus.every((p) => p.state === 'matched');

  // Instant auto-fire once aligned + eyes open + target expression/gesture satisfied (no slow timer).
  if (
    autoFireEnabled &&
    allMatched &&
    ringProgress >= 0.5 &&
    allEyesOpen &&
    exprSatisfied &&
    handSatisfied &&
    !isCapturing &&
    now - state.lastAutoFireAt >= AUTO_FIRE_DEBOUNCE_MS
  ) {
    state.lastAutoFireAt = now;
    state.enteredAt = now;
    return { cue: null, shouldAutoFire: true, isRescue: false, isBacklit: false, nextMode };
  }

  // Selfie coaching: loose, natural, bilateral.
  if (shot === 'selfie' && activeTemplate) {
    if (activeTemplate.requiresHand && !handSatisfied) {
      return {
        cue: gestureToCue(activeTemplate.handGesture),
        shouldAutoFire: false,
        isRescue: false,
        isBacklit: false,
        nextMode,
      };
    }

    if (face0) {
      const dx = face0.centerX - activeTemplate.centerX;
      if (Math.abs(dx) > 0.24) {
        return {
          cue: dx > 0 ? 'shift_left' : 'shift_right',
          shouldAutoFire: false,
          isRescue: false,
          isBacklit: false,
          nextMode,
        };
      }

      const tiltDiff = Math.abs(face0.tiltDeg) - Math.abs(activeTemplate.targetTiltDeg);
      if (Math.abs(tiltDiff) > 16) {
        return {
          cue: face0.tiltDeg < activeTemplate.targetTiltDeg ? 'tilt_right' : 'tilt_left',
          shouldAutoFire: false,
          isRescue: false,
          isBacklit: false,
          nextMode,
        };
      }
    }

    if (!allEyesOpen && activeTemplate.targetExpression !== 'wink') {
      return { cue: 'eyes_closed', shouldAutoFire: false, isRescue: false, isBacklit: false, nextMode };
    }

    if (!exprSatisfied) {
      return {
        cue: expressionToCue(activeTemplate.targetExpression),
        shouldAutoFire: false,
        isRescue: false,
        isBacklit: false,
        nextMode,
      };
    }

    return {
      cue: 'aligned',
      shouldAutoFire: false,
      isRescue: false,
      isBacklit: false,
      nextMode,
    };
  }

  // Full-body rescue & coaching.
  if (!allMatched && now - state.enteredAt > RESCUE_TIMEOUT_MS) {
    state.enteredAt = now;
    return { cue: 'rescue', shouldAutoFire: false, isRescue: true, isBacklit: false, nextMode };
  }

  const lowPerson = perPersonStatus.find((p) => p.score < 60);
  if (lowPerson) {
    return {
      cue: hintToCue(lowPerson.hint),
      shouldAutoFire: false,
      isRescue: false,
      isBacklit: false,
      nextMode,
    };
  }

  const adjustPerson = perPersonStatus.find((p) => p.score < 75);
  if (adjustPerson) {
    return {
      cue: hintToCue(adjustPerson.hint),
      shouldAutoFire: false,
      isRescue: false,
      isBacklit: false,
      nextMode,
    };
  }

  if (!allEyesOpen) {
    return { cue: 'eyes_closed', shouldAutoFire: false, isRescue: false, isBacklit: false, nextMode };
  }

  return {
    cue: 'aligned',
    shouldAutoFire: false,
    isRescue: false,
    isBacklit: false,
    nextMode,
  };
}
