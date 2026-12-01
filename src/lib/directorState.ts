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
  lastSeenCaptureAt: number;
  activePoseId: string | null;
  poseCompleted: boolean;
  lastCueSpokenForPose: CueId | null;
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
  lastCaptureAt: number;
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
  poseCompleted: boolean;
  nextMode: AppMode | null;
}

const RESCUE_TIMEOUT_MS = 12000;
const AUTO_FIRE_DEBOUNCE_MS = 1600;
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
    case 'surprise':
      return 'surprise';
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
    case 'glasses':
      return 'hand_glasses';
    case 'collar':
      return 'hand_collar';
    case 'shush':
      return 'hand_shush';
    case 'shade':
      return 'hand_shade';
    case 'heart':
      return 'hand_heart';
    case 'highfive':
      return 'hand_highfive';
    default:
      return 'hand_face';
  }
}

export function createDirectorState(): DirectorMutableState {
  return {
    prevPersonCount: 0,
    enteredAt: performance.now(),
    lastAutoFireAt: 0,
    lastSeenCaptureAt: 0,
    activePoseId: null,
    poseCompleted: false,
    lastCueSpokenForPose: null,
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
  lastCaptureAt,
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

  // Reset pose completion ONLY when the user selects a new pose.
  const poseId = activeTemplate?.id ?? null;
  if (poseId !== state.activePoseId) {
    state.activePoseId = poseId;
    state.poseCompleted = false;
    state.lastCueSpokenForPose = null;
    state.enteredAt = now;
    state.noSmileSince = null;
  }

  // Any capture (auto or manual) marks the current pose as done until the next pose is selected.
  if (lastCaptureAt > state.lastSeenCaptureAt) {
    state.lastSeenCaptureAt = lastCaptureAt;
    state.poseCompleted = true;
  }

  if (state.poseCompleted) {
    state.prevPersonCount = personCount;
    return {
      cue: null,
      shouldAutoFire: false,
      isRescue: false,
      isBacklit: false,
      poseCompleted: true,
      nextMode,
    };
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
      return { cue: 'detect1', shouldAutoFire: false, isRescue: false, isBacklit, poseCompleted: false, nextMode };
    }
    if (personCount === 2) {
      state.announcedAbsence = false;
      return { cue: 'detect2', shouldAutoFire: false, isRescue: false, isBacklit, poseCompleted: false, nextMode };
    }
    if (personCount >= 3) {
      state.announcedAbsence = false;
      return {
        cue: 'detect3',
        cueText: personCount > 3 ? `${personCount} people detected.` : undefined,
        shouldAutoFire: false,
        isRescue: false,
        isBacklit,
        poseCompleted: false,
        nextMode,
      };
    }
    state.announcedAbsence = true;
    return { cue: 'enter_frame', shouldAutoFire: false, isRescue: false, isBacklit, poseCompleted: false, nextMode };
  }

  // b. Zero people in frame.
  if (personCount === 0) {
    state.noSmileSince = null;
    if (!state.announcedAbsence) {
      state.announcedAbsence = true;
      return { cue: 'enter_frame', shouldAutoFire: false, isRescue: false, isBacklit: false, poseCompleted: false, nextMode };
    }
    return { cue: null, shouldAutoFire: false, isRescue: false, isBacklit: false, poseCompleted: false, nextMode };
  }

  if (isBacklit) {
    return { cue: 'backlit', shouldAutoFire: false, isRescue: false, isBacklit: true, poseCompleted: false, nextMode };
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
  const isFastBackAuto = shot === 'full' && activeTemplate?.vibe === 'auto';
  const exprSatisfied =
    !activeTemplate ||
    isFastBackAuto ||
    isExpressionSatisfied(face0, activeTemplate.targetExpression);
  const handSatisfied =
    !activeTemplate ||
    !activeTemplate.requiresHand ||
    isHandGestureSatisfied(pose0, face0, activeTemplate.handGesture);

  const allMatched = perPersonStatus.every((p) => p.state === 'matched');

  // Instant auto-fire once aligned + eyes open + target expression/gesture satisfied.
  if (
    autoFireEnabled &&
    allMatched &&
    ringProgress >= 0.3 &&
    allEyesOpen &&
    exprSatisfied &&
    handSatisfied &&
    !isCapturing &&
    now - state.lastAutoFireAt >= AUTO_FIRE_DEBOUNCE_MS
  ) {
    state.lastAutoFireAt = now;
    state.enteredAt = now;
    state.poseCompleted = true;
    return { cue: null, shouldAutoFire: true, isRescue: false, isBacklit: false, poseCompleted: true, nextMode };
  }

  const emitOnceOrThrottle = (cue: CueId): DirectorOutput => {
    if (cue === 'aligned' && state.lastCueSpokenForPose === 'aligned') {
      return { cue: null, shouldAutoFire: false, isRescue: false, isBacklit: false, poseCompleted: false, nextMode };
    }
    state.lastCueSpokenForPose = cue;
    return { cue, shouldAutoFire: false, isRescue: false, isBacklit: false, poseCompleted: false, nextMode };
  };

  const requiredPeople = activeTemplate
    ? activeTemplate.people >= 6
      ? 5
      : activeTemplate.people
    : 1;

  if (personCount < requiredPeople) {
    return {
      cue: 'need_group',
      cueText: `Bring ${requiredPeople} people into frame.`,
      shouldAutoFire: false,
      isRescue: false,
      isBacklit: false,
      poseCompleted: false,
      nextMode,
    };
  }

  // Selfie coaching: pure pose + expression matching (NO XY alignment!).
  if (shot === 'selfie' && activeTemplate) {
    if (activeTemplate.requiresHand && !handSatisfied) {
      return emitOnceOrThrottle(gestureToCue(activeTemplate.handGesture));
    }

    if (face0) {
      const tiltDiff = Math.abs(face0.tiltDeg) - Math.abs(activeTemplate.targetTiltDeg);
      if (Math.abs(tiltDiff) > 16) {
        return emitOnceOrThrottle(
          face0.tiltDeg < activeTemplate.targetTiltDeg ? 'tilt_right' : 'tilt_left',
        );
      }
    }

    if (!allEyesOpen && activeTemplate.targetExpression !== 'wink') {
      return emitOnceOrThrottle('eyes_closed');
    }

    if (!exprSatisfied) {
      return emitOnceOrThrottle(expressionToCue(activeTemplate.targetExpression));
    }

    return emitOnceOrThrottle('aligned');
  }

  // Full-body rescue & coaching.
  if (!allMatched && now - state.enteredAt > RESCUE_TIMEOUT_MS) {
    state.enteredAt = now;
    return emitOnceOrThrottle('rescue');
  }

  const lowPerson = perPersonStatus.find((p) => p.score < 60);
  if (lowPerson) {
    return emitOnceOrThrottle(hintToCue(lowPerson.hint));
  }

  const adjustPerson = perPersonStatus.find((p) => p.score < 75);
  if (adjustPerson) {
    return emitOnceOrThrottle(hintToCue(adjustPerson.hint));
  }

  if (!allEyesOpen) {
    return emitOnceOrThrottle('eyes_closed');
  }

  return emitOnceOrThrottle('aligned');
}
