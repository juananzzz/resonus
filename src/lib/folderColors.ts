import { art } from './artPalette';
import { hashText } from './hashText';

const FRONTS = [
  art.brick,
  art.blue,
  art.lilac,
  art.mustard,
  art.mint,
  art.rose,
  art.sky,
  art.sage,
  art.tangerine,
] as const;

/** The same color with a third of its light taken out. */
function shaded(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  const part = (shift: number) => Math.round(((n >> shift) & 255) * 0.65);
  return `#${((part(16) << 16) | (part(8) << 8) | part(0)).toString(16).padStart(6, '0')}`;
}

/**
 * A folder's front, its back in shade, and the plain sleeves inside when there
 * are not enough covers: the same for the same folder, always.
 */
export function folderColors(id: string): { front: string; back: string; sleeves: [string, string] } {
  const i = hashText(id) % FRONTS.length;
  return {
    front: FRONTS[i],
    back: shaded(FRONTS[i]),
    sleeves: [art.cream, FRONTS[(i + 4) % FRONTS.length]],
  };
}
