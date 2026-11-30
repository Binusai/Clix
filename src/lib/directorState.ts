import type { AppMode, PersonHint, PersonStatus, ShotType } from '../store/useAppStore';
import { isExpressionSatisfied } from './alignment';
import type { FaceBbox, FaceTelemetry } from './facePipeline';
import type { FramingKind } from './framingAnalyzer';
import type { SmoothedPose } from './poseLandmarker';
import type { ExpressionTarget, PoseTemplate } from './poseTemplates';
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
const NO_SMILE_PROMPT_MS = 2000;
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

function templateRaisesHand(template: PoseTemplate | null, personIdx: number): boolean {
  const skel = template?.skeletons[personIdx];
  if (!skel) return false;
  const lS = skel[11];
  const rS = skel[12];
  const lW = skel[15];
  const rW = skel[16];
  const leftRaised = Boolean(lS && lW && lW.y < lS.y + 0.08);
  const rightRaised = Boolean(rS && rW && rW.y < rS.y + 0.08);
  return leftRaised || rightRaised;
}

function selfieJointCue(
  worstJoint: number | undefined,
  personIdx: number,
  poses: SmoothedPose[],
  template: PoseTemplate | null,
): CueId {
  if (worstJoint === 0) {
    const obsNose = poses[personIdx]?.landmarks[0];
    const tplNose = template?.skeletons[personIdx]?.[0];
    if (obsNose && tplNose) {
      return obsNose.y < tplNose.y ? 'chin_down' : 'chin_up';
    }
    return 'chin_down';
  }
  if (worstJoint === 7 || worstJoint === 8) {
    const obsPt = poses[personIdx]?.landmarks[worstJoint];
    const tplPt = template?.skeletons[personIdx]?.[worstJoint];
    if (obsPt && tplPt) {
      return obsPt.x < tplPt.x ? 'tilt_right' : 'tilt_left';
    }
    return 'tilt_left';
  }
  if (worstJoint !== undefined && worstJoint >= 13 && worstJoint <= 16) {
    return templateRaisesHand(template, personIdx) ? 'hand_face' : 'turn_shoulder';
  }
  if (worstJoint === 11 || worstJoint === 12) {
    return 'turn_shoulder';
  }
  return 'look_cam';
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
  worstJoints,
  activeTemplate,
  isCapturing,
  mode,
  shot,
  framing,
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

  // Check sustained backlit condition (faceLum < 0.5 * frameLum for 2 continuous seconds).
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

  // Treat missing face detections as eyesOpen = true so missed faces do not block capture.
  let allEyesOpen = true;
  for (let i = 0; i < Math.min(personCount, eyesOpen.length); i++) {
    if (eyesOpen[i] === false) {
      allEyesOpen = false;
      break;
    }
  }

  // Track continuous lack of smile when eyes are open.
  if (allEyesOpen && faceBboxes.length > 0 && maxSmile < 0.25) {
    if (state.noSmileSince === null) {
      state.noSmileSince = now;
    }
  } else {
    state.noSmileSince = null;
  }

  const face0 = faceTelemetry[0];
  const exprSatisfied =
    framing !== 'face' ||
    !activeTemplate ||
    isExpressionSatisfied(face0, activeTemplate.targetExpression);

  // c. Ring complete + eyes open + expression satisfied + autoFireEnabled -> auto-fire.
  if (
    autoFireEnabled &&
    ringProgress >= 0.95 &&
    allEyesOpen &&
    exprSatisfied &&
    !isCapturing &&
    now - state.lastAutoFireAt >= AUTO_FIRE_DEBOUNCE_MS
  ) {
    state.lastAutoFireAt = now;
    state.enteredAt = now;
    return { cue: null, shouldAutoFire: true, isRescue: false, isBacklit: false, nextMode };
  }

  // Face-only framing: focus purely on head position, head tilt degrees, and facial expression.
  if (framing === 'face' && activeTemplate && face0) {
    const dx = face0.centerX - activeTemplate.centerX;
    if (Math.abs(dx) > 0.14) {
      const cue = dx > 0 ? 'shift_left' : 'shift_right';
      return { cue, shouldAutoFire: false, isRescue: false, isBacklit: false, nextMode };
    }

    const tiltDiff = activeTemplate.targetTiltDeg - face0.tiltDeg;
    if (Math.abs(tiltDiff) > 6) {
      const deg = Math.round(Math.abs(tiltDiff));
      const dir = tiltDiff > 0 ? 'right' : 'left';
      return {
        cue: tiltDiff > 0 ? 'tilt_right' : 'tilt_left',
        cueText: `Tilt head ${deg} degrees ${dir}.`,
        shouldAutoFire: false,
        isRescue: false,
        isBacklit: false,
        nextMode,
      };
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

    state.alignedToggle = !state.alignedToggle;
    return {
      cue: state.alignedToggle ? 'aligned' : 'aligned2',
      shouldAutoFire: false,
      isRescue: false,
      isBacklit: false,
      nextMode,
    };
  }

  // h. Rescue mode after 12s without alignment.
  const allMatched = perPersonStatus.every((p) => p.state === 'matched');
  if (!allMatched && now - state.enteredAt > RESCUE_TIMEOUT_MS) {
    state.enteredAt = now;
    return { cue: 'rescue', shouldAutoFire: false, isRescue: true, isBacklit: false, nextMode };
  }

  // Selfie half-body cues.
  if (shot === 'selfie') {
    for (let i = 0; i < faceBboxes.length; i++) {
      const box = faceBboxes[i];
      const h = box.maxY - box.minY;
      if (h < 0.12) {
        return { cue: 'come_closer', shouldAutoFire: false, isRescue: false, isBacklit: false, nextMode };
      }
      if (h > 0.72 || box.minX <= 0.01 || box.maxX >= 0.99 || box.minY <= 0.01 || box.maxY >= 0.99) {
        return { cue: 'step_back', shouldAutoFire: false, isRescue: false, isBacklit: false, nextMode };
      }
    }

    if (!allEyesOpen) {
      return { cue: 'eyes_closed', shouldAutoFire: false, isRescue: false, isBacklit: false, nextMode };
    }

    if (!allMatched) {
      const targetIdx = perPersonStatus.findIndex((p) => p.state !== 'matched');
      const idx = targetIdx >= 0 ? targetIdx : 0;
      const cue = selfieJointCue(
        worstJoints[idx]?.[0],
        idx,
        poses,
        activeTemplate,
      );
      return { cue, shouldAutoFire: false, isRescue: false, isBacklit: false, nextMode };
    }

    if (state.noSmileSince !== null && now - state.noSmileSince >= NO_SMILE_PROMPT_MS) {
      state.noSmileSince = now;
      return { cue: 'smile', shouldAutoFire: false, isRescue: false, isBacklit: false, nextMode };
    }

    state.alignedToggle = !state.alignedToggle;
    return {
      cue: state.alignedToggle ? 'aligned' : 'aligned2',
      shouldAutoFire: false,
      isRescue: false,
      isBacklit: false,
      nextMode,
    };
  }

  // Full-body / sitting cues.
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

  const adjustPerson = perPersonStatus.find((p) => p.score < 85);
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

  state.alignedToggle = !state.alignedToggle;
  return {
    cue: state.alignedToggle ? 'aligned' : 'aligned2',
    shouldAutoFire: false,
    isRescue: false,
    isBacklit: false,
    nextMode,
  };
}
