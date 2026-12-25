import { art } from './artPalette';
import { hashText } from './hashText';

/** The palette's light colors: every one of them carries dark writing. */
export const GENRE_COLORS = [
  art.mustard,
  art.mint,
  art.brick,
  art.sky,
  art.lilac,
  art.rose,
  art.tangerine,
  art.sage,
  art.cream,
] as const;

/**
 * A color for each genre of a grid. Its name decides, and it moves on to the
 * next one when the card on its left or above already has it.
 */
export function genreTints(names: string[], columns: number): Map<string, string> {
  const picked: number[] = [];
  const n = GENRE_COLORS.length;
  names.forEach((name, i) => {
    let c = hashText(name) % n;
    const left = i % columns ? picked[i - 1] : -1;
    const above = i >= columns ? picked[i - columns] : -1;
    while (c === left || c === above) c = (c + 1) % n;
    picked.push(c);
  });
  return new Map(names.map((name, i) => [name, GENRE_COLORS[picked[i]]]));
}
