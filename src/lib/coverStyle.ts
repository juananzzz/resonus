/** The cassette's reels, empty and with the whole tape on them. */
const EMPTY = 90;
const FULL = 160;

/**
 * How wide the tape is on the left and right reels once `progress` (0 to 1) of
 * it has run. It is the area that passes from one to the other, not the width.
 */
export function reelSizes(progress: number): [number, number] {
  const p = Math.min(1, Math.max(0, progress || 0));
  const wound = (share: number) => Math.sqrt(EMPTY ** 2 + (FULL ** 2 - EMPTY ** 2) * share);
  return [wound(1 - p), wound(p)];
}
