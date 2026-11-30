export type ShotOption = 'selfie' | 'full';

export function isMobile(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    navigator.maxTouchPoints > 1 ||
    window.matchMedia('(hover: none) and (pointer: coarse)').matches
  );
}

export function availableShots(): ShotOption[] {
  return isMobile() ? ['selfie', 'full'] : ['selfie'];
}

export function defaultShot(): ShotOption {
  return 'selfie';
}
