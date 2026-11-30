import type { Scorecard } from '../store/useAppStore';
import type { AnchorType } from './poseTemplates';

const COMMENTARY = {
  backlit: 'The light is behind you — nice depth.',
  arch: 'Well framed by the arch.',
  bike: 'Great stance beside the bike.',
  bench: 'Natural posture, clean framing.',
  expression: 'Clean frame. Eyes open. Good.',
  lighting: 'Balanced light across the subject.',
  framing: 'Well centered in the frame.',
  composition: 'Tighter crop on the close-up is the strongest.',
} as const;

export function pickCommentary(
  scores: Scorecard,
  anchor: AnchorType | null,
  faceLuminance: number,
  frameLuminance: number,
): string {
  if (frameLuminance > 0 && faceLuminance < 0.45 * frameLuminance) {
    return COMMENTARY.backlit;
  }
  if (anchor === 'arch') return COMMENTARY.arch;
  if (anchor === 'bike') return COMMENTARY.bike;
  if (anchor === 'bench') return COMMENTARY.bench;

  const entries: Array<[keyof Scorecard, number]> = [
    ['expression', scores.expression],
    ['lighting', scores.lighting],
    ['framing', scores.framing],
    ['composition', scores.composition],
  ];
  entries.sort((a, b) => b[1] - a[1]);
  const top = entries[0][0];
  return COMMENTARY[top];
}
